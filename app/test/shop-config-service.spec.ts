import { DomainError } from '../src/common/errors';
import { DEFAULT_BUSY_MESSAGE } from '../src/db/shop-settings.schema';
import { LineCartService } from '../src/line/line-cart.service';
import { LineCheckoutService } from '../src/line/line-checkout.service';
import { ShopConfigController } from '../src/shop-config/shop-config.controller';
import { ShopConfigService } from '../src/shop-config/shop-config.service';
import { evaluateShopStatus } from '../src/shop-config/shop-hours';

function createFakeDb(initialRow?: Record<string, unknown>) {
  let row = initialRow ?? {
    id: 1,
    autoScheduleEnabled: true,
    openTime: '09:00',
    closeTime: '16:00',
    busyMode: false,
    busyMessage: DEFAULT_BUSY_MESSAGE,
    updatedAt: new Date(),
  };

  const db = {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => (row ? [row] : []),
        }),
      }),
    }),
    insert: () => ({
      values: (v: Record<string, unknown>) => ({
        onConflictDoNothing: () => ({
          returning: async () => {
            row = { ...row, ...v };
            return [row];
          },
        }),
      }),
    }),
    update: () => ({
      set: (patch: Record<string, unknown>) => ({
        where: () => ({
          returning: async () => {
            row = { ...row, ...patch };
            return [row];
          },
        }),
      }),
    }),
  };
  return { db: db as unknown as ConstructorParameters<typeof ShopConfigService>[0], getRow: () => row };
}

describe('ShopConfigService, Controller & LINE Guard', () => {
  it('assertAcceptingOrders โยน DomainError 422 SHOP_CLOSED เมื่ออยู่นอกเวลาทำการ 09:00–16:00', async () => {
    const { db } = createFakeDb();
    const svc = new ShopConfigService(db);

    const openTime = new Date('2026-12-15T10:30:00+07:00');
    await expect(svc.assertAcceptingOrders(db, openTime)).resolves.toBeUndefined();

    const closedTime = new Date('2026-12-15T16:00:00+07:00');
    await expect(svc.assertAcceptingOrders(db, closedTime)).rejects.toMatchObject({
      status: 422,
      code: 'SHOP_CLOSED',
    });
  });

  it('assertAcceptingOrders โยน DomainError 422 SHOP_BUSY เมื่อเปิด Busy Mode พร้อมข้อความแอดมิน', async () => {
    const { db } = createFakeDb();
    const svc = new ShopConfigService(db);
    await svc.updateConfig({ busyMode: true, busyMessage: 'งดรับชั่วคราว 15 นาที' });

    const openTime = new Date('2026-12-15T10:30:00+07:00');
    try {
      await svc.assertAcceptingOrders(db, openTime);
      throw new Error('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(DomainError);
      expect((err as DomainError).status).toBe(422);
      expect((err as DomainError).code).toBe('SHOP_BUSY');
      expect((err as DomainError).message).toBe('งดรับชั่วคราว 15 นาที');
    }
  });

  it('updateConfig ปฏิเสธเมื่อเวลาเปิดและเวลาปิดตรงกัน หรือรูปแบบเวลาผิด', async () => {
    const { db } = createFakeDb();
    const svc = new ShopConfigService(db);
    const ctrl = new ShopConfigController(svc);

    await expect(svc.updateConfig({ openTime: '10:00', closeTime: '10:00' })).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_SHOP_HOURS',
    });
    expect(() => ctrl.updateAdminConfig({ openTime: '25:00' })).toThrow();
    expect(() => ctrl.updateAdminConfig({})).toThrow();
  });

  it('LINE Cart & Checkout บล็อกทันทีเมื่อร้านปิดหรืออยู่ใน Busy Mode', async () => {
    const busySnapshot = evaluateShopStatus(
      { autoScheduleEnabled: true, openTime: '09:00', closeTime: '16:00', busyMode: true, busyMessage: 'พักเบรคครับ' },
      new Date('2026-12-15T11:00:00+07:00'),
    );
    const closedSnapshot = evaluateShopStatus(
      { autoScheduleEnabled: true, openTime: '09:00', closeTime: '16:00', busyMode: false, busyMessage: DEFAULT_BUSY_MESSAGE },
      new Date('2026-12-15T17:30:00+07:00'),
    );

    let current = busySnapshot;
    const mockShop = { getStatus: async () => current } as unknown as ShopConfigService;
    const fakeDb = {} as ConstructorParameters<typeof LineCartService>[0];

    const cart = new LineCartService(fakeDb, mockShop);
    const menuBusy = await cart.showMenu('https://example.com');
    expect(JSON.stringify(menuBusy)).toContain('พักเบรคครับ');
    const addBusy = await cart.addItem('U_test', 1);
    expect(JSON.stringify(addBusy)).toContain('พักเบรคครับ');

    current = closedSnapshot;
    const checkout = new LineCheckoutService(
      fakeDb,
      {} as never,
      cart,
      {} as never,
      {} as never,
      {} as never,
      mockShop,
    );
    const startClosed = await checkout.startCheckout({ id: 'u1', lineUserId: 'U_test' } as never);
    expect(JSON.stringify(startClosed)).toContain('09:00 – 16:00');
  });
});
