import { User } from '../src/common/auth';
import { loadConfig } from '../src/config';
import { LineAudioFetcher, LineVoiceAiService } from '../src/line/line-voice-ai.service';
import { VoiceGeminiClient } from '../src/voice/voice-gemini.client';

const mockUser = {
  id: 'u-1',
  lineUserId: 'U-line-voice-1',
  role: 'customer',
  name: 'คุณวิชัย',
} as User;

const baseCfg = loadConfig({
  LINE_CHANNEL_ACCESS_TOKEN: 'test-line-token',
  PUBLIC_WEB_URL: 'https://idrink.tamadee.online',
} as unknown as NodeJS.ProcessEnv);

describe('LineVoiceAiService (LINE OA Voicebot)', () => {
  const makeMocks = (enabled = true) => {
    const voiceConfig = {
      getActiveLineRuntime: jest.fn(async () =>
        enabled
          ? {
              apiKey: 'mock-key',
              row: { chatModel: 'gemini-2.5-flash', botName: 'น้องดริ้งก์', systemPromptExtra: '' },
            }
          : null,
      ),
    };
    const voiceSession = {
      getCustomerSnapshot: jest.fn(async () => ({
        customerName: 'คุณวิชัย',
        bagBalance: 2,
        shopOpen: true,
        shopStatus: 'OPEN' as const,
        shopMessage: 'เปิดรับออเดอร์ปกติ',
        catalog: [{ id: 1, sku: 'WATER-TANK-18L', name: 'น้ำดื่มแบบถัง', priceSatang: 6000, isReturnable: true }],
        orders: [],
      })),
    };
    const cart = {
      getSession: jest.fn(async () => ({ items: [], tempData: {} })),
      setItemQty: jest.fn(async (_uid: string, productId: number, qty: number) => ({
        items: [{ productId, name: 'น้ำดื่มแบบถัง', priceSatang: 6000, isReturnable: true, qty }],
      })),
      patchTempData: jest.fn(async () => undefined),
      clearCart: jest.fn(async () => []),
      showMenu: jest.fn(async () => [{ type: 'text' as const, text: 'เมนูน้ำดื่ม' }]),
    };
    const statusService = {
      buildStatusFlex: jest.fn(async () => ({ type: 'flex' as const, altText: 'สถานะออเดอร์', contents: {} })),
    };
    const gemini: VoiceGeminiClient = {
      createEphemeralToken: jest.fn(),
      testConnection: jest.fn(),
      generateTextReply: jest.fn(async () => ({
        reply: 'จัดน้ำดื่มแบบถัง 3 ถังลงตะกร้าให้แล้วครับ กดปุ่มดำเนินการสั่งซื้อด้านล่างได้เลยครับ',
        functionCalls: [{ name: 'set_cart_item', args: { productId: 1, qty: 3 } }],
      })),
    };
    const audioFetcher: LineAudioFetcher = {
      fetchAudio: jest.fn(async () => ({ dataBase64: Buffer.from('fake-m4a').toString('base64'), mimeType: 'audio/mp4' })),
    };

    const svc = new LineVoiceAiService(
      baseCfg,
      voiceConfig as never,
      voiceSession as never,
      cart as never,
      statusService as never,
      gemini,
      audioFetcher,
    );
    return { svc, voiceConfig, voiceSession, cart, statusService, gemini, audioFetcher };
  };

  it('เมื่อปิดใช้งาน LINE Voice AI: คลิปเสียงตอบข้อความแจ้งเตือน และข้อความธรรมดาคืน null เพื่อ fallback', async () => {
    const { svc } = makeMocks(false);
    const audioRes = await svc.handleAudioMessage(mockUser, 'msg-1');
    expect(audioRes[0].type).toBe('text');
    expect((audioRes[0] as { text: string }).text).toContain('ปิดใช้งาน');

    const textRes = await svc.handleNaturalText(mockUser, 'สวัสดี');
    expect(textRes).toBeNull();
  });

  it('รับข้อความเสียง (.m4a) จาก LINE → ส่งเข้า Gemini Native Audio → อัปเดตตะกร้า LINE + คืน Flex Card', async () => {
    const { svc, audioFetcher, gemini, cart } = makeMocks(true);
    const replies = await svc.handleAudioMessage(mockUser, 'audio-msg-123');

    expect(audioFetcher.fetchAudio).toHaveBeenCalledWith('audio-msg-123', 'test-line-token');
    expect(gemini.generateTextReply).toHaveBeenCalledWith(
      expect.objectContaining({
        audio: expect.objectContaining({ mimeType: 'audio/mp4' }),
      }),
    );
    expect(cart.setItemQty).toHaveBeenCalledWith('U-line-voice-1', 1, 3);
    expect(replies).toHaveLength(2);
    expect(replies[0].type).toBe('text');
    expect(replies[1].type).toBe('flex');
  });

  it('ถามสถานะออเดอร์ผ่านแชท LINE → แนบ Flex Card ติดตามสถานะกลับทันที', async () => {
    const { svc, gemini, statusService } = makeMocks(true);
    (gemini.generateTextReply as jest.Mock).mockResolvedValueOnce({
      reply: 'ออเดอร์ล่าสุด #DG-001 กำลังจัดส่งครับ',
      functionCalls: [{ name: 'get_order_status', args: {} }],
    });

    const replies = await svc.handleNaturalText(mockUser, 'น้ำดื่มฉันมาถึงไหนแล้ว');
    expect(replies).not.toBeNull();
    expect(statusService.buildStatusFlex).toHaveBeenCalledWith(mockUser);
    expect(replies).toHaveLength(2);
    expect(replies?.[1].type).toBe('flex');
  });
});
