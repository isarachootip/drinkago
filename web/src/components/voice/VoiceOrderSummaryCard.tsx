import React from 'react';
import { formatBaht } from '../../api/schemas';
import { VoiceSnapshot } from '../../api/voice-api';
import {
  calculateVoiceTotalSatang,
  getMissingVoiceOrderFields,
  getVoiceCartItems,
  MISSING_FIELD_LABELS,
  VoiceCreatedOrder,
  VoiceOrderDraft,
} from '../../domain/voice-order-state';
import { IconCheckCircle } from '../icons/ActionIcons';
import { IconBag } from '../icons/Icons';
import { VoiceOrderDeliveryFields } from './VoiceOrderDeliveryFields';
import { VoiceOrderSuccessCard } from './VoiceOrderSuccessCard';

interface Props {
  botName: string;
  customerUser: string;
  draft: VoiceOrderDraft;
  snapshot: VoiceSnapshot | null;
  createdOrder: VoiceCreatedOrder | null;
  isSubmitting: boolean;
  onUpdateDraft: (patch: Partial<VoiceOrderDraft>) => void;
  onUseSavedAddress: (addressId?: string) => void;
  onPinGps: () => void;
  onConfirmManual: () => void;
  onGoTrack: (orderId: string) => void;
  onStartNewOrder: () => void;
  onNotify: (msg: string) => void;
}

export const VoiceOrderSummaryCard: React.FC<Props> = (props) => {
  if (props.createdOrder) {
    return (
      <VoiceOrderSuccessCard
        order={props.createdOrder}
        customerUser={props.customerUser}
        onGoTrack={props.onGoTrack}
        onStartNewOrder={props.onStartNewOrder}
        onNotify={props.onNotify}
      />
    );
  }

  const catalog = props.snapshot?.catalog ?? [];
  const byId = new Map(catalog.map((c) => [c.id, c]));
  const cartItems = getVoiceCartItems(props.draft);
  const totalSatang = calculateVoiceTotalSatang(props.draft, catalog);
  const missing = getMissingVoiceOrderFields(props.draft);
  const bagBalance = props.snapshot?.bagBalance ?? 0;
  const shopOpen = props.snapshot?.shopOpen ?? true;
  const canConfirm = missing.length === 0 && shopOpen && !props.isSubmitting;

  const setQty = (productId: number, delta: number) => {
    const nextQty = Math.max(0, Math.min(99, (props.draft.cart[productId] ?? 0) + delta));
    const nextCart = { ...props.draft.cart };
    if (nextQty === 0) delete nextCart[productId];
    else nextCart[productId] = nextQty;
    props.onUpdateDraft({ cart: nextCart });
  };

  return (
    <section className="ilife-panel" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 800, color: '#0F2942', display: 'inline-flex', alignItems: 'center', gap: 7 }}>
          <IconBag size={16} style={{ color: '#E11D8F' }} />
          <span>ตะกร้าสั่งซื้อแบบ Real-time</span>
        </h3>
        <span className="dg-num" style={{ fontSize: 11.5, fontWeight: 700, padding: '2px 9px', borderRadius: 999, background: '#E0F2FE', color: '#0369A1' }}>
          ถุงค้าง {bagBalance} ใบ
        </span>
      </div>

      {cartItems.length === 0 ? (
        <div style={{ padding: '18px 12px', textAlign: 'center', fontSize: 13, color: '#64748B', border: '1.5px dashed #BAE6FD', borderRadius: 12, background: '#F8FAFC' }}>
          ยังไม่มีสินค้าในตะกร้า — พูดชื่อน้ำดื่มและจำนวนให้{props.botName}จดได้เลยครับ
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {cartItems.map((item) => {
            const prod = byId.get(item.productId);
            return (
              <div key={item.productId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 13.5 }}>
                <span style={{ flex: 1, fontWeight: 600, color: '#0F2942' }}>{prod?.name ?? `สินค้า #${item.productId}`}</span>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <button type="button" onClick={() => setQty(item.productId, -1)} style={{ width: 26, height: 26, borderRadius: 99, border: '1px solid #BAE6FD', background: '#F0F9FF', color: '#0369A1', fontWeight: 800, cursor: 'pointer' }}>-</button>
                  <span className="dg-num" style={{ minWidth: 20, textAlign: 'center', fontWeight: 700 }}>{item.qty}</span>
                  <button type="button" onClick={() => setQty(item.productId, 1)} style={{ width: 26, height: 26, borderRadius: 99, border: '1px solid #F9A8D4', background: '#FDF2F8', color: '#BE185D', fontWeight: 800, cursor: 'pointer' }}>+</button>
                </div>
                <span className="dg-num" style={{ minWidth: 68, textAlign: 'right', fontWeight: 700, color: '#0284C7' }}>
                  {formatBaht((prod?.priceSatang ?? 0) * item.qty)}
                </span>
              </div>
            );
          })}
          <div style={{ borderTop: '1px solid #E0F2FE', paddingTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 14, fontWeight: 800, color: '#0F2942' }}>ยอดชำระสุทธิ</span>
            <span className="dg-num" style={{ fontSize: 18, fontWeight: 800, color: '#E11D8F' }}>{formatBaht(totalSatang)}</span>
          </div>
        </div>
      )}

      {bagBalance > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '8px 10px', borderRadius: 10, background: '#F0F9FF', border: '1px solid #BAE6FD', fontSize: 12.5 }}>
          <span style={{ fontWeight: 700, color: '#0369A1' }}>จำนวนถุงเปล่าที่จะคืนรอบนี้</span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <button type="button" onClick={() => props.onUpdateDraft({ expectBagReturn: Math.max(0, props.draft.expectBagReturn - 1) })} style={{ width: 26, height: 26, borderRadius: 99, border: '1px solid #7DD3FC', background: '#FFFFFF', fontWeight: 800, cursor: 'pointer' }}>-</button>
            <span className="dg-num" style={{ minWidth: 22, textAlign: 'center', fontWeight: 800 }}>{props.draft.expectBagReturn}</span>
            <button type="button" onClick={() => props.onUpdateDraft({ expectBagReturn: Math.min(bagBalance, props.draft.expectBagReturn + 1) })} style={{ width: 26, height: 26, borderRadius: 99, border: '1px solid #7DD3FC', background: '#FFFFFF', fontWeight: 800, cursor: 'pointer' }}>+</button>
          </div>
        </div>
      )}

      <VoiceOrderDeliveryFields
        draft={props.draft}
        savedAddresses={props.snapshot?.savedAddresses ?? []}
        stations={props.snapshot?.stations ?? []}
        onUpdateDraft={props.onUpdateDraft}
        onUseSavedAddress={props.onUseSavedAddress}
        onPinGps={props.onPinGps}
      />

      {missing.length > 0 && (
        <div style={{ fontSize: 12, color: '#0369A1', background: '#F0F9FF', border: '1px solid #BAE6FD', borderRadius: 10, padding: '7px 10px' }}>
          ยังขาดข้อมูล: <strong>{missing.map((m) => MISSING_FIELD_LABELS[m]).join(' · ')}</strong>
        </div>
      )}

      <button type="button" onClick={props.onConfirmManual} disabled={!canConfirm} className="ilife-btn-primary" style={{ width: '100%', minHeight: 46, fontSize: 14.5 }}>
        <IconCheckCircle size={16} />
        <span>
          {props.isSubmitting
            ? 'กำลังสร้างออเดอร์ให้นะครับ รอสักครู่...'
            : props.draft.paymentMethod === 'PROMPTPAY'
              ? 'ยืนยันสั่งซื้อและรับ QR พร้อมเพย์'
              : 'ยืนยันสั่งซื้อตอนนี้'}
        </span>
      </button>
    </section>
  );
};
