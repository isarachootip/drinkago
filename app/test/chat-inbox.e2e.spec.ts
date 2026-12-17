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

const URL = process.env.TEST_DATABASE_URL ?? 'postgres://drinkgo:drinkgo@localhost:5433/drinkgo_test';
const LINE_SECRET = 'inbox-e2e-line-secret';

let app: INestApplication;
let server: Parameters<typeof request>[0];
let pool: Pool;
let seq = 1;

const as = (u: string) => ({
  get: (p: string) => request(server).get(p).set('x-dev-user', u),
  post: (p: string, b: object = {}) => request(server).post(p).set('x-dev-user', u).send(b),
  patch: (p: string, b: object = {}) => request(server).patch(p).set('x-dev-user', u).send(b),
});

function sendLineText(lineUserId: string, text: string) {
  const payload = JSON.stringify({
    events: [{ webhookEventId: `ev-inbox-${Date.now()}-${seq++}`, type: 'message', source: { userId: lineUserId }, message: { id: `m-${seq}`, type: 'text', text } }],
  });
  const sig = createHmac('sha256', LINE_SECRET).update(Buffer.from(payload)).digest('base64');
  return request(server).post('/line/webhook').set('Content-Type', 'application/json').set('x-line-signature', sig).send(payload);
}

beforeAll(async () => {
  await runMigrations(URL);
  pool = new Pool({ connectionString: URL });
  await pool.query(
    'TRUNCATE chat_messages, chat_threads, voice_settings, shop_settings, line_cart_sessions, station_bag_ledger, idempotency_keys, notification_outbox, line_webhook_events, payments, bag_ledger, order_events, order_items, orders, addresses, water_stations, products, users RESTART IDENTITY CASCADE',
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

describe('Unified Chat Inbox & BOT/HUMAN Handoff (E2E)', () => {
  const admin = as('dev-admin');

  it('1. จำกัดสิทธิ์ /admin/inbox เฉพาะ admin และ warehouse (customer/rider ต้องได้ 403)', async () => {
    await as('dev-customer').get('/admin/inbox').expect(403);
    await as('dev-rider').get('/admin/inbox').expect(403);
    await as('dev-warehouse').get('/admin/inbox').expect(200);
    await admin.get('/admin/inbox').expect(200);
  });

  it('2. ลูกค้าถามเวลาเปิดร้าน → บอทตอบทันที + บันทึกเข้า Inbox, ขอคุยแอดมิน → สลับเป็น HUMAN และหยุดตอบอัตโนมัติ', async () => {
    const q = await sendLineText('dev-customer', 'ร้านเปิดกี่โมงครับ').expect(200);
    expect(JSON.stringify(q.body.replies)).toContain('09:00');

    const handoff = await sendLineText('dev-customer', 'ขอคุยกับแอดมินหน่อยครับ').expect(200);
    expect(JSON.stringify(handoff.body.replies)).toContain('แอดมิน');

    // เมื่ออยู่ในโหมด HUMAN บอทต้องเงียบไม่ตอบแทรก
    const silent = await sendLineText('dev-customer', 'มีปัญหาเรื่องถุงคืนครับ').expect(200);
    expect(silent.body.replies[0]).toEqual([]);

    const threads = await admin.get('/admin/inbox').expect(200);
    expect(threads.body).toHaveLength(1);
    const threadId = threads.body[0].id as string;
    expect(threads.body[0]).toMatchObject({ channel: 'LINE', externalId: 'dev-customer', mode: 'HUMAN' });

    const detail = await admin.get(`/admin/inbox/${threadId}`).expect(200);
    expect(detail.body.messages.length).toBeGreaterThanOrEqual(4);
    expect(detail.body.customer.bagBalance).toBe(0);

    await admin.post(`/admin/inbox/${threadId}/reply`, { content: 'สวัสดีครับ แอดมินช่วยตรวจสอบให้ทันทีครับ' }).expect(201);
    const modeBack = await admin.patch(`/admin/inbox/${threadId}/mode`, { mode: 'BOT' }).expect(200);
    expect(modeBack.body).toMatchObject({ id: threadId, mode: 'BOT' });
  });
});
