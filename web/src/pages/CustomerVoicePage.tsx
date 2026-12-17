import liff from '@line/liff';
import React, { useCallback, useEffect, useState } from 'react';
import { customerApi } from '../api/role-api';
import { BagSummary, formatBaht, Product } from '../api/schemas';
import { ShopConfig, shopConfigApi } from '../api/shop-config-api';
import { PublicVoiceConfig, voiceApi, VoiceCartAction } from '../api/voice-api';
import { IconArrowLeft, IconCheckCircle } from '../components/icons/ActionIcons';
import { IconLineChat, IconMic } from '../components/icons/Icons';
import { ShopStatusBanner } from '../components/ShopStatusBanner';
import { VoiceCallStage } from '../components/voice/VoiceCallStage';
import { VoiceTextTab } from '../components/voice/VoiceTextTab';
import { VoiceTranscriptBox } from '../components/voice/VoiceTranscriptBox';
import { applyVoiceActions, VoiceCartState } from '../domain/voice-actions';
import { useGeminiLiveVoice } from '../hooks/useGeminiLiveVoice';
import { useI18n } from '../i18n/I18nContext';

interface Props { customerUser: string; onGoShop: () => void; onGoTrack: () => void; onNotify: (msg: string) => void; }

export const CustomerVoicePage: React.FC<Props> = ({ customerUser, onGoShop, onGoTrack, onNotify }) => {
  const { t } = useI18n();
  const [config, setConfig] = useState<PublicVoiceConfig | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [bags, setBags] = useState<BagSummary>({ balance: 0, history: [] });
  const [shopConfig, setShopConfig] = useState<ShopConfig | null>(null);
  const [cartState, setCartState] = useState<VoiceCartState>({ cart: {}, hasReturnBag: false, returnBagQty: 0 });
  const [links, setLinks] = useState<{ url: string; lineOaUrl: string } | null>(null);
  const [tab, setTab] = useState<'voice' | 'text'>('voice');
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    void voiceApi.getPublic().then(setConfig).catch(() => setConfig(null));
    void shopConfigApi.getPublic().then(setShopConfig).catch(() => {});
    void voiceApi.getExternalLink(customerUser).then(setLinks).catch(() => {});
    void Promise.all([customerApi.listProducts(customerUser), customerApi.getBags(customerUser)])
      .then(([prods, bagSum]) => { setProducts(prods); setBags(bagSum); })
      .catch(() => {});
  }, [customerUser]);

  const handleActions = useCallback(
    (actions: VoiceCartAction[]): string[] => {
      if (actions.some((a) => a.type === 'open_track_page')) onGoTrack();
      let summaries: string[] = [];
      setCartState((prev) => {
        const res = applyVoiceActions(prev, actions, products, bags.balance);
        summaries = res.summaries;
        return res.next;
      });
      if (summaries.length > 0) onNotify(summaries.join(' · '));
      return summaries;
    },
    [products, bags.balance, onGoTrack, onNotify],
  );

  const live = useGeminiLiveVoice({
    customerUser,
    initialMicMode: 'PTT',
    onActions: handleActions,
    onErrorNotice: onNotify,
  });

  const cartLines = products.filter((p) => (cartState.cart[p.id] ?? 0) > 0);
  const totalSatang = cartLines.reduce((sum, p) => sum + (cartState.cart[p.id] ?? 0) * p.priceSatang, 0);

  const handleSendToLine = async () => {
    const items = cartLines.map((p) => ({ productId: p.id, qty: cartState.cart[p.id] ?? 0 }));
    if (items.length === 0) return onNotify('ยังไม่มีสินค้าในตะกร้า ลองพูดสั่งน้ำก่อนครับ');
    setSyncing(true);
    try {
      const res = await voiceApi.syncLineCart(
        { items, expectBagReturn: cartState.hasReturnBag ? cartState.returnBagQty : 0, pushToLine: true },
        customerUser,
      );
      if (live.isConnected) live.disconnect();
      onNotify(res.pushedToLine ? 'ส่งการ์ดตะกร้าเข้าแชท LINE เรียบร้อยแล้วครับ' : 'บันทึกตะกร้าเข้าบัญชี LINE เรียบร้อยแล้วครับ');
      if (typeof liff !== 'undefined' && liff.isInClient?.()) {
        setTimeout(() => { try { liff.closeWindow(); } catch { /* ignore */ } }, 600);
      } else if (res.lineOaUrl) {
        window.open(res.lineOaUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'ส่งตะกร้ากลับเข้าแชท LINE ไม่สำเร็จ');
    } finally {
      setSyncing(false);
    }
  };

  const botName = config?.botName || 'น้องดริ้งก์';
  const enabled = Boolean(config?.liffVoiceEnabled);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 'calc(100dvh - 48px)', background: '#F8FAFC' }}>
      <div style={{ background: '#0F172A', color: '#FFFFFF', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 700 }}>
            <IconMic size={18} style={{ color: '#FACC15' }} />
            <span>{botName} · Live Voice</span>
          </div>
          <button type="button" onClick={onGoShop} className="dg-btn-icon" style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #334155', background: '#1E293B', color: '#E2E8F0', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
            <IconArrowLeft size={13} /><span>{t('trackBackToShop')}</span>
          </button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', background: '#1E293B', padding: 4, borderRadius: 10, gap: 4 }}>
          <button type="button" onClick={() => setTab('voice')} className="dg-btn-icon" style={{ minHeight: 34, borderRadius: 8, border: 'none', justifyContent: 'center', fontSize: 13, fontWeight: 700, cursor: 'pointer', background: tab === 'voice' ? '#FACC15' : 'transparent', color: tab === 'voice' ? '#0F172A' : '#CBD5E1' }}>
            <IconMic size={14} /><span>{t('voiceTabSpeak')}</span>
          </button>
          <button type="button" onClick={() => setTab('text')} className="dg-btn-icon" style={{ minHeight: 34, borderRadius: 8, border: 'none', justifyContent: 'center', fontSize: 13, fontWeight: 700, cursor: 'pointer', background: tab === 'text' ? '#FACC15' : 'transparent', color: tab === 'text' ? '#0F172A' : '#CBD5E1' }}>
            <IconLineChat size={14} /><span>{t('voiceTabChat')}</span>
          </button>
        </div>
      </div>

      {shopConfig && <div style={{ padding: '10px 14px 0' }}><ShopStatusBanner config={shopConfig} /></div>}

      {!enabled && config ? (
        <div style={{ padding: 20, textAlign: 'center', color: '#64748B', fontSize: 14 }}>
          ขณะนี้ระบบคุยเสียงสด AI ปิดใช้งานอยู่ (แอดมินสามารถเปิดได้ที่แท็บ AI Voicebot)
        </div>
      ) : tab === 'text' ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 360 }}>
          <VoiceTextTab customerUser={customerUser} botName={botName} onActions={handleActions} onNotify={onNotify} />
        </div>
      ) : (
        <div style={{ flex: 1, padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <VoiceCallStage
            botName={botName}
            status={live.status}
            micMode={live.micMode}
            pttActive={live.pttActive}
            isMuted={live.isMuted}
            micLevel={live.micLevel}
            remainingSec={live.remainingSec}
            errorText={live.errorText}
            externalUrl={links?.url ?? null}
            onStartCall={() => void live.connect()}
            onHangUp={() => live.disconnect('วางสายเรียบร้อยแล้วครับ')}
            onMicModeChange={live.setMicMode}
            onHoldTalk={live.setHoldToTalk}
            onToggleMute={live.toggleMute}
            onFinishSpeaking={live.finishSpeaking}
            onSwitchToText={() => setTab('text')}
          />
          <VoiceTranscriptBox
            botName={botName}
            logs={live.logs}
            isConnected={live.isConnected}
            onSendText={live.sendTextInCall}
          />
        </div>
      )}

      <div style={{ background: '#FFFFFF', borderTop: '1px solid #E2E8F0', padding: '12px 16px 20px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
          <span style={{ fontWeight: 700, color: '#0F172A' }}>
            {t('voiceCartSummary', { count: cartLines.reduce((s, p) => s + (cartState.cart[p.id] ?? 0), 0), total: formatBaht(totalSatang) })}
          </span>
          {cartState.hasReturnBag && cartState.returnBagQty > 0 && (
            <span style={{ fontSize: 12, color: '#0369A1', fontWeight: 600 }}>{t('voiceReturnBagsTag', { count: cartState.returnBagQty })}</span>
          )}
        </div>
        <button
          type="button" onClick={() => void handleSendToLine()} disabled={syncing || cartLines.length === 0} className="dg-btn-icon"
          style={{ minHeight: 46, borderRadius: 10, border: 'none', justifyContent: 'center', background: cartLines.length === 0 ? '#94A3B8' : '#06C755', color: '#FFFFFF', fontSize: 14.5, fontWeight: 700, cursor: cartLines.length === 0 ? 'not-allowed' : 'pointer' }}
        >
          <IconCheckCircle size={16} />
          <span>{syncing ? 'กำลังส่งเข้าแชท LINE...' : 'ส่งการ์ดตะกร้ากลับเข้าแชท LINE'}</span>
        </button>
      </div>
    </div>
  );
};
