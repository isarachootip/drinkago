import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { loadConfig } from '../src/config';
import { runMigrations } from '../src/db/migrate';
import { seed } from '../src/db/seed';
import { LINE_AUDIO_FETCHER } from '../src/line/line-voice-ai.service';
import { VOICE_GEMINI_CLIENT, VoiceGeminiClient } from '../src/voice/voice-gemini.client';
import { createHmac } from 'node:crypto';

const URL = process.env.TEST_DATABASE_URL ?? 'postgres://drinkgo:drinkgo@localhost:5433/drinkgo_test';

let app: INestApplication;
let server: Parameters<typeof request>[0];
let pool: Pool;

const mockGemini: VoiceGeminiClient = {
  createEphemeralToken: jest.fn(async () => ({
    token: 'auth_tokens/mock-ephemeral-token-001',
    expireTime: new Date(Date.now() + 600_000).toISOString(),
  })),
  generateTextReply: jest.fn(async ({ resolveStatusTool }) => {
    await resolveStatusTool();
    return {
      reply: 'เพิ่มน้ำดื่มแบบถัง 2 ถังลงตะกร้าให้แล้วครับ กดปุ่มยืนยันคำสั่งซื้อได้เลยครับ',
      functionCalls: [{ name: 'set_cart_item', args: { productId: 1, qty: 2 } }],
    };
  }),
  testConnection: jest.fn(async ({ model }) => ({ ok: true as const, model, latencyMs: 42 })),
};

const as = (u: string) => ({
  get: (p: string) => request(server).get(p).set('x-dev-user', u),
  post: (p: string, b: object = {}) => request(server).post(p).set('x-dev-user', u).send(b),
  patch: (p: string, b: object = {}) => request(server).patch(p).set('x-dev-user', u).send(b),
});

beforeAll(async () => {
  await runMigrations(URL);
  pool = new Pool({ connectionString: URL });
  await pool.query(
    'TRUNCATE voice_settings, shop_settings, line_cart_sessions, station_bag_ledger, idempotency_keys, notification_outbox, line_webhook_events, payments, bag_ledger, order_events, order_items, orders, addresses, water_stations, products, users RESTART IDENTITY CASCADE',
  );
  await seed(URL);
  const cfg = loadConfig({
    DATABASE_URL: URL,
    AUTH_MODE: 'dev',
    LINE_CHANNEL_SECRET: 'voice-e2e-line-secret',
    LINE_CHANNEL_ACCESS_TOKEN: 'voice-e2e-line-token',
    NOTIFY_DISPATCH_INTERVAL_MS: '0',
    VOICE_ENCRYPTION_KEY: 'e2e-voice-encryption-secret-key',
  } as unknown as NodeJS.ProcessEnv);
  const mod = await Test.createTestingModule({ imports: [AppModule.forRoot(cfg)] })
    .overrideProvider(VOICE_GEMINI_CLIENT)
    .useValue(mockGemini)
    .overrideProvider(LINE_AUDIO_FETCHER)
    .useValue({ fetchAudio: jest.fn(async () => ({ dataBase64: Buffer.from('m4a').toString('base64'), mimeType: 'audio/mp4' })) })
    .compile();
  app = mod.createNestApplication({ rawBody: true, logger: false });
  await app.init();
  server = app.getHttpServer();
});

afterAll(async () => {
  await app?.close();
  await pool?.end();
});

describe('Google Gemini Voicebot & Admin Setup (E2E)', () => {
  const admin = as('dev-admin');
  const customer = as('dev-customer');

  it('1. ค่าเริ่มต้นปิดใช้งาน และเฉพาะ admin เท่านั้นที่เข้า /admin/voice-config ได้', async () => {
    const pub = await request(server).get('/voice/public-config').expect(200);
    expect(pub.body).toMatchObject({ enabled: false, ready: false, botName: 'น้องดริ้งก์' });

    await customer.get('/admin/voice-config').expect(403);
    await as('dev-rider').patch('/admin/voice-config', { enabled: true }).expect(403);
    await as('dev-warehouse').post('/admin/voice-config/test', {}).expect(403);

    const closedSession = await customer.post('/voice/session', {}).expect(422);
    expect(closedSession.body.code).toBe('VOICE_DISABLED');
  });

  it('2. Admin ตั้งค่า Gemini API Key (LINE OA เปิดเป็นหลัก, Webapp ปิดเป็นค่าเริ่มต้น) และทดสอบการเชื่อมต่อได้', async () => {
    const rawKey = 'AIzaSyMockSecretKeyForDrinkGo9999';
    const updated = await admin
      .patch('/admin/voice-config', {
        enabled: true,
        geminiApiKey: rawKey,
        botName: 'น้องดริ้งก์ AI',
        voiceName: 'Kore',
        maxDurationSec: 240,
      })
      .expect(200);

    expect(updated.body).toMatchObject({
      enabled: true,
      lineEnabled: true,
      webEnabled: false,
      hasApiKey: true,
      apiKeySource: 'database',
      apiKeyMasked: 'AIza••••9999',
      botName: 'น้องดริ้งก์ AI',
      voiceName: 'Kore',
      maxDurationSec: 240,
    });
    expect(JSON.stringify(updated.body)).not.toContain(rawKey);

    const testRes = await admin.post('/admin/voice-config/test', {}).expect(201);
    expect(testRes.body).toMatchObject({ ok: true, latencyMs: 42 });

    const pub = await request(server).get('/voice/public-config').expect(200);
    expect(pub.body).toMatchObject({ enabled: false, lineEnabled: true, webEnabled: false, ready: true, botName: 'น้องดริ้งก์ AI' });

    // ลูกค้าส่งคลิปเสียงเข้า LINE OA → บอทจัดตะกร้า + ส่ง Flex Card ตะกร้ากลับ
    const payload = JSON.stringify({
      events: [{ webhookEventId: `ev-audio-${Date.now()}`, type: 'message', source: { userId: 'dev-customer' }, message: { id: 'a1', type: 'audio' } }],
    });
    const sig = createHmac('sha256', 'voice-e2e-line-secret').update(Buffer.from(payload)).digest('base64');
    const lineAudio = await request(server)
      .post('/line/webhook')
      .set('Content-Type', 'application/json')
      .set('x-line-signature', sig)
      .send(payload)
      .expect(200);
    expect(JSON.stringify(lineAudio.body.replies)).toContain('ตะกร้า');
  });

  it('3. เมื่อ Admin เปิดสวิตช์ Webapp เสริม ลูกค้าเปิดเซสชันเสียงและคุยแชทบนเว็บได้', async () => {
    await admin.patch('/admin/voice-config', { webEnabled: true }).expect(200);
    const session = await customer.post('/voice/session', {}).expect(201);
    expect(session.body).toMatchObject({
      token: 'auth_tokens/mock-ephemeral-token-001',
      apiVersion: 'v1alpha',
      voiceName: 'Kore',
      botName: 'น้องดริ้งก์ AI',
    });
    expect(session.body.snapshot.catalog.length).toBeGreaterThan(0);

    const chat = await customer.post('/voice/chat', { message: 'สั่งน้ำถัง 2 ถัง', history: [] }).expect(201);
    expect(chat.body.actions).toEqual([{ type: 'set_cart_item', productId: 1, qty: 2 }]);
    expect(chat.body.reply).toContain('ตะกร้า');

    const status = await customer.get('/voice/my-status').expect(200);
    expect(status.body).toMatchObject({ customerName: 'ลูกค้าทดสอบ', bagBalance: 0 });
  });

  it('4. Admin ล้าง API Key แล้วระบบแจ้ง ready=false และปฏิเสธสร้างเซสชัน 503', async () => {
    const cleared = await admin.patch('/admin/voice-config', { clearApiKey: true }).expect(200);
    expect(cleared.body).toMatchObject({ hasApiKey: false, apiKeySource: 'none', apiKeyMasked: null });

    const pub = await request(server).get('/voice/public-config').expect(200);
    expect(pub.body).toMatchObject({ enabled: false, ready: false });

    const err = await customer.post('/voice/session', {}).expect(503);
    expect(err.body.code).toBe('GEMINI_NOT_CONFIGURED');
  });
});
