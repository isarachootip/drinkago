import React, { useState } from 'react';
import { isVoiceCallActive, MicMode, VoiceCallStatus } from '../../domain/voice-call-state';
import { IconLineChat, IconMic, IconPhoneOff, IconSend } from '../icons/Icons';
import { VoiceDockCallControls } from './VoiceDockCallControls';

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
  onSendText: (text: string) => void;
}

export const VoiceBottomActionDock: React.FC<Props> = (props) => {
  const [inputMode, setInputMode] = useState<'VOICE' | 'TEXT'>('VOICE');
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
    <section className="ilife-panel ilife-dock" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'inline-grid', gridTemplateColumns: '1fr 1fr', gap: 4, padding: 3, borderRadius: 999, background: '#E0F2FE', border: '1px solid #BAE6FD' }}>
          <button
            type="button"
            onClick={() => setInputMode('VOICE')}
            className="dg-btn-icon"
            style={{
              padding: '6px 14px', borderRadius: 999, border: 'none', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
              background: inputMode === 'VOICE' ? 'linear-gradient(135deg, #0284C7, #E11D8F)' : 'transparent',
              color: inputMode === 'VOICE' ? '#FFFFFF' : '#0369A1',
            }}
          >
            <IconMic size={13} />
            <span>โหมดพูด</span>
          </button>
          <button
            type="button"
            onClick={() => setInputMode('TEXT')}
            className="dg-btn-icon"
            style={{
              padding: '6px 14px', borderRadius: 999, border: 'none', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
              background: inputMode === 'TEXT' ? 'linear-gradient(135deg, #0284C7, #E11D8F)' : 'transparent',
              color: inputMode === 'TEXT' ? '#FFFFFF' : '#0369A1',
            }}
          >
            <IconLineChat size={13} />
            <span>โหมดพิมพ์ (Key)</span>
          </button>
        </div>

        {inputMode === 'TEXT' && isActive && (
          <button
            type="button"
            onClick={props.onEnd}
            className="dg-btn-icon"
            style={{ padding: '6px 12px', borderRadius: 999, border: 'none', background: '#E11D48', color: '#FFFFFF', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
          >
            <IconPhoneOff size={13} />
            <span>วางสาย</span>
          </button>
        )}
      </div>

      {inputMode === 'TEXT' ? (
        <form onSubmit={handleSubmitText} style={{ display: 'flex', gap: 8 }}>
          <input
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            placeholder={isActive ? 'พิมพ์ข้อความส่งเข้าสายสดได้ทันที...' : 'พิมพ์สั่งน้ำดื่ม เช่น เอาน้ำถัง 2 ถัง...'}
            disabled={props.status === 'submitting'}
            style={{ flex: 1, minHeight: 44, padding: '0 14px', borderRadius: 999, border: '1px solid #7DD3FC', fontSize: 13.5 }}
          />
          <button type="submit" disabled={!draftText.trim() || props.status === 'submitting'} className="ilife-btn-primary" style={{ minHeight: 44, padding: '0 18px', fontSize: 13.5 }}>
            <IconSend size={15} />
            <span>ส่ง</span>
          </button>
        </form>
      ) : (
        <VoiceDockCallControls
          botName={props.botName}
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
          onHoldTalk={props.onHoldTalk}
          onFinishSpeaking={props.onFinishSpeaking}
        />
      )}
    </section>
  );
};
