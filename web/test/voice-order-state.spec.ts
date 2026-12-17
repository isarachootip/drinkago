import { describe, expect, it } from 'vitest';
import { VoiceSnapshot } from '../src/api/voice-api';
import { parseLiveFunctionCall } from '../src/domain/voice-actions';
import {
  applySavedAddressToDraft,
  applyVoiceOrderAction,
  calculateVoiceTotalSatang,
  createInitialVoiceOrderState,
  findNearestStationId,
  getMissingVoiceOrderFields,
} from '../src/domain/voice-order-state';
import {
  buildVoiceResumeContext,
  hasResumableVoiceSession,
  isFatalLiveCloseReason,
  isPureForeignScriptNoise,
  shouldTriggerProactiveRollover,
} from '../src/domain/voice-recovery';

const SNAPSHOT: VoiceSnapshot = {
  customerName: 'คุณวิชัย',
  bagBalance: 4,
  creditLimitSatang: 100000,
  shopOpen: true,
  shopStatus: 'OPEN',
  shopMessage: 'เปิดรับออเดอร์',
  catalog: [
    { id: 1, sku: 'ALK-20L', name: 'น้ำอัลคาไลน์ถัง 20 ลิตร', priceSatang: 6000, isReturnable: true },
    { id: 2, sku: 'ALK-PACK', name: 'น้ำอัลคาไลน์แพ็ก 12 ขวด', priceSatang: 5500, isReturnable: false },
  ],
  savedAddresses: [
    { id: 'addr-1', label: 'บ้าน', detail: '99/1 สุขุมวิท 101', lat: 13.68, lng: 100.61 },
    { id: 'addr-2', label: 'ออฟฟิศ', detail: '123 สีลม', lat: 13.72, lng: 100.53 },
  ],
  stations: [
    { id: 10, code: 'ST-SILOM', name: 'ตู้ ilife สีลม', addressDetail: 'สีลม', region: 'BANGKOK', lat: 13.725, lng: 100.532 },
    { id: 20, code: 'ST-SKV', name: 'ตู้ ilife สุขุมวิท 101', addressDetail: 'สุขุมวิท 101', region: 'BANGKOK', lat: 13.681, lng: 100.611 },
  ],
  defaultStationId: 20,
  orders: [],
};

describe('voice-order-state & voice-recovery', () => {
  it('อัปเดตตะกร้า ที่อยู่ ตู้กดน้ำ ถุงคืน วิธีชำระเงิน และตรวจข้อมูลที่ยังขาดได้ครบ', () => {
    let draft = createInitialVoiceOrderState(SNAPSHOT);
    expect(getMissingVoiceOrderFields(draft)).toEqual(['ITEMS', 'ADDRESS', 'PAYMENT_METHOD']);

    draft = applyVoiceOrderAction(draft, { type: 'set_cart_item', productId: 1, qty: 2 }, SNAPSHOT).next;
    draft = applyVoiceOrderAction(draft, { type: 'set_return_bags', qty: 9 }, SNAPSHOT).next;
    expect(draft.expectBagReturn).toBe(4); // clamped to bagBalance
    expect(calculateVoiceTotalSatang(draft, SNAPSHOT.catalog)).toBe(12000);

    draft = applyVoiceOrderAction(draft, { type: 'set_delivery_details', useSavedAddress: true, paymentMethod: 'PROMPTPAY' }, SNAPSHOT).next;
    expect(draft.addressId).toBe('addr-1');
    expect(draft.stationId).toBe(20);
    expect(getMissingVoiceOrderFields(draft)).toEqual([]);

    // เลือกที่อยู่ออฟฟิศ → ต้องสลับเป็นตู้สีลมใกล้สุดอัตโนมัติ
    draft = applySavedAddressToDraft(draft, SNAPSHOT, 'addr-2');
    expect(draft.stationId).toBe(10);
    expect(findNearestStationId(13.72, 100.53, SNAPSHOT.stations)).toBe(10);
  });

  it('รองรับที่อยู่ใหม่จากเสียงและ parseLiveFunctionCall สำหรับ delivery & confirm', () => {
    const dAction = parseLiveFunctionCall('set_delivery_details', {
      newAddressDetail: '88/9 รามอินทรา 57',
      paymentMethod: 'cash',
    });
    expect(dAction).toEqual({
      type: 'set_delivery_details',
      useSavedAddress: undefined,
      addressId: undefined,
      newAddressDetail: '88/9 รามอินทรา 57',
      stationId: undefined,
      paymentMethod: 'CASH',
      note: undefined,
    });

    const cAction = parseLiveFunctionCall('submit_confirmed_order', { confirmedByCustomer: true });
    expect(cAction).toEqual({ type: 'submit_confirmed_order', confirmedByCustomer: true });
  });

  it('กรอง ASR noise ภาษาต่างด้าว, คำนวณ rollover และสร้าง resumeContext ได้ถูกต้อง', () => {
    expect(isPureForeignScriptNoise('привет')).toBe(true);
    expect(isPureForeignScriptNoise('สั่งน้ำ 2 ถัง')).toBe(false);
    expect(isPureForeignScriptNoise('PromptPay 120')).toBe(false);
    expect(isFatalLiveCloseReason({ reason: 'API key invalid 403' })).toBe(true);
    expect(isFatalLiveCloseReason({ reason: 'normal closure' })).toBe(false);
    expect(shouldTriggerProactiveRollover({ socketAgeMs: 125_000, lastPromptTokens: 1000 })).toBe(true);
    expect(shouldTriggerProactiveRollover({ socketAgeMs: 30_000, lastPromptTokens: 16_000 })).toBe(true);
    expect(shouldTriggerProactiveRollover({ socketAgeMs: 30_000, lastPromptTokens: 1000 })).toBe(false);

    let draft = createInitialVoiceOrderState(SNAPSHOT);
    expect(hasResumableVoiceSession(draft, [])).toBe(false);
    draft = applyVoiceOrderAction(draft, { type: 'set_cart_item', productId: 1, qty: 2 }, SNAPSHOT).next;
    expect(hasResumableVoiceSession(draft, [])).toBe(true);

    const ctx = buildVoiceResumeContext(draft, SNAPSHOT, [{ id: '1', sender: 'user', text: 'สั่งน้ำถัง 2 ถัง' }], 'น้องดริ้งก์');
    expect(ctx).toContain('น้ำอัลคาไลน์ถัง 20 ลิตร x2');
    expect(ctx).toContain('ที่อยู่จัดส่ง');
    expect(ctx).toContain('สั่งน้ำถัง 2 ถัง');
  });
});
