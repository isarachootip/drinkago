import { User } from '../src/common/auth';
import { loadConfig } from '../src/config';
import { VoiceOrderService } from '../src/voice/voice-order.service';

const CUSTOMER: User = {
  id: 'u-cust-1',
  lineUserId: 'U_ILIFE_001',
  username: null,
  passwordHash: null,
  role: 'customer',
  name: 'คุณวิชัย',
  phone: '0812345678',
  customerType: 'individual',
  creditLimitSatang: 100000,
  vehicle: null,
  zone: null,
  active: true,
  pdpaConsentAt: null,
  createdAt: new Date('2026-10-01T00:00:00Z'),
};

function makeFakeDb(opts: {
  savedAddr?: { id: string; detail: string; lat: number; lng: number } | null;
  station?: { id: number; name: string; lat: number; lng: number } | null;
}) {
  let selectCall = 0;
  const db = {
    select: jest.fn(() => {
      selectCall += 1;
      const callIdx = selectCall;
      const chain: {
        from: jest.Mock;
        innerJoin: jest.Mock;
        where: jest.Mock;
        limit: jest.Mock;
      } = {
        from: jest.fn(() => chain),
        innerJoin: jest.fn(() => chain),
        where: jest.fn(() => {
          // orderItems query has innerJoin without limit
          if (callIdx === 3 || (opts.savedAddr === undefined && callIdx === 2)) {
            return Promise.resolve([
              { productId: 1, name: 'น้ำอัลคาไลน์ถัง', priceSatang: 6000, isReturnable: true, qty: 2 },
            ]);
          }
          return chain;
        }),
        limit: jest.fn(async () => {
          if (callIdx === 1 && opts.savedAddr !== undefined) return opts.savedAddr ? [opts.savedAddr] : [];
          return opts.station ? [opts.station] : [];
        }),
      };
      return chain;
    }),
    insert: jest.fn(() => ({
      values: jest.fn((vals: Record<string, unknown>) => ({
        returning: jest.fn(async () => [{ id: 'addr-new-1', detail: vals.detail, lat: vals.lat, lng: vals.lng }]),
      })),
    })),
  };
  return db;
}

describe('VoiceOrderService (unit)', () => {
  const cfg = loadConfig({ DATABASE_URL: 'postgres://x:x@localhost:5433/x', AUTH_MODE: 'dev' } as unknown as NodeJS.ProcessEnv);

  it('สร้างออเดอร์ด้วยที่อยู่เดิม + clamp ถุงคืน + ส่ง LINE Ticket + บันทึก Admin Inbox', async () => {
    const db = makeFakeDb({
      savedAddr: { id: 'addr-1', detail: '99/1 สุขุมวิท 101', lat: 13.68, lng: 100.61 },
      station: { id: 10, name: 'ตู้ ilife สุขุมวิท', lat: 13.681, lng: 100.611 },
    });
    const orders = {
      create: jest.fn(async () => ({
        id: 'ord-1',
        code: 'DG-9001',
        status: 'CONFIRMED',
        totalSatang: 12000,
        paymentMethod: 'PROMPTPAY' as const,
        paymentStatus: 'UNPAID',
        expectBagReturn: 2,
        deliveryOtp: '4829',
      })),
    };
    const bags = { balance: jest.fn(async () => 2) };
    const stations = { findNearestStation: jest.fn(async () => 10) };
    const lineSync = { pushOrderTicketToLine: jest.fn(async () => true) };
    const chatInbox = {
      ensureThread: jest.fn(async () => ({ id: 'th-1' })),
      recordBotReply: jest.fn(async () => {}),
    };

    const svc = new VoiceOrderService(
      db as never,
      cfg,
      orders as never,
      bags as never,
      stations as never,
      lineSync as never,
      chatInbox as never,
    );

    const res = await svc.createOrderFromVoice(CUSTOMER, {
      items: [{ productId: 1, qty: 2 }],
      addressId: 'addr-1',
      expectBagReturn: 5,
      paymentMethod: 'PROMPTPAY',
      transcriptSummary: 'ลูกค้า: เอาน้ำ 2 ถัง',
    });

    expect(orders.create).toHaveBeenCalledWith(CUSTOMER, {
      addressId: 'addr-1',
      stationId: 10,
      items: [{ productId: 1, qty: 2 }],
      expectBagReturn: 2,
      paymentMethod: 'PROMPTPAY',
      autoConfirm: true,
    });
    expect(lineSync.pushOrderTicketToLine).toHaveBeenCalledTimes(1);
    expect(chatInbox.recordBotReply).toHaveBeenCalledWith('th-1', expect.stringContaining('#DG-9001'));
    expect(res.order).toMatchObject({
      code: 'DG-9001',
      status: 'CONFIRMED',
      deliveryOtp: '4829',
      stationName: 'ตู้ ilife สุขุมวิท',
    });
    expect(res.pushedToLine).toBe(true);
  });

  it('ปฏิเสธ 400 เมื่อไม่มีสินค้า หรือไม่มีที่อยู่ และบันทึกสรุปบทสนทนาเข้า Inbox ได้', async () => {
    const db = makeFakeDb({ savedAddr: null, station: null });
    const chatInbox = {
      ensureThread: jest.fn(async () => ({ id: 'th-2' })),
      recordBotReply: jest.fn(async () => {}),
    };
    const svc = new VoiceOrderService(
      db as never,
      cfg,
      { create: jest.fn() } as never,
      { balance: jest.fn(async () => 0) } as never,
      { findNearestStation: jest.fn(async () => null) } as never,
      { pushOrderTicketToLine: jest.fn(async () => false) } as never,
      chatInbox as never,
    );

    await expect(svc.createOrderFromVoice(CUSTOMER, { items: [], paymentMethod: 'CASH' })).rejects.toMatchObject({
      code: 'EMPTY_ORDER',
    });
    await expect(
      svc.createOrderFromVoice(CUSTOMER, { items: [{ productId: 1, qty: 1 }], paymentMethod: 'CASH' }),
    ).rejects.toMatchObject({ code: 'ADDRESS_REQUIRED' });

    const logged = await svc.recordTranscriptSummary(CUSTOMER, { channel: 'WEB', summary: 'ลูกค้าถามราคา' });
    expect(logged).toEqual({ ok: true, recorded: true, threadId: 'th-2' });
    expect(chatInbox.recordBotReply).toHaveBeenCalledWith('th-2', expect.stringContaining('สรุปสายคุยเสียงสด'));
  });
});
