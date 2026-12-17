import {
  buildVoiceSystemPrompt,
  buildVoiceToolDeclarations,
  summarizeOrderForVoice,
  VoiceCustomerSnapshot,
} from '../src/voice/voice-prompt';

describe('voice-prompt', () => {
  it('แสดง OTP เฉพาะออเดอร์ที่ยังไม่ส่งมอบ และซ่อน OTP เมื่อส่งมอบหรือปิดงานแล้ว', () => {
    const active = summarizeOrderForVoice({
      id: 'ord-1',
      code: 'DG-001',
      status: 'OUT_FOR_DELIVERY',
      totalSatang: 12000,
      paymentMethod: 'CASH',
      paymentStatus: 'UNPAID',
      expectBagReturn: 2,
      deliveryOtp: '4829',
      createdAt: new Date('2026-10-20T05:00:00Z'),
    });
    expect(active.deliveryOtp).toBe('4829');
    expect(active.statusLabelTh).toBe('กำลังจัดส่ง');

    for (const doneStatus of ['DELIVERED', 'BAG_COLLECTED', 'BAG_RETURNED', 'CLOSED', 'CLOSED_WITH_RETURN', 'CANCELLED']) {
      const done = summarizeOrderForVoice({
        id: 'ord-2',
        code: 'DG-002',
        status: doneStatus,
        totalSatang: 6000,
        paymentMethod: 'PROMPTPAY',
        paymentStatus: 'PAID',
        expectBagReturn: 0,
        deliveryOtp: '9999',
        createdAt: new Date('2026-10-19T05:00:00Z'),
      });
      expect(done.deliveryOtp).toBeNull();
    }
  });

  it('สร้าง System Prompt ที่มีสินค้า ที่อยู่เดิม ตู้กดน้ำ สถานะร้าน ยอดถุงค้าง และ resumeContext', () => {
    const snapshot: VoiceCustomerSnapshot = {
      customerName: 'คุณสมชาย',
      bagBalance: 3,
      shopOpen: false,
      shopStatus: 'BUSY',
      shopMessage: 'คิวแน่นชั่วคราว',
      catalog: [
        { id: 1, sku: 'WATER-TANK-18L', name: 'น้ำดื่มแบบถัง', priceSatang: 6000, isReturnable: true },
        { id: 2, sku: 'WATER-PACK-12', name: 'น้ำดื่มแบบแพ็ก', priceSatang: 5500, isReturnable: false },
      ],
      savedAddresses: [
        { id: 'addr-1', label: 'บ้าน', detail: '99/1 สุขุมวิท 101', lat: 13.7, lng: 100.6 },
      ],
      stations: [
        { id: 1, code: 'ST-01', name: 'ตู้ ilife รามอินทรา', addressDetail: 'รามอินทรา 57', region: 'BANGKOK', lat: 13.8, lng: 100.6 },
      ],
      defaultStationId: 1,
      orders: [],
    };
    const prompt = buildVoiceSystemPrompt({
      botName: 'น้องดริ้งก์',
      systemPromptExtra: 'ส่งฟรีในเขตกรุงเทพฯ',
      resumeContext: 'ลูกค้าสั่งน้ำดื่มแบบถัง 2 ถังไว้แล้ว รอถามวิธีชำระเงิน',
      snapshot,
    });
    expect(prompt).toContain('น้องดริ้งก์');
    expect(prompt).toContain('น้ำดื่มแบบถัง');
    expect(prompt).toContain('60 บาท');
    expect(prompt).toContain('3 ใบ');
    expect(prompt).toContain('99/1 สุขุมวิท 101');
    expect(prompt).toContain('ตู้ ilife รามอินทรา');
    expect(prompt).toContain('คิวแน่นชั่วคราว');
    expect(prompt).toContain('ส่งฟรีในเขตกรุงเทพฯ');
    expect(prompt).toContain('ลูกค้าสั่งน้ำดื่มแบบถัง 2 ถังไว้แล้ว');
    expect(prompt).toContain('submit_confirmed_order');
  });

  it('ประกาศ Function Calling Tools ครบทั้งตะกร้า จัดส่ง ยืนยันสั่งซื้อ เมนู และเช็คสถานะ', () => {
    const tools = buildVoiceToolDeclarations();
    const names = tools.map((t) => t.name);
    expect(names).toEqual([
      'set_cart_item',
      'set_return_bags',
      'clear_cart',
      'set_delivery_details',
      'submit_confirmed_order',
      'get_order_status',
      'show_menu',
      'open_track_page',
    ]);
  });
});
