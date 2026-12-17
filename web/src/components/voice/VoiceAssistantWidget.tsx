import React, { useState } from 'react';
import { formatBaht } from '../../api/schemas';
import { useVoiceRoom } from '../../context/VoiceRoomContext';
import { formatCountdown } from '../../domain/voice-actions';
import { calculateVoiceTotalSatang, getVoiceCartItems } from '../../domain/voice-order-state';
import { useI18n } from '../../i18n/I18nContext';
import { IconMic, IconPhoneOff } from '../icons/Icons';
import { VoiceBottomActionDock } from './VoiceBottomActionDock';
import { VoiceCartDrawerBar } from './VoiceCartDrawerBar';
import { VoiceFloatingPttBar } from './VoiceFloatingPttBar';
import { VoiceOrbPanel } from './VoiceOrbPanel';
import { VoiceInputMode, VoiceStudioHeader } from './VoiceStudioHeader';
import { VoiceTranscriptFeed } from './VoiceTranscriptFeed';

interface Props {
  onOpenVoiceRoom?: () => void;
}

export const VoiceAssistantWidget: React.FC<Props> = ({ onOpenVoiceRoom }) => {
  const { t } = useI18n();
  const voice = useVoiceRoom();
  const [open, setOpen] = useState(false);
  const [inputMode, setInputMode] = useState<VoiceInputMode>('VOICE');
  const [cartOpen, setCartOpen] = useState(false);

  if (!voice.publicConfig?.enabled) return null;

  const botName = voice.publicConfig.botName || 'น้องดริ้งก์';
  const catalogById = new Map((voice.snapshot?.catalog ?? []).map((p) => [p.id, p]));
  const cartItems = getVoiceCartItems(voice.draft);
  const itemCount = cartItems.reduce((s, i) => s + i.qty, 0);
  const totalSatang = calculateVoiceTotalSatang(voice.draft, voice.snapshot?.catalog ?? []);

  return (
    <>
      {open && (
        <div
          className="ilife-studio-card"
          style={{
            position: 'fixed',
            right: 12,
            bottom: 80,
            zIndex: 60,
            width: 'min(370px, calc(100vw - 24px))',
            height: 'min(560px, calc(100dvh - 104px))',
          }}
        >
          <VoiceStudioHeader
            botName={botName}
            inputMode={inputMode}
            isConnected={voice.isConnected}
            onChangeInputMode={setInputMode}
            onExpandFull={onOpenVoiceRoom ? () => { setOpen(false); onOpenVoiceRoom(); } : undefined}
            onMinimize={() => setOpen(false)}
          />

          <VoiceCartDrawerBar
            itemCount={itemCount}
            totalSatang={totalSatang}
            hasCreatedOrder={Boolean(voice.createdOrder)}
            expanded={cartOpen}
            onToggle={() => setCartOpen((v) => !v)}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5 }}>
              {cartItems.length === 0 ? (
                <div style={{ color: '#64748B', textAlign: 'center', padding: '6px 0' }}>
                  ยังไม่มีสินค้าในตะกร้า พูดสั่งกับ{botName}ได้เลยครับ
                </div>
              ) : (
                cartItems.map((item) => {
                  const prod = catalogById.get(item.productId);
                  return (
                    <div key={item.productId} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ color: '#0F2942', fontWeight: 600 }}>
                        {prod?.name ?? `สินค้า #${item.productId}`} × {item.qty}
                      </span>
                      <span className="dg-num" style={{ color: '#0284C7', fontWeight: 700 }}>
                        {formatBaht((prod?.priceSatang ?? 0) * item.qty)}
                      </span>
                    </div>
                  );
                })
              )}
              {onOpenVoiceRoom && (
                <button
                  type="button"
                  onClick={() => { setOpen(false); onOpenVoiceRoom(); }}
                  className="ilife-btn-primary"
                  style={{ height: 32, fontSize: 12, marginTop: 4 }}
                >
                  ดูสรุปที่อยู่ / ยืนยันออเดอร์ →
                </button>
              )}
            </div>
          </VoiceCartDrawerBar>

          <VoiceOrbPanel
            botName={botName}
            status={voice.status}
            micMode={voice.micMode}
            pttActive={voice.pttActive}
            isMuted={voice.isMuted}
            micLevel={voice.micLevel}
            remainingSec={voice.remainingSec}
            errorText={voice.errorText}
            activeModel={voice.activeModel}
            externalUrl={voice.externalLinks?.url ?? null}
            onRefreshSession={voice.refreshSession}
          />

          <VoiceTranscriptFeed botName={botName} logs={voice.logs} />

          <VoiceBottomActionDock
            botName={botName}
            inputMode={inputMode}
            onChangeInputMode={setInputMode}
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
            onFinishSpeaking={voice.finishSpeaking}
            onSendText={(txt) => void voice.sendTextInCall(txt)}
          />
        </div>
      )}

      <div style={{ position: 'fixed', right: 14, bottom: 14, zIndex: 60, display: 'flex', alignItems: 'center', gap: 8 }}>
        {open && inputMode === 'VOICE' ? (
          <VoiceFloatingPttBar
            status={voice.status}
            micMode={voice.micMode}
            pttActive={voice.pttActive}
            isMuted={voice.isMuted}
            hasResumableSession={voice.hasResumableSession}
            onStart={voice.startCall}
            onHoldTalk={voice.setHoldToTalk}
            onToggleMute={voice.toggleMute}
          />
        ) : (
          <>
            {voice.isConnected && !open && (
              <button
                type="button"
                onClick={() => voice.disconnect('วางสายแล้วครับ')}
                aria-label={t('voiceHangupBtn')}
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 999,
                  border: 'none',
                  background: '#E11D48',
                  color: '#FFFFFF',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 8px 20px rgba(225, 29, 72, 0.35)',
                }}
              >
                <IconPhoneOff size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="ilife-btn-primary"
              style={{ minHeight: 48, padding: '0 16px', fontSize: 13 }}
            >
              <IconMic size={17} />
              <span>{voice.isConnected ? `LIVE ${formatCountdown(voice.remainingSec)}` : botName}</span>
            </button>
          </>
        )}
      </div>
    </>
  );
};
