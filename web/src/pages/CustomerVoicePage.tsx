import liff from '@line/liff';
import React, { useCallback, useEffect, useState } from 'react';
import { customerApi } from '../api/role-api';
import { BagSummary, formatBaht, Product } from '../api/schemas';
import { ShopConfig, shopConfigApi } from '../api/shop-config-api';
import { PublicVoiceConfig, voiceApi, VoiceCartAction } from '../api/voice-api';
import { IconArrowLeft, IconCheckCircle } from '../components/icons/ActionIcons';
import { IconGlobe, IconLineChat, IconMic, IconPhone, IconPhoneOff } from '../components/icons/Icons';
import { ShopStatusBanner } from '../components/ShopStatusBanner';
import { VoiceTextTab } from '../components/voice/VoiceTextTab';
import { applyVoiceActions, formatCountdown, VoiceCartState } from '../domain/voice-actions';
import { MicMode, useGeminiLiveVoice } from '../hooks/useGeminiLiveVoice';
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

  const live = useGeminiLiveVoice({ customerUser, initialMicMode: 'AUTO', onActions: handleActions, onErrorNotice: onNotify });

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
      if (live.status === 'connected') live.disconnect();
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
        <div style={{ flex: 1, padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="dg-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
            <button
              type="button"
              onClick={() => (live.status === 'connected' ? live.disconnect() : void live.connect())}
              disabled={live.status === 'connecting'}
              style={{
                width: 96, height: 96, borderRadius: '50%', border: 'none', cursor: 'pointer',
                background: live.status === 'connected' ? '#DC2626' : '#1D4ED8', color: '#FFFFFF',
                boxShadow: live.status === 'connected' ? '0 0 0 10px rgba(220,38,38,0.16)' : '0 10px 26px rgba(29,78,216,0.32)',
                display: 'grid', placeItems: 'center',
              }}
            >
              {live.status === 'connected' ? <IconPhoneOff size={34} /> : <IconPhone size={34} />}
            </button>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#0F172A' }}>
              {live.status === 'connected' ? `${t('voiceListening')} (${formatCountdown(live.remainingSec)})` : live.status === 'connecting' ? t('voiceConnecting') : t('voiceStartCallBtn')}
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
              <select value={live.micMode} onChange={(e) => live.setMicMode(e.target.value as MicMode)} style={{ minHeight: 34, padding: '0 10px', borderRadius: 8, border: '1px solid #CBD5E1', fontSize: 12, background: '#FFFFFF' }}>
                <option value="AUTO">{t('voiceMicModeAuto')}</option>
                <option value="PTT">{t('voiceMicModePtt')}</option>
              </select>
              {live.status === 'connected' && live.micMode === 'PTT' && (
                <button
                  type="button" onPointerDown={() => live.setHoldToTalk(true)} onPointerUp={() => live.setHoldToTalk(false)} onPointerCancel={() => live.setHoldToTalk(false)}
                  style={{ minHeight: 38, padding: '0 16px', borderRadius: 8, border: 'none', background: live.pttActive ? '#DC2626' : '#0F172A', color: '#FFFFFF', fontWeight: 700, fontSize: 13, cursor: 'pointer', userSelect: 'none', touchAction: 'none' }}
                >
                  {live.pttActive ? t('voiceListening') : t('voiceHoldToTalkBtn')}
                </button>
              )}
            </div>
            {live.errorText && (
              <div style={{ width: '100%', padding: 12, borderRadius: 10, background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: 12.5, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div>{live.errorText}</div>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                  {links?.url && (
                    <a href={links.url} target="_blank" rel="noopener noreferrer" className="dg-btn-icon" style={{ padding: '7px 12px', borderRadius: 8, background: '#0F172A', color: '#FFFFFF', textDecoration: 'none', fontSize: 12, fontWeight: 600 }}>
                      <IconGlobe size={14} /><span>เปิดไมค์ใน Safari / Chrome</span>
                    </a>
                  )}
                  <button type="button" onClick={() => setTab('text')} style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid #B91C1C', background: '#FFFFFF', color: '#B91C1C', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                    {t('voiceSwitchToTextBtn')}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 200, overflowY: 'auto' }}>
            {live.logs.map((entry) => (
              <div key={entry.id} style={{ alignSelf: entry.sender === 'user' ? 'flex-end' : entry.sender === 'system' ? 'center' : 'flex-start', padding: '6px 10px', borderRadius: 10, fontSize: 12.5, background: entry.sender === 'user' ? '#1D4ED8' : entry.sender === 'system' ? '#E2E8F0' : '#FFFFFF', color: entry.sender === 'user' ? '#FFFFFF' : '#0F172A', border: entry.sender === 'bot' ? '1px solid #E2E8F0' : 'none' }}>
                {entry.text}
              </div>
            ))}
          </div>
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
