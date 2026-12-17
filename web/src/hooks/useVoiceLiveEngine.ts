import { useCallback, useRef, useState } from 'react';
import { PublicVoiceConfig, voiceApi, VoiceSnapshot } from '../api/voice-api';
import { appendVoiceLog, isVoiceCallActive, MicMode, VoiceCallStatus, VoiceLogEntry } from '../domain/voice-call-state';
import {
  applySavedAddressToDraft,
  createInitialVoiceOrderState,
  VoiceCreatedOrder,
  VoiceOrderDraft,
} from '../domain/voice-order-state';
import {
  buildVoiceTranscriptSummary,
  clearVoiceSnapshot,
  hasResumableVoiceSession,
  loadVoiceSnapshot,
  VOICE_TURN_WATCHDOG_MS,
} from '../domain/voice-recovery';
import { useVoiceLiveEffects } from './useVoiceLiveEffects';
import { openVoiceLiveConnection, VoiceLiveRefs } from './voice-live-connector';
import { submitVoiceDraftOrder } from './voice-live-order-submit';
import { requestBrowserGpsForDraft, runVoiceTextFallback } from './voice-live-text-turn';

export interface VoiceLiveEngineOptions {
  customerUser: string;
  onOpenTrack: (orderId?: string) => void;
  onNotify: (msg: string) => void;
}

export function useVoiceLiveEngine({ customerUser, onOpenTrack, onNotify }: VoiceLiveEngineOptions) {
  const [publicConfig, setPublicConfig] = useState<PublicVoiceConfig | null>(null);
  const [snapshot, setSnapshot] = useState<VoiceSnapshot | null>(null);
  const [externalLinks, setExternalLinks] = useState<{ url: string; liffUrl: string | null; lineOaUrl: string } | null>(null);
  const [status, setStatus] = useState<VoiceCallStatus>('idle');
  const [activeModel, setActiveModel] = useState<string | null>(null);
  const [micMode, setMicMode] = useState<MicMode>('PTT');
  const [pttActive, setPttActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [remainingSec, setRemainingSec] = useState(0);
  const [logs, setLogs] = useState<VoiceLogEntry[]>([]);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [draft, setDraftState] = useState<VoiceOrderDraft>(() => createInitialVoiceOrderState(null));
  const [createdOrder, setCreatedOrder] = useState<VoiceCreatedOrder | null>(null);
  const watchdogRef = useRef<number | null>(null);

  const refs = useRef<VoiceLiveRefs>({
    ws: null, mic: null, player: null, setupReady: false, startNewBubble: true, closingByUser: false,
    submitting: false, recoveryAttempts: 0, socketOpenedAt: 0, lastPromptTokens: 0, lastActivity: Date.now(),
    silenceSec: 60, maxDurationSec: 600, snapshot: null, draft, logs: [], createdOrder: null,
    botName: 'น้องดริ้งก์', micMode: 'PTT', pttActive: false, isMuted: false,
  });

  Object.assign(refs.current, {
    snapshot, draft, logs, createdOrder, micMode, pttActive, isMuted,
    botName: publicConfig?.botName || 'น้องดริ้งก์',
  });

  const isConnected = isVoiceCallActive(status);

  const setDraft = useCallback((next: VoiceOrderDraft) => {
    refs.current.draft = next;
    setDraftState(next);
  }, []);

  const pushLog = useCallback((sender: VoiceLogEntry['sender'], text: string, forceNew = false) => {
    setLogs((prev) => {
      const next = appendVoiceLog(prev, sender, text, forceNew || refs.current.startNewBubble);
      refs.current.logs = next;
      return next;
    });
    if (sender !== 'system') refs.current.startNewBubble = false;
  }, []);

  const clearWatchdog = useCallback(() => {
    if (watchdogRef.current !== null) { window.clearTimeout(watchdogRef.current); watchdogRef.current = null; }
  }, []);

  const closeResources = useCallback(() => {
    clearWatchdog();
    refs.current.setupReady = false;
    refs.current.mic?.stop(); refs.current.mic = null;
    refs.current.player?.close(); refs.current.player = null;
    if (refs.current.ws) { try { refs.current.ws.close(); } catch { /* ignore */ } refs.current.ws = null; }
    setPttActive(false); setMicLevel(0);
  }, [clearWatchdog]);

  const loadBootstrap = useCallback(async () => {
    const [pub, snap, links] = await Promise.all([
      voiceApi.getPublic().catch(() => null),
      voiceApi.getMyStatus(customerUser).catch(() => null),
      voiceApi.getExternalLink(customerUser).catch(() => null),
    ]);
    if (pub) setPublicConfig(pub);
    if (links) setExternalLinks(links);
    if (snap) {
      setSnapshot(snap); refs.current.snapshot = snap;
      const saved = loadVoiceSnapshot(customerUser);
      if (saved) {
        setDraft({ ...saved.draft, stationId: saved.draft.stationId ?? snap.defaultStationId ?? snap.stations[0]?.id ?? null });
        setLogs(saved.logs); refs.current.logs = saved.logs;
      } else {
        setDraft(createInitialVoiceOrderState(snap));
      }
    }
  }, [customerUser, setDraft]);

  const disconnect = useCallback((reason?: string, keepOrdered = false) => {
    refs.current.closingByUser = true;
    closeResources();
    setIsMuted(false); setRemainingSec(0); setStatus(keepOrdered ? 'ordered' : 'idle');
    if (reason) pushLog('system', reason, true);
    if (!keepOrdered && !refs.current.createdOrder) {
      const summary = buildVoiceTranscriptSummary(refs.current.logs, refs.current.botName);
      if (summary) {
        const ch = /\bLine\//i.test(navigator.userAgent) ? 'LINE' : 'WEB';
        void voiceApi.logInboxSummary({ channel: ch, summary }, customerUser).catch(() => {});
      }
    }
  }, [closeResources, customerUser, pushLog]);

  useVoiceLiveEffects({
    customerUser, refs, draft, logs, createdOrder, isConnected, micMode, pttActive, isMuted,
    setMicLevel, setRemainingSec, disconnect, loadBootstrap, closeResources,
  });

  const runSubmitOrder = useCallback(async () => {
    if (refs.current.submitting) return { ok: false as const, error: 'กำลังสร้างออเดอร์อยู่ครับ' };
    refs.current.submitting = true;
    setStatus('submitting'); setErrorText(null);
    pushLog('system', 'กำลังสร้างออเดอร์ให้นะครับ กรุณารอสักครู่...', true);
    const ch = /\bLine\//i.test(navigator.userAgent) ? 'LINE' : 'WEB';
    const res = await submitVoiceDraftOrder({
      customerUser, draft: refs.current.draft, logs: refs.current.logs, botName: refs.current.botName, channel: ch,
    });
    refs.current.submitting = false;
    if (!res.ok) {
      setErrorText(res.error); setStatus(refs.current.ws?.readyState === WebSocket.OPEN ? 'listening' : 'idle');
      onNotify(res.error); return res;
    }
    refs.current.createdOrder = res.order; setCreatedOrder(res.order); clearVoiceSnapshot();
    onNotify(`เปิดออเดอร์ #${res.order.code} สำเร็จแล้วครับ!`);
    disconnect(`ยืนยันเปิดออเดอร์ #${res.order.code} เรียบร้อยแล้วครับ`, true);
    return res;
  }, [customerUser, disconnect, onNotify, pushLog]);

  const connectInternal = useCallback((opts?: { isRecovery?: boolean; isRollover?: boolean }) => {
    setIsMuted(false); setPttActive(false);
    void openVoiceLiveConnection({
      customerUser, refs: refs.current, closeResources, clearWatchdog, setSnapshot, setActiveModel,
      setDraft, setStatus, setRemainingSec, setMicLevel, setErrorText, pushLog, onSubmitOrder: runSubmitOrder,
      onOpenTrack, onNotify, reconnect: (nextOpts) => connectInternal(nextOpts),
    }, opts);
  }, [clearWatchdog, closeResources, customerUser, onNotify, onOpenTrack, pushLog, runSubmitOrder, setDraft]);

  const armWatchdog = useCallback(() => {
    clearWatchdog();
    watchdogRef.current = window.setTimeout(() => {
      if (refs.current.ws?.readyState === WebSocket.OPEN && refs.current.setupReady) connectInternal({ isRecovery: true });
    }, VOICE_TURN_WATCHDOG_MS);
  }, [clearWatchdog, connectInternal]);

  const setHoldToTalk = useCallback((holding: boolean) => {
    if (!isConnected) return;
    setPttActive(holding);
    if (holding) { refs.current.player?.stopAll(); refs.current.lastActivity = Date.now(); }
    else if (refs.current.ws?.readyState === WebSocket.OPEN) {
      refs.current.ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } })); armWatchdog();
    }
  }, [armWatchdog, isConnected]);

  const finishSpeaking = useCallback(() => {
    if (refs.current.ws?.readyState === WebSocket.OPEN) {
      refs.current.ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
      refs.current.lastActivity = Date.now(); armWatchdog();
    }
  }, [armWatchdog]);

  const sendTextInCall = useCallback(async (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    refs.current.lastActivity = Date.now(); refs.current.startNewBubble = true;
    pushLog('user', clean, true); refs.current.startNewBubble = true;
    if (refs.current.ws?.readyState === WebSocket.OPEN) {
      refs.current.ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: clean }] }], turnComplete: true } }));
      armWatchdog(); return;
    }
    await runVoiceTextFallback({
      text: clean, customerUser, logs: refs.current.logs, getDraft: () => refs.current.draft, setDraft,
      setSnapshot: (s) => { setSnapshot(s); refs.current.snapshot = s; },
      getCreatedOrder: () => refs.current.createdOrder, isSubmitting: () => refs.current.submitting,
      onSubmitOrder: runSubmitOrder, onOpenTrack, pushLog, onNotify,
    });
  }, [armWatchdog, customerUser, onNotify, onOpenTrack, pushLog, runSubmitOrder, setDraft]);

  const resetSession = useCallback(() => {
    disconnect(); refs.current.createdOrder = null; setCreatedOrder(null); setErrorText(null);
    setDraft(createInitialVoiceOrderState(refs.current.snapshot)); setLogs([]); refs.current.logs = []; clearVoiceSnapshot();
  }, [disconnect, setDraft]);

  return {
    publicConfig, snapshot, externalLinks, status, activeModel, isConnected, micMode, setMicMode,
    pttActive, isMuted, micLevel, remainingSec, logs, errorText, draft, createdOrder,
    hasResumableSession: !createdOrder && hasResumableVoiceSession(draft, logs),
    startCall: () => { if (refs.current.createdOrder) resetSession(); connectInternal(); },
    refreshSession: () => connectInternal({ isRollover: true }), disconnect, resetSession,
    setHoldToTalk, toggleMute: () => setIsMuted((m) => !m), finishSpeaking, sendTextInCall,
    applySavedAddress: (id?: string) => setDraft(applySavedAddressToDraft(refs.current.draft, refs.current.snapshot, id)),
    pinCurrentGps: () => requestBrowserGpsForDraft({ snapshot: refs.current.snapshot, getDraft: () => refs.current.draft, setDraft, onNotify }),
    updateDraft: (p: Partial<VoiceOrderDraft>) => setDraft({ ...refs.current.draft, ...p }),
    submitOrderManual: runSubmitOrder, reloadSnapshot: loadBootstrap,
  };
}

export type VoiceLiveEngine = ReturnType<typeof useVoiceLiveEngine>;
