import { Inject, Injectable, Optional } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { BagLedgerService } from '../bags/bag-ledger.service';
import { ChatInboxService } from '../chat/chat-inbox.service';
import { User } from '../common/auth';
import { DomainError } from '../common/errors';
import { Db, DB } from '../db/db';
import { orders, products } from '../db/schema';
import { ShopConfigService } from '../shop-config/shop-config.service';
import { VoiceConfigService } from './voice-config.service';
import { TextChatTurn, VOICE_GEMINI_CLIENT, VoiceGeminiClient } from './voice-gemini.client';
import {
  buildVoiceSystemPrompt,
  buildVoiceToolDeclarations,
  summarizeOrderForVoice,
  VoiceCartAction,
  VoiceCustomerSnapshot,
} from './voice-prompt';

export interface VoiceSessionResponse {
  token: string;
  expireTime: string;
  apiVersion: 'v1alpha';
  model: string;
  voiceName: string;
  botName: string;
  maxDurationSec: number;
  silenceTimeoutSec: number;
  snapshot: VoiceCustomerSnapshot;
}

export interface VoiceChatResponse {
  reply: string;
  actions: VoiceCartAction[];
  snapshot: VoiceCustomerSnapshot;
}

function toSafeActions(
  calls: Array<{ name: string; args: Record<string, unknown> }>,
  validProductIds: Set<number>,
  bagBalance: number,
): VoiceCartAction[] {
  const actions: VoiceCartAction[] = [];
  for (const call of calls) {
    if (call.name === 'set_cart_item') {
      const productId = Math.trunc(Number(call.args.productId));
      const qty = Math.max(0, Math.min(99, Math.trunc(Number(call.args.qty))));
      if (Number.isFinite(productId) && validProductIds.has(productId) && Number.isFinite(qty)) {
        actions.push({ type: 'set_cart_item', productId, qty });
      }
    } else if (call.name === 'set_return_bags') {
      const rawQty = Math.trunc(Number(call.args.qty));
      if (Number.isFinite(rawQty)) {
        const clamped = Math.max(0, Math.min(Math.max(0, bagBalance), rawQty));
        actions.push({ type: 'set_return_bags', qty: clamped });
      }
    } else if (call.name === 'clear_cart') {
      actions.push({ type: 'clear_cart' });
    } else if (call.name === 'open_track_page') {
      const orderId = typeof call.args.orderId === 'string' && call.args.orderId.trim() ? call.args.orderId.trim() : undefined;
      actions.push({ type: 'open_track_page', orderId });
    }
  }
  return actions;
}

@Injectable()
export class VoiceSessionService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly voiceConfig: VoiceConfigService,
    private readonly shopConfig: ShopConfigService,
    private readonly bagLedger: BagLedgerService,
    @Inject(VOICE_GEMINI_CLIENT) private readonly gemini: VoiceGeminiClient,
    @Optional() private readonly chatInbox?: ChatInboxService,
  ) {}

  async getCustomerSnapshot(user: User): Promise<VoiceCustomerSnapshot> {
    const [activeProducts, recentOrders, bagBalance, shopStatus] = await Promise.all([
      this.db.select().from(products).where(eq(products.active, true)),
      this.db
        .select()
        .from(orders)
        .where(eq(orders.customerId, user.id))
        .orderBy(desc(orders.createdAt))
        .limit(5),
      this.bagLedger.balance(user.id),
      this.shopConfig.getStatus(),
    ]);

    return {
      customerName: user.name,
      bagBalance,
      shopOpen: shopStatus.canOrder,
      shopStatus: shopStatus.status,
      shopMessage: shopStatus.message,
      catalog: activeProducts.map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        priceSatang: p.priceSatang,
        isReturnable: p.isReturnable,
      })),
      orders: recentOrders.map((row) => summarizeOrderForVoice(row)),
    };
  }

  private async loadActiveSettings() {
    const row = await this.voiceConfig.ensureRow();
    if (!row.enabled || (!row.lineEnabled && !row.webEnabled)) {
      throw new DomainError(422, 'VOICE_DISABLED', 'ขณะนี้ผู้ช่วยเสียง AI ปิดใช้งานอยู่');
    }
    const { apiKey } = this.voiceConfig.resolveApiKey(row);
    if (!apiKey) {
      throw new DomainError(503, 'GEMINI_NOT_CONFIGURED', 'ยังไม่ได้ตั้งค่า Google Gemini API Key ในระบบหลังบ้าน');
    }
    return { row, apiKey };
  }

  async createLiveSession(user: User): Promise<VoiceSessionResponse> {
    const { row, apiKey } = await this.loadActiveSettings();
    const snapshot = await this.getCustomerSnapshot(user);
    const systemInstruction = buildVoiceSystemPrompt({
      botName: row.botName,
      systemPromptExtra: row.systemPromptExtra,
      snapshot,
    });
    const { token, expireTime } = await this.gemini.createEphemeralToken({
      apiKey,
      model: row.model,
      voiceName: row.voiceName,
      maxDurationSec: row.maxDurationSec,
      systemInstruction,
      functionDeclarations: buildVoiceToolDeclarations(),
    });

    return {
      token,
      expireTime,
      apiVersion: 'v1alpha',
      model: row.model,
      voiceName: row.voiceName,
      botName: row.botName,
      maxDurationSec: row.maxDurationSec,
      silenceTimeoutSec: row.silenceTimeoutSec,
      snapshot,
    };
  }

  async chat(user: User, input: { message: string; history: TextChatTurn[] }): Promise<VoiceChatResponse> {
    const inbox = this.chatInbox
      ? await this.chatInbox.recordIncomingCustomerMessage({ channel: 'WEB', externalId: user.lineUserId, customerName: user.name, userId: user.id, content: input.message })
      : null;
    const snapshot = await this.getCustomerSnapshot(user);
    if (inbox?.mode === 'HUMAN') {
      const reply = inbox.handoffReply ?? 'แอดมินกำลังดูแลห้องแชทนี้อยู่ครับ รอเจ้าหน้าที่ตอบกลับสักครู่นะครับ';
      return { reply, actions: [], snapshot };
    }
    const ruleReply = this.chatInbox ? await this.chatInbox.tryBuildRuleReply(input.message, user.id) : null;
    if (ruleReply) {
      if (inbox) await this.chatInbox?.recordBotReply(inbox.threadId, ruleReply);
      return { reply: ruleReply, actions: [], snapshot };
    }
    const { row, apiKey } = await this.loadActiveSettings();
    const systemInstruction = buildVoiceSystemPrompt({ botName: row.botName, systemPromptExtra: row.systemPromptExtra, snapshot });
    const result = await this.gemini.generateTextReply({
      apiKey, model: row.chatModel, systemInstruction, history: input.history, message: input.message,
      functionDeclarations: buildVoiceToolDeclarations(),
      resolveStatusTool: async () => {
        const latest = await this.getCustomerSnapshot(user);
        return { bagBalance: latest.bagBalance, shopOpen: latest.shopOpen, orders: latest.orders };
      },
    });
    const validIds = new Set(snapshot.catalog.map((p) => p.id));
    const actions = toSafeActions(result.functionCalls, validIds, snapshot.bagBalance);
    if (inbox) await this.chatInbox?.recordBotReply(inbox.threadId, result.reply);
    return { reply: result.reply, actions, snapshot };
  }
}
