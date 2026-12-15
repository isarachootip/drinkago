import {
  DEFAULT_BUSY_MESSAGE,
  DEFAULT_CLOSE_TIME,
  DEFAULT_OPEN_TIME,
} from '../db/shop-settings.schema';

export type ShopAvailabilityStatus = 'OPEN' | 'BUSY' | 'CLOSED';
export type ShopBlockCode = 'SHOP_BUSY' | 'SHOP_CLOSED';

export interface ShopScheduleConfig {
  autoScheduleEnabled: boolean;
  openTime: string;
  closeTime: string;
  busyMode: boolean;
  busyMessage: string;
}

export interface ShopStatusSnapshot extends ShopScheduleConfig {
  canOrder: boolean;
  status: ShopAvailabilityStatus;
  code: ShopBlockCode | null;
  message: string;
  currentTimeBangkok: string;
}

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** แปลงสตริงเวลา HH:mm (24 ชม.) เป็นจำนวนนาทีตั้งแต่ 00:00 */
export function parseTimeToMinutes(hhmm: string): number | null {
  const match = TIME_PATTERN.exec(hhmm.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** อ่านเวลาปัจจุบันในโซนเวลาไทย (Asia/Bangkok, UTC+7) เป็นนาทีตั้งแต่ 00:00 */
export function getBangkokMinutes(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return hour * 60 + minute;
}

export function formatMinutesAsHHMM(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h = String(Math.floor(normalized / 60)).padStart(2, '0');
  const m = String(normalized % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function buildClosedMessage(openTime: string, closeTime: string): string {
  return `ขณะนี้ร้านปิดทำการ เปิดให้บริการเวลา ${openTime} – ${closeTime} น. ครับ`;
}

export function formatShopBlockedLineReply(snapshot: ShopStatusSnapshot): string {
  if (snapshot.status === 'BUSY') {
    return `🔴 ร้านงดรับออเดอร์ชั่วคราว (Busy Mode)\n${snapshot.message}`;
  }
  return `🕒 ${snapshot.message}`;
}

/**
 * ประเมินสถานะการรับออเดอร์ของร้าน (Pure Function)
 * ลำดับความสำคัญ: Busy Mode > เวลาเปิด-ปิดอัตโนมัติ > เปิดรับออเดอร์
 */
export function evaluateShopStatus(
  config: ShopScheduleConfig,
  now: Date = new Date(),
): ShopStatusSnapshot {
  const openTime = parseTimeToMinutes(config.openTime) !== null ? config.openTime.trim() : DEFAULT_OPEN_TIME;
  const closeTime = parseTimeToMinutes(config.closeTime) !== null ? config.closeTime.trim() : DEFAULT_CLOSE_TIME;
  const busyMessage = config.busyMessage.trim() || DEFAULT_BUSY_MESSAGE;
  const nowMinutes = getBangkokMinutes(now);
  const currentTimeBangkok = formatMinutesAsHHMM(nowMinutes);

  if (config.busyMode) {
    return {
      autoScheduleEnabled: config.autoScheduleEnabled,
      openTime,
      closeTime,
      busyMode: true,
      busyMessage,
      canOrder: false,
      status: 'BUSY',
      code: 'SHOP_BUSY',
      message: busyMessage,
      currentTimeBangkok,
    };
  }

  if (config.autoScheduleEnabled) {
    const openMin = parseTimeToMinutes(openTime) ?? 540;
    const closeMin = parseTimeToMinutes(closeTime) ?? 960;
    const isWithinHours =
      openMin === closeMin
        ? false
        : openMin < closeMin
          ? nowMinutes >= openMin && nowMinutes < closeMin
          : nowMinutes >= openMin || nowMinutes < closeMin;

    if (!isWithinHours) {
      return {
        autoScheduleEnabled: true,
        openTime,
        closeTime,
        busyMode: false,
        busyMessage,
        canOrder: false,
        status: 'CLOSED',
        code: 'SHOP_CLOSED',
        message: buildClosedMessage(openTime, closeTime),
        currentTimeBangkok,
      };
    }
  }

  return {
    autoScheduleEnabled: config.autoScheduleEnabled,
    openTime,
    closeTime,
    busyMode: false,
    busyMessage,
    canOrder: true,
    status: 'OPEN',
    code: null,
    message: `ร้านเปิดให้บริการ (${openTime} – ${closeTime} น.)`,
    currentTimeBangkok,
  };
}
