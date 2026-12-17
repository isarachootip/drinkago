import React, { useEffect, useState } from 'react';
import { ShopConfig, shopConfigApi } from '../api/shop-config-api';
import { IconArrowLeft, IconCheckCircle } from '../components/icons/ActionIcons';
import { ShopStatusBanner } from '../components/ShopStatusBanner';
import { VoiceBottomActionDock } from '../components/voice/VoiceBottomActionDock';
import { VoiceOrbPanel } from '../components/voice/VoiceOrbPanel';
import { VoiceOrderSummaryCard } from '../components/voice/VoiceOrderSummaryCard';
import { VoiceTranscriptFeed } from '../components/voice/VoiceTranscriptFeed';
import { useVoiceRoom } from '../context/VoiceRoomContext';
import { useI18n } from '../i18n/I18nContext';

interface Props {
  customerUser: string;
  onGoShop: () => void;
  onGoTrack: (orderId?: string) => void;
  onNotify: (msg: string) => void;
}

export const CustomerVoicePage: React.FC<Props> = ({ customerUser, onGoShop, onGoTrack, onNotify }) => {
  const { t } = useI18n();
  const voice = useVoiceRoom();
  const [shopConfig, setShopConfig] = useState<ShopConfig | null>(null);

  useEffect(() => {
    void shopConfigApi.getPublic().then(setShopConfig).catch(() => {});
  }, []);

  const botName = voice.publicConfig?.botName || 'น้องดริ้งก์';
  const enabled = Boolean(voice.publicConfig?.liffVoiceEnabled);
  const maxMin = Math.max(1, Math.round((voice.publicConfig?.maxDurationSec ?? 600) / 60));
  const silenceSec = voice.publicConfig?.silenceTimeoutSec ?? 60;

  return (
    <div className="ilife-voice-room">
      <div className="ilife-voice-shell">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <button
              type="button"
              onClick={onGoShop}
              className="dg-btn-icon"
              style={{
                padding: '4px 10px', borderRadius: 999, border: '1px solid #BAE6FD', background: 'rgba(255,255,255,0.85)',
                color: '#0369A1', fontSize: 12, fontWeight: 700, cursor: 'pointer', marginBottom: 6,
              }}
            >
              <IconArrowLeft size={13} />
              <span>{t('trackBackToShop')}</span>
            </button>
            <h1 style={{ margin: 0, fontSize: 23, fontWeight: 900, color: '#0F2942', letterSpacing: '-0.02em' }}>
              สั่งน้ำดื่มกับ <span style={{ color: '#E11D8F' }}>{botName}</span>{' '}
              <span style={{ fontSize: 14, fontWeight: 800, color: '#0284C7' }}>ilife Voice</span>
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#475569' }}>
              คุยเสียงสดหรือพิมพ์ข้อความสลับกันได้ในสายเดียว เลือกที่อยู่ คืนถุง ยืนยันเปิดออเดอร์และรับ QR พร้อมเพย์ทันที
            </p>
          </div>
          <div
            className="dg-num"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 600,
              color: '#0369A1', background: 'rgba(255,255,255,0.88)', border: '1px solid #BAE6FD',
              padding: '6px 12px', borderRadius: 999,
            }}
          >
            <IconCheckCircle size={13} style={{ color: '#059669' }} />
            <span>สูงสุด {maxMin} นาที/สาย · ตัดสายอัตโนมัติเมื่อเงียบ {silenceSec} วิ</span>
          </div>
        </div>

        {shopConfig && <ShopStatusBanner config={shopConfig} />}

        {!enabled && voice.publicConfig ? (
          <div className="ilife-panel" style={{ padding: 28, textAlign: 'center', color: '#475569', fontSize: 14 }}>
            ขณะนี้ระบบคุยเสียงสด AI ปิดใช้งานอยู่ (แอดมินสามารถเปิดได้ที่แท็บ AI Voicebot)
          </div>
        ) : (
          <div className="ilife-voice-grid">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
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

            <div>
              <VoiceOrderSummaryCard
                botName={botName}
                customerUser={customerUser}
                draft={voice.draft}
                snapshot={voice.snapshot}
                createdOrder={voice.createdOrder}
                isSubmitting={voice.status === 'submitting'}
                onUpdateDraft={voice.updateDraft}
                onUseSavedAddress={voice.applySavedAddress}
                onPinGps={voice.pinCurrentGps}
                onConfirmManual={() => void voice.submitOrderManual()}
                onGoTrack={(id) => onGoTrack(id)}
                onStartNewOrder={voice.resetSession}
                onNotify={onNotify}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
