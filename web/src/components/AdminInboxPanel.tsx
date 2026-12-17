import React, { useCallback, useEffect, useState } from 'react';
import { chatInboxApi, InboxThreadDetail, InboxThreadSummary } from '../api/chat-inbox-api';
import { formatBaht } from '../api/schemas';
import { useI18n } from '../i18n/I18nContext';
import { IconRefresh } from './icons/ActionIcons';
import { IconBag, IconLineChat, IconSend, IconUser } from './icons/Icons';
import { AdminInboxThreadList } from './AdminInboxThreadList';

interface Props {
  onNotify: (msg: string) => void;
}

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

export const AdminInboxPanel: React.FC<Props> = ({ onNotify }) => {
  const { t } = useI18n();
  const [threads, setThreads] = useState<InboxThreadSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [detail, setDetail] = useState<InboxThreadDetail | null>(null);
  const [replyText, setReplyText] = useState('');
  const [busy, setBusy] = useState(false);

  const loadThreads = useCallback(async () => {
    try {
      const list = await chatInboxApi.listThreads();
      setThreads(list);
      setActiveId((cur) => (cur && list.some((x) => x.id === cur) ? cur : (list[0]?.id ?? null)));
    } catch (e) {
      onNotify(e instanceof Error ? e.message : t('inboxLoadFailed'));
    }
  }, [onNotify, t]);

  const loadDetail = useCallback(async (id: string) => {
    try { setDetail(await chatInboxApi.getDetail(id)); }
    catch (e) { onNotify(e instanceof Error ? e.message : t('inboxLoadFailed')); }
  }, [onNotify, t]);

  useEffect(() => { void loadThreads(); }, [loadThreads]);
  useEffect(() => { if (activeId) void loadDetail(activeId); }, [activeId, loadDetail]);

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !replyText.trim()) return;
    setBusy(true);
    try {
      const res = await chatInboxApi.sendReply(activeId, replyText.trim());
      setReplyText('');
      onNotify(res.pushedToLine ? t('inboxRepliedLineOk') : t('inboxRepliedOk'));
      await Promise.all([loadDetail(activeId), loadThreads()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('inboxSendFailed'));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMode = async () => {
    if (!detail) return;
    const nextMode = detail.mode === 'BOT' ? 'HUMAN' : 'BOT';
    setBusy(true);
    try {
      await chatInboxApi.setMode(detail.id, nextMode);
      onNotify(nextMode === 'HUMAN' ? t('inboxModeHumanMsg') : t('inboxModeBotMsg'));
      await Promise.all([loadDetail(detail.id), loadThreads()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t('inboxLoadFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="dg-card" style={{ padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 700, color: '#0F172A' }}>
            <IconLineChat size={17} style={{ color: '#06C755' }} />
            <span>{t('inboxTitle')}</span>
          </div>
          <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>{t('inboxSubtitle')}</div>
        </div>
        <button type="button" onClick={() => { void loadThreads(); if (activeId) void loadDetail(activeId); }} className="dg-btn-icon" style={{ minHeight: 34, padding: '0 12px', borderRadius: 8, border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#0F172A', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
          <IconRefresh size={13} /><span>{t('adminRefreshBtn')}</span>
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, alignItems: 'start' }}>
        <AdminInboxThreadList threads={threads} activeId={activeId} onSelect={setActiveId} />

        <div className="dg-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', minHeight: 460, maxHeight: 580, gridColumn: 'span 1' }}>
          {!detail ? (
            <div style={{ flex: 1, display: 'grid', placeItems: 'center', fontSize: 13, color: '#94A3B8' }}>{t('inboxSelectHint')}</div>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingBottom: 10, borderBottom: '1px solid #E2E8F0' }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#0F172A' }}>{detail.customerName}</div>
                  <div style={{ fontSize: 11.5, color: '#64748B' }}>{detail.channel} · {detail.externalId}</div>
                </div>
                <button
                  type="button" onClick={() => void handleToggleMode()} disabled={busy}
                  style={{
                    minHeight: 34, padding: '0 12px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer',
                    border: detail.mode === 'BOT' ? '1px solid #FECACA' : '1px solid #A7F3D0',
                    background: detail.mode === 'BOT' ? '#FEF2F2' : '#ECFDF5',
                    color: detail.mode === 'BOT' ? '#B91C1C' : '#047857',
                  }}
                >
                  {detail.mode === 'BOT' ? t('inboxTakeOverBtn') : t('inboxReturnBotBtn')}
                </button>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', padding: '10px 2px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {detail.messages.map((m) => {
                  const isCust = m.sender === 'CUSTOMER';
                  const isAdmin = m.sender === 'ADMIN';
                  return (
                    <div
                      key={m.id}
                      style={{
                        alignSelf: isCust ? 'flex-start' : 'flex-end',
                        maxWidth: '86%', padding: '8px 11px', borderRadius: 12, fontSize: 13, whiteSpace: 'pre-wrap',
                        background: isCust ? '#F1F5F9' : isAdmin ? '#1D4ED8' : '#ECFDF5',
                        color: isAdmin ? '#FFFFFF' : '#0F172A',
                        border: isCust ? '1px solid #E2E8F0' : isAdmin ? 'none' : '1px solid #A7F3D0',
                      }}
                    >
                      <div style={{ fontSize: 10, opacity: 0.72, marginBottom: 3 }}>
                        {m.sender} · {formatShortTime(m.createdAt)}
                      </div>
                      {m.content}
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleReply} style={{ display: 'flex', gap: 6, paddingTop: 10, borderTop: '1px solid #E2E8F0' }}>
                <input
                  value={replyText} onChange={(e) => setReplyText(e.target.value)} disabled={busy}
                  placeholder={t('inboxReplyPlaceholder')}
                  style={{ flex: 1, minHeight: 38, padding: '0 10px', borderRadius: 8, border: '1px solid #CBD5E1', fontSize: 13 }}
                />
                <button type="submit" disabled={busy || !replyText.trim()} className="dg-btn-icon" style={{ minHeight: 38, padding: '0 14px', borderRadius: 8, border: 'none', background: '#0F172A', color: '#FFFFFF', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>
                  <IconSend size={14} /><span>{t('inboxSendBtn')}</span>
                </button>
              </form>
            </>
          )}
        </div>

        {detail?.customer && (
          <div className="dg-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 700, color: '#0F172A' }}>
              <IconUser size={15} style={{ color: '#1D4ED8' }} /><span>{detail.customer.name}</span>
            </div>
            <div style={{ fontSize: 12, color: '#475569' }}>โทร: {detail.customer.phone || '-'}</div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 8, background: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: 12.5, fontWeight: 600, color: '#0F172A' }}>
              <IconBag size={14} style={{ color: '#0369A1' }} /><span>{t('custBagBalanceBadge', { count: detail.customer.bagBalance })}</span>
            </div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginTop: 2 }}>{t('inboxRecentOrders')}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 260, overflowY: 'auto' }}>
              {detail.customer.orders.length === 0 ? (
                <div style={{ fontSize: 12, color: '#94A3B8' }}>{t('trackNoOrders')}</div>
              ) : (
                detail.customer.orders.map((o) => (
                  <div key={o.id} style={{ padding: '7px 9px', borderRadius: 8, background: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: 12 }}>
                    <div style={{ fontWeight: 700, color: '#0F172A' }}>#{o.code} · <span className="dg-num">{formatBaht(o.totalSatang)}</span></div>
                    <div style={{ fontSize: 11, color: '#1D4ED8', fontWeight: 600 }}>{o.status}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
