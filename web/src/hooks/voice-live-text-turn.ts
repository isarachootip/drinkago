import { voiceApi, VoiceSnapshot } from '../api/voice-api';
import { VoiceLogEntry } from '../domain/voice-call-state';
import { findNearestStationId, VoiceCreatedOrder, VoiceOrderDraft } from '../domain/voice-order-state';
import { dispatchVoiceLiveAction } from './voice-live-order-submit';

export async function runVoiceTextFallback(params: {
  text: string;
  customerUser: string;
  logs: VoiceLogEntry[];
  getDraft: () => VoiceOrderDraft;
  setDraft: (d: VoiceOrderDraft) => void;
  setSnapshot: (s: VoiceSnapshot) => void;
  getCreatedOrder: () => VoiceCreatedOrder | null;
  isSubmitting: () => boolean;
  onSubmitOrder: () => Promise<{ ok: true; order: VoiceCreatedOrder } | { ok: false; error: string }>;
  onOpenTrack: (orderId?: string) => void;
  pushLog: (sender: VoiceLogEntry['sender'], text: string, forceNew?: boolean) => void;
  onNotify: (msg: string) => void;
}): Promise<void> {
  try {
    const history = params.logs
      .filter((l) => l.sender === 'user' || l.sender === 'bot')
      .slice(-10)
      .map((l) => ({ role: l.sender === 'user' ? ('user' as const) : ('model' as const), text: l.text }));
    const res = await voiceApi.chat({ message: params.text, history }, params.customerUser);
    params.setSnapshot(res.snapshot);
    params.pushLog('bot', res.reply, true);
    for (const action of res.actions) {
      await dispatchVoiceLiveAction({
        action,
        customerUser: params.customerUser,
        snapshot: res.snapshot,
        getDraft: params.getDraft,
        setDraft: params.setDraft,
        getCreatedOrder: params.getCreatedOrder,
        isSubmitting: params.isSubmitting,
        onSubmitOrder: params.onSubmitOrder,
        onOpenTrack: params.onOpenTrack,
        onSystemNote: (note) => {
          params.pushLog('system', note, true);
          params.onNotify(note);
        },
      });
    }
  } catch (err) {
    params.onNotify(err instanceof Error ? err.message : 'ส่งข้อความไม่สำเร็จ');
  }
}

export function requestBrowserGpsForDraft(params: {
  snapshot: VoiceSnapshot | null;
  getDraft: () => VoiceOrderDraft;
  setDraft: (d: VoiceOrderDraft) => void;
  onNotify: (msg: string) => void;
}): void {
  if (!navigator.geolocation) {
    params.onNotify('อุปกรณ์นี้ไม่รองรับ GPS');
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      const draft = params.getDraft();
      const nearest = findNearestStationId(lat, lng, params.snapshot?.stations ?? []);
      params.setDraft({ ...draft, lat, lng, stationId: nearest ?? draft.stationId });
      params.onNotify('ปักหมุดพิกัด GPS ปัจจุบันเรียบร้อยแล้วครับ');
    },
    () => params.onNotify('ไม่สามารถดึงพิกัด GPS ได้ กรุณาอนุญาตตำแหน่งในเบราว์เซอร์'),
    { enableHighAccuracy: true, timeout: 8000 },
  );
}
