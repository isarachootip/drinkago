import { describe, expect, it } from 'vitest';
import { Product } from '../src/api/schemas';
import { applyVoiceActions, formatCountdown, parseLiveFunctionCall } from '../src/domain/voice-actions';
import { resolveInitialQueryTab } from '../src/domain/session-gate';
import { LOCALE_CODES, TRANSLATIONS } from '../src/i18n';

const PRODUCTS: Product[] = [
  { id: 1, sku: 'WATER-TANK-18L', name: 'น้ำดื่มแบบถัง', priceSatang: 6000, isReturnable: true, imageUrl: null, active: true },
  { id: 2, sku: 'WATER-PACK-12', name: 'น้ำดื่มแบบแพ็ก', priceSatang: 5500, isReturnable: false, imageUrl: null, active: true },
];

describe('voice-actions domain', () => {
  it('เพิ่ม ปรับจำนวน และลบสินค้าออกจากตะกร้าอย่างปลอดภัย', () => {
    const res = applyVoiceActions(
      { cart: { 1: 1 }, hasReturnBag: false, returnBagQty: 0 },
      [
        { type: 'set_cart_item', productId: 1, qty: 3 },
        { type: 'set_cart_item', productId: 2, qty: 2 },
        { type: 'set_cart_item', productId: 999, qty: 5 }, // สินค้าไม่มีจริง ต้องถูกข้าม
      ],
      PRODUCTS,
      4,
    );
    expect(res.next.cart).toEqual({ 1: 3, 2: 2 });
    expect(res.summaries).toHaveLength(2);

    const removed = applyVoiceActions(res.next, [{ type: 'set_cart_item', productId: 2, qty: 0 }], PRODUCTS, 4);
    expect(removed.next.cart).toEqual({ 1: 3 });
  });

  it('จำกัดจำนวนถุงคืนไม่ให้เกินยอดถุงค้างจริงของลูกค้า และรองรับล้างตะกร้า', () => {
    const res = applyVoiceActions(
      { cart: { 1: 2 }, hasReturnBag: false, returnBagQty: 0 },
      [
        { type: 'set_return_bags', qty: 10 },
        { type: 'clear_cart' },
      ],
      PRODUCTS,
      3,
    );
    expect(res.next.cart).toEqual({});
    expect(res.next.hasReturnBag).toBe(true);
    expect(res.next.returnBagQty).toBe(3);
  });

  it('แปลง Live Function Call และ formatCountdown ได้ถูกต้อง', () => {
    expect(parseLiveFunctionCall('set_cart_item', { productId: 1, qty: 4 })).toEqual({
      type: 'set_cart_item',
      productId: 1,
      qty: 4,
    });
    expect(parseLiveFunctionCall('set_return_bags', { qty: 2 })).toEqual({ type: 'set_return_bags', qty: 2 });
    expect(parseLiveFunctionCall('open_track_page', { orderId: 'ord-1' })).toEqual({
      type: 'open_track_page',
      orderId: 'ord-1',
    });
    expect(parseLiveFunctionCall('unknown_tool', {})).toBeNull();
    expect(formatCountdown(125)).toBe('02:05');
    expect(formatCountdown(-5)).toBe('00:00');
  });

  it('มีคีย์คำแปล Voicebot ครบทั้ง 9 ภาษา และรองรับ LIFF ?tab=voice routing', () => {
    for (const code of LOCALE_CODES) {
      expect(TRANSLATIONS[code].adminTabVoiceConfig).toBeTruthy();
      expect(TRANSLATIONS[code].voiceStartCallBtn).toBeTruthy();
    }
    expect(resolveInitialQueryTab('?tab=voice')).toBe('voice');
    expect(resolveInitialQueryTab('?liff.state=%3Ftab%3Dvoice')).toBe('voice');
  });
});
