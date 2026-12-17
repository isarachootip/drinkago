import React, { useState } from 'react';
import { isVoiceCallActive, MicMode, VoiceCallStatus } from '../../domain/voice-call-state';
import { IconKeyboard } from '../icons/ActionIcons';
import { IconMic, IconPhoneOff, IconSend } from '../icons/Icons';
import { VoiceDockCallControls } from './VoiceDockCallControls';
import { VoiceInputMode } from './VoiceStudioHeader';

interface Props {
  botName: string;
  inputMode: VoiceInputMode;
  onChangeInputMode: (mode: VoiceInputMode) => void;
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
  onFinishSpeaking: () => void;
  onSendText: (text: string) => void;
}

export const VoiceBottomActionDock: React.FC<Props> = (props) => {
  const [draftText, setDraftText] = useState('');
  const isActive = isVoiceCallActive(props.status);

  const handleSubmitText = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftText.trim();
    if (!clean) return;
    setDraftText('');
    props.onSendText(clean);
  };

  return (
    <footer
      style={{
        padding: '9px 11px 10px',
        borderTop: '1px solid #E0F2FE',
        background: '#FFFFFF',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        flexShrink: 0,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div
          style={{
            display: 'inline-grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 2,
            padding: 2,
            borderRadius: 999,
            background: '#F0F9FF',
            border: '1px solid #BAE6FD',
          }}
        >
          <button
            type="button"
            onClick={() => props.onChangeInputMode('VOICE')}
            className="dg-btn-icon"
            style={{
              height: 26, padding: '0 11px', borderRadius: 999, border: 'none', fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
              background: props.inputMode === 'VOICE' ? 'linear-gradient(135deg, #0284C7 0%, #E11D8F 100%)' : 'transparent',
              color: props.inputMode === 'VOICE' ? '#FFFFFF' : '#0369A1',
            }}
          >
            <IconMic size={12} />
            <span>พูด</span>
          </button>
          <button
            type="button"
            onClick={() => props.onChangeInputMode('TEXT')}
            className="dg-btn-icon"
            style={{
              height: 26, padding: '0 11px', borderRadius: 999, border: 'none', fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
              background: props.inputMode === 'TEXT' ? 'linear-gradient(135deg, #0284C7 0%, #E11D8F 100%)' : 'transparent',
              color: props.inputMode === 'TEXT' ? '#FFFFFF' : '#0369A1',
            }}
          >
            <IconKeyboard size={12} />
            <span>พิมพ์</span>
          </button>
        </div>

        {props.inputMode === 'TEXT' && isActive && (
          <button
            type="button"
            onClick={props.onEnd}
            className="dg-btn-icon"
            style={{
              height: 28, padding: '0 11px', borderRadius: 999, border: 'none',
              background: '#E11D48', color: '#FFFFFF', fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
            }}
          >
            <IconPhoneOff size={12} />
            <span>วางสาย</span>
          </button>
        )}
      </div>

      {props.inputMode === 'TEXT' ? (
        <form onSubmit={handleSubmitText} style={{ display: 'flex', gap: 6 }}>
          <input
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            placeholder={isActive ? 'พิมพ์ข้อความส่งเข้าสายสด...' : 'พิมพ์สั่งน้ำดื่ม เช่น เอาน้ำถัง 2 ถัง...'}
            disabled={props.status === 'submitting'}
            style={{
              flex: 1, minWidth: 0, height: 36, padding: '0 12px', borderRadius: 999,
              border: '1px solid #7DD3FC', fontSize: 12.5, background: '#F8FCFF',
            }}
          />
          <button
            type="submit"
            disabled={!draftText.trim() || props.status === 'submitting'}
            className="ilife-btn-primary"
            style={{ height: 36, padding: '0 14px', fontSize: 12.5, flexShrink: 0 }}
          >
            <IconSend size={13} />
            <span>ส่ง</span>
          </button>
        </form>
      ) : (
        <VoiceDockCallControls
          status={props.status}
          micMode={props.micMode}
          pttActive={props.pttActive}
          isMuted={props.isMuted}
          hasResumableSession={props.hasResumableSession}
          onStart={props.onStart}
          onEnd={props.onEnd}
          onResetSession={props.onResetSession}
          onToggleMute={props.onToggleMute}
          onSetMicMode={props.onSetMicMode}
          onFinishSpeaking={props.onFinishSpeaking}
        />
      )}
    </footer>
  );
};
