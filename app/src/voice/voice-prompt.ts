export { buildVoiceToolDeclarations, type VoiceCartAction, type VoicePaymentMethod } from './voice-tools';

export interface VoiceCatalogItem {
  id: number;
  sku: string;
  name: string;
  priceSatang: number;
  isReturnable: boolean;
}

export interface VoiceSavedAddress {
  id: string;
  label: string;
  detail: string;
  lat: number;
  lng: number;
}

export interface VoiceStationItem {
  id: number;
  code: string;
  name: string;
  addressDetail: string;
  region: string;
  lat: number;
  lng: number;
}

export interface VoiceOrderSummary {
  id: string;
  code: string;
  status: string;
  statusLabelTh: string;
  totalBaht: number;
  paymentMethod: string;
  paymentStatus: string;
  expectBagReturn: number;
  deliveryOtp: string | null;
  createdAt: string;
}

export interface VoiceCustomerSnapshot {
  customerName: string;
  bagBalance: number;
  creditLimitSatang?: number;
  shopOpen: boolean;
  shopStatus: 'OPEN' | 'CLOSED' | 'BUSY';
  shopMessage: string;
  catalog: VoiceCatalogItem[];
  savedAddresses?: VoiceSavedAddress[];
  stations?: VoiceStationItem[];
  defaultStationId?: number | null;
  orders: VoiceOrderSummary[];
}

const STATUS_LABELS_TH: Record<string, string> = {
  PENDING: 'รอยืนยันออเดอร์',
  CONFIRMED: 'ยืนยันแล้ว รอไรเดอร์รับงาน',
  PACKED: 'จัดเตรียมน้ำดื่มเสร็จแล้ว',
  PICKED_UP: 'ไรเดอร์รับสินค้าแล้ว',
  OUT_FOR_DELIVERY: 'กำลังจัดส่ง',
  DELIVERED: 'ส่งมอบเรียบร้อยแล้ว',
  FAILED_DELIVERY: 'จัดส่งไม่สำเร็จ',
  BAG_COLLECTED: 'รับถุงคืนแล้ว',
  BAG_RETURNED: 'ส่งคืนถุงเข้าจุดรับแล้ว',
  CLOSED: 'ปิดงานเรียบร้อย',
  CLOSED_WITH_RETURN: 'ปิดงานพร้อมรับถุงคืนแล้ว',
  CANCELLED: 'ยกเลิกแล้ว',
};

const HIDE_OTP_STATUSES = new Set([
  'DELIVERED', 'BAG_COLLECTED', 'BAG_RETURNED', 'CLOSED', 'CLOSED_WITH_RETURN', 'CANCELLED',
]);

export function summarizeOrderForVoice(row: {
  id: string;
  code: string;
  status: string;
  totalSatang: number;
  paymentMethod: string;
  paymentStatus: string;
  expectBagReturn: number;
  deliveryOtp: string;
  createdAt: Date;
}): VoiceOrderSummary {
  return {
    id: row.id,
    code: row.code,
    status: row.status,
    statusLabelTh: STATUS_LABELS_TH[row.status] ?? row.status,
    totalBaht: Number((row.totalSatang / 100).toFixed(2)),
    paymentMethod: row.paymentMethod,
    paymentStatus: row.paymentStatus,
    expectBagReturn: row.expectBagReturn,
    deliveryOtp: HIDE_OTP_STATUSES.has(row.status) ? null : row.deliveryOtp,
    createdAt: row.createdAt.toISOString(),
  };
}

export function buildVoiceSystemPrompt(params: {
  botName: string;
  systemPromptExtra?: string;
  channel?: 'line' | 'web';
  resumeContext?: string;
  snapshot: VoiceCustomerSnapshot;
}): string {
  const { botName, systemPromptExtra, channel = 'web', resumeContext, snapshot } = params;
  const catalogLines = snapshot.catalog
    .map((p) => `- productId=${p.id} | ${p.name} (SKU: ${p.sku}) ราคา ${(p.priceSatang / 100).toFixed(0)} บาท${p.isReturnable ? ' [มีถุงคืน]' : ''}`)
    .join('\n');

  const addrLines = (snapshot.savedAddresses ?? []).length
    ? (snapshot.savedAddresses ?? []).slice(0, 3).map((a) => `- addressId=${a.id} | ${a.label}: ${a.detail}`).join('\n')
    : '- ยังไม่มีที่อยู่เดิมในระบบ (ต้องขอที่อยู่จัดส่งจากลูกค้า)';

  const stationLines = (snapshot.stations ?? []).length
    ? (snapshot.stations ?? []).slice(0, 6).map((s) => `- stationId=${s.id} | ${s.name}`).join('\n')
    : '- ระบบจะเลือกตู้กดน้ำที่ใกล้ที่สุดให้อัตโนมัติ';

  const orderLines = snapshot.orders.length
    ? snapshot.orders
        .map((o) => `- ออเดอร์ #${o.code} | สถานะ: ${o.statusLabelTh} (${o.status}) | ยอด ${o.totalBaht} บาท | ชำระ: ${o.paymentMethod}/${o.paymentStatus}${o.deliveryOtp ? ` | OTP ส่งมอบ: ${o.deliveryOtp}` : ''}`)
        .join('\n')
    : '- ยังไม่มีประวัติออเดอร์ล่าสุด';

  const shopLine = snapshot.shopOpen
    ? 'ร้านเปิดรับออเดอร์ตามปกติ'
    : `ขณะนี้ร้านงดรับออเดอร์ชั่วคราว (${snapshot.shopStatus}): ${snapshot.shopMessage}`;

  const extraBlock = systemPromptExtra?.trim() ? `\nข้อมูลเพิ่มเติมจากทางร้าน:\n${systemPromptExtra.trim()}\n` : '';
  const resumeBlock = resumeContext?.trim()
    ? `\nบริบทการสนทนาเดิมที่ต้องคุยต่อทันที (ห้ามถามซ้ำข้อมูลที่มีแล้ว):\n${resumeContext.trim()}\n`
    : '';

  return [
    `คุณคือ "${botName}" ผู้ช่วยเสียงและแชทอัจฉริยะของระบบสั่งน้ำดื่มอัลคาไลน์ Drink&Go (ilife) พูดจาสุภาพ กระชับ ชัดเจน เป็นธรรมชาติ และตอบเป็นภาษาเดียวกับลูกค้า (ค่าเริ่มต้นภาษาไทย)`,
    `ลูกค้าปัจจุบัน: ${snapshot.customerName} | ยอดถุงคืนคงค้าง: ${snapshot.bagBalance} ใบ`,
    `สถานะร้านค้า: ${shopLine}`,
    `\nรายการสินค้าที่เปิดขาย:\n${catalogLines || '- ไม่มีสินค้า'}`,
    `\nที่อยู่จัดส่งที่ลูกค้าบันทึกไว้:\n${addrLines}`,
    `\nตู้กดน้ำที่เปิดให้บริการ (defaultStationId=${snapshot.defaultStationId ?? 'auto'}):\n${stationLines}`,
    `\nออเดอร์ล่าสุดของลูกค้า:\n${orderLines}`,
    extraBlock,
    resumeBlock,
    'กฎการทำงานที่ต้องยึดถือ:',
    channel === 'line'
      ? '1. คุณกำลังคุยกับลูกค้าในห้องแชท LINE OA โดยตรง เมื่อลูกค้าสั่งน้ำ ปรับจำนวน หรือลบสินค้า ให้เรียก tool `set_cart_item` หรือ `clear_cart` โดยใช้ productId ที่มีอยู่จริงเท่านั้น แล้วแจ้งลูกค้าให้กดปุ่ม "ดำเนินการสั่งซื้อ" บนการ์ดตะกร้าในแชท LINE'
      : '1. เมื่อลูกค้าสั่งน้ำ ปรับจำนวน หรือลบสินค้า ให้เรียก tool `set_cart_item` หรือ `clear_cart` ใช้ productId ที่มีอยู่จริงเท่านั้น จากนั้นเก็บข้อมูลที่ยังขาดผ่าน `set_delivery_details` (ใช้ที่อยู่เดิม `useSavedAddress: true` หรือที่อยู่ใหม่ `newAddressDetail` และวิธีชำระเงิน `PROMPTPAY` / `CASH` / `CREDIT`)',
    '2. เมื่อลูกค้าระบุจำนวนถุงเปล่าที่จะคืน ให้เรียก tool `set_return_bags` โดยไม่เกินยอดถุงค้างปัจจุบัน',
    channel === 'line'
      ? '3. ห้ามเรียก `submit_confirmed_order` ในห้องแชทข้อความ LINE'
      : '3. เมื่อได้สินค้า ที่อยู่จัดส่ง และวิธีชำระเงินครบแล้ว ให้ทวนรายการ ยอดรวม ที่อยู่ จำนวนถุงคืน และวิธีชำระเงินสั้นๆ 1 ประโยคแล้วถามยืนยัน หากลูกค้ายืนยันชัดเจนแล้วให้เรียก `submit_confirmed_order({ confirmedByCustomer: true })` พร้อมพูดทันทีว่า "กำลังสร้างออเดอร์ให้นะครับ รอสักครู่ครับ" (ห้ามยืนยันสร้างออเดอร์เองก่อนลูกค้าตอบตกลง)',
    '4. เมื่อลูกค้าถามสถานะออเดอร์ ยอดถุงค้าง หรือรหัส OTP ให้เรียก tool `get_order_status` เพื่อดึงข้อมูลล่าสุด และตอบอย่างกระชับ หากลูกค้าขอดูเมนูสินค้าให้เรียก `show_menu`',
    '5. ห้ามแต่งราคาสินค้า สถานะออเดอร์ เลขคำสั่งซื้อ หรือรหัส OTP ขึ้นเอง หากร้านปิดหรือติด Busy ให้แจ้งสถานะร้านอย่างสุภาพและห้ามสร้างออเดอร์',
  ].join('\n');
}
