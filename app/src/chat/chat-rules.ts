export interface DrinkGoRuleProduct {
  id: number;
  name: string;
  priceSatang: number;
  isReturnable: boolean;
}

export interface DrinkGoRuleContext {
  botName: string;
  openTime: string;
  closeTime: string;
  shopOpen: boolean;
  shopStatus: 'OPEN' | 'CLOSED' | 'BUSY';
  shopMessage: string;
  promptpayId: string;
  promptpayAccountName: string;
  bagBalance: number;
  products: DrinkGoRuleProduct[];
}

const HANDOFF_REGEX = /แอดมิน|พนักงาน|เจ้าหน้าที่|คุยกับคน|เคลม|สินค้าเสียหาย|ร้องเรียน|ติดต่อคน/i;
const ORDER_INTENT_REGEX = /(สั่ง|เอา|ขอซื้อ|เพิ่ม|ลด|เปลี่ยน).*\d+|\d+\s*(ถัง|แพ็ก|แพ็ค|ขวด|ใบ)/i;

export function isHandoffRequest(text: string): boolean {
  return HANDOFF_REGEX.test(text);
}

export function buildHandoffReply(botName: string): string {
  return `รับทราบครับ ${botName} ส่งเรื่องให้แอดมินคนจริงดูแลต่อให้ทันที รอสักครู่นะครับ (ระหว่างนี้บอทจะพักการตอบอัตโนมัติจนกว่าแอดมินจะดูแลเรียบร้อย)`;
}

function formatBaht(satang: number): string {
  const b = satang / 100;
  return Number.isInteger(b) ? `${b}` : b.toFixed(2);
}

export function buildDrinkGoRuleReply(text: string, ctx: DrinkGoRuleContext): string | null {
  const clean = text.trim();
  if (!clean || ORDER_INTENT_REGEX.test(clean)) return null;
  const s = clean.toLowerCase();

  if (/เปิดกี่โมง|ปิดกี่โมง|เวลาเปิด|เวลาปิด|เวลาทำการ|ร้านเปิดไหม|เปิดอยู่ไหม/.test(s)) {
    const statusLine = ctx.shopOpen
      ? 'ขณะนี้ร้านเปิดรับออเดอร์ตามปกติครับ'
      : `ขณะนี้ร้านงดรับออเดอร์ชั่วคราว (${ctx.shopStatus}): ${ctx.shopMessage}`;
    return `เวลาเปิดให้บริการ Drink&Go: ${ctx.openTime} – ${ctx.closeTime} น. (เวลาไทย)\n${statusLine}`;
  }

  if (/จ่ายเงิน|ชำระเงิน|วิธีจ่าย|โอนเงิน|พร้อมเพย์|promptpay|คิวอาร์|qr|ปลายทาง|cod/.test(s)) {
    return [
      'Drink&Go รองรับการชำระเงิน 3 ช่องทางครับ:',
      '1) เงินสด (ชำระกับไรเดอร์ปลายทาง)',
      `2) โอนผ่าน PromptPay (${ctx.promptpayId} ชื่อบัญชี ${ctx.promptpayAccountName}) แล้วส่งรูปสลิปในแชทนี้ได้เลย`,
      '3) วงเงินเครดิตสมาชิก',
    ].join('\n');
  }

  if (/กติกาถุง|คืนถุงยังไง|ถุงหมุนเวียน|ค่ามัดจำถุง|ระบบถุง/.test(s)) {
    return `สินค้าที่มีถุงหมุนเวียนจะบันทึกยอดถุงอัตโนมัติ (ปัจจุบันคุณมียอดถุงค้าง ${ctx.bagBalance} ใบ) สามารถแจ้งคืนถุงเปล่ากับไรเดอร์ตอนมาส่งน้ำรอบถัดไปได้เลยครับ`;
  }

  if (/ราคาเท่าไหร่|ราคาสินค้า|มีน้ำอะไรบ้าง|น้ำกี่บาท|ขอดูราคา/.test(s)) {
    if (ctx.products.length === 0) return 'ขณะนี้ยังไม่มีรายการสินค้าเปิดจำหน่ายครับ';
    const lines = ctx.products.map(
      (p) => `• ${p.name} — ฿${formatBaht(p.priceSatang)}${p.isReturnable ? ' (มีถุงหมุนเวียน)' : ''}`,
    );
    return `รายการสินค้าน้ำดื่ม Drink&Go:\n${lines.join('\n')}\n\nพิมพ์หรือส่งเสียงสั่งได้เลย เช่น "สั่งน้ำถัง 2 ถัง" หรือพิมพ์ "เมนู" ครับ`;
  }

  return null;
}
