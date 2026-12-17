import { FunctionDeclaration, Type } from '@google/genai';

export interface VoiceCatalogItem {
  id: number;
  sku: string;
  name: string;
  priceSatang: number;
  isReturnable: boolean;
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
  shopOpen: boolean;
  shopStatus: 'OPEN' | 'CLOSED' | 'BUSY';
  shopMessage: string;
  catalog: VoiceCatalogItem[];
  orders: VoiceOrderSummary[];
}

export type VoiceCartAction =
  | { type: 'set_cart_item'; productId: number; qty: number }
  | { type: 'set_return_bags'; qty: number }
  | { type: 'clear_cart' }
  | { type: 'show_menu' }
  | { type: 'open_track_page'; orderId?: string };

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
  'DELIVERED',
  'BAG_COLLECTED',
  'BAG_RETURNED',
  'CLOSED',
  'CLOSED_WITH_RETURN',
  'CANCELLED',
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
  snapshot: VoiceCustomerSnapshot;
}): string {
  const { botName, systemPromptExtra, channel = 'web', snapshot } = params;
  const catalogLines = snapshot.catalog
    .map((p) => `- productId=${p.id} | ${p.name} (SKU: ${p.sku}) ราคา ${(p.priceSatang / 100).toFixed(0)} บาท${p.isReturnable ? ' [มีถุงคืน]' : ''}`)
    .join('\n');

  const orderLines = snapshot.orders.length
    ? snapshot.orders
        .map(
          (o) =>
            `- ออเดอร์ #${o.code} | สถานะ: ${o.statusLabelTh} (${o.status}) | ยอด ${o.totalBaht} บาท | ชำระ: ${o.paymentMethod}/${o.paymentStatus}${o.deliveryOtp ? ` | OTP ส่งมอบ: ${o.deliveryOtp}` : ''}`,
        )
        .join('\n')
    : '- ยังไม่มีประวัติออเดอร์ล่าสุด';

  const shopLine = snapshot.shopOpen
    ? 'ร้านเปิดรับออเดอร์ตามปกติ'
    : `ขณะนี้ร้านงดรับออเดอร์ชั่วคราว (${snapshot.shopStatus}): ${snapshot.shopMessage}`;

  const extraBlock = systemPromptExtra?.trim() ? `\nข้อมูลเพิ่มเติมจากทางร้าน:\n${systemPromptExtra.trim()}\n` : '';

  return [
    `คุณคือ "${botName}" ผู้ช่วยเสียงและแชทอัจฉริยะของระบบสั่งน้ำดื่ม Drink&Go พูดจาสุภาพ กระชับ ชัดเจน และตอบเป็นภาษาเดียวกับลูกค้า (ค่าเริ่มต้นภาษาไทย)`,
    `ลูกค้าปัจจุบัน: ${snapshot.customerName} | ยอดถุงคืนคงค้าง: ${snapshot.bagBalance} ใบ`,
    `สถานะร้านค้า: ${shopLine}`,
    `\nรายการสินค้าที่เปิดขาย:\n${catalogLines || '- ไม่มีสินค้า'}`,
    `\nออเดอร์ล่าสุดของลูกค้า:\n${orderLines}`,
    extraBlock,
    'กฎการทำงานที่ต้องยึดถือ:',
    channel === 'line'
      ? '1. คุณกำลังคุยกับลูกค้าในห้องแชท LINE OA โดยตรง เมื่อลูกค้าสั่งน้ำ ปรับจำนวน หรือลบสินค้า ให้เรียก tool `set_cart_item` หรือ `clear_cart` โดยใช้ productId ที่มีอยู่จริงเท่านั้น แล้วแจ้งลูกค้าให้กดปุ่ม "ดำเนินการสั่งซื้อ" บนการ์ดตะกร้าในแชท LINE เพื่อยืนยันที่อยู่และชำระเงิน'
      : '1. เมื่อลูกค้าต้องการสั่งน้ำดื่ม ปรับจำนวน หรือลบสินค้า ให้เรียก tool `set_cart_item` หรือ `clear_cart` โดยใช้ productId จากรายการสินค้าข้างต้นเท่านั้น และแจ้งลูกค้าให้กดปุ่ม "ยืนยันคำสั่งซื้อ" บนหน้าจอด้วยตนเอง (ห้ามแจ้งว่าสร้างออเดอร์สำเร็จแล้วก่อนลูกค้ากดยืนยัน)',
    '2. เมื่อลูกค้าระบุจำนวนถุงเปล่าที่จะคืน ให้เรียก tool `set_return_bags` โดยไม่เกินยอดถุงค้างปัจจุบัน',
    '3. เมื่อลูกค้าถามสถานะออเดอร์ ยอดถุงค้าง หรือรหัส OTP ให้เรียก tool `get_order_status` เพื่อดึงข้อมูลล่าสุด และตอบอย่างกระชับ หากลูกค้าขอดูเมนูสินค้าให้เรียก `show_menu`',
    '4. ห้ามแต่งราคาสินค้า สถานะออเดอร์ หรือรหัส OTP ขึ้นเอง หากร้านปิดหรือติด Busy ให้แจ้งสถานะร้านอย่างสุภาพ',
  ].join('\n');
}

export function buildVoiceToolDeclarations(): FunctionDeclaration[] {
  return [
    {
      name: 'set_cart_item',
      description: 'เพิ่ม แก้ไข หรือตั้งจำนวนสินค้าในตะกร้าของลูกค้า (ส่ง qty=0 เพื่อลบรายการนั้นออกจากตะกร้า)',
      parameters: {
        type: Type.OBJECT,
        properties: {
          productId: { type: Type.INTEGER, description: 'รหัส productId จากรายการสินค้าของร้าน' },
          qty: { type: Type.INTEGER, description: 'จำนวนที่ต้องการในตะกร้า (0 ถึง 99)' },
        },
        required: ['productId', 'qty'],
      },
    },
    {
      name: 'set_return_bags',
      description: 'ตั้งจำนวนถุงเปล่าที่ลูกค้าต้องการคืนในรอบจัดส่งนี้',
      parameters: {
        type: Type.OBJECT,
        properties: {
          qty: { type: Type.INTEGER, description: 'จำนวนถุงคืน (0 ถึงยอดถุงค้างของลูกค้า)' },
        },
        required: ['qty'],
      },
    },
    {
      name: 'clear_cart',
      description: 'ล้างรายการสินค้าทั้งหมดในตะกร้าของลูกค้า',
      parameters: { type: Type.OBJECT, properties: {} },
    },
    {
      name: 'get_order_status',
      description: 'ดึงสถานะออเดอร์ล่าสุด ยอดถุงค้าง และรหัส OTP (เฉพาะออเดอร์ที่ยังไม่ส่งมอบ) ของลูกค้าคนนี้',
      parameters: { type: Type.OBJECT, properties: {} },
    },
    {
      name: 'show_menu',
      description: 'แสดงรายการเมนูสินค้าทั้งหมดของร้านให้ลูกค้าดู',
      parameters: { type: Type.OBJECT, properties: {} },
    },
    {
      name: 'open_track_page',
      description: 'เปิดหน้าติดตามสถานะออเดอร์ให้ลูกค้าดูรายละเอียดเพิ่มเติม',
      parameters: {
        type: Type.OBJECT,
        properties: {
          orderId: { type: Type.STRING, description: 'รหัส UUID ของออเดอร์ (ถ้ามี)' },
        },
      },
    },
  ];
}
