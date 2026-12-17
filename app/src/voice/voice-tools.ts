import { FunctionDeclaration, Type } from '@google/genai';

export type VoicePaymentMethod = 'PROMPTPAY' | 'CASH' | 'CREDIT';

export type VoiceCartAction =
  | { type: 'set_cart_item'; productId: number; qty: number }
  | { type: 'set_return_bags'; qty: number }
  | { type: 'clear_cart' }
  | { type: 'show_menu' }
  | { type: 'open_track_page'; orderId?: string }
  | {
      type: 'set_delivery_details';
      useSavedAddress?: boolean;
      addressId?: string;
      newAddressDetail?: string;
      stationId?: number;
      paymentMethod?: VoicePaymentMethod;
      note?: string;
    }
  | { type: 'submit_confirmed_order'; confirmedByCustomer: boolean };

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
      name: 'set_delivery_details',
      description: 'บันทึกหรืออัปเดตข้อมูลจัดส่ง ที่อยู่ ตู้กดน้ำ และวิธีชำระเงินในตะกร้าสั่งซื้อแบบ Real-time',
      parameters: {
        type: Type.OBJECT,
        properties: {
          useSavedAddress: { type: Type.BOOLEAN, description: 'ตั้งเป็น true เมื่อลูกค้าต้องการใช้ที่อยู่เดิมที่บันทึกไว้' },
          addressId: { type: Type.STRING, description: 'รหัส UUID ของที่อยู่เดิมจากรายการที่อยู่ของลูกค้า (ถ้ามี)' },
          newAddressDetail: { type: Type.STRING, description: 'รายละเอียดที่อยู่จัดส่งใหม่ที่ลูกค้าบอก (บ้านเลขที่ ซอย ถนน เขต)' },
          stationId: { type: Type.INTEGER, description: 'รหัสตู้กดน้ำ (stationId) หากลูกค้าต้องการเปลี่ยนตู้กดน้ำ' },
          paymentMethod: { type: Type.STRING, description: 'วิธีชำระเงิน: PROMPTPAY (พร้อมเพย์โอนจ่าย), CASH (เงินสดปลายทาง), หรือ CREDIT (วงเงินเครดิต)' },
          note: { type: Type.STRING, description: 'หมายเหตุเพิ่มเติมถึงไรเดอร์' },
        },
      },
    },
    {
      name: 'submit_confirmed_order',
      description: 'สร้างคำสั่งซื้อจริงทันทีหลังจากทวนรายการ ยอดรวม ที่อยู่ และวิธีชำระเงิน แล้วลูกค้าตอบยืนยันชัดเจนแล้วเท่านั้น',
      parameters: {
        type: Type.OBJECT,
        properties: {
          confirmedByCustomer: { type: Type.BOOLEAN, description: 'ต้องเป็น true เมื่อลูกค้ายืนยันสั่งซื้อชัดเจนแล้วเท่านั้น' },
        },
        required: ['confirmedByCustomer'],
      },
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

const VALID_PAYMENTS = new Set<VoicePaymentMethod>(['PROMPTPAY', 'CASH', 'CREDIT']);

export function toSafeVoiceActions(
  calls: Array<{ name: string; args: Record<string, unknown> }>,
  validProductIds: Set<number>,
  bagBalance: number,
): VoiceCartAction[] {
  const actions: VoiceCartAction[] = [];
  for (const call of calls) {
    if (call.name === 'set_cart_item') {
      const productId = Math.trunc(Number(call.args.productId));
      const qty = Math.max(0, Math.min(99, Math.trunc(Number(call.args.qty))));
      if (Number.isFinite(productId) && validProductIds.has(productId) && Number.isFinite(qty)) {
        actions.push({ type: 'set_cart_item', productId, qty });
      }
    } else if (call.name === 'set_return_bags') {
      const rawQty = Math.trunc(Number(call.args.qty));
      if (Number.isFinite(rawQty)) {
        actions.push({ type: 'set_return_bags', qty: Math.max(0, Math.min(Math.max(0, bagBalance), rawQty)) });
      }
    } else if (call.name === 'clear_cart') {
      actions.push({ type: 'clear_cart' });
    } else if (call.name === 'set_delivery_details') {
      const rawPay = typeof call.args.paymentMethod === 'string' ? call.args.paymentMethod.trim().toUpperCase() : '';
      const paymentMethod = VALID_PAYMENTS.has(rawPay as VoicePaymentMethod) ? (rawPay as VoicePaymentMethod) : undefined;
      const stationId = Number.isFinite(Number(call.args.stationId)) && Number(call.args.stationId) > 0 ? Math.trunc(Number(call.args.stationId)) : undefined;
      actions.push({
        type: 'set_delivery_details',
        useSavedAddress: call.args.useSavedAddress === true ? true : undefined,
        addressId: typeof call.args.addressId === 'string' && call.args.addressId.trim() ? call.args.addressId.trim() : undefined,
        newAddressDetail: typeof call.args.newAddressDetail === 'string' && call.args.newAddressDetail.trim() ? call.args.newAddressDetail.trim() : undefined,
        stationId,
        paymentMethod,
        note: typeof call.args.note === 'string' && call.args.note.trim() ? call.args.note.trim() : undefined,
      });
    } else if (call.name === 'submit_confirmed_order' && call.args.confirmedByCustomer === true) {
      actions.push({ type: 'submit_confirmed_order', confirmedByCustomer: true });
    } else if (call.name === 'open_track_page') {
      const orderId = typeof call.args.orderId === 'string' && call.args.orderId.trim() ? call.args.orderId.trim() : undefined;
      actions.push({ type: 'open_track_page', orderId });
    }
  }
  return actions;
}
