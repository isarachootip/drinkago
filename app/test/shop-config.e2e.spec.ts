import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createHmac } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { loadConfig } from '../src/config';
import { runMigrations } from '../src/db/migrate';
import { seed } from '../src/db/seed';
import { formatMinutesAsHHMM, getBangkokMinutes } from '../src/shop-config/shop-hours';

const URL = process.env.TEST_DATABASE_URL ?? 'postgres://drinkgo:drinkgo@localhost:5433/drinkgo_test';
const LINE_SECRET = 'shop-config-test-secret';

let app: INestApplication;
let server: Parameters<typeof request>[0];
let pool: Pool;
let seq = 1;

const as = (u: string) => ({
  get: (p: string) => request(server).get(p).set('x-dev-user', u),
  post: (p: string, b: object = {}) => request(server).post(p).set('x-dev-user', u).send(b),
  patch: (p: string, b: object = {}) => request(server).patch(p).set('x-dev-user', u).send(b),
});

function sendLine(lineUserId: string, ev: Record<string, unknown>) {
  const payload = JSON.stringify({
    events: [{ webhookEventId: `ev-shop-${Date.now()}-${seq++}`, replyToken: 'rt', source: { userId: lineUserId }, ...ev }],
  });
  const sig = createHmac('sha256', LINE_SECRET).update(Buffer.from(payload)).digest('base64');
  return request(server).post('/line/webhook').set('Content-Type', 'application/json').set('x-line-signature', sig).send(payload);
}

beforeAll(async () => {
  await runMigrations(URL);
  pool = new Pool({ connectionString: URL });
  await pool.query(
    'TRUNCATE shop_settings, line_cart_sessions, station_bag_ledger, idempotency_keys, notification_outbox, line_webhook_events, payments, bag_ledger, order_events, order_items, orders, addresses, water_stations, products, users RESTART IDENTITY CASCADE',
  );
  await seed(URL);
  const cfg = loadConfig({
    DATABASE_URL: URL,
    AUTH_MODE: 'dev',
    LINE_CHANNEL_SECRET: LINE_SECRET,
    NOTIFY_DISPATCH_INTERVAL_MS: '0',
  } as unknown as NodeJS.ProcessEnv);
  const mod = await Test.createTestingModule({ imports: [AppModule.forRoot(cfg)] }).compile();
  app = mod.createNestApplication({ rawBody: true, logger: false });
  await app.init();
  server = app.getHttpServer();
});

afterAll(async () => {
  await app?.close();
  await pool?.end();
});

describe('ตั้งค่าเวลาเปิด-ปิดร้านและ Busy Mode (Shop Config)', () => {
  let addressId = '';
  const customer = as('cust-shop-cfg');
  const admin = as('dev-admin');

  it('1. ค่าเริ่มต้นเปิดใช้งานเวลาเปิด-ปิดอัตโนมัติ 09:00 – 16:00 และไม่ติด Busy Mode', async () => {
    const res = await request(server).get('/shop-config').expect(200);
    expect(res.body).toMatchObject({
      autoScheduleEnabled: true,
      openTime: '09:00',
      closeTime: '16:00',
      busyMode: false,
    });
  });

  it('2. เฉพาะ admin เท่านั้นที่แก้การตั้งค่าได้ (warehouse / rider / customer ต้องได้ 403)', async () => {
    await customer.post('/me/register', { name: 'สมหญิง', phone: '0812345678', pdpaConsent: true }).expect(201);
    const addr = await customer.post('/me/addresses', { label: 'บ้าน', detail: 'สุขุมวิท 50', lat: 13.75, lng: 100.5 }).expect(201);
    addressId = addr.body.id as string;

    await as('dev-warehouse').patch('/admin/shop-config', { busyMode: true }).expect(403);
    await as('dev-rider').patch('/admin/shop-config', { busyMode: true }).expect(403);
    await customer.patch('/admin/shop-config', { busyMode: true }).expect(403);

    // เวลาเปิดและปิดตรงกันต้องถูกปฏิเสธ 400
    await admin.patch('/admin/shop-config', { openTime: '09:00', closeTime: '09:00' }).expect(400);
  });

  it('3. นอกเวลาเปิด-ปิดร้าน (CLOSED): สั่งซื้อผ่าน API, สั่งซ้ำ และ LINE OA ต้องไม่ได้ทั้งหมด', async () => {
    const nowMin = getBangkokMinutes();
    const closedOpen = formatMinutesAsHHMM(nowMin + 60);
    const closedClose = formatMinutesAsHHMM(nowMin + 120);

    const cfgRes = await admin
      .patch('/admin/shop-config', { autoScheduleEnabled: true, openTime: closedOpen, closeTime: closedClose, busyMode: false })
      .expect(200);
    expect(cfgRes.body).toMatchObject({ canOrder: false, status: 'CLOSED', code: 'SHOP_CLOSED' });

    const ordRes = await customer
      .post('/orders', { addressId, items: [{ productId: 1, qty: 1 }], paymentMethod: 'CASH' })
      .expect(422);
    expect(ordRes.body.code).toBe('SHOP_CLOSED');

    const reorderRes = await customer.post('/orders/reorder', {}).expect(422);
    expect(reorderRes.body.code).toBe('SHOP_CLOSED');

    const lineMenu = await sendLine('cust-shop-cfg', { type: 'postback', postback: { data: 'action=menu' } }).expect(200);
    expect(JSON.stringify(lineMenu.body.replies)).toContain('ปิดทำการ');
    expect(JSON.stringify(lineMenu.body.replies)).not.toContain('action=quick_add');

    const lineAdd = await sendLine('cust-shop-cfg', { type: 'postback', postback: { data: 'action=quick_add&productId=1' } }).expect(200);
    expect(JSON.stringify(lineAdd.body.replies)).toContain('ปิดทำการ');
  });

  it('4. เปิด Busy Mode แม้จะอยู่ในเวลาทำการ: สั่งซื้อผ่าน API, สั่งซ้ำ และ LINE OA ต้องไม่ได้และแสดงข้อความแอดมิน', async () => {
    const nowMin = getBangkokMinutes();
    const openWindowStart = formatMinutesAsHHMM(nowMin - 60);
    const openWindowEnd = formatMinutesAsHHMM(nowMin + 60);

    const busyRes = await admin
      .patch('/admin/shop-config', {
        autoScheduleEnabled: true,
        openTime: openWindowStart,
        closeTime: openWindowEnd,
        busyMode: true,
        busyMessage: 'คิวออเดอร์เต็มชั่วคราว กลับมาเปิดอีก 20 นาทีครับ',
      })
      .expect(200);
    expect(busyRes.body).toMatchObject({
      canOrder: false,
      status: 'BUSY',
      code: 'SHOP_BUSY',
      message: 'คิวออเดอร์เต็มชั่วคราว กลับมาเปิดอีก 20 นาทีครับ',
    });

    const ordRes = await customer
      .post('/orders', { addressId, items: [{ productId: 1, qty: 1 }], paymentMethod: 'CASH' })
      .expect(422);
    expect(ordRes.body.code).toBe('SHOP_BUSY');
    expect(ordRes.body.message).toBe('คิวออเดอร์เต็มชั่วคราว กลับมาเปิดอีก 20 นาทีครับ');

    const lineRes = await sendLine('cust-shop-cfg', { type: 'postback', postback: { data: 'action=reorder' } }).expect(200);
    expect(JSON.stringify(lineRes.body.replies)).toContain('คิวออเดอร์เต็มชั่วคราว กลับมาเปิดอีก 20 นาทีครับ');
  });

  it('5. เมื่อปิด Busy Mode และอยู่ในเวลาทำการ กลับมาสั่งซื้อและสั่งซ้ำได้ตามปกติ', async () => {
    const openRes = await admin.patch('/admin/shop-config', { busyMode: false }).expect(200);
    expect(openRes.body).toMatchObject({ canOrder: true, status: 'OPEN', code: null });

    const created = await customer
      .post('/orders', { addressId, items: [{ productId: 1, qty: 2 }], paymentMethod: 'CASH' })
      .expect(201);
    expect(created.body.code).toMatch(/^DG-/);

    const reordered = await customer.post('/orders/reorder', {}).expect(201);
    expect(reordered.body.code).toMatch(/^DG-/);
  });
});
