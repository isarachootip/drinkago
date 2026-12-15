import { boolean, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const DEFAULT_OPEN_TIME = '09:00';
export const DEFAULT_CLOSE_TIME = '16:00';
export const DEFAULT_BUSY_MESSAGE =
  'ขออภัย ขณะนี้ร้านมีออเดอร์จำนวนมาก งดรับออเดอร์ชั่วคราว ขออภัยในความไม่สะดวกครับ';

/** ตั้งค่าร้านค้า (singleton id = 1): เวลาเปิด-ปิดอัตโนมัติ (เวลาไทย) และ Busy Mode */
export const shopSettings = pgTable('shop_settings', {
  id: integer('id').primaryKey().default(1),
  autoScheduleEnabled: boolean('auto_schedule_enabled').notNull().default(true),
  openTime: text('open_time').notNull().default(DEFAULT_OPEN_TIME),
  closeTime: text('close_time').notNull().default(DEFAULT_CLOSE_TIME),
  busyMode: boolean('busy_mode').notNull().default(false),
  busyMessage: text('busy_message').notNull().default(DEFAULT_BUSY_MESSAGE),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type ShopSettingsRow = typeof shopSettings.$inferSelect;
