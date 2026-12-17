import React from 'react';
import { InboxThreadSummary } from '../api/chat-inbox-api';
import { useI18n } from '../i18n/I18nContext';

interface Props {
  threads: InboxThreadSummary[];
  activeId: string | null;
  onSelect: (id: string) => void;
}

export const AdminInboxThreadList: React.FC<Props> = ({ threads, activeId, onSelect }) => {
  const { t } = useI18n();

  return (
    <div className="dg-card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 580, overflowY: 'auto' }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', padding: '2px 4px' }}>
        {t('inboxThreadsCount', { count: threads.length })}
      </div>
      {threads.length === 0 && (
        <div style={{ padding: 18, textAlign: 'center', fontSize: 12.5, color: '#94A3B8' }}>
          {t('inboxEmptyThreads')}
        </div>
      )}
      {threads.map((item) => {
        const active = item.id === activeId;
        const isHuman = item.mode === 'HUMAN';
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            style={{
              textAlign: 'left',
              padding: '10px 11px',
              borderRadius: 10,
              border: active ? '1.5px solid #1D4ED8' : '1px solid #E2E8F0',
              background: active ? '#EFF6FF' : '#FFFFFF',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#0F172A', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {item.customerName}
              </span>
              <span
                style={{
                  fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 999, flexShrink: 0,
                  background: isHuman ? '#FEF2F2' : '#ECFDF5',
                  color: isHuman ? '#B91C1C' : '#047857',
                  border: `1px solid ${isHuman ? '#FECACA' : '#A7F3D0'}`,
                }}
              >
                {item.mode}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#64748B' }}>
              <span style={{ fontWeight: 700, color: item.channel === 'LINE' ? '#059669' : '#2563EB' }}>{item.channel}</span>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {item.lastMessage || '—'}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
};
