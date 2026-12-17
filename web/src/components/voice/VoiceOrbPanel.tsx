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

function getStatusText(botName: string, status: VoiceCallStatus, micMode: MicMode, pttActive: boolean, isMuted: boolean) {
  if (status === 'connecting') {
    return { headline: `กำลังต่อสายหา${botName}...`, sub: 'กรุณากดอนุญาตใช้ไมโครโฟนหากเบราว์เซอร์สอบถามครับ' };
  }
  if (status === 'submitting') {
    return { headline: 'กำลังสร้างออเดอร์ให้นะครับ รอสักครู่...', sub: 'กำลังบันทึกออเดอร์และเตรียมข้อมูลจัดส่ง/QR พร้อมเพย์ให้ครับ' };
  }
  if (status === 'ordered') {
    return { headline: 'เปิดออเดอร์เรียบร้อยแล้วครับ!', sub: 'ดูเลขคำสั่งซื้อ รหัส OTP และ QR พร้อมเพย์ได้ที่การ์ดด้านข้างหรือในแชท LINE ครับ' };
  }
  if (status === 'error') {
    return { headline: 'การเชื่อมต่อขัดข้อง', sub: 'ตรวจสอบข้อความด้านล่าง แล้วกดปุ่มเชื่อมต่อคุยต่อจากเดิมได้เลยครับ' };
  }
  if (status === 'speaking') {
    return { headline: `${botName}กำลังพูด...`, sub: 'สามารถพูดแทรกหรือพิมพ์แก้ไขรายการได้ทันทีครับ' };
  }
  if (status === 'listening') {
    if (micMode === 'PTT') {
      return {
        headline: pttActive ? `กำลังส่งเสียงให้${botName}...` : `${botName}กำลังรอฟังอยู่ครับ`,
        sub: pttActive ? 'พูดสั่งน้ำดื่มแล้วปล่อยมือเมื่อพูดจบได้เลยครับ' : 'โหมดกดค้าง: กดปุ่มด้านล่างค้างไว้ตอนพูด หรือสลับเป็นโหมดพิมพ์ได้ครับ',
      };
    }
    return {
      headline: isMuted ? 'ปิดไมโครโฟนชั่วคราว' : `${botName}กำลังฟังอยู่ครับ...`,
      sub: isMuted ? 'กดเปิดไมค์ด้านล่างเพื่อพูดต่อ หรือพิมพ์ข้อความส่งเข้าสายได้ครับ' : 'พูดจบเงียบสักครู่จะตอบทันที หรือพิมพ์ข้อความส่งเข้าสายก็ได้ครับ',
    };
  }
  return {
    headline: `พร้อมคุยเสียงสดกับ${botName}`,
    sub: 'กดเริ่มคุยด้านล่าง หรือสลับเป็นโหมดพิมพ์ (Key) เพื่อสั่งน้ำดื่มได้เลยครับ',
  };
}

export const VoiceOrbPanel: React.FC<Props> = (props) => {
  const isActive = isVoiceCallActive(props.status);
  const isLowTime = isActive && props.remainingSec > 0 && props.remainingSec <= 30;
  const micPercent = Math.round(Math.min(100, props.micLevel * 100));
  const scale = props.status === 'speaking' ? 1.07 : props.status === 'listening' ? 1 + props.micLevel * 0.14 : 1;
  const copy = getStatusText(props.botName, props.status, props.micMode, props.pttActive, props.isMuted);

  const isLineIab = useMemo(() => typeof navigator !== 'undefined' && /\bLine\//i.test(navigator.userAgent), []);
  const showExternalHint = Boolean(props.externalUrl) && (isLineIab || Boolean(props.errorText && /Permission|ไมโครโฟน/i.test(props.errorText)));

  const orbClass =
    props.status === 'speaking'
      ? 'ilife-orb ilife-orb-speaking'
      : isActive && !props.isMuted
        ? 'ilife-orb ilife-orb-listening'
        : isActive && props.isMuted
          ? 'ilife-orb ilife-orb-muted'
          : 'ilife-orb ilife-orb-idle';

  return (
    <section className="ilife-panel" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div className={orbClass} style={{ transform: `scale(${scale.toFixed(3)})` }}>
          {props.status === 'speaking' ? (
            <IconVolume size={26} />
          ) : props.isMuted && isActive ? (
            <IconMicOff size={26} />
          ) : (
            <IconMic size={26} />
          )}
        </div>

        <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontSize: 15.5, fontWeight: 800, color: '#0F2942' }}>{copy.headline}</h2>
            {isActive && (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  onClick={props.onRefreshSession}
                  title="รีเฟรชสายคุยโดยเก็บตะกร้าเดิมไว้"
                  className="dg-btn-icon"
                  style={{ padding: '4px 10px', borderRadius: 999, border: '1px solid #BAE6FD', background: '#F0F9FF', color: '#0369A1', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}
                >
                  <IconRefresh size={12} />
                  <span>รีเฟรชสาย</span>
                </button>
                <span
                  className="dg-num"
                  style={{
                    padding: '3px 10px', borderRadius: 999, fontSize: 12, fontWeight: 700,
                    background: isLowTime ? '#FEF3C7' : '#E0F2FE',
                    color: isLowTime ? '#B45309' : '#0369A1',
                    border: `1px solid ${isLowTime ? '#FCD34D' : '#7DD3FC'}`,
                  }}
                >
                  เหลือ {formatCountdown(props.remainingSec)}
                </span>
              </div>
            )}
          </div>

          <p style={{ margin: 0, fontSize: 12.5, color: '#475569', lineHeight: 1.45 }}>{copy.sub}</p>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 11.5, color: '#64748B', paddingTop: 2 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: 99, background: isActive ? '#0EA5E9' : '#CBD5E1' }} />
              <span>{props.botName}{props.activeModel ? ` · ${props.activeModel}` : ' · ilife AI'}</span>
            </span>
            {isActive && <span className="dg-num">{props.isMuted ? 'ปิดไมค์อยู่' : `ไมค์ ${micPercent}%`}</span>}
          </div>

          {isActive && (
            <div style={{ height: 6, width: '100%', borderRadius: 99, background: '#E0F2FE', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${props.isMuted ? 0 : micPercent}%`,
                  background: 'linear-gradient(90deg, #0EA5E9 0%, #EC4899 100%)',
                  transition: 'width 75ms linear',
                }}
              />
            </div>
          )}
        </div>
      </div>

      {isLowTime && (
        <div style={{ fontSize: 12, fontWeight: 600, color: '#B45309', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 10, padding: '6px 10px' }}>
          ใกล้หมดเวลาสายแล้วครับ พูดหรือกดปุ่มยืนยันสั่งซื้อได้เลยนะครับ
        </div>
      )}

      {props.errorText && (
        <div style={{ fontSize: 12.5, color: '#BE123C', background: '#FFF1F2', border: '1px solid #FECDD3', borderRadius: 10, padding: '8px 12px', lineHeight: 1.45 }}>
          {props.errorText}
        </div>
      )}

      {showExternalHint && props.externalUrl && (
        <a
          href={props.externalUrl}
          style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            padding: '8px 14px', borderRadius: 999, background: '#FDF2F8', border: '1px solid #F9A8D4',
            color: '#BE185D', fontSize: 12.5, fontWeight: 700, textDecoration: 'none', width: 'fit-content',
          }}
        >
          <span>เปิดใน Chrome / Safari (แก้ LINE บล็อกไมค์)</span>
        </a>
      )}
    </section>
  );
};
