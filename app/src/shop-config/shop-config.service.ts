import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DomainError } from '../common/errors';
import { Db, DB, DbOrTx } from '../db/db';
import {
  DEFAULT_BUSY_MESSAGE,
  DEFAULT_CLOSE_TIME,
  DEFAULT_OPEN_TIME,
  shopSettings,
  ShopSettingsRow,
} from '../db/shop-settings.schema';
import { evaluateShopStatus, parseTimeToMinutes, ShopStatusSnapshot } from './shop-hours';

export interface UpdateShopConfigInput {
  autoScheduleEnabled?: boolean;
  openTime?: string;
  closeTime?: string;
  busyMode?: boolean;
  busyMessage?: string;
}

const SINGLETON_ID = 1;

@Injectable()
export class ShopConfigService {
  constructor(@Inject(DB) private readonly db: Db) {}

  private async ensureRow(executor: DbOrTx = this.db): Promise<ShopSettingsRow> {
    const [existing] = await executor
      .select()
      .from(shopSettings)
      .where(eq(shopSettings.id, SINGLETON_ID))
      .limit(1);
    if (existing) return existing;

    const [created] = await executor
      .insert(shopSettings)
      .values({
        id: SINGLETON_ID,
        autoScheduleEnabled: true,
        openTime: DEFAULT_OPEN_TIME,
        closeTime: DEFAULT_CLOSE_TIME,
        busyMode: false,
        busyMessage: DEFAULT_BUSY_MESSAGE,
      })
      .onConflictDoNothing()
      .returning();
    if (created) return created;

    const [reloaded] = await executor
      .select()
      .from(shopSettings)
      .where(eq(shopSettings.id, SINGLETON_ID))
      .limit(1);
    return reloaded;
  }

  async getStatus(now: Date = new Date(), executor: DbOrTx = this.db): Promise<ShopStatusSnapshot> {
    const row = await this.ensureRow(executor);
    return evaluateShopStatus(row, now);
  }

  async updateConfig(input: UpdateShopConfigInput, now: Date = new Date()): Promise<ShopStatusSnapshot> {
    const current = await this.ensureRow();
    const nextOpen = input.openTime ?? current.openTime;
    const nextClose = input.closeTime ?? current.closeTime;

    if (parseTimeToMinutes(nextOpen) === null || parseTimeToMinutes(nextClose) === null) {
      throw new DomainError(400, 'INVALID_SHOP_HOURS', 'รูปแบบเวลาเปิด-ปิดต้องเป็น HH:mm (เช่น 09:00)');
    }
    if (nextOpen === nextClose) {
      throw new DomainError(400, 'INVALID_SHOP_HOURS', 'เวลาเปิดร้านและเวลาปิดร้านต้องไม่ตรงกัน');
    }

    const nextBusyMessage =
      input.busyMessage !== undefined
        ? input.busyMessage.trim() || DEFAULT_BUSY_MESSAGE
        : current.busyMessage;

    const [updated] = await this.db
      .update(shopSettings)
      .set({
        autoScheduleEnabled: input.autoScheduleEnabled ?? current.autoScheduleEnabled,
        openTime: nextOpen,
        closeTime: nextClose,
        busyMode: input.busyMode ?? current.busyMode,
        busyMessage: nextBusyMessage,
        updatedAt: new Date(),
      })
      .where(eq(shopSettings.id, SINGLETON_ID))
      .returning();

    return evaluateShopStatus(updated, now);
  }

  /**
   * ตรวจว่าร้านกำลังเปิดรับออเดอร์อยู่หรือไม่
   * หากติด Busy Mode หรืออยู่นอกเวลาทำการ จะโยน DomainError(422, 'SHOP_BUSY' | 'SHOP_CLOSED')
   */
  async assertAcceptingOrders(executor: DbOrTx = this.db, now: Date = new Date()): Promise<void> {
    const snapshot = await this.getStatus(now, executor);
    if (!snapshot.canOrder && snapshot.code) {
      throw new DomainError(422, snapshot.code, snapshot.message);
    }
  }
}
