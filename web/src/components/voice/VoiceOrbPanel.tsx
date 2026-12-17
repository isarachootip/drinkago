import React, { useMemo } from 'react';
import { formatCountdown } from '../../domain/voice-actions';
import { isVoiceCallActive, MicMode, VoiceCallStatus } from '../../domain/voice-call-state';
import { IconRefresh } from '../icons/ActionIcons';
import { IconMic, IconMicOff, IconVolume } from '../icons/Icons';

interface Props {
  botName: string;
  status: VoiceCallStatus;
  micMode: MicMode;
  pttActive: boolean;
  isMuted: boolean;
  micLevel: number;
  remainingSec: number;
  errorText: string | null;
  activeModel: string | null;
  externalUrl: string | null;
  onRefreshSession: () => void;
}

function getCompactHeadline(
  botName: string,
  status: VoiceCallStatus,
  micMode: MicMode,
  pttActive: boolean,
  isMuted: boolean,
): string {
  if (status === 'connecting') return `กำลังต่อสายหา${botName}...`;
  if (status === 'submitting') return 'กำลังสร้างออเดอร์...';
  if (status === 'ordered') return 'เปิดออเดอร์เรียบร้อยแล้ว';
  if (status === 'error') return 'การเชื่อมต่อขัดข้อง';
  if (status === 'speaking') return `${botName} กำลังพูด...`;
  if (status === 'listening') {
    if (micMode === 'PTT') return pttActive ? 'กำลังส่งเสียง...' : `${botName} กำลังรอฟัง...`;
    return isMuted ? 'ปิดไมโครโฟนชั่วคราว' : `${botName} กำลังฟัง...`;
  }
  return `พร้อมคุยกับ${botName}`;
}

export const VoiceOrbPanel: React.FC<Props> = (props) => {
  const isActive = isVoiceCallActive(props.status);
  const isLowTime = isActive && props.remainingSec > 0 && props.remainingSec <= 30;
  const micPercent = Math.round(Math.min(100, props.micLevel * 100));
  const barPercent = props.status === 'speaking' ? 72 : props.isMuted ? 0 : micPercent;
  const scale = props.status === 'speaking' ? 1.06 : props.status === 'listening' ? 1 + props.micLevel * 0.12 : 1;
  const headline = getCompactHeadline(props.botName, props.status, props.micMode, props.pttActive, props.isMuted);

  const isLineIab = useMemo(() => typeof navigator !== 'undefined' && /\bLine\//i.test(navigator.userAgent), []);
  const showExternalHint =
    Boolean(props.externalUrl) && (isLineIab || Boolean(props.errorText && /Permission|ไมโครโฟน/i.test(props.errorText)));

  const orbClass =
    props.status === 'speaking'
      ? 'ilife-orb ilife-orb-speaking'
      : isActive && !props.isMuted
        ? 'ilife-orb ilife-orb-listening'
        : isActive && props.isMuted
          ? 'ilife-orb ilife-orb-muted'
          : 'ilife-orb ilife-orb-idle';

  return (
    <section
      style={{
        padding: '10px 12px',
        borderBottom: '1px solid #E0F2FE',
        background: '#FFFFFF',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        flexShrink: 0,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
        <div className={orbClass} style={{ transform: `scale(${scale.toFixed(3)})` }}>
          {props.status === 'speaking' ? (
            <IconVolume size={21} />
          ) : props.isMuted && isActive ? (
            <IconMicOff size={21} />
          ) : (
            <IconMic size={21} />
          )}
        </div>

        <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <div
              style={{
                fontSize: 13.5,
                fontWeight: 800,
                color: '#0F2942',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {headline}
            </div>

            {isActive && (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={props.onRefreshSession}
                  title="รีเฟรชสายคุยโดยเก็บตะกร้าเดิมไว้"
                  aria-label="รีเฟรชสายคุย"
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 999,
                    border: '1px solid #BAE6FD',
                    background: '#F0F9FF',
                    color: '#0369A1',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <IconRefresh size={12} />
                </button>
                <span
                  className="dg-num"
                  style={{
                    padding: '2px 7px',
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: 700,
                    background: isLowTime ? '#FEF3C7' : '#E0F2FE',
                    color: isLowTime ? '#B45309' : '#0369A1',
                    border: `1px solid ${isLowTime ? '#FCD34D' : '#BAE6FD'}`,
                  }}
                >
                  {formatCountdown(props.remainingSec)}
                </span>
              </div>
            )}
          </div>

          <div style={{ height: 4, width: '100%', borderRadius: 999, background: '#E0F2FE', overflow: 'hidden' }}>
            <div
              style={{
                height: '100%',
                width: `${isActive ? Math.max(barPercent, 8) : 0}%`,
                background: 'linear-gradient(90deg, #0EA5E9 0%, #E11D8F 100%)',
                transition: 'width 90ms linear',
              }}
            />
          </div>
        </div>
      </div>

      {isLowTime && (
        <div style={{ fontSize: 11.5, fontWeight: 600, color: '#B45309', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 8, padding: '5px 9px' }}>
          ใกล้หมดเวลาสายแล้วครับ พูดหรือกดยืนยันออเดอร์ได้เลยนะครับ
        </div>
      )}

      {props.errorText && (
        <div style={{ fontSize: 11.5, color: '#BE123C', background: '#FFF1F2', border: '1px solid #FECDD3', borderRadius: 8, padding: '6px 9px', lineHeight: 1.4 }}>
          {props.errorText}
        </div>
      )}

      {showExternalHint && props.externalUrl && (
        <a
          href={props.externalUrl}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '5px 11px',
            borderRadius: 999,
            background: '#FDF2F8',
            border: '1px solid #F9A8D4',
            color: '#BE185D',
            fontSize: 11.5,
            fontWeight: 700,
            textDecoration: 'none',
            width: 'fit-content',
          }}
        >
          เปิดใน Chrome / Safari (แก้ LINE บล็อกไมค์)
        </a>
      )}
    </section>
  );
};
