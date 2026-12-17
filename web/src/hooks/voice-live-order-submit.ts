import { voiceApi, VoiceCartAction, VoiceSnapshot } from '../api/voice-api';
import { VoiceLogEntry } from '../domain/voice-call-state';
import { LiveToolExecutionResult } from '../domain/voice-live-protocol';
import {
  applyVoiceOrderAction,
  calculateVoiceTotalSatang,
  getMissingVoiceOrderFields,
  getVoiceCartItems,
  MISSING_FIELD_LABELS,
  VoiceCreatedOrder,
  VoiceOrderDraft,
} from '../domain/voice-order-state';
import { buildVoiceTranscriptSummary } from '../domain/voice-recovery';

export async function submitVoiceDraftOrder(params: {
  customerUser: string;
  draft: VoiceOrderDraft;
  logs: VoiceLogEntry[];
  botName: string;
  channel: 'LINE' | 'WEB';
}): Promise<{ ok: true; order: VoiceCreatedOrder } | { ok: false; error: string }> {
  const missing = getMissingVoiceOrderFields(params.draft);
  if (missing.length > 0 || !params.draft.paymentMethod) {
    return { ok: false, error: `ข้อมูลยังไม่ครบ: ${missing.map((m) => MISSING_FIELD_LABELS[m]).join(', ')}` };
  }
  const items = getVoiceCartItems(params.draft);
  try {
    const res = await voiceApi.createOrder(
      {
        items,
        addressId: params.draft.addressId ?? undefined,
        newAddressDetail: params.draft.addressId ? undefined : params.draft.addressDetail.trim(),
        addressLabel: params.draft.addressLabel || undefined,
        lat: params.draft.lat ?? undefined,
        lng: params.draft.lng ?? undefined,
        stationId: params.draft.stationId ?? undefined,
        expectBagReturn: params.draft.expectBagReturn,
        paymentMethod: params.draft.paymentMethod,
        note: params.draft.note || 'สั่งผ่านห้องคุยเสียงสด ilife',
        channel: params.channel,
        transcriptSummary: buildVoiceTranscriptSummary(params.logs, params.botName) || undefined,
        pushToLine: true,
      },
      params.customerUser,
    );
    return {
      ok: true,
      order: {
        ...res.order,
        pushedToLine: res.pushedToLine,
        lineOaUrl: res.lineOaUrl,
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'สร้างคำสั่งซื้อไม่สำเร็จ กรุณาลองอีกครั้ง' };
  }
}

export async function dispatchVoiceLiveAction(params: {
  action: VoiceCartAction;
  customerUser: string;
  snapshot: VoiceSnapshot | null;
  getDraft: () => VoiceOrderDraft;
  setDraft: (next: VoiceOrderDraft) => void;
  getCreatedOrder: () => VoiceCreatedOrder | null;
  isSubmitting: () => boolean;
  onSubmitOrder: () => Promise<{ ok: true; order: VoiceCreatedOrder } | { ok: false; error: string }>;
  onOpenTrack: (orderId?: string) => void;
  onSystemNote: (note: string) => void;
}): Promise<LiveToolExecutionResult> {
  const { action, snapshot } = params;
  if (action.type === 'open_track_page') {
    params.onOpenTrack(action.orderId);
    return { ok: true, openedTrackPage: true };
  }

  if (action.type === 'submit_confirmed_order') {
    if (!action.confirmedByCustomer) {
      return { ok: false, error: 'ต้องทวนรายการและให้ลูกค้ายืนยันชัดเจนก่อนสร้างออเดอร์' };
    }
    const existing = params.getCreatedOrder();
    if (existing) {
      return {
        ok: true,
        orderCode: existing.code,
        deliveryOtp: existing.deliveryOtp,
        totalBaht: existing.totalSatang / 100,
        paymentMethod: existing.paymentMethod,
        note: 'สร้างออเดอร์นี้เรียบร้อยแล้ว แจ้งเลขคำสั่งซื้อและรหัส OTP ให้ลูกค้าได้เลย',
      };
    }
    if (params.isSubmitting()) {
      return { ok: true, inProgress: true, note: 'กำลังสร้างออเดอร์อยู่แล้วครับ กรุณารอสักครู่' };
    }
    const submitted = await params.onSubmitOrder();
    if (!submitted.ok) return { ok: false, error: submitted.error };
    return {
      ok: true,
      orderCode: submitted.order.code,
      deliveryOtp: submitted.order.deliveryOtp,
      totalBaht: submitted.order.totalSatang / 100,
      paymentMethod: submitted.order.paymentMethod,
      note: 'สร้างออเดอร์จริงเรียบร้อยแล้ว แจ้งเลขคำสั่งซื้อ รหัส OTP และชวนลูกค้าดูการ์ดด้านขวาหรือแชท LINE ได้เลย',
    };
  }

  const applied = applyVoiceOrderAction(params.getDraft(), action, snapshot);
  params.setDraft(applied.next);
  if (applied.summary) params.onSystemNote(applied.summary);
  const missingFields = getMissingVoiceOrderFields(applied.next);
  const totalBaht = calculateVoiceTotalSatang(applied.next, snapshot?.catalog ?? []) / 100;
  return {
    ok: true,
    note: applied.summary ?? 'อัปเดตเรียบร้อย',
    totalBaht,
    expectBagReturn: applied.next.expectBagReturn,
    hasAddress: Boolean(applied.next.addressId || applied.next.addressDetail.trim().length >= 4),
    paymentMethod: applied.next.paymentMethod,
    missingFields,
  };
}
