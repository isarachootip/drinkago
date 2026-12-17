import React from 'react';
import { VoicePaymentMethod, VoiceSavedAddress, VoiceStationItem } from '../../api/voice-api';
import { VoiceOrderDraft } from '../../domain/voice-order-state';
import { IconMapPin } from '../icons/Icons';

const PAY_OPTIONS: Array<{ id: VoicePaymentMethod; label: string }> = [
  { id: 'PROMPTPAY', label: 'PromptPay' },
  { id: 'CASH', label: 'เงินสดปลายทาง' },
  { id: 'CREDIT', label: 'เครดิต' },
];

interface Props {
  draft: VoiceOrderDraft;
  savedAddresses: VoiceSavedAddress[];
  stations: VoiceStationItem[];
  onUpdateDraft: (patch: Partial<VoiceOrderDraft>) => void;
  onUseSavedAddress: (addressId?: string) => void;
  onPinGps: () => void;
}

export const VoiceOrderDeliveryFields: React.FC<Props> = ({
  draft,
  savedAddresses,
  stations,
  onUpdateDraft,
  onUseSavedAddress,
  onPinGps,
}) => (
  <div style={{ borderTop: '1px solid #E0F2FE', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
      <span style={{ fontWeight: 800, color: '#0F2942' }}>ข้อมูลจัดส่งและตู้กดน้ำ</span>
      <div style={{ display: 'inline-flex', gap: 6 }}>
        {savedAddresses.length > 0 && (
          <button
            type="button"
            onClick={() => onUseSavedAddress()}
            className="dg-btn-icon"
            style={{ padding: '4px 10px', borderRadius: 999, border: '1px solid #F9A8D4', background: '#FDF2F8', color: '#BE185D', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}
          >
            <IconMapPin size={12} />
            <span>ใช้ที่อยู่เดิม</span>
          </button>
        )}
        <button
          type="button"
          onClick={onPinGps}
          className="dg-btn-icon"
          style={{ padding: '4px 10px', borderRadius: 999, border: '1px solid #BAE6FD', background: '#F0F9FF', color: '#0369A1', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}
        >
          <span>ปักหมุด GPS</span>
        </button>
      </div>
    </div>

    {savedAddresses.length > 1 && (
      <select
        value={draft.addressId ?? ''}
        onChange={(e) => e.target.value && onUseSavedAddress(e.target.value)}
        style={{ minHeight: 36, padding: '0 10px', borderRadius: 10, border: '1px solid #BAE6FD', fontSize: 12.5 }}
      >
        <option value="">— เลือกที่อยู่ที่บันทึกไว้ —</option>
        {savedAddresses.map((a) => (
          <option key={a.id} value={a.id}>{a.label}: {a.detail}</option>
        ))}
      </select>
    )}

    <input
      value={draft.addressDetail}
      onChange={(e) => onUpdateDraft({ addressId: null, addressLabel: 'ที่อยู่ใหม่', addressDetail: e.target.value })}
      placeholder="ที่อยู่จัดส่ง (พูดบอกบอทหรือพิมพ์ที่นี่ได้เลย)"
      style={{ minHeight: 38, padding: '0 10px', borderRadius: 10, border: '1px solid #BAE6FD', fontSize: 12.5 }}
    />

    {stations.length > 0 && (
      <select
        value={draft.stationId ?? ''}
        onChange={(e) => onUpdateDraft({ stationId: Number(e.target.value) || null })}
        style={{ minHeight: 36, padding: '0 10px', borderRadius: 10, border: '1px solid #BAE6FD', fontSize: 12.5 }}
      >
        {stations.map((s) => (
          <option key={s.id} value={s.id}>ตู้กดน้ำ: {s.name}</option>
        ))}
      </select>
    )}

    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, paddingTop: 2 }}>
      <span style={{ fontWeight: 700, color: '#0F2942' }}>วิธีชำระเงิน</span>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
        {PAY_OPTIONS.map((opt) => {
          const selected = draft.paymentMethod === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onUpdateDraft({ paymentMethod: opt.id })}
              style={{
                minHeight: 36, borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: 'pointer',
                border: selected ? '1.5px solid #E11D8F' : '1px solid #BAE6FD',
                background: selected ? '#FDF2F8' : '#FFFFFF',
                color: selected ? '#BE185D' : '#334155',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  </div>
);
