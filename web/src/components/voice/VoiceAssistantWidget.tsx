import React, { useCallback, useEffect, useState } from 'react';
import { Product } from '../../api/schemas';
import { PublicVoiceConfig, voiceApi, VoiceCartAction } from '../../api/voice-api';
import { applyVoiceActions, formatCountdown, VoiceCartState } from '../../domain/voice-actions';
import { useGeminiLiveVoice } from '../../hooks/useGeminiLiveVoice';
import { useI18n } from '../../i18n/I18nContext';
import { IconX } from '../icons/ActionIcons';
import { IconLineChat, IconMic, IconMinimize, IconPhoneOff } from '../icons/Icons';
import { VoiceCallTab } from './VoiceCallTab';
import { VoiceTextTab } from './VoiceTextTab';

interface Props {
  customerUser: string;
  products?: Product[];
  cartState?: VoiceCartState;
  bagBalance?: number;
  onUpdateCartState?: (next: VoiceCartState) => void;
  onOpenTrack?: () => void;
  onNotify: (msg: string) => void;
}

export const VoiceAssistantWidget: React.FC<Props> = ({
  customerUser, products, cartState, bagBalance = 0, onUpdateCartState, onOpenTrack, onNotify,
}) => {
  const { t } = useI18n();
  const [config, setConfig] = useState<PublicVoiceConfig | null>(null);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'voice' | 'text'>('voice');

  useEffect(() => {
    void voiceApi.getPublic().then(setConfig).catch(() => setConfig(null));
  }, []);

  const handleActions = useCallback(
    (actions: VoiceCartAction[]): string[] => {
      if (actions.some((a) => a.type === 'open_track_page')) {
        onOpenTrack?.();
      }
      if (!products || !cartState || !onUpdateCartState) return [];
      const res = applyVoiceActions(cartState, actions, products, bagBalance);
      onUpdateCartState(res.next);
      if (res.summaries.length > 0) onNotify(res.summaries.join(' · '));
      return res.summaries;
    },
    [products, cartState, bagBalance, onUpdateCartState, onOpenTrack, onNotify],
  );

  const live = useGeminiLiveVoice({
    customerUser,
    onActions: handleActions,
    onErrorNotice: onNotify,
  });

  if (!config?.enabled) return null;

  const botName = config.botName || 'น้องดริ้งก์';

  return (
    <>
      {open && (
        <div
          style={{
            position: 'fixed', right: 14, bottom: 78, zIndex: 60,
            width: 'min(370px, calc(100vw - 24px))', height: 'min(540px, calc(100dvh - 110px))',
            background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: 16,
            boxShadow: '0 18px 42px rgba(15, 23, 42, 0.22)', display: 'flex', flexDirection: 'column', overflow: 'hidden',
          }}
        >
          <div style={{ background: '#0F172A', color: '#FFFFFF', padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700 }}>
              <IconMic size={16} style={{ color: '#FACC15' }} />
              <span>{botName}</span>
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              <button type="button" onClick={() => setOpen(false)} aria-label={t('voiceMinimizeLabel')} style={{ padding: 6, borderRadius: 6, border: 'none', background: '#1E293B', color: '#E2E8F0', cursor: 'pointer' }}>
                <IconMinimize size={14} />
              </button>
              <button type="button" onClick={() => { if (live.isConnected) live.disconnect(); setOpen(false); }} aria-label={t('voiceCloseLabel')} style={{ padding: 6, borderRadius: 6, border: 'none', background: '#1E293B', color: '#E2E8F0', cursor: 'pointer' }}>
                <IconX size={14} />
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', background: '#1E293B', padding: 4, gap: 4 }}>
            <button type="button" onClick={() => setTab('voice')} className="dg-btn-icon" style={{ minHeight: 32, borderRadius: 8, border: 'none', justifyContent: 'center', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', background: tab === 'voice' ? '#FACC15' : 'transparent', color: tab === 'voice' ? '#0F172A' : '#CBD5E1' }}>
              <IconMic size={14} />
              <span>{t('voiceTabSpeak')}</span>
            </button>
            <button type="button" onClick={() => setTab('text')} className="dg-btn-icon" style={{ minHeight: 32, borderRadius: 8, border: 'none', justifyContent: 'center', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', background: tab === 'text' ? '#FACC15' : 'transparent', color: tab === 'text' ? '#0F172A' : '#CBD5E1' }}>
              <IconLineChat size={14} />
              <span>{t('voiceTabChat')}</span>
            </button>
          </div>

          {tab === 'voice' ? (
            <VoiceCallTab
              botName={botName} status={live.status} micMode={live.micMode} pttActive={live.pttActive}
              isMuted={live.isMuted} micLevel={live.micLevel}
              remainingSec={live.remainingSec} logs={live.logs} errorText={live.errorText}
              products={products} cart={cartState?.cart} returnBagQty={cartState?.hasReturnBag ? cartState.returnBagQty : 0}
              onMicModeChange={live.setMicMode} onStartCall={() => void live.connect()}
              onHangUp={() => live.disconnect('วางสายเรียบร้อยแล้วครับ')} onHoldTalk={live.setHoldToTalk}
              onToggleMute={live.toggleMute} onFinishSpeaking={live.finishSpeaking}
              onSendText={live.sendTextInCall} onSwitchToText={() => setTab('text')}
            />
          ) : (
            <VoiceTextTab customerUser={customerUser} botName={botName} onActions={handleActions} onNotify={onNotify} />
          )}
        </div>
      )}

      <div style={{ position: 'fixed', right: 16, bottom: 16, zIndex: 60, display: 'flex', alignItems: 'center', gap: 8 }}>
        {!open && live.isConnected && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 999, background: '#0F172A', color: '#FFFFFF', boxShadow: '0 8px 24px rgba(15,23,42,0.3)', fontSize: 12, fontWeight: 700 }}>
            <button type="button" onClick={() => setOpen(true)} style={{ border: 'none', background: 'transparent', color: '#86EFAC', fontWeight: 700, cursor: 'pointer' }}>
              ● {botName} ({formatCountdown(live.remainingSec)})
            </button>
            <button type="button" onClick={() => live.disconnect()} aria-label={t('voiceHangupBtn')} style={{ border: 'none', background: '#DC2626', color: '#FFFFFF', borderRadius: 999, padding: '4px 8px', cursor: 'pointer' }}>
              <IconPhoneOff size={13} />
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={t('voiceFabLabel', { botName })}
          title={t('voiceFabLabel', { botName })}
          style={{
            width: 54, height: 54, borderRadius: '50%', border: '2px solid #0F172A',
            background: '#FACC15', color: '#0F172A', boxShadow: '0 10px 26px rgba(15, 23, 42, 0.28)',
            display: 'grid', placeItems: 'center', cursor: 'pointer',
          }}
        >
          <IconMic size={22} />
        </button>
      </div>
    </>
  );
};
