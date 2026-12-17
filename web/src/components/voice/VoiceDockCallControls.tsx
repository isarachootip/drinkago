import React from 'react';
import { isVoiceCallActive, MicMode, VoiceCallStatus } from '../../domain/voice-call-state';
import { IconRefresh } from '../icons/ActionIcons';
import { IconMic, IconMicOff, IconPhoneOff, IconSend } from '../icons/Icons';

interface Props {
  botName: string;
  status: VoiceCallStatus;
  micMode: MicMode;
  pttActive: boolean;
  isMuted: boolean;
  hasResumableSession: boolean;
  onStart: () => void;
  onEnd: () => void;
  onResetSession: () => void;
  onToggleMute: () => void;
  onSetMicMode: (mode: MicMode) => void;
  onHoldTalk: (holding: boolean) => void;
  onFinishSpeaking: () => void;
}

export const VoiceDockCallControls: React.FC<Props> = (props) => {
  const isActive = isVoiceCallActive(props.status);
  const isBusy = props.status === 'connecting' || props.status === 'submitting';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', width: '100%', maxWidth: 360, padding: 3, borderRadius: 12, background: '#F0F9FF', border: '1px solid #BAE6FD', gap: 4 }}>
        <button
          type="button"
          disabled={props.status === 'submitting'}
          onClick={() => props.onSetMicMode('PTT')}
          style={{
            minHeight: 34, borderRadius: 9, border: 'none', fontSize: 12, fontWeight: 700, cursor: 'pointer',
            background: props.micMode === 'PTT' ? '#0284C7' : 'transparent',
            color: props.micMode === 'PTT' ? '#FFFFFF' : '#475569',
          }}
        >
          กดค้างเพื่อพูด (แนะนำ)
        </button>
        <button
          type="button"
          disabled={props.status === 'submitting'}
          onClick={() => props.onSetMicMode('AUTO')}
          style={{
            minHeight: 34, borderRadius: 9, border: 'none', fontSize: 12, fontWeight: 700, cursor: 'pointer',
            background: props.micMode === 'AUTO' ? '#E11D8F' : 'transparent',
            color: props.micMode === 'AUTO' ? '#FFFFFF' : '#475569',
          }}
        >
          เปิดไมค์อัตโนมัติ (Auto)
        </button>
      </div>

      {!isActive && !isBusy ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <button type="button" onClick={props.onStart} className="ilife-btn-primary" style={{ minHeight: 46, padding: '0 24px', fontSize: 14.5 }}>
            <IconMic size={16} />
            <span>
              {props.status === 'ordered'
                ? 'เริ่มสั่งออเดอร์ใหม่'
                : props.hasResumableSession
                  ? 'เชื่อมต่อคุยต่อจากเดิม'
                  : `เริ่มคุยเสียงกับ${props.botName}`}
            </span>
          </button>
          {props.hasResumableSession && (
            <button
              type="button"
              onClick={props.onResetSession}
              className="dg-btn-icon"
              style={{ minHeight: 42, padding: '0 14px', borderRadius: 999, border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#475569', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}
            >
              <IconRefresh size={13} />
              <span>เริ่มใหม่</span>
            </button>
          )}
        </div>
      ) : props.micMode === 'PTT' ? (
        <div style={{ width: '100%', maxWidth: 380, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            disabled={!isActive}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); props.onHoldTalk(true); }}
            onPointerUp={() => props.onHoldTalk(false)}
            onPointerCancel={() => props.onHoldTalk(false)}
            onLostPointerCapture={() => props.onHoldTalk(false)}
            onContextMenu={(e) => e.preventDefault()}
            style={{
              width: '100%', minHeight: 50, borderRadius: 999, border: 'none', fontSize: 14.5, fontWeight: 800,
              cursor: isActive ? 'pointer' : 'not-allowed', userSelect: 'none', touchAction: 'none',
              background: props.pttActive
                ? 'linear-gradient(135deg, #10B981 0%, #059669 100%)'
                : 'linear-gradient(135deg, #0284C7 0%, #E11D8F 100%)',
              color: '#FFFFFF',
              boxShadow: props.pttActive ? '0 0 22px rgba(16, 185, 129, 0.45)' : '0 8px 20px rgba(225, 29, 143, 0.25)',
            }}
          >
            {props.pttActive ? `กำลังพูด... ปล่อยมือเพื่อให้${props.botName}ตอบ` : 'กดค้างเพื่อพูด · ปล่อยเพื่อให้ตอบทันที'}
          </button>
          <button
            type="button"
            onClick={props.onEnd}
            className="dg-btn-icon"
            style={{ minHeight: 36, padding: '0 18px', borderRadius: 999, border: 'none', background: '#E11D48', color: '#FFFFFF', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}
          >
            <IconPhoneOff size={13} />
            <span>วางสาย</span>
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
          <button
            type="button"
            disabled={!isActive}
            onClick={props.onFinishSpeaking}
            className="dg-btn-icon"
            style={{ minHeight: 42, padding: '0 16px', borderRadius: 999, border: 'none', background: '#059669', color: '#FFFFFF', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
          >
            <IconSend size={14} />
            <span>พูดจบแล้ว (ให้ตอบเลย)</span>
          </button>
          <button
            type="button"
            disabled={!isActive}
            onClick={props.onToggleMute}
            className="dg-btn-icon"
            style={{ minHeight: 42, padding: '0 16px', borderRadius: 999, border: '1px solid #BAE6FD', background: '#F0F9FF', color: '#0369A1', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
          >
            {props.isMuted ? <IconMicOff size={14} style={{ color: '#E11D48' }} /> : <IconMic size={14} />}
            <span>{props.isMuted ? 'เปิดไมค์' : 'ปิดไมค์'}</span>
          </button>
          <button
            type="button"
            onClick={props.onEnd}
            className="dg-btn-icon"
            style={{ minHeight: 42, padding: '0 16px', borderRadius: 999, border: 'none', background: '#E11D48', color: '#FFFFFF', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
          >
            <IconPhoneOff size={14} />
            <span>วางสาย</span>
          </button>
        </div>
      )}
    </div>
  );
};
