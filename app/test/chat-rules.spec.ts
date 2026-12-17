import { buildDrinkGoRuleReply, buildHandoffReply, isHandoffRequest } from '../src/chat/chat-rules';

describe('chat-rules (SteakBoss-style Hybrid Rules for Drink&Go)', () => {
  const ctx = {
    botName: 'น้องดริ้งก์',
    openTime: '09:00',
    closeTime: '16:00',
    shopOpen: true,
    shopStatus: 'OPEN' as const,
    shopMessage: 'เปิดรับออเดอร์ปกติ',
    promptpayId: '0636395619',
    promptpayAccountName: 'อิศระ ชูทิพย์',
    bagBalance: 3,
    products: [
      { id: 1, name: 'น้ำดื่มแบบถัง', priceSatang: 6000, isReturnable: true },
      { id: 2, name: 'น้ำดื่มแบบแพ็ก', priceSatang: 5500, isReturnable: false },
    ],
  };

  it('ตรวจจับคำขอคุยกับแอดมิน (BOT -> HUMAN handoff) ได้ถูกต้อง', () => {
    expect(isHandoffRequest('ขอคุยกับแอดมินหน่อยครับ')).toBe(true);
    expect(isHandoffRequest('สินค้าเสียหาย ขอเคลม')).toBe(true);
    expect(isHandoffRequest('สั่งน้ำถัง 2 ถัง')).toBe(false);
    expect(buildHandoffReply('น้องดริ้งก์')).toContain('แอดมิน');
  });

  it('ตอบคำถามเวลาเปิด-ปิด วิธีชำระเงิน ถุงหมุนเวียน และราคาสินค้าได้ทันที', () => {
    expect(buildDrinkGoRuleReply('ร้านเปิดกี่โมงครับ', ctx)).toContain('09:00');
    expect(buildDrinkGoRuleReply('โอนเงินพร้อมเพย์ยังไง', ctx)).toContain('0636395619');
    expect(buildDrinkGoRuleReply('กติกาถุงหมุนเวียนคืนยังไง', ctx)).toContain('3 ใบ');
    expect(buildDrinkGoRuleReply('น้ำราคาเท่าไหร่ครับ', ctx)).toContain('น้ำดื่มแบบถัง');
  });

  it('คืน null สำหรับคำสั่งซื้อธรรมชาติ เพื่อให้ Gemini AI จัดการตะกร้าต่อ', () => {
    expect(buildDrinkGoRuleReply('สั่งน้ำดื่มแบบถัง 3 ถัง คืนถุง 2 ใบ', ctx)).toBeNull();
    expect(buildDrinkGoRuleReply('เอาน้ำแพ็ก 2 แพ็ก', ctx)).toBeNull();
  });
});
