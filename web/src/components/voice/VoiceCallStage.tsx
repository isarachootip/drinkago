import React from 'react';
import { formatCountdown } from '../../domain/voice-actions';
import {
  isVoiceCallActive,
  MicMode,
  PhoneButtonVisual,
  resolvePhoneButtonState,
  resolveVoiceStatusCopy,
  VoiceCallStatus,
} from '../../domain/voice-call-state';
import { useI18n } from '../../i18n/I18nContext';
import { IconGlobe, IconMic, IconMicOff, IconPhone, IconPhoneOff, IconSend, IconVolume } from '../icons/Icons';

interface Props {
  botName: string;
  status: VoiceCallStatus;
  micMode: MicMode;
  pttActive: boolean;
  isMuted: boolean;
  micLevel: number;
  remainingSec: number;
  errorText: string | null;
  externalUrl?: string | null;
  onStartCall: () => void;
  onHangUp: () => void;
  onMicModeChange: (mode: MicMode) => void;
  onHoldTalk: (holding: boolean) => void;
  onToggleMute: () => void;
  onFinishSpeaking: () => void;
  onSwitchToText: () => void;
}

const PHONE_STYLES: Record<PhoneButtonVisual, React.CSSProperties> = {
  disconnected: { background: 'linear-gradient(135deg, #EF4444 0%, #DC2626 100%)', boxShadow: '0 10px 26px rgba(220, 38, 38, 0.34)' },
  connecting: { background: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)', boxShadow: '0 10px 24px rgba(217, 119, 6, 0.32)' },
  ready: { background: 'linear-gradient(135deg, #22C55E 0%, #16A34A 100%)', boxShadow: '0 10px 28px rgba(22, 163, 74, 0.38)' },
  holding: { background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)', boxShadow: '0 0 0 8px rgba(16, 185, 129, 0.28), 0 12px 30px rgba(5, 150, 105, 0.48)', transform: 'scale(1.07)' },
  speaking: { background: 'linear-gradient(135deg, #10B981 0%, #0D9488 100%)', boxShadow: '0 10px 28px rgba(13, 148, 136, 0.4)' },
  muted: { background: '#475569', boxShadow: '0 0 0 4px rgba(239, 68, 68, 0.35)' },
};

export const VoiceCallStage: React.FC<Props> = ({
  botName, status, micMode, pttActive, isMuted, micLevel, remainingSec, errorText, externalUrl,
  onStartCall, onHangUp, onMicModeChange, onHoldTalk, onToggleMute, onFinishSpeaking, onSwitchToText,
}) => {
  const { t } = useI18n();
  const active = isVoiceCallActive(status);
  const connecting = status === 'connecting';
  const lowTime = active && remainingSec > 0 && remainingSec <= 30;
  const micPercent = Math.round(Math.min(100, micLevel * 100));
  const micOff = micMode === 'PTT' ? !pttActive : isMuted;
  const btn = resolvePhoneButtonState({ status, micMode, pttActive, isMuted, botName });
  const copy = resolveVoiceStatusCopy({ status, micMode, pttActive, isMuted, botName });
  const isPtt = btn.action === 'PTT_HOLD';
  const ringClass = btn.visual === 'holding' ? 'dg-voice-ring-hold' : btn.visual === 'ready' || btn.visual === 'speaking' ? 'dg-voice-ring-live' : '';

  const handlePrimaryClick = () => {
    if (btn.action === 'CONNECT') onStartCall();
    else if (btn.action === 'TOGGLE_MUTE') onToggleMute();
  };

  return (
    <div className="dg-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
      <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 12 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: active ? '#15803D' : connecting ? '#B45309' : '#B91C1C' }}>
          <span style={{ width: 9, height: 9, borderRadius: '50%', background: active ? '#16A34A' : connecting ? '#F59E0B' : '#DC2626' }} />
          <span>{active ? 'ต่อสายแล้ว' : connecting ? 'กำลังต่อสาย...' : 'ยังไม่ต่อสาย'}</span>
        </span>
        {active && (
          <span className="dg-num" style={{ padding: '2px 10px', borderRadius: 999, fontSize: 12, fontWeight: 700, background: lowTime ? '#FEF3C7' : '#ECFDF5', color: lowTime ? '#B45309' : '#15803D', border: `1px solid ${lowTime ? '#FCD34D' : '#A7F3D0'}` }}>
            เหลือ {formatCountdown(remainingSec)}
          </span>
        )}
      </div>

      <button
        type="button" disabled={btn.disabled} aria-label={btn.ariaLabel} className={ringClass}
        onClick={isPtt ? undefined : handlePrimaryClick}
        onPointerDown={isPtt ? (e) => { e.currentTarget.setPointerCapture(e.pointerId); onHoldTalk(true); } : undefined}
        onPointerUp={isPtt ? () => onHoldTalk(false) : undefined}
        onPointerCancel={isPtt ? () => onHoldTalk(false) : undefined}
        onLostPointerCapture={isPtt ? () => onHoldTalk(false) : undefined}
        onContextMenu={isPtt ? (e) => e.preventDefault() : undefined}
        style={{
          width: 104, height: 104, borderRadius: '50%', border: 'none', color: '#FFFFFF',
          cursor: btn.disabled ? 'wait' : 'pointer', display: 'grid', placeItems: 'center',
          userSelect: 'none', touchAction: 'none', transition: 'transform 0.14s ease, background 0.2s ease',
          ...PHONE_STYLES[btn.visual],
        }}
      >
        {btn.visual === 'holding' ? <IconMic size={40} />
          : btn.visual === 'speaking' ? <IconVolume size={38} />
          : btn.visual === 'muted' ? <IconMicOff size={36} />
          : <IconPhone size={38} />}
      </button>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxWidth: 340 }}>
        <span style={{ display: 'inline-block', alignSelf: 'center', padding: '3px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, background: active ? (btn.visual === 'muted' ? '#FEF2F2' : '#ECFDF5') : connecting ? '#FFFBEB' : '#FEF2F2', color: active ? (btn.visual === 'muted' ? '#B91C1C' : '#047857') : connecting ? '#B45309' : '#B91C1C' }}>
          {btn.caption}
        </span>
        <div style={{ fontSize: 15.5, fontWeight: 700, color: '#0F172A', marginTop: 2 }}>{copy.headline}</div>
        <div style={{ fontSize: 12.5, color: '#475569', lineHeight: 1.5 }}>{copy.subline}</div>
      </div>

      {active && (
        <div style={{ width: '100%', maxWidth: 320, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#64748B' }}>
            <span>{botName}</span>
            <span className="dg-num">{micOff ? 'ปิดไมค์อยู่' : `ไมค์ ${micPercent}%`}</span>
          </div>
          <div style={{ height: 6, width: '100%', borderRadius: 999, background: '#E2E8F0', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${micOff ? 0 : micPercent}%`, background: '#16A34A', transition: 'width 75ms linear' }} />
          </div>
        </div>
      )}

      <div style={{ width: '100%', maxWidth: 320, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 2 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#475569' }}>โหมดไมค์</span>
        <select aria-label="เลือกโหมดไมโครโฟน" value={micMode} onChange={(e) => onMicModeChange(e.target.value as MicMode)} style={{ flex: 1, maxWidth: 220, minHeight: 36, padding: '0 10px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 12.5, fontWeight: 600, background: '#FFFFFF' }}>
          <option value="PTT">{t('voiceMicModePtt')}</option>
          <option value="AUTO">{t('voiceMicModeAuto')}</option>
        </select>
      </div>

      {(active || connecting) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', width: '100%' }}>
          {active && micMode === 'AUTO' && (
            <>
              <button type="button" onClick={onFinishSpeaking} className="dg-btn-icon" style={{ minHeight: 38, padding: '0 14px', borderRadius: 999, border: 'none', background: '#16A34A', color: '#FFFFFF', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                <IconSend size={14} /><span>พูดจบแล้ว (ให้ตอบเลย)</span>
              </button>
              <button type="button" onClick={onToggleMute} className="dg-btn-icon" style={{ minHeight: 38, padding: '0 14px', borderRadius: 999, border: '1px solid #CBD5E1', background: '#F8FAFC', color: '#0F172A', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
                {isMuted ? <IconMic size={14} /> : <IconMicOff size={14} />}
                <span>{isMuted ? 'เปิดไมค์' : 'ปิดไมค์'}</span>
              </button>
            </>
          )}
          <button type="button" onClick={onHangUp} className="dg-btn-icon" style={{ minHeight: 40, padding: '0 20px', borderRadius: 999, border: 'none', background: '#DC2626', color: '#FFFFFF', fontSize: 13, fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(220,38,38,0.28)' }}>
            <IconPhoneOff size={15} /><span>{connecting ? 'ยกเลิก' : t('voiceHangupBtn')}</span>
          </button>
        </div>
      )}

      {errorText && (
        <div style={{ width: '100%', padding: 12, borderRadius: 10, background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: 12.5, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div>{errorText}</div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            {externalUrl && (
              <a href={externalUrl} target="_blank" rel="noopener noreferrer" className="dg-btn-icon" style={{ padding: '7px 12px', borderRadius: 8, background: '#0F172A', color: '#FFFFFF', textDecoration: 'none', fontSize: 12, fontWeight: 600 }}>
                <IconGlobe size={14} /><span>เปิดไมค์ใน Safari / Chrome</span>
              </a>
            )}
            <button type="button" onClick={onSwitchToText} style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid #B91C1C', background: '#FFFFFF', color: '#B91C1C', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
              {t('voiceSwitchToTextBtn')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
