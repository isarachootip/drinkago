import React, { useState } from 'react';
import { formatBaht } from '../../api/schemas';
import { useVoiceRoom } from '../../context/VoiceRoomContext';
import { formatCountdown } from '../../domain/voice-actions';
import { calculateVoiceTotalSatang, getVoiceCartItems } from '../../domain/voice-order-state';
import { useI18n } from '../../i18n/I18nContext';
import { IconX } from '../icons/ActionIcons';
import { IconMic, IconMinimize, IconPhoneOff } from '../icons/Icons';
import { VoiceBottomActionDock } from './VoiceBottomActionDock';
import { VoiceTranscriptFeed } from './VoiceTranscriptFeed';

interface Props {
  onOpenVoiceRoom?: () => void;
}

export const VoiceAssistantWidget: React.FC<Props> = ({ onOpenVoiceRoom }) => {
  const { t } = useI18n();
  const voice = useVoiceRoom();
  const [open, setOpen] = useState(false);

  if (!voice.publicConfig?.enabled) return null;

  const botName = voice.publicConfig.botName || 'น้องดริ้งก์';
  const itemCount = getVoiceCartItems(voice.draft).reduce((s, i) => s + i.qty, 0);
  const totalSatang = calculateVoiceTotalSatang(voice.draft, voice.snapshot?.catalog ?? []);

  return (
    <>
      {open && (
        <div
          style={{
            position: 'fixed', right: 14, bottom: 78, zIndex: 60,
            width: 'min(390px, calc(100vw - 24px))', maxHeight: 'min(610px, calc(100dvh - 104px))',
            background: '#F0F9FF', border: '1.5px solid #7DD3FC', borderRadius: 18,
            boxShadow: '0 18px 42px rgba(2, 132, 199, 0.24)', display: 'flex', flexDirection: 'column', overflow: 'hidden',
          }}
        >
          <div
            style={{
              background: 'linear-gradient(135deg, #0284C7 0%, #0EA5E9 55%, #E11D8F 100%)',
              color: '#FFFFFF', padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
            }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 14, fontWeight: 800 }}>
              <IconMic size={16} />
              <span>{botName} · ilife Voice</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {onOpenVoiceRoom && (
                <button
                  type="button"
                  onClick={() => { setOpen(false); onOpenVoiceRoom(); }}
                  style={{ padding: '4px 10px', borderRadius: 999, border: '1px solid rgba(255,255,255,0.5)', background: 'rgba(255,255,255,0.2)', color: '#FFFFFF', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}
                >
                  ขยายเต็มจอ
                </button>
              )}
              <button type="button" onClick={() => setOpen(false)} aria-label={t('voiceMinimizeLabel')} style={{ padding: 5, borderRadius: 6, border: 'none', background: 'rgba(255,255,255,0.18)', color: '#FFFFFF', cursor: 'pointer' }}>
                <IconMinimize size={14} />
              </button>
              <button type="button" onClick={() => { if (voice.isConnected) voice.disconnect(); setOpen(false); }} aria-label={t('voiceCloseLabel')} style={{ padding: 5, borderRadius: 6, border: 'none', background: 'rgba(255,255,255,0.18)', color: '#FFFFFF', cursor: 'pointer' }}>
                <IconX size={14} />
              </button>
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {itemCount > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 12, background: '#FFFFFF', border: '1px solid #BAE6FD', fontSize: 12.5 }}>
                <span style={{ fontWeight: 700, color: '#0F2942' }}>ตะกร้าสด: {itemCount} ชิ้น ({formatBaht(totalSatang)})</span>
                {onOpenVoiceRoom && (
                  <button
                    type="button"
                    onClick={() => { setOpen(false); onOpenVoiceRoom(); }}
                    style={{ border: 'none', background: '#FDF2F8', color: '#BE185D', fontWeight: 800, fontSize: 11.5, padding: '4px 10px', borderRadius: 999, cursor: 'pointer' }}
                  >
                    ดูสรุป/ยืนยัน →
                  </button>
                )}
              </div>
            )}
            <VoiceTranscriptFeed botName={botName} logs={voice.logs} />
            <VoiceBottomActionDock
              botName={botName}
              status={voice.status}
              micMode={voice.micMode}
              pttActive={voice.pttActive}
              isMuted={voice.isMuted}
              hasResumableSession={voice.hasResumableSession}
              onStart={voice.startCall}
              onEnd={() => voice.disconnect('วางสายเรียบร้อยแล้วครับ')}
              onResetSession={voice.resetSession}
              onToggleMute={voice.toggleMute}
              onSetMicMode={voice.setMicMode}
              onHoldTalk={voice.setHoldToTalk}
              onFinishSpeaking={voice.finishSpeaking}
              onSendText={(txt) => void voice.sendTextInCall(txt)}
            />
          </div>
        </div>
      )}

      <div style={{ position: 'fixed', right: 16, bottom: 18, zIndex: 60, display: 'flex', alignItems: 'center', gap: 8 }}>
        {voice.isConnected && !open && (
          <button
            type="button"
            onClick={() => voice.disconnect('วางสายแล้วครับ')}
            aria-label={t('voiceHangupBtn')}
            style={{ width: 42, height: 42, borderRadius: 99, border: 'none', background: '#E11D48', color: '#FFFFFF', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 20px rgba(225, 29, 72, 0.35)' }}
          >
            <IconPhoneOff size={18} />
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="ilife-btn-primary"
          style={{ minHeight: 48, padding: '0 16px', fontSize: 13.5 }}
        >
          <IconMic size={18} />
          <span>{voice.isConnected ? `LIVE ${formatCountdown(voice.remainingSec)}` : botName}</span>
        </button>
      </div>
    </>
  );
};
