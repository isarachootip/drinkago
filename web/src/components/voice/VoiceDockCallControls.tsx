import React from 'react';
import { isVoiceCallActive, MicMode, VoiceCallStatus } from '../../domain/voice-call-state';
import { IconRefresh } from '../icons/ActionIcons';
import { IconMic, IconMicOff, IconPhoneOff } from '../icons/Icons';

interface Props {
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
}

export const VoiceDockCallControls: React.FC<Props> = (props) => {
  const isActive = isVoiceCallActive(props.status);
  const isBusy = props.status === 'connecting' || props.status === 'submitting';

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>
          <IconMic size={13} style={{ color: '#0284C7' }} />
          <span>โหมดไมค์</span>
        </span>
        <select
          aria-label="โหมดไมค์"
          value={props.micMode}
          disabled={props.status === 'submitting'}
          onChange={(e) => props.onSetMicMode(e.target.value as MicMode)}
          style={{
            flex: 1,
            maxWidth: 220,
            height: 32,
            padding: '0 10px',
            borderRadius: 9,
            border: '1px solid #BAE6FD',
            background: '#F8FCFF',
            color: '#0F2942',
            fontSize: 12,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <option value="PTT">กดค้างเพื่อพูด (PTT)</option>
          <option value="AUTO">เปิดไมค์อัตโนมัติ (Auto)</option>
        </select>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: 1 }}>
          {isActive && props.micMode === 'AUTO' ? (
            <>
              <button
                type="button"
                onClick={props.onFinishSpeaking}
                style={{
                  height: 30, padding: '0 10px', borderRadius: 999, border: 'none',
                  background: '#ECFDF5', color: '#047857', fontSize: 11.5, fontWeight: 700,
                  cursor: 'pointer', whiteSpace: 'nowrap',
                }}
              >
                พูดจบแล้ว
              </button>
              <button
                type="button"
                onClick={props.onToggleMute}
                className="dg-btn-icon"
                style={{
                  height: 30, padding: '0 10px', borderRadius: 999, border: '1px solid #BAE6FD',
                  background: '#F0F9FF', color: '#0369A1', fontSize: 11.5, fontWeight: 700,
                  cursor: 'pointer', whiteSpace: 'nowrap',
                }}
              >
                {props.isMuted ? <IconMicOff size={12} style={{ color: '#E11D48' }} /> : <IconMic size={12} />}
                <span>{props.isMuted ? 'เปิดไมค์' : 'ปิดไมค์'}</span>
              </button>
            </>
          ) : isActive ? (
            <span style={{ fontSize: 11.5, color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {props.pttActive ? 'กำลังพูด... ปล่อยมือเพื่อส่งเสียง' : 'กดค้างปุ่มไมค์ขวาล่างเพื่อพูด ↘'}
            </span>
          ) : props.hasResumableSession ? (
            <button
              type="button"
              onClick={props.onResetSession}
              className="dg-btn-icon"
              style={{
                height: 30, padding: '0 10px', borderRadius: 999, border: '1px solid #CBD5E1',
                background: '#FFFFFF', color: '#475569', fontSize: 11.5, fontWeight: 600, cursor: 'pointer',
              }}
            >
              <IconRefresh size={12} />
              <span>เริ่มใหม่</span>
            </button>
          ) : (
            <span style={{ fontSize: 11.5, color: '#64748B' }}>แตะปุ่มขวาล่างเพื่อเริ่มคุย ↘</span>
          )}
        </div>

        {isActive || isBusy ? (
          <button
            type="button"
            onClick={props.onEnd}
            className="dg-btn-icon"
            style={{
              height: 32, padding: '0 14px', borderRadius: 999, border: 'none',
              background: '#E11D48', color: '#FFFFFF', fontSize: 12, fontWeight: 700,
              cursor: 'pointer', flexShrink: 0,
            }}
          >
            <IconPhoneOff size={13} />
            <span>{props.status === 'connecting' ? 'ยกเลิก' : 'วางสาย'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={props.onStart}
            className="ilife-btn-primary"
            style={{ height: 32, padding: '0 14px', fontSize: 12, flexShrink: 0 }}
          >
            <IconMic size={13} />
            <span>{props.hasResumableSession ? 'คุยต่อจากเดิม' : 'เริ่มคุยเสียง'}</span>
          </button>
        )}
      </div>
    </>
  );
};
