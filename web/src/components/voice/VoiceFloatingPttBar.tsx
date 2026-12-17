import React from 'react';
import { isVoiceCallActive, MicMode, VoiceCallStatus } from '../../domain/voice-call-state';
import { IconMic, IconMicOff } from '../icons/Icons';

interface Props {
  status: VoiceCallStatus;
  micMode: MicMode;
  pttActive: boolean;
  isMuted: boolean;
  hasResumableSession: boolean;
  onStart: () => void;
  onHoldTalk: (holding: boolean) => void;
  onToggleMute: () => void;
}

export const VoiceFloatingPttBar: React.FC<Props> = ({
  status,
  micMode,
  pttActive,
  isMuted,
  hasResumableSession,
  onStart,
  onHoldTalk,
  onToggleMute,
}) => {
  const isActive = isVoiceCallActive(status);
  const isBusy = status === 'connecting' || status === 'submitting';
  const isPttActive = isActive && micMode === 'PTT';

  const label = isBusy
    ? 'กำลังเชื่อมต่อ...'
    : isPttActive
      ? pttActive
        ? 'ปล่อยมือเพื่อส่ง'
        : 'กดค้างพูด'
      : isActive
        ? isMuted
          ? 'เปิดไมค์'
          : 'ปิดไมค์'
        : hasResumableSession
          ? 'คุยต่อ'
          : 'กดเพื่อคุย';

  const fabClass = pttActive
    ? 'ilife-ptt-fab ilife-ptt-fab--holding'
    : isActive && micMode === 'AUTO' && isMuted
      ? 'ilife-ptt-fab ilife-ptt-fab--muted'
      : 'ilife-ptt-fab';

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10, paddingTop: 4 }}>
      <span
        style={{
          padding: '6px 13px',
          borderRadius: 999,
          background: pttActive ? '#ECFDF5' : 'rgba(255, 255, 255, 0.94)',
          border: `1px solid ${pttActive ? '#6EE7B7' : '#BAE6FD'}`,
          color: pttActive ? '#047857' : '#0F2942',
          fontSize: 12,
          fontWeight: 700,
          boxShadow: '0 4px 12px rgba(2, 132, 199, 0.1)',
          userSelect: 'none',
        }}
      >
        {label}
      </span>

      <button
        type="button"
        disabled={isBusy}
        aria-label={label}
        className={fabClass}
        onClick={isPttActive ? undefined : isActive ? onToggleMute : onStart}
        onPointerDown={
          isPttActive
            ? (e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                onHoldTalk(true);
              }
            : undefined
        }
        onPointerUp={isPttActive ? () => onHoldTalk(false) : undefined}
        onPointerCancel={isPttActive ? () => onHoldTalk(false) : undefined}
        onLostPointerCapture={isPttActive ? () => onHoldTalk(false) : undefined}
        onContextMenu={(e) => e.preventDefault()}
      >
        {isActive && micMode === 'AUTO' && isMuted ? <IconMicOff size={23} /> : <IconMic size={23} />}
      </button>
    </div>
  );
};
