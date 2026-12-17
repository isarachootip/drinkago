import {
  VoiceCartAction,
  VoicePaymentMethod,
  VoiceSnapshot,
  VoiceStationItem,
} from '../api/voice-api';
import { distanceMeters } from './geo';

export type VoiceMissingField = 'ITEMS' | 'ADDRESS' | 'PAYMENT_METHOD';

export interface VoiceOrderDraft {
  cart: Record<number, number>;
  expectBagReturn: number;
  addressId: string | null;
  addressLabel: string;
  addressDetail: string;
  lat: number | null;
  lng: number | null;
  stationId: number | null;
  paymentMethod: VoicePaymentMethod | null;
  note: string;
}

export interface VoiceCreatedOrder {
  id: string;
  code: string;
  status: string;
  totalSatang: number;
  paymentMethod: VoicePaymentMethod;
  paymentStatus: string;
  expectBagReturn: number;
  deliveryOtp: string;
  addressDetail: string;
  stationName: string | null;
  pushedToLine: boolean;
  lineOaUrl: string;
}

export const MISSING_FIELD_LABELS: Record<VoiceMissingField, string> = {
  ITEMS: 'รายการน้ำดื่ม',
  ADDRESS: 'ที่อยู่จัดส่ง',
  PAYMENT_METHOD: 'วิธีชำระเงิน',
};

export function createInitialVoiceOrderState(snapshot?: VoiceSnapshot | null): VoiceOrderDraft {
  return {
    cart: {},
    expectBagReturn: 0,
    addressId: null,
    addressLabel: '',
    addressDetail: '',
    lat: null,
    lng: null,
    stationId: snapshot?.defaultStationId ?? snapshot?.stations?.[0]?.id ?? null,
    paymentMethod: null,
    note: '',
  };
}

export function findNearestStationId(
  lat: number,
  lng: number,
  stations: VoiceStationItem[],
): number | null {
  if (stations.length === 0) return null;
  let bestId = stations[0].id;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const st of stations) {
    const d = distanceMeters(lat, lng, st.lat, st.lng);
    if (d < bestDist) {
      bestDist = d;
      bestId = st.id;
    }
  }
  return bestId;
}

export function getVoiceCartItems(draft: VoiceOrderDraft): Array<{ productId: number; qty: number }> {
  return Object.entries(draft.cart)
    .map(([id, qty]) => ({ productId: Number(id), qty: Math.trunc(qty) }))
    .filter((i) => Number.isFinite(i.productId) && i.qty > 0);
}

export function calculateVoiceTotalSatang(
  draft: VoiceOrderDraft,
  catalog: VoiceSnapshot['catalog'],
): number {
  const byId = new Map(catalog.map((p) => [p.id, p]));
  let total = 0;
  for (const item of getVoiceCartItems(draft)) {
    const p = byId.get(item.productId);
    if (p) total += p.priceSatang * item.qty;
  }
  return total;
}

export function getMissingVoiceOrderFields(draft: VoiceOrderDraft): VoiceMissingField[] {
  const missing: VoiceMissingField[] = [];
  if (getVoiceCartItems(draft).length === 0) missing.push('ITEMS');
  if (!draft.addressId && draft.addressDetail.trim().length < 4) missing.push('ADDRESS');
  if (!draft.paymentMethod) missing.push('PAYMENT_METHOD');
  return missing;
}

export function applySavedAddressToDraft(
  draft: VoiceOrderDraft,
  snapshot: VoiceSnapshot | null,
  addressId?: string,
): VoiceOrderDraft {
  const saved = snapshot?.savedAddresses ?? [];
  const chosen = (addressId ? saved.find((a) => a.id === addressId) : saved[0]) ?? saved[0];
  if (!chosen) return draft;
  const nearest = findNearestStationId(chosen.lat, chosen.lng, snapshot?.stations ?? []);
  return {
    ...draft,
    addressId: chosen.id,
    addressLabel: chosen.label,
    addressDetail: chosen.detail,
    lat: chosen.lat,
    lng: chosen.lng,
    stationId: nearest ?? draft.stationId,
  };
}

export function applyVoiceOrderAction(
  current: VoiceOrderDraft,
  action: VoiceCartAction,
  snapshot: VoiceSnapshot | null,
): { next: VoiceOrderDraft; summary: string | null } {
  const catalog = snapshot?.catalog ?? [];
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const bagBalance = Math.max(0, snapshot?.bagBalance ?? 0);

  if (action.type === 'set_cart_item') {
    const prod = byId.get(action.productId);
    if (!prod) return { next: current, summary: null };
    const qty = Math.max(0, Math.min(99, Math.trunc(action.qty)));
    const nextCart = { ...current.cart };
    if (qty === 0) {
      delete nextCart[prod.id];
      return { next: { ...current, cart: nextCart }, summary: `ลบ ${prod.name} ออกจากตะกร้า` };
    }
    nextCart[prod.id] = qty;
    return { next: { ...current, cart: nextCart }, summary: `ตั้งค่า ${prod.name} จำนวน ${qty}` };
  }

  if (action.type === 'set_return_bags') {
    const clamped = Math.max(0, Math.min(bagBalance, Math.trunc(action.qty)));
    return {
      next: { ...current, expectBagReturn: clamped },
      summary: clamped > 0 ? `คืนถุงเปล่า ${clamped} ใบ` : 'ไม่คืนถุงเปล่าในรอบนี้',
    };
  }

  if (action.type === 'clear_cart') {
    return { next: { ...current, cart: {} }, summary: 'ล้างตะกร้าสินค้าแล้ว' };
  }

  if (action.type === 'set_delivery_details') {
    let next: VoiceOrderDraft = { ...current };
    const notes: string[] = [];

    if (action.useSavedAddress || action.addressId) {
      next = applySavedAddressToDraft(next, snapshot, action.addressId);
      if (next.addressDetail) notes.push(`ใช้ที่อยู่เดิม (${next.addressLabel || 'ที่อยู่หลัก'})`);
    }
    if (action.newAddressDetail?.trim()) {
      next = {
        ...next,
        addressId: null,
        addressLabel: 'ที่อยู่ใหม่',
        addressDetail: action.newAddressDetail.trim(),
      };
      notes.push('บันทึกที่อยู่จัดส่งใหม่แล้ว');
    }
    if (action.stationId && (snapshot?.stations ?? []).some((s) => s.id === action.stationId)) {
      const st = snapshot?.stations?.find((s) => s.id === action.stationId);
      next = { ...next, stationId: action.stationId };
      if (st) notes.push(`เลือกตู้ ${st.name}`);
    }
    if (action.paymentMethod) {
      next = { ...next, paymentMethod: action.paymentMethod };
      const payLabel =
        action.paymentMethod === 'PROMPTPAY'
          ? 'พร้อมเพย์'
          : action.paymentMethod === 'CASH'
            ? 'เงินสดปลายทาง'
            : 'วงเงินเครดิต';
      notes.push(`ชำระด้วย${payLabel}`);
    }
    if (action.note !== undefined) {
      next = { ...next, note: action.note.trim() };
    }
    return { next, summary: notes.length > 0 ? notes.join(' · ') : null };
  }

  return { next: current, summary: null };
}
