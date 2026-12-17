import React, { useEffect, useState } from 'react';
import { ShopConfig, shopConfigApi } from '../api/shop-config-api';
import { ShopStatusBanner } from '../components/ShopStatusBanner';
import { VoiceBottomActionDock } from '../components/voice/VoiceBottomActionDock';
import { VoiceCartDrawerBar } from '../components/voice/VoiceCartDrawerBar';
import { VoiceFloatingPttBar } from '../components/voice/VoiceFloatingPttBar';
import { VoiceOrbPanel } from '../components/voice/VoiceOrbPanel';
import { VoiceOrderSummaryCard } from '../components/voice/VoiceOrderSummaryCard';
import { VoiceInputMode, VoiceStudioHeader } from '../components/voice/VoiceStudioHeader';
import { VoiceTranscriptFeed } from '../components/voice/VoiceTranscriptFeed';
import { useVoiceRoom } from '../context/VoiceRoomContext';
import { calculateVoiceTotalSatang, getVoiceCartItems } from '../domain/voice-order-state';

interface Props {
  customerUser: string;
  onGoShop: () => void;
  onGoTrack: (orderId?: string) => void;
  onNotify: (msg: string) => void;
}

export const CustomerVoicePage: React.FC<Props> = ({ customerUser, onGoShop, onGoTrack, onNotify }) => {
  const voice = useVoiceRoom();
  const [shopConfig, setShopConfig] = useState<ShopConfig | null>(null);
  const [inputMode, setInputMode] = useState<VoiceInputMode>('VOICE');
  const [cartOpen, setCartOpen] = useState(false);

  useEffect(() => {
    void shopConfigApi.getPublic().then(setShopConfig).catch(() => {});
  }, []);

  useEffect(() => {
    if (voice.createdOrder) setCartOpen(true);
  }, [voice.createdOrder]);

  const botName = voice.publicConfig?.botName || 'น้องดริ้งก์';
  const enabled = Boolean(voice.publicConfig?.liffVoiceEnabled);
  const itemCount = getVoiceCartItems(voice.draft).reduce((sum, i) => sum + i.qty, 0);
  const totalSatang = calculateVoiceTotalSatang(voice.draft, voice.snapshot?.catalog ?? []);

  const orderSummaryCard = (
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
  );

  return (
    <div className="ilife-voice-room">
      <div className="ilife-voice-shell">
        {shopConfig && !shopConfig.canOrder && <ShopStatusBanner config={shopConfig} />}

        {!enabled && voice.publicConfig ? (
          <div className="ilife-panel" style={{ padding: 24, textAlign: 'center', color: '#475569', fontSize: 13.5 }}>
            ขณะนี้ระบบคุยเสียงสด AI ปิดใช้งานอยู่ (แอดมินสามารถเปิดได้ที่แท็บ AI Voicebot)
          </div>
        ) : (
          <div className="ilife-voice-grid">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="ilife-studio-card ilife-studio-card--page">
                <VoiceStudioHeader
                  botName={botName}
                  inputMode={inputMode}
                  isConnected={voice.isConnected}
                  onChangeInputMode={setInputMode}
                  onBack={onGoShop}
                />

                <VoiceCartDrawerBar
                  itemCount={itemCount}
                  totalSatang={totalSatang}
                  hasCreatedOrder={Boolean(voice.createdOrder)}
                  expanded={cartOpen}
                  onToggle={() => setCartOpen((v) => !v)}
                >
                  {orderSummaryCard}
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

              {inputMode === 'VOICE' && (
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
              )}
            </div>

            <div className="ilife-desktop-cart">{orderSummaryCard}</div>
          </div>
        )}
      </div>
    </div>
  );
};
