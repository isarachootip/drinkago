import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { BagLedgerService } from '../bags/bag-ledger.service';
import { ChatInboxService } from '../chat/chat-inbox.service';
import { User } from '../common/auth';
import { DomainError } from '../common/errors';
import { APP_CONFIG, AppConfig } from '../config';
import { Db, DB } from '../db/db';
import { addresses, orderItems, products, waterStations } from '../db/schema';
import { OrdersService } from '../orders/orders.service';
import { StationsService } from '../stations/stations.service';
import { VoiceLineSyncService } from './voice-line-sync.service';

export interface CreateVoiceOrderInput {
  items: Array<{ productId: number; qty: number }>;
  addressId?: string;
  newAddressDetail?: string;
  addressLabel?: string;
  lat?: number;
  lng?: number;
  stationId?: number;
  expectBagReturn?: number;
  paymentMethod: 'PROMPTPAY' | 'CASH' | 'CREDIT';
  note?: string;
  channel?: 'LINE' | 'WEB';
  transcriptSummary?: string;
  pushToLine?: boolean;
}

export interface CreateVoiceOrderResult {
  order: {
    id: string;
    code: string;
    status: string;
    totalSatang: number;
    paymentMethod: 'PROMPTPAY' | 'CASH' | 'CREDIT';
    paymentStatus: string;
    expectBagReturn: number;
    deliveryOtp: string;
    addressDetail: string;
    stationName: string | null;
  };
  pushedToLine: boolean;
  lineOaUrl: string;
}

const DEFAULT_BKK_LAT = 13.7563;
const DEFAULT_BKK_LNG = 100.5018;

@Injectable()
export class VoiceOrderService {
  private readonly log = new Logger('VoiceOrder');

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly orders: OrdersService,
    private readonly bags: BagLedgerService,
    private readonly stations: StationsService,
    private readonly lineSync: VoiceLineSyncService,
    @Optional() private readonly chatInbox?: ChatInboxService,
  ) {}

  async createOrderFromVoice(user: User, input: CreateVoiceOrderInput): Promise<CreateVoiceOrderResult> {
    if (input.items.length === 0) {
      throw new DomainError(400, 'EMPTY_ORDER', 'กรุณาเลือกสินค้าอย่างน้อย 1 รายการ');
    }

    const resolved = await this.resolveAddressAndStation(user, input);
    const bagBalance = await this.bags.balance(user.id);
    const expectBagReturn = Math.max(0, Math.min(bagBalance, Math.trunc(input.expectBagReturn ?? 0)));

    const order = await this.orders.create(user, {
      addressId: resolved.addressId,
      stationId: resolved.stationId ?? undefined,
      items: input.items,
      expectBagReturn,
      paymentMethod: input.paymentMethod,
      autoConfirm: true,
    });

    const itemRows = await this.db
      .select({
        productId: orderItems.productId,
        name: products.name,
        priceSatang: orderItems.priceSatang,
        isReturnable: orderItems.isReturnable,
        qty: orderItems.qty,
      })
      .from(orderItems)
      .innerJoin(products, eq(products.id, orderItems.productId))
      .where(eq(orderItems.orderId, order.id));

    const pushedToLine =
      input.pushToLine !== false
        ? await this.lineSync.pushOrderTicketToLine({ user, order, addressDetail: resolved.addressDetail, items: itemRows })
        : false;

    await this.recordOrderInInbox(user, order.code, order.totalSatang, order.paymentMethod, input.channel ?? 'WEB', input.transcriptSummary);

    const oaId = (this.cfg.LINE_OA_BASIC_ID ?? '@157iywjs').trim();
    return {
      order: {
        id: order.id,
        code: order.code,
        status: order.status,
        totalSatang: order.totalSatang,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        expectBagReturn: order.expectBagReturn,
        deliveryOtp: order.deliveryOtp,
        addressDetail: resolved.addressDetail,
        stationName: resolved.stationName,
      },
      pushedToLine,
      lineOaUrl: `https://line.me/R/ti/p/${encodeURIComponent(oaId)}`,
    };
  }

  async recordTranscriptSummary(user: User, input: { channel: 'LINE' | 'WEB'; summary: string }) {
    const clean = input.summary.trim();
    if (!clean || !this.chatInbox) return { ok: true, recorded: false };
    const thread = await this.chatInbox.ensureThread({
      channel: input.channel,
      externalId: user.lineUserId,
      customerName: user.name,
      userId: user.id,
    });
    await this.chatInbox.recordBotReply(thread.id, `🎙️ [สรุปสายคุยเสียงสด]\n${clean.slice(0, 1200)}`);
    return { ok: true, recorded: true, threadId: thread.id };
  }

  private async resolveAddressAndStation(user: User, input: CreateVoiceOrderInput) {
    let stationRow = input.stationId
      ? (await this.db.select().from(waterStations).where(and(eq(waterStations.id, input.stationId), eq(waterStations.active, true))).limit(1))[0]
      : undefined;

    if (input.addressId) {
      const [addr] = await this.db
        .select()
        .from(addresses)
        .where(and(eq(addresses.id, input.addressId), eq(addresses.userId, user.id)))
        .limit(1);
      if (!addr) throw new DomainError(404, 'ADDRESS_NOT_FOUND', 'ไม่พบที่อยู่จัดส่งที่เลือก');
      if (!stationRow) stationRow = await this.findNearestStationRow(addr.lat, addr.lng);
      return { addressId: addr.id, addressDetail: addr.detail, stationId: stationRow?.id ?? null, stationName: stationRow?.name ?? null };
    }

    const detail = input.newAddressDetail?.trim();
    if (!detail) throw new DomainError(400, 'ADDRESS_REQUIRED', 'กรุณาระบุที่อยู่จัดส่งก่อนยืนยันออเดอร์');

    const lat = Number.isFinite(input.lat) ? Number(input.lat) : (stationRow?.lat ?? DEFAULT_BKK_LAT);
    const lng = Number.isFinite(input.lng) ? Number(input.lng) : (stationRow?.lng ?? DEFAULT_BKK_LNG);
    const [createdAddr] = await this.db
      .insert(addresses)
      .values({ userId: user.id, label: input.addressLabel?.trim() || 'ที่อยู่จากสายคุยเสียง', detail, lat, lng, note: input.note?.trim() || null })
      .returning();

    if (!stationRow) stationRow = await this.findNearestStationRow(lat, lng);
    return { addressId: createdAddr.id, addressDetail: createdAddr.detail, stationId: stationRow?.id ?? null, stationName: stationRow?.name ?? null };
  }

  private async findNearestStationRow(lat: number, lng: number) {
    const nearestId = await this.stations.findNearestStation(lat, lng);
    if (!nearestId) return undefined;
    const [row] = await this.db.select().from(waterStations).where(eq(waterStations.id, nearestId)).limit(1);
    return row;
  }

  private async recordOrderInInbox(
    user: User,
    code: string,
    totalSatang: number,
    paymentMethod: string,
    channel: 'LINE' | 'WEB',
    transcriptSummary?: string,
  ) {
    if (!this.chatInbox) return;
    try {
      const thread = await this.chatInbox.ensureThread({ channel, externalId: user.lineUserId, customerName: user.name, userId: user.id });
      const baht = (totalSatang / 100).toLocaleString('th-TH', { maximumFractionDigits: 2 });
      const lines = [`🎙️ ยืนยันเปิดออเดอร์ #${code} จากห้อง Voicebot สำเร็จ (ยอด ฿${baht} · ${paymentMethod})`];
      if (transcriptSummary?.trim()) lines.push(`สรุปสนทนา:\n${transcriptSummary.trim().slice(0, 900)}`);
      await this.chatInbox.recordBotReply(thread.id, lines.join('\n'));
    } catch (err) {
      this.log.warn(`Inbox log for voice order failed: ${(err as Error).message}`);
    }
  }
}
