import React, { useCallback, useEffect, useState } from 'react';
import { ShopConfig, shopConfigApi, UpdateShopConfigPayload } from '../api/shop-config-api';
import { useI18n } from '../i18n/I18nContext';
import { IconAlert, IconCheck, IconCheckCircle } from './icons/ActionIcons';
import { IconClock } from './icons/Icons';

interface Props {
  onNotify: (msg: string) => void;
  onUpdated?: (next: ShopConfig) => void;
}

const SwitchBtn: React.FC<{ checked: boolean; disabled: boolean; activeColor: string; label: string; onToggle: () => void }> = ({
  checked, disabled, activeColor, label, onToggle,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={onToggle}
    style={{
      width: 48, height: 26, borderRadius: 999, border: 'none', padding: 3, cursor: disabled ? 'not-allowed' : 'pointer',
      background: checked ? activeColor : '#CBD5E1', display: 'inline-flex', alignItems: 'center',
      justifyContent: checked ? 'flex-end' : 'flex-start', transition: 'background 0.15s ease', flexShrink: 0,
    }}
  >
    <span style={{ width: 20, height: 20, borderRadius: '50%', background: '#FFFFFF', boxShadow: '0 1px 3px rgba(15,23,42,0.25)' }} />
  </button>
);

export const AdminShopConfigPanel: React.FC<Props> = ({ onNotify, onUpdated }) => {
  const { t } = useI18n();
  const [config, setConfig] = useState<ShopConfig | null>(null);
  const [autoSchedule, setAutoSchedule] = useState(true);
  const [openTime, setOpenTime] = useState('09:00');
  const [closeTime, setCloseTime] = useState('16:00');
  const [busyMode, setBusyMode] = useState(false);
  const [busyMessage, setBusyMessage] = useState('');
  const [saving, setSaving] = useState(false);

  const applySnapshot = useCallback((next: ShopConfig) => {
    setConfig(next);
    setAutoSchedule(next.autoScheduleEnabled);
    setOpenTime(next.openTime);
    setCloseTime(next.closeTime);
    setBusyMode(next.busyMode);
    setBusyMessage(next.busyMessage);
    onUpdated?.(next);
  }, [onUpdated]);

  const loadConfig = useCallback(async () => {
    try {
      applySnapshot(await shopConfigApi.getPublic());
    } catch (e) {
      onNotify(e instanceof Error ? e.message : t('shopSaveFailed'));
    }
  }, [applySnapshot, onNotify, t]);

  useEffect(() => { void loadConfig(); }, [loadConfig]);

  const commitUpdate = async (patch: UpdateShopConfigPayload, okText: string) => {
    setSaving(true);
    try {
      applySnapshot(await shopConfigApi.update(patch));
      onNotify(okText);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : t('shopSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleBusy = () => {
    const nextBusy = !busyMode;
    setBusyMode(nextBusy);
    void commitUpdate(
      { busyMode: nextBusy, busyMessage },
      nextBusy ? t('shopBusyActivatedMsg') : t('shopBusyDeactivatedMsg'),
    );
  };

  const handleToggleSchedule = () => {
    const nextEnabled = !autoSchedule;
    setAutoSchedule(nextEnabled);
    void commitUpdate({ autoScheduleEnabled: nextEnabled, openTime, closeTime }, t('shopConfigSaved'));
  };

  const handleSaveAll = (e: React.FormEvent) => {
    e.preventDefault();
    void commitUpdate({ autoScheduleEnabled: autoSchedule, openTime, closeTime, busyMode, busyMessage }, t('shopConfigSaved'));
  };

  const statusTone = config?.status === 'BUSY'
    ? { bg: '#FEF2F2', border: '#FECACA', color: '#B91C1C', label: t('shopStatusBadgeBusy') }
    : config?.status === 'CLOSED'
      ? { bg: '#FFFBEB', border: '#FDE68A', color: '#B45309', label: t('shopStatusBadgeClosed') }
      : { bg: '#F0FDF4', border: '#BBF7D0', color: '#15803D', label: t('shopStatusBadgeOpen') };

  return (
    <form onSubmit={handleSaveAll} style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 720 }}>
      <div className="dg-card" style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#0F172A' }}>{t('shopConfigTitle')}</div>
          <div style={{ fontSize: 12, color: '#64748B' }}>{t('shopConfigSubtitle')}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {config && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 999, border: `1px solid ${statusTone.border}`, background: statusTone.bg, color: statusTone.color, fontSize: 12, fontWeight: 700 }}>
              {config.status === 'OPEN' ? <IconCheckCircle size={14} /> : config.status === 'BUSY' ? <IconAlert size={14} /> : <IconClock size={14} />}
              <span>{statusTone.label}</span>
              <span className="dg-num" style={{ opacity: 0.8 }}>({config.currentTimeBangkok})</span>
            </span>
          )}
          <button type="submit" disabled={saving} className="dg-btn-icon" style={{ minHeight: 38, padding: '0 14px', borderRadius: 8, border: 'none', background: '#EA580C', color: '#FFFFFF', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            <IconCheck size={14} />
            <span>{saving ? t('shopSavingBtn') : t('shopSaveBtn')}</span>
          </button>
        </div>
      </div>

      <div className="dg-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700, color: '#0F172A' }}>
            <IconClock size={16} style={{ color: '#2563EB' }} />
            <span>{t('shopAutoScheduleTitle')}</span>
          </div>
          <SwitchBtn checked={autoSchedule} disabled={saving} activeColor="#2563EB" label={t('shopAutoScheduleTitle')} onToggle={handleToggleSchedule} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 600, color: '#475569' }}>
            <span>{t('shopOpenTimeLabel')}</span>
            <input type="time" value={openTime} onChange={(e) => setOpenTime(e.target.value)} disabled={saving} style={{ minHeight: 40, padding: '0 10px', borderRadius: 8, border: '1px solid #CBD5E1', fontSize: 14, color: '#0F172A', background: '#FFFFFF' }} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 600, color: '#475569' }}>
            <span>{t('shopCloseTimeLabel')}</span>
            <input type="time" value={closeTime} onChange={(e) => setCloseTime(e.target.value)} disabled={saving} style={{ minHeight: 40, padding: '0 10px', borderRadius: 8, border: '1px solid #CBD5E1', fontSize: 14, color: '#0F172A', background: '#FFFFFF' }} />
          </label>
        </div>
        <div style={{ fontSize: 12, color: '#64748B' }}>{t('shopAutoScheduleHint')}</div>
      </div>

      <div style={{ padding: 16, borderRadius: 12, border: busyMode ? '1.5px solid #F87171' : '1px solid #FECACA', background: '#FEF2F2', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 700, color: '#B91C1C' }}>
              <IconAlert size={16} />
              <span>{t('shopBusyModeTitle')}</span>
            </div>
            <div style={{ fontSize: 12, color: '#991B1B' }}>{t('shopBusyModeDesc')}</div>
          </div>
          <SwitchBtn checked={busyMode} disabled={saving} activeColor="#DC2626" label={t('shopBusyModeTitle')} onToggle={handleToggleBusy} />
        </div>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 600, color: '#991B1B' }}>
          <span>{t('shopBusyMessageLabel')}</span>
          <textarea rows={3} value={busyMessage} onChange={(e) => setBusyMessage(e.target.value)} disabled={saving} style={{ padding: 10, borderRadius: 8, border: '1px solid #FCA5A5', fontSize: 13, color: '#0F172A', background: '#FFFFFF', resize: 'vertical', fontFamily: 'inherit' }} />
        </label>
      </div>
    </form>
  );
};
