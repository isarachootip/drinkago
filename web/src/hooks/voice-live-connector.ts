import { voiceApi, VoiceSnapshot } from '../api/voice-api';
import { createPcmPlayer, MicCaptureController, PcmAudioPlayer, startMicCapture } from '../domain/pcm-audio';
import { isVoiceCallActive, MicMode, VoiceCallStatus, VoiceLogEntry } from '../domain/voice-call-state';
import { processLiveServerMessage } from '../domain/voice-live-protocol';
import { VoiceCreatedOrder, VoiceOrderDraft } from '../domain/voice-order-state';
import {
  buildVoiceResumeContext,
  hasResumableVoiceSession,
  isFatalLiveCloseReason,
  MAX_VOICE_AUTO_RECOVERY_ATTEMPTS,
  shouldTriggerProactiveRollover,
} from '../domain/voice-recovery';
import { dispatchVoiceLiveAction } from './voice-live-order-submit';

const WS_BASE =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained';
const GREETING_NEW = 'เริ่มทักทายลูกค้าสั้นๆ เป็นภาษาไทยตอนนี้เลยครับ';
const GREETING_RESUME = 'เชื่อมต่อสายต่อจากเดิมแล้ว ทักทายสั้นๆ 1 ประโยคและดำเนินการต่อจากขั้นตอนที่ค้างไว้ได้เลยครับ';

export interface VoiceLiveRefs {
  ws: WebSocket | null;
  mic: MicCaptureController | null;
  player: PcmAudioPlayer | null;
  setupReady: boolean;
  startNewBubble: boolean;
  closingByUser: boolean;
  submitting: boolean;
  recoveryAttempts: number;
  socketOpenedAt: number;
  lastPromptTokens: number;
  lastActivity: number;
  silenceSec: number;
  maxDurationSec: number;
  snapshot: VoiceSnapshot | null;
  draft: VoiceOrderDraft;
  logs: VoiceLogEntry[];
  createdOrder: VoiceCreatedOrder | null;
  botName: string;
  micMode: MicMode;
  pttActive: boolean;
  isMuted: boolean;
}

export interface ConnectVoiceCallbacks {
  customerUser: string;
  refs: VoiceLiveRefs;
  closeResources: () => void;
  clearWatchdog: () => void;
  setSnapshot: (s: VoiceSnapshot) => void;
  setActiveModel: (m: string) => void;
  setDraft: (d: VoiceOrderDraft) => void;
  setStatus: (updater: VoiceCallStatus | ((cur: VoiceCallStatus) => VoiceCallStatus)) => void;
  setRemainingSec: (updater: number | ((cur: number) => number)) => void;
  setMicLevel: (level: number) => void;
  setErrorText: (msg: string | null) => void;
  pushLog: (sender: VoiceLogEntry['sender'], text: string, forceNew?: boolean) => void;
  onSubmitOrder: () => Promise<{ ok: true; order: VoiceCreatedOrder } | { ok: false; error: string }>;
  onOpenTrack: (orderId?: string) => void;
  onNotify: (msg: string) => void;
  reconnect: (opts: { isRecovery?: boolean; isRollover?: boolean }) => void;
}

export async function openVoiceLiveConnection(
  cb: ConnectVoiceCallbacks,
  opts?: { isRecovery?: boolean; isRollover?: boolean },
): Promise<void> {
  const { refs } = cb;
  refs.closingByUser = false;
  cb.setErrorText(null);
  cb.setMicLevel(0);
  cb.setStatus('connecting');
  cb.closeResources();
  refs.startNewBubble = true;

  const shouldResume = Boolean(opts?.isRecovery || opts?.isRollover || hasResumableVoiceSession(refs.draft, refs.logs));
  const resumeContext = shouldResume
    ? buildVoiceResumeContext(refs.draft, refs.snapshot, refs.logs, refs.botName)
    : undefined;

  try {
    const session = await voiceApi.createSession(cb.customerUser, { resumeContext });
    refs.snapshot = session.snapshot;
    cb.setSnapshot(session.snapshot);
    cb.setActiveModel(session.model);
    if (!refs.draft.stationId && session.snapshot.defaultStationId) {
      cb.setDraft({ ...refs.draft, stationId: session.snapshot.defaultStationId });
    }
    refs.silenceSec = session.silenceTimeoutSec;
    refs.maxDurationSec = session.maxDurationSec;
    refs.botName = session.botName;
    refs.lastActivity = Date.now();
    refs.lastPromptTokens = 0;

    refs.player = createPcmPlayer((speaking) => {
      cb.setStatus((cur) => (isVoiceCallActive(cur) ? (speaking ? 'speaking' : 'listening') : cur));
    });
    refs.mic = await startMicCapture((b64, hasVoice, level) => {
      if (!refs.setupReady) return;
      cb.setMicLevel(level);
      if (hasVoice) refs.lastActivity = Date.now();
      if (refs.ws?.readyState === WebSocket.OPEN) {
        refs.ws.send(JSON.stringify({ realtimeInput: { audio: { mimeType: 'audio/pcm;rate=16000', data: b64 } } }));
      }
    }, true);

    const ws = new WebSocket(`${WS_BASE}?access_token=${encodeURIComponent(session.token)}`);
    refs.ws = ws;

    ws.onopen = () => {
      refs.socketOpenedAt = Date.now();
      ws.send(JSON.stringify({ setup: { model: session.model.startsWith('models/') ? session.model : `models/${session.model}` } }));
    };

    ws.onmessage = async (ev) => {
      const raw = typeof ev.data === 'string' ? ev.data : ev.data instanceof Blob ? await ev.data.text() : '';
      if (!raw) return;
      await processLiveServerMessage(raw, {
        customerUser: cb.customerUser,
        ws: refs.ws,
        player: refs.player,
        onAction: (action) =>
          dispatchVoiceLiveAction({
            action,
            customerUser: cb.customerUser,
            snapshot: refs.snapshot,
            getDraft: () => refs.draft,
            setDraft: cb.setDraft,
            getCreatedOrder: () => refs.createdOrder,
            isSubmitting: () => refs.submitting,
            onSubmitOrder: cb.onSubmitOrder,
            onOpenTrack: cb.onOpenTrack,
            onSystemNote: (note) => { cb.pushLog('system', note, true); cb.onNotify(note); },
          }),
        onSetupComplete: () => {
          if (refs.setupReady) return;
          refs.setupReady = true;
          refs.recoveryAttempts = 0;
          refs.lastActivity = Date.now();
          cb.setRemainingSec((cur) => (cur > 0 && (opts?.isRecovery || opts?.isRollover) ? cur : refs.maxDurationSec));
          cb.setStatus('listening');
          refs.mic?.setMuted(refs.micMode === 'PTT' ? !refs.pttActive : refs.isMuted);
          cb.pushLog(
            'system',
            opts?.isRollover
              ? 'รีเฟรชสายอัตโนมัติเรียบร้อย คุยต่อได้เลยครับ'
              : `เชื่อมต่อสายคุยสดกับ${refs.botName}แล้ว พูดสั่งน้ำดื่มได้เลยครับ`,
            true,
          );
          if (refs.ws?.readyState === WebSocket.OPEN && !opts?.isRollover) {
            refs.ws.send(JSON.stringify({
              clientContent: { turns: [{ role: 'user', parts: [{ text: shouldResume ? GREETING_RESUME : GREETING_NEW }] }], turnComplete: true },
            }));
          }
        },
        onActivity: () => { refs.lastActivity = Date.now(); cb.clearWatchdog(); },
        onModelTurnDone: () => {
          cb.clearWatchdog();
          if (shouldTriggerProactiveRollover({ socketAgeMs: Date.now() - refs.socketOpenedAt, lastPromptTokens: refs.lastPromptTokens })) {
            cb.reconnect({ isRollover: true });
          }
        },
        onStartNewBubble: () => { refs.startNewBubble = true; },
        onUsageMetadata: (tokens) => { refs.lastPromptTokens = tokens; },
        onLog: cb.pushLog,
      });
    };

    ws.onerror = () => { cb.setErrorText('การเชื่อมต่อเสียงขัดข้อง กำลังพยายามกู้คืนสาย...'); };
    ws.onclose = (ev) => {
      if (refs.closingByUser || refs.createdOrder) return;
      if (!isFatalLiveCloseReason(ev) && refs.recoveryAttempts < MAX_VOICE_AUTO_RECOVERY_ATTEMPTS) {
        refs.recoveryAttempts += 1;
        cb.pushLog('system', `สายหลุดชั่วคราว กำลังต่อสายใหม่ครั้งที่ ${refs.recoveryAttempts}...`, true);
        window.setTimeout(() => cb.reconnect({ isRecovery: true }), 800);
        return;
      }
      cb.closeResources();
      cb.setStatus('error');
      cb.setErrorText('สายสนทนาถูกตัดการเชื่อมต่อ กรุณากด "เชื่อมต่อคุยต่อจากเดิม" ได้เลยครับ');
    };
  } catch (err) {
    cb.closeResources();
    const msg = err instanceof Error ? err.message : 'ไม่สามารถเปิดไมโครโฟนหรือเชื่อมต่อได้';
    cb.setErrorText(msg);
    cb.setStatus('error');
    cb.onNotify(msg);
  }
}
