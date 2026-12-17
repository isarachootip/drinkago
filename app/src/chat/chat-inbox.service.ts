import { Inject, Injectable, Logger } from '@nestjs/common';
import { asc, desc, eq, inArray } from 'drizzle-orm';
import { BagLedgerService } from '../bags/bag-ledger.service';
import { DomainError } from '../common/errors';
import { APP_CONFIG, AppConfig } from '../config';
import { Db, DB } from '../db/db';
import { chatMessages, chatThreads, orders, products, users } from '../db/schema';
import { ShopConfigService } from '../shop-config/shop-config.service';
import { VoiceConfigService } from '../voice/voice-config.service';
import { buildDrinkGoRuleReply, buildHandoffReply, isHandoffRequest } from './chat-rules';

export interface IncomingCustomerRecordResult {
  threadId: string;
  mode: 'BOT' | 'HUMAN';
  handoffReply: string | null;
}

@Injectable()
export class ChatInboxService {
  private readonly log = new Logger('ChatInbox');

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly bagLedger: BagLedgerService,
    private readonly shopConfig: ShopConfigService,
    private readonly voiceConfig: VoiceConfigService,
  ) {}

  async ensureThread(params: { channel: 'LINE' | 'WEB'; externalId: string; customerName?: string; userId?: string | null }) {
    const now = new Date();
    const [thread] = await this.db
      .insert(chatThreads)
      .values({ channel: params.channel, externalId: params.externalId, customerName: params.customerName?.trim() || (params.channel === 'LINE' ? 'ลูกค้า LINE OA' : 'ลูกค้าหน้าร้าน'), userId: params.userId ?? null, mode: 'BOT', lastMessageAt: now })
      .onConflictDoUpdate({
        target: [chatThreads.channel, chatThreads.externalId],
        set: { lastMessageAt: now, ...(params.customerName?.trim() ? { customerName: params.customerName.trim() } : {}), ...(params.userId ? { userId: params.userId } : {}) },
      })
      .returning();
    return thread;
  }

  async recordIncomingCustomerMessage(params: {
    channel: 'LINE' | 'WEB';
    externalId: string;
    customerName?: string;
    userId?: string | null;
    content: string;
    checkHandoff?: boolean;
  }): Promise<IncomingCustomerRecordResult> {
    const thread = await this.ensureThread(params);
    const clean = params.content.trim();
    if (clean) {
      await this.db.insert(chatMessages).values({ threadId: thread.id, sender: 'CUSTOMER', content: clean });
    }
    if (thread.mode === 'HUMAN') {
      return { threadId: thread.id, mode: 'HUMAN', handoffReply: null };
    }
    if (params.checkHandoff !== false && isHandoffRequest(clean)) {
      await this.db
        .update(chatThreads)
        .set({ mode: 'HUMAN', lastMessageAt: new Date() })
        .where(eq(chatThreads.id, thread.id));
      const voice = await this.voiceConfig.ensureRow();
      const handoffReply = buildHandoffReply(voice.botName);
      await this.recordBotReply(thread.id, handoffReply);
      return { threadId: thread.id, mode: 'HUMAN', handoffReply };
    }
    return { threadId: thread.id, mode: 'BOT', handoffReply: null };
  }

  async recordBotReply(threadId: string, content: string) {
    const clean = content.trim();
    if (!clean) return;
    await this.db.insert(chatMessages).values({ threadId, sender: 'BOT', content: clean });
    await this.db.update(chatThreads).set({ lastMessageAt: new Date() }).where(eq(chatThreads.id, threadId));
  }

  async tryBuildRuleReply(text: string, userId?: string): Promise<string | null> {
    const [shop, prods, voice, bagBalance] = await Promise.all([
      this.shopConfig.getStatus(),
      this.db.select().from(products).where(eq(products.active, true)).orderBy(asc(products.id)),
      this.voiceConfig.ensureRow(),
      userId ? this.bagLedger.balance(userId) : Promise.resolve(0),
    ]);
    return buildDrinkGoRuleReply(text, {
      botName: voice.botName,
      openTime: shop.openTime,
      closeTime: shop.closeTime,
      shopOpen: shop.canOrder,
      shopStatus: shop.status,
      shopMessage: shop.message,
      promptpayId: this.cfg.PROMPTPAY_ID,
      promptpayAccountName: this.cfg.PROMPTPAY_ACCOUNT_NAME,
      bagBalance,
      products: prods.map((p) => ({ id: p.id, name: p.name, priceSatang: p.priceSatang, isReturnable: p.isReturnable })),
    });
  }

  async listThreads() {
    const threads = await this.db.select().from(chatThreads).orderBy(desc(chatThreads.lastMessageAt)).limit(100);
    if (threads.length === 0) return [];
    const threadIds = threads.map((t) => t.id);
    const userIds = Array.from(new Set(threads.map((t) => t.userId).filter((v): v is string => Boolean(v))));
    const [recentMsgs, linkedUsers] = await Promise.all([
      this.db.select().from(chatMessages).where(inArray(chatMessages.threadId, threadIds)).orderBy(desc(chatMessages.createdAt)),
      userIds.length > 0 ? this.db.select({ id: users.id, phone: users.phone }).from(users).where(inArray(users.id, userIds)) : Promise.resolve([]),
    ]);
    const lastByThread = new Map<string, string>();
    for (const m of recentMsgs) {
      if (!lastByThread.has(m.threadId)) lastByThread.set(m.threadId, m.content);
    }
    const phoneByUser = new Map(linkedUsers.map((u) => [u.id, u.phone]));
    return threads.map((t) => ({
      id: t.id,
      channel: t.channel,
      externalId: t.externalId,
      customerName: t.customerName,
      mode: t.mode,
      lastMessageAt: t.lastMessageAt.toISOString(),
      lastMessage: lastByThread.get(t.id) ?? '',
      userPhone: t.userId ? (phoneByUser.get(t.userId) ?? null) : null,
    }));
  }

  async getThreadDetail(threadId: string) {
    const [thread] = await this.db.select().from(chatThreads).where(eq(chatThreads.id, threadId)).limit(1);
    if (!thread) throw new DomainError(404, 'THREAD_NOT_FOUND', 'ไม่พบห้องแชทนี้');

    const msgs = await this.db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.threadId, thread.id))
      .orderBy(asc(chatMessages.createdAt))
      .limit(120);

    let customer: { id: string; name: string; phone: string | null; bagBalance: number; orders: Array<{ id: string; code: string; status: string; totalSatang: number; createdAt: string }> } | null = null;
    if (thread.userId) {
      const [[u], recentOrders, bagBalance] = await Promise.all([
        this.db.select().from(users).where(eq(users.id, thread.userId)).limit(1),
        this.db.select().from(orders).where(eq(orders.customerId, thread.userId)).orderBy(desc(orders.createdAt)).limit(10),
        this.bagLedger.balance(thread.userId),
      ]);
      if (u) {
        customer = {
          id: u.id, name: u.name, phone: u.phone, bagBalance,
          orders: recentOrders.map((o) => ({ id: o.id, code: o.code, status: o.status, totalSatang: o.totalSatang, createdAt: o.createdAt.toISOString() })),
        };
      }
    }

    return {
      id: thread.id, channel: thread.channel, externalId: thread.externalId, customerName: thread.customerName,
      mode: thread.mode, lastMessageAt: thread.lastMessageAt.toISOString(),
      messages: msgs.map((m) => ({ id: m.id, sender: m.sender, content: m.content, createdAt: m.createdAt.toISOString() })),
      customer,
    };
  }

  async sendAdminReply(threadId: string, content: string, adminId: string) {
    const [thread] = await this.db.select().from(chatThreads).where(eq(chatThreads.id, threadId)).limit(1);
    if (!thread) throw new DomainError(404, 'THREAD_NOT_FOUND', 'ไม่พบห้องแชทนี้');

    const clean = content.trim();
    const [msg] = await this.db.insert(chatMessages).values({ threadId: thread.id, sender: 'ADMIN', content: clean }).returning();
    await this.db
      .update(chatThreads)
      .set({ mode: 'HUMAN', assignedAdminId: adminId, lastMessageAt: new Date() })
      .where(eq(chatThreads.id, thread.id));

    let pushedToLine = false;
    if (thread.channel === 'LINE' && this.cfg.LINE_CHANNEL_ACCESS_TOKEN) {
      try {
        const res = await fetch('https://api.line.me/v2/bot/message/push', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.cfg.LINE_CHANNEL_ACCESS_TOKEN}` },
          body: JSON.stringify({ to: thread.externalId, messages: [{ type: 'text', text: clean }] }),
        });
        pushedToLine = res.ok;
        if (!res.ok) this.log.warn(`LINE inbox push HTTP ${res.status}: ${await res.text()}`);
      } catch (e) { this.log.warn(`LINE inbox push failed: ${(e as Error).message}`); }
    }
    return { id: msg.id, sender: msg.sender, content: msg.content, createdAt: msg.createdAt.toISOString(), pushedToLine };
  }

  async setThreadMode(threadId: string, mode: 'BOT' | 'HUMAN') {
    const [updated] = await this.db.update(chatThreads).set({ mode }).where(eq(chatThreads.id, threadId)).returning();
    if (!updated) throw new DomainError(404, 'THREAD_NOT_FOUND', 'ไม่พบห้องแชทนี้');
    return { id: updated.id, mode: updated.mode };
  }
}
