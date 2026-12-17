import React, { useState } from 'react';
import { formatBaht, Product } from '../../api/schemas';
import { formatCountdown } from '../../domain/voice-actions';
import {
  isVoiceCallActive,
  MicMode,
  resolvePhoneButtonState,
  resolveVoiceStatusCopy,
  VoiceCallStatus,
  VoiceLogEntry,
} from '../../domain/voice-call-state';
import { useI18n } from '../../i18n/I18nContext';
import { IconMic, IconMicOff, IconPhone, IconPhoneOff, IconSend, IconVolume } from '../icons/Icons';

interface Props {
  botName: string;
  status: VoiceCallStatus;
  micMode: MicMode;
  pttActive: boolean;
  isMuted: boolean;
  micLevel: number;
  remainingSec: number;
  logs: VoiceLogEntry[];
  errorText: string | null;
  products?: Product[];
  cart?: Record<number, number>;
  returnBagQty?: number;
  onMicModeChange: (m: MicMode) => void;
  onStartCall: () => void;
  onHangUp: () => void;
  onHoldTalk: (holding: boolean) => void;
  onToggleMute: () => void;
  onFinishSpeaking: () => void;
  onSendText: (text: string) => void;
  onSwitchToText: () => void;
}

export const VoiceCallTab: React.FC<Props> = ({
  botName, status, micMode, pttActive, isMuted, micLevel, remainingSec, logs, errorText,
  products, cart, returnBagQty, onMicModeChange, onStartCall, onHangUp,
  onHoldTalk, onToggleMute, onFinishSpeaking, onSendText, onSwitchToText,
}) => {
  const { t } = useI18n();
  const [draft, setDraft] = useState('');
  const [showCart, setShowCart] = useState(false);

  const active = isVoiceCallActive(status);
  const connecting = status === 'connecting';
  const btn = resolvePhoneButtonState({ status, micMode, pttActive, isMuted, botName });
  const copy = resolveVoiceStatusCopy({ status, micMode, pttActive, isMuted, botName });
  const isPtt = btn.action === 'PTT_HOLD';
  const micPercent = Math.round(Math.min(100, micLevel * 100));
  const micOff = micMode === 'PTT' ? !pttActive : isMuted;

  const cartLines = (products ?? []).filter((p) => (cart?.[p.id] ?? 0) > 0);
  const totalSatang = cartLines.reduce((sum, p) => sum + (cart?.[p.id] ?? 0) * p.priceSatang, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendText(draft);
    setDraft('');
  };

  const primaryBg = btn.visual === 'disconnected' ? '#DC2626'
    : btn.visual === 'connecting' ? '#D97706'
    : btn.visual === 'muted' ? '#475569'
    : btn.visual === 'holding' ? '#059669'
    : '#16A34A';

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {products && (
        <div style={{ padding: '8px 12px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', fontSize: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontWeight: 600, color: '#0F172A' }}>
              {t('voiceCartSummary', { count: cartLines.reduce((s, p) => s + (cart?.[p.id] ?? 0), 0), total: formatBaht(totalSatang) })}
              {returnBagQty ? ` · ${t('voiceReturnBagsTag', { count: returnBagQty })}` : ''}
            </span>
            <button type="button" onClick={() => setShowCart((v) => !v)} style={{ border: 'none', background: 'transparent', color: '#1D4ED8', fontWeight: 600, fontSize: 11.5, cursor: 'pointer' }}>
              {showCart ? t('voiceHideCart') : t('voiceShowCart')}
            </button>
          </div>
          {showCart && (
            <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 3, color: '#334155' }}>
              {cartLines.length === 0 ? <span style={{ color: '#64748B' }}>{t('voiceCartEmptyHint')}</span> : cartLines.map((p) => (
                <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{p.name} x {cart?.[p.id]}</span>
                  <span className="dg-num">{formatBaht((cart?.[p.id] ?? 0) * p.priceSatang)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div style={{ padding: '10px 12px', background: '#FFFFFF', borderBottom: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: '#0F172A' }}>{copy.headline}</span>
          {active && <span className="dg-num" style={{ fontSize: 11.5, fontWeight: 700, color: '#15803D' }}>● {formatCountdown(remainingSec)}</span>}
        </div>
        <div style={{ fontSize: 11.5, color: '#64748B', lineHeight: 1.4 }}>{copy.subline}</div>
        {active && (
          <div style={{ height: 4, borderRadius: 999, background: '#E2E8F0', overflow: 'hidden', marginTop: 2 }}>
            <div style={{ height: '100%', width: `${micOff ? 0 : micPercent}%`, background: '#16A34A', transition: 'width 75ms linear' }} />
          </div>
        )}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {logs.length === 0 && (
          <div style={{ padding: 14, borderRadius: 12, background: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: 12.5, color: '#475569', lineHeight: 1.55 }}>
            {t('voiceWelcomeHint', { botName })}
          </div>
        )}
        {logs.map((entry) => (
          <div
            key={entry.id}
            style={{
              alignSelf: entry.sender === 'user' ? 'flex-end' : entry.sender === 'system' ? 'center' : 'flex-start',
              maxWidth: '88%', padding: entry.sender === 'system' ? '4px 10px' : '8px 11px',
              borderRadius: entry.sender === 'system' ? 999 : 12, fontSize: entry.sender === 'system' ? 11.5 : 13,
              background: entry.sender === 'user' ? '#DCFCE7' : entry.sender === 'system' ? '#F1F5F9' : '#FFFFFF',
              color: entry.sender === 'system' ? '#475569' : '#0F172A',
              border: entry.sender === 'system' ? 'none' : `1px solid ${entry.sender === 'user' ? '#86EFAC' : '#E2E8F0'}`,
            }}
          >
            {entry.sender !== 'system' && (
              <div style={{ fontSize: 10, fontWeight: 700, color: entry.sender === 'user' ? '#15803D' : '#64748B', marginBottom: 2 }}>
                {entry.sender === 'user' ? 'คุณ' : botName}
              </div>
            )}
            {entry.text}
          </div>
        ))}
        {errorText && (
          <div style={{ padding: 10, borderRadius: 10, background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: 12 }}>
            <div>{errorText}</div>
            <button type="button" onClick={onSwitchToText} style={{ marginTop: 6, padding: '4px 10px', borderRadius: 6, border: '1px solid #B91C1C', background: '#FFFFFF', color: '#B91C1C', fontSize: 11.5, fontWeight: 600, cursor: 'pointer' }}>
              {t('voiceSwitchToTextBtn')}
            </button>
          </div>
        )}
      </div>

      <div style={{ padding: 12, borderTop: '1px solid #E2E8F0', background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <select value={micMode} onChange={(e) => onMicModeChange(e.target.value as MicMode)} style={{ minHeight: 34, padding: '0 8px', borderRadius: 8, border: '1px solid #CBD5E1', fontSize: 12, color: '#0F172A', background: '#F8FAFC' }}>
            <option value="PTT">{t('voiceMicModePtt')}</option>
            <option value="AUTO">{t('voiceMicModeAuto')}</option>
          </select>
          {active && micMode === 'AUTO' && (
            <button type="button" onClick={onFinishSpeaking} style={{ minHeight: 34, padding: '0 10px', borderRadius: 8, border: 'none', background: '#ECFDF5', color: '#047857', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}>
              พูดจบแล้ว
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            disabled={btn.disabled}
            onClick={isPtt ? undefined : () => (btn.action === 'CONNECT' ? onStartCall() : onToggleMute())}
            onPointerDown={isPtt ? (e) => { e.currentTarget.setPointerCapture(e.pointerId); onHoldTalk(true); } : undefined}
            onPointerUp={isPtt ? () => onHoldTalk(false) : undefined}
            onPointerCancel={isPtt ? () => onHoldTalk(false) : undefined}
            onLostPointerCapture={isPtt ? () => onHoldTalk(false) : undefined}
            className="dg-btn-icon"
            style={{ flex: 1, minHeight: 46, borderRadius: 10, border: 'none', background: primaryBg, color: '#FFFFFF', fontWeight: 700, fontSize: 13.5, cursor: btn.disabled ? 'wait' : 'pointer', justifyContent: 'center', userSelect: 'none', touchAction: 'none' }}
          >
            {btn.visual === 'holding' ? <IconMic size={16} /> : btn.visual === 'speaking' ? <IconVolume size={16} /> : btn.visual === 'muted' ? <IconMicOff size={16} /> : <IconPhone size={16} />}
            <span>{btn.caption}</span>
          </button>
          {(active || connecting) && (
            <button type="button" onClick={onHangUp} className="dg-btn-icon" style={{ minHeight: 46, padding: '0 14px', borderRadius: 10, border: 'none', background: '#DC2626', color: '#FFFFFF', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
              <IconPhoneOff size={15} />
              <span>{connecting ? 'ยกเลิก' : t('voiceHangupBtn')}</span>
            </button>
          )}
        </div>

        {active && (
          <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 6 }}>
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('voiceInCallTextPlaceholder')} style={{ flex: 1, minHeight: 36, padding: '0 10px', borderRadius: 8, border: '1px solid #CBD5E1', fontSize: 12.5 }} />
            <button type="submit" style={{ minHeight: 36, padding: '0 10px', borderRadius: 8, border: 'none', background: '#0F172A', color: '#FFFFFF', cursor: 'pointer' }}>
              <IconSend size={14} />
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
