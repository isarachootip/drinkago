import React from 'react';
import { ShopConfig } from '../api/shop-config-api';
import { useI18n } from '../i18n/I18nContext';
import { IconAlert, IconCheckCircle } from './icons/ActionIcons';
import { IconClock } from './icons/Icons';

interface Props {
  config: ShopConfig | null;
}

export const ShopStatusBanner: React.FC<Props> = ({ config }) => {
  const { t } = useI18n();
  if (!config) return null;

  if (config.canOrder) {
    if (!config.autoScheduleEnabled) return null;
    return (
      <div
        data-testid="shop-status-open"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '8px 12px',
          borderRadius: 10,
          border: '1px solid #BBF7D0',
          background: '#F0FDF4',
          color: '#166534',
          fontSize: 12,
          fontWeight: 600,
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <IconCheckCircle size={14} />
          <span>{t('shopBannerOpen', { open: config.openTime, close: config.closeTime })}</span>
        </span>
        <span className="dg-num" style={{ fontWeight: 500, opacity: 0.85 }}>
          {config.currentTimeBangkok}
        </span>
      </div>
    );
  }

  const isBusy = config.status === 'BUSY';
  return (
    <div
      role="alert"
      data-testid={isBusy ? 'shop-status-busy' : 'shop-status-closed'}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        padding: '12px 14px',
        borderRadius: 12,
        border: isBusy ? '1px solid #FECACA' : '1px solid #FDE68A',
        background: isBusy ? '#FEF2F2' : '#FFFBEB',
        color: isBusy ? '#991B1B' : '#92400E',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700 }}>
        {isBusy ? <IconAlert size={16} /> : <IconClock size={16} />}
        <span>{isBusy ? t('shopBannerBusyTitle') : t('shopBannerClosedTitle')}</span>
      </div>
      <div style={{ fontSize: 13, lineHeight: 1.5 }}>{config.message}</div>
      <div style={{ fontSize: 12, opacity: 0.85, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <IconClock size={13} />
        <span>{t('shopHoursSummary', { open: config.openTime, close: config.closeTime })}</span>
      </div>
    </div>
  );
};
