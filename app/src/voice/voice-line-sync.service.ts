import { Inject, Injectable, Logger } from '@nestjs/common';
import { inArray } from 'drizzle-orm';
import { BagLedgerService } from '../bags/bag-ledger.service';
import { User } from '../common/auth';
import { DomainError } from '../common/errors';
import { buildSignedCustomerUrl } from '../common/password';
import { APP_CONFIG, AppConfig } from '../config';
import { Db, DB } from '../db/db';
import { LineCartItem, lineCartSessions, products } from '../db/schema';
import { buildCartFlex, buildOrderTicketFlex } from '../line/line-flex.templates';
import { ShopConfigService } from '../shop-config/shop-config.service';

export interface SyncLineCartInput {
  items: Array<{ productId: number; qty: number }>;
  expectBagReturn?: number;
  pushToLine?: boolean;
}

export interface SyncLineCartResult {
  syncedCount: number;
  totalSatang: number;
  expectBagReturn: number;
  pushedToLine: boolean;
  lineOaUrl: string;
}

@Injectable()
export class VoiceLineSyncService {
  private readonly log = new Logger('VoiceLineSync');

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly shopConfig: ShopConfigService,
    private readonly bagLedger: BagLedgerService,
  ) {}

  buildExternalVoiceUrl(user: User): { url: string; liffUrl: string | null; lineOaUrl: string } {
    const secret = this.cfg.DEV_AUTH_KEY ?? this.cfg.LINE_CHANNEL_SECRET;
    const signed = buildSignedCustomerUrl(this.cfg.PUBLIC_WEB_URL, user.lineUserId, secret);
    const url = `${signed}&tab=voice&openExternalBrowser=1`;
    const cleanLiff = (this.cfg.LINE_LIFF_ID ?? '').trim();
    const liffUrl = cleanLiff ? `https://liff.line.me/${encodeURIComponent(cleanLiff)}?tab=voice` : null;
    const oaId = (this.cfg.LINE_OA_BASIC_ID ?? '@157iywjs').trim();
    const lineOaUrl = `https://line.me/R/ti/p/${encodeURIComponent(oaId)}`;
    return { url, liffUrl, lineOaUrl };
  }

  async syncCartToLine(user: User, input: SyncLineCartInput): Promise<SyncLineCartResult> {
    await this.shopConfig.assertAcceptingOrders();
    const cleanMap = new Map<number, number>();
    for (const entry of input.items) {
      const qty = Math.max(0, Math.min(99, Math.trunc(entry.qty)));
      if (qty > 0) cleanMap.set(entry.productId, qty);
    }

    const ids = Array.from(cleanMap.keys());
    const dbProds = ids.length > 0 ? await this.db.select().from(products).where(inArray(products.id, ids)) : [];
    const cartItems: LineCartItem[] = dbProds
      .filter((p) => p.active && (cleanMap.get(p.id) ?? 0) > 0)
      .map((p) => ({
        productId: p.id,
        name: p.name,
        priceSatang: p.priceSatang,
        isReturnable: p.isReturnable,
        qty: cleanMap.get(p.id) ?? 1,
      }));

    if (cartItems.length === 0) {
      throw new DomainError(400, 'EMPTY_CART', 'กรุณาเลือกสินค้าอย่างน้อย 1 รายการก่อนส่งเข้าแชท LINE');
    }

    const bagBalance = await this.bagLedger.balance(user.id);
    const expectBagReturn = Math.max(0, Math.min(bagBalance, Math.trunc(input.expectBagReturn ?? 0)));

    await this.db
      .insert(lineCartSessions)
      .values({
        lineUserId: user.lineUserId,
        items: cartItems,
        state: 'SHOPPING',
        tempData: { expectBagReturn },
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: lineCartSessions.lineUserId,
        set: {
          items: cartItems,
          state: 'SHOPPING',
          tempData: { expectBagReturn },
          updatedAt: new Date(),
        },
      });

    let pushedToLine = false;
    if (input.pushToLine !== false && this.cfg.LINE_CHANNEL_ACCESS_TOKEN) {
      pushedToLine = await this.pushCartToLine(user.lineUserId, cartItems, expectBagReturn);
    }

    const totalSatang = cartItems.reduce((sum, i) => sum + i.priceSatang * i.qty, 0);
    const oaId = (this.cfg.LINE_OA_BASIC_ID ?? '@157iywjs').trim();
    return {
      syncedCount: cartItems.reduce((sum, i) => sum + i.qty, 0),
      totalSatang,
      expectBagReturn,
      pushedToLine,
      lineOaUrl: `https://line.me/R/ti/p/${encodeURIComponent(oaId)}`,
    };
  }

  private async pushCartToLine(lineUserId: string, items: LineCartItem[], expectBagReturn: number): Promise<boolean> {
    try {
      const note = expectBagReturn > 0
        ? `🎙️ สรุปตะกร้าจากการคุยเสียงเรียบร้อยครับ (แจ้งคืนถุง ${expectBagReturn} ใบ) กดปุ่ม "ดำเนินการสั่งซื้อ" ด้านล่างได้เลยครับ`
        : '🎙️ สรุปตะกร้าจากการคุยเสียงเรียบร้อยครับ กดปุ่ม "ดำเนินการสั่งซื้อ" ด้านล่างได้เลยครับ';
      const res = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.cfg.LINE_CHANNEL_ACCESS_TOKEN}`,
        },
        body: JSON.stringify({
          to: lineUserId,
          messages: [{ type: 'text', text: note }, buildCartFlex(items)],
        }),
      });
      if (!res.ok) {
        this.log.warn(`LINE push voice cart HTTP ${res.status}: ${await res.text()}`);
        return false;
      }
      return true;
    } catch (e) {
      this.log.warn(`LINE push voice cart failed: ${(e as Error).message}`);
      return false;
    }
  }

  async pushOrderTicketToLine(params: {
    user: User;
    order: { id: string; code: string; deliveryOtp: string; totalSatang: number; expectBagReturn: number; paymentMethod: 'PROMPTPAY' | 'CASH' | 'CREDIT' };
    addressDetail: string;
    items: LineCartItem[];
  }): Promise<boolean> {
    if (!this.cfg.LINE_CHANNEL_ACCESS_TOKEN) return false;
    try {
      const flex = buildOrderTicketFlex({
        orderId: params.order.id,
        orderCode: params.order.code,
        deliveryOtp: params.order.deliveryOtp,
        customerName: params.user.name,
        addressDetail: params.addressDetail,
        items: params.items,
        totalSatang: params.order.totalSatang,
        expectBagReturn: params.order.expectBagReturn,
        paymentMethod: params.order.paymentMethod,
        promptpayId: this.cfg.PROMPTPAY_ID,
        promptpayAccountName: this.cfg.PROMPTPAY_ACCOUNT_NAME,
        publicWebUrl: this.cfg.PUBLIC_WEB_URL,
        lineUserId: params.user.lineUserId,
        liffId: this.cfg.LINE_LIFF_ID,
      });
      const res = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.cfg.LINE_CHANNEL_ACCESS_TOKEN}` },
        body: JSON.stringify({ to: params.user.lineUserId, messages: [flex] }),
      });
      if (!res.ok) {
        this.log.warn(`LINE push voice order HTTP ${res.status}: ${await res.text()}`);
        return false;
      }
      return true;
    } catch (err) {
      this.log.warn(`LINE push voice order failed: ${(err as Error).message}`);
      return false;
    }
  }
}
