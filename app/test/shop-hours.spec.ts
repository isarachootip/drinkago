import {
  DEFAULT_BUSY_MESSAGE,
  DEFAULT_CLOSE_TIME,
  DEFAULT_OPEN_TIME,
} from '../src/db/shop-settings.schema';
import {
  evaluateShopStatus,
  getBangkokMinutes,
  parseTimeToMinutes,
  ShopScheduleConfig,
} from '../src/shop-config/shop-hours';

const baseConfig: ShopScheduleConfig = {
  autoScheduleEnabled: true,
  openTime: DEFAULT_OPEN_TIME,
  closeTime: DEFAULT_CLOSE_TIME,
  busyMode: false,
  busyMessage: DEFAULT_BUSY_MESSAGE,
};

/** สร้าง Date จากเวลาไทย (UTC+7) */
function bkkDate(hhmm: string): Date {
  return new Date(`2026-12-15T${hhmm}:00+07:00`);
}

describe('shop-hours domain logic', () => {
  it('แปลงเวลา HH:mm เป็นนาทีตั้งแต่เที่ยงคืนได้ถูกต้อง', () => {
    expect(parseTimeToMinutes('00:00')).toBe(0);
    expect(parseTimeToMinutes('09:00')).toBe(540);
    expect(parseTimeToMinutes('16:00')).toBe(960);
    expect(parseTimeToMinutes('23:59')).toBe(1439);
    expect(parseTimeToMinutes('24:00')).toBeNull();
    expect(parseTimeToMinutes('9:00')).toBeNull();
    expect(parseTimeToMinutes('invalid')).toBeNull();
  });

  it('อ่านเวลาปัจจุบันตามโซนเวลาไทย (Asia/Bangkok)', () => {
    expect(getBangkokMinutes(new Date('2026-12-15T02:00:00.000Z'))).toBe(540); // 09:00 BKK
    expect(getBangkokMinutes(new Date('2026-12-15T09:00:00.000Z'))).toBe(960); // 16:00 BKK
    expect(getBangkokMinutes(new Date('2026-12-15T17:30:00.000Z'))).toBe(30);  // 00:30 BKK
  });

  it('เปิดรับออเดอร์ในช่วงเวลาทำการ 09:00–16:00 (รวม 09:00, ปิดตั้งแต่ 16:00)', () => {
    expect(evaluateShopStatus(baseConfig, bkkDate('08:59'))).toMatchObject({
      canOrder: false,
      status: 'CLOSED',
      code: 'SHOP_CLOSED',
    });
    expect(evaluateShopStatus(baseConfig, bkkDate('09:00'))).toMatchObject({
      canOrder: true,
      status: 'OPEN',
      code: null,
    });
    expect(evaluateShopStatus(baseConfig, bkkDate('12:30'))).toMatchObject({
      canOrder: true,
      status: 'OPEN',
      code: null,
    });
    expect(evaluateShopStatus(baseConfig, bkkDate('15:59'))).toMatchObject({
      canOrder: true,
      status: 'OPEN',
      code: null,
    });
    const closedAtEnd = evaluateShopStatus(baseConfig, bkkDate('16:00'));
    expect(closedAtEnd).toMatchObject({
      canOrder: false,
      status: 'CLOSED',
      code: 'SHOP_CLOSED',
    });
    expect(closedAtEnd.message).toContain('09:00');
    expect(closedAtEnd.message).toContain('16:00');
  });

  it('Busy Mode ต้องบล็อกการสั่งทันทีแม้จะอยู่ในเวลาทำการ และแสดงข้อความที่แอดมินตั้งไว้', () => {
    const res = evaluateShopStatus(
      { ...baseConfig, busyMode: true, busyMessage: 'พักเติมน้ำ 30 นาทีครับ' },
      bkkDate('11:00'),
    );
    expect(res).toMatchObject({
      canOrder: false,
      status: 'BUSY',
      code: 'SHOP_BUSY',
      message: 'พักเติมน้ำ 30 นาทีครับ',
    });
  });

  it('Busy Mode ต้องบล็อกแม้ปิดสวิตช์เวลาเปิด-ปิดอัตโนมัติ และใช้ข้อความเริ่มต้นหากข้อความว่าง', () => {
    const res = evaluateShopStatus(
      { ...baseConfig, autoScheduleEnabled: false, busyMode: true, busyMessage: '   ' },
      bkkDate('11:00'),
    );
    expect(res).toMatchObject({
      canOrder: false,
      status: 'BUSY',
      code: 'SHOP_BUSY',
      message: DEFAULT_BUSY_MESSAGE,
    });
  });

  it('เมื่อปิดสวิตช์เวลาเปิด-ปิดอัตโนมัติ และไม่ติด Busy Mode สามารถสั่งได้ตลอดเวลา', () => {
    const res = evaluateShopStatus(
      { ...baseConfig, autoScheduleEnabled: false, busyMode: false },
      bkkDate('23:45'),
    );
    expect(res).toMatchObject({
      canOrder: true,
      status: 'OPEN',
      code: null,
    });
  });

  it('รองรับเวลาเปิด-ปิดข้ามเที่ยงคืน (เช่น 18:00–02:00)', () => {
    const overnight: ShopScheduleConfig = {
      ...baseConfig,
      openTime: '18:00',
      closeTime: '02:00',
    };
    expect(evaluateShopStatus(overnight, bkkDate('17:59')).canOrder).toBe(false);
    expect(evaluateShopStatus(overnight, bkkDate('18:00')).canOrder).toBe(true);
    expect(evaluateShopStatus(overnight, bkkDate('23:59')).canOrder).toBe(true);
    expect(evaluateShopStatus(overnight, bkkDate('01:59')).canOrder).toBe(true);
    expect(evaluateShopStatus(overnight, bkkDate('02:00')).canOrder).toBe(false);
  });
});
