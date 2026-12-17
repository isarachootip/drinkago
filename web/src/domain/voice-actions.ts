import { Product } from '../api/schemas';
import { VoiceCartAction } from '../api/voice-api';

export interface VoiceCartState {
  cart: Record<number, number>;
  hasReturnBag: boolean;
  returnBagQty: number;
}

export interface AppliedVoiceActionsResult {
  next: VoiceCartState;
  summaries: string[];
  openTrackOrderId?: string | null;
}

export function applyVoiceActions(
  current: VoiceCartState,
  actions: VoiceCartAction[],
  products: Product[],
  bagBalance: number,
): AppliedVoiceActionsResult {
  const byId = new Map(products.map((p) => [p.id, p]));
  let nextCart: Record<number, number> = { ...current.cart };
  let hasReturnBag = current.hasReturnBag;
  let returnBagQty = current.returnBagQty;
  const summaries: string[] = [];
  let openTrackOrderId: string | null | undefined;

  for (const action of actions) {
    if (action.type === 'set_cart_item') {
      const prod = byId.get(action.productId);
      if (!prod) continue;
      const qty = Math.max(0, Math.min(99, Math.trunc(action.qty)));
      if (qty === 0) {
        delete nextCart[prod.id];
        summaries.push(`ลบ ${prod.name} ออกจากตะกร้า`);
      } else {
        nextCart[prod.id] = qty;
        summaries.push(`ตั้งค่า ${prod.name} จำนวน ${qty}`);
      }
    } else if (action.type === 'set_return_bags') {
      const maxBags = Math.max(0, Math.trunc(bagBalance));
      const clamped = Math.max(0, Math.min(maxBags, Math.trunc(action.qty)));
      returnBagQty = clamped;
      hasReturnBag = clamped > 0;
      summaries.push(clamped > 0 ? `คืนถุงเปล่า ${clamped} ใบ` : 'ไม่คืนถุงเปล่าในรอบนี้');
    } else if (action.type === 'clear_cart') {
      nextCart = {};
      summaries.push('ล้างตะกร้าสินค้าแล้ว');
    } else if (action.type === 'open_track_page') {
      openTrackOrderId = action.orderId ?? null;
    }
  }

  return {
    next: { cart: nextCart, hasReturnBag, returnBagQty },
    summaries,
    openTrackOrderId,
  };
}

export function parseLiveFunctionCall(
  name: string,
  rawArgs: Record<string, unknown> | undefined,
): VoiceCartAction | null {
  const args = rawArgs ?? {};
  if (name === 'set_cart_item') {
    const productId = Math.trunc(Number(args.productId));
    const qty = Math.trunc(Number(args.qty));
    if (Number.isFinite(productId) && Number.isFinite(qty)) {
      return { type: 'set_cart_item', productId, qty };
    }
  } else if (name === 'set_return_bags') {
    const qty = Math.trunc(Number(args.qty));
    if (Number.isFinite(qty)) {
      return { type: 'set_return_bags', qty };
    }
  } else if (name === 'clear_cart') {
    return { type: 'clear_cart' };
  } else if (name === 'set_delivery_details') {
    const rawPay = typeof args.paymentMethod === 'string' ? args.paymentMethod.trim().toUpperCase() : '';
    const paymentMethod = rawPay === 'PROMPTPAY' || rawPay === 'CASH' || rawPay === 'CREDIT' ? rawPay : undefined;
    const rawStation = Number(args.stationId);
    const stationId = Number.isFinite(rawStation) && rawStation > 0 ? Math.trunc(rawStation) : undefined;
    return {
      type: 'set_delivery_details',
      useSavedAddress: args.useSavedAddress === true ? true : undefined,
      addressId: typeof args.addressId === 'string' && args.addressId.trim() ? args.addressId.trim() : undefined,
      newAddressDetail: typeof args.newAddressDetail === 'string' && args.newAddressDetail.trim() ? args.newAddressDetail.trim() : undefined,
      stationId,
      paymentMethod,
      note: typeof args.note === 'string' && args.note.trim() ? args.note.trim() : undefined,
    };
  } else if (name === 'submit_confirmed_order') {
    return { type: 'submit_confirmed_order', confirmedByCustomer: args.confirmedByCustomer === true };
  } else if (name === 'open_track_page') {
    const orderId = typeof args.orderId === 'string' && args.orderId.trim() ? args.orderId.trim() : undefined;
    return { type: 'open_track_page', orderId };
  }
  return null;
}

export function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}
