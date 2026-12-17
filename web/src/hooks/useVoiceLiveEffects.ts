import { useEffect } from 'react';
import { MicMode, VoiceLogEntry } from '../domain/voice-call-state';
import { VoiceCreatedOrder, VoiceOrderDraft } from '../domain/voice-order-state';
import { hasResumableVoiceSession, saveVoiceSnapshot } from '../domain/voice-recovery';
import { VoiceLiveRefs } from './voice-live-connector';

export function useVoiceLiveEffects(params: {
  customerUser: string;
  refs: React.MutableRefObject<VoiceLiveRefs>;
  draft: VoiceOrderDraft;
  logs: VoiceLogEntry[];
  createdOrder: VoiceCreatedOrder | null;
  isConnected: boolean;
  micMode: MicMode;
  pttActive: boolean;
  isMuted: boolean;
  setMicLevel: (level: number) => void;
  setRemainingSec: (updater: number | ((cur: number) => number)) => void;
  disconnect: (reason?: string, keepOrdered?: boolean) => void;
  loadBootstrap: () => Promise<void>;
  closeResources: () => void;
}) {
  const {
    customerUser, refs, draft, logs, createdOrder, isConnected, micMode, pttActive, isMuted,
    setMicLevel, setRemainingSec, disconnect, loadBootstrap, closeResources,
  } = params;

  useEffect(() => {
    void loadBootstrap();
    return () => { refs.current.closingByUser = true; closeResources(); };
  }, [loadBootstrap, closeResources, refs]);

  useEffect(() => {
    if (!createdOrder && hasResumableVoiceSession(draft, logs)) {
      saveVoiceSnapshot(customerUser, draft, logs);
    }
  }, [customerUser, draft, logs, createdOrder]);

  useEffect(() => {
    if (!isConnected || !refs.current.mic) return;
    const muted = micMode === 'PTT' ? !pttActive : isMuted;
    refs.current.mic.setMuted(muted);
    if (muted) setMicLevel(0);
  }, [micMode, pttActive, isMuted, isConnected, refs, setMicLevel]);

  useEffect(() => {
    if (!isConnected) return;
    const timer = window.setInterval(() => {
      setRemainingSec((cur) => {
        if (cur <= 1) { disconnect('หมดเวลาสนทนาอัตโนมัติแล้วครับ'); return 0; }
        return cur - 1;
      });
      if (Date.now() - refs.current.lastActivity > refs.current.silenceSec * 1000) {
        disconnect('วางสายอัตโนมัติเนื่องจากไม่มีเสียงสนทนา');
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isConnected, disconnect, refs, setRemainingSec]);
}
