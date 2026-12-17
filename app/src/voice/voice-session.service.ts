import { Inject, Injectable, Optional } from '@nestjs/common';
import { asc, desc, eq } from 'drizzle-orm';
import { BagLedgerService } from '../bags/bag-ledger.service';
import { ChatInboxService } from '../chat/chat-inbox.service';
import { User } from '../common/auth';
import { DomainError } from '../common/errors';
import { Db, DB } from '../db/db';
import { addresses, orders, products, users, waterStations } from '../db/schema';
import { ShopConfigService } from '../shop-config/shop-config.service';
import { haversineKm } from '../stations/stations.service';
import { VoiceConfigService } from './voice-config.service';
import { TextChatTurn, VOICE_GEMINI_CLIENT, VoiceGeminiClient } from './voice-gemini.client';
import {
  buildVoiceSystemPrompt,
  buildVoiceToolDeclarations,
  summarizeOrderForVoice,
  VoiceCartAction,
  VoiceCustomerSnapshot,
} from './voice-prompt';
import { toSafeVoiceActions } from './voice-tools';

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
    const [activeProducts, recentOrders, bagBalance, shopStatus, userAddresses, activeStations, userRow] = await Promise.all([
      this.db.select().from(products).where(eq(products.active, true)).orderBy(asc(products.id)),
      this.db.select().from(orders).where(eq(orders.customerId, user.id)).orderBy(desc(orders.createdAt)).limit(5),
      this.bagLedger.balance(user.id),
      this.shopConfig.getStatus(),
      this.db.select().from(addresses).where(eq(addresses.userId, user.id)).orderBy(desc(addresses.createdAt)).limit(5),
      this.db.select().from(waterStations).where(eq(waterStations.active, true)).orderBy(asc(waterStations.id)),
      this.db.select({ creditLimitSatang: users.creditLimitSatang }).from(users).where(eq(users.id, user.id)).limit(1),
    ]);

    const latestAddr = userAddresses[0];
    let defaultStationId: number | null = activeStations[0]?.id ?? null;
    if (latestAddr && activeStations.length > 0) {
      let bestDist = Number.POSITIVE_INFINITY;
      for (const st of activeStations) {
        const d = haversineKm(latestAddr.lat, latestAddr.lng, st.lat, st.lng);
        if (d < bestDist) {
          bestDist = d;
          defaultStationId = st.id;
        }
      }
    }

    return {
      customerName: user.name,
      bagBalance,
      creditLimitSatang: userRow[0]?.creditLimitSatang ?? 100000,
      shopOpen: shopStatus.canOrder,
      shopStatus: shopStatus.status,
      shopMessage: shopStatus.message,
      catalog: activeProducts.map((p) => ({
        id: p.id, sku: p.sku, name: p.name, priceSatang: p.priceSatang, isReturnable: p.isReturnable,
      })),
      savedAddresses: userAddresses.map((a) => ({ id: a.id, label: a.label, detail: a.detail, lat: a.lat, lng: a.lng })),
      stations: activeStations.map((s) => ({
        id: s.id, code: s.code, name: s.name, addressDetail: s.addressDetail, region: s.region, lat: s.lat, lng: s.lng,
      })),
      defaultStationId,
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

  async createLiveSession(user: User, opts?: { resumeContext?: string }): Promise<VoiceSessionResponse> {
    const { row, apiKey } = await this.loadActiveSettings();
    const snapshot = await this.getCustomerSnapshot(user);
    const systemInstruction = buildVoiceSystemPrompt({
      botName: row.botName,
      systemPromptExtra: row.systemPromptExtra,
      resumeContext: opts?.resumeContext,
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
    const actions = toSafeVoiceActions(result.functionCalls, validIds, snapshot.bagBalance);
    if (inbox) await this.chatInbox?.recordBotReply(inbox.threadId, result.reply);
    return { reply: result.reply, actions, snapshot };
  }
}
