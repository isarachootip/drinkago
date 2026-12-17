import React, { useRef, useState } from 'react';
import { customerApi } from '../../api/role-api';
import { formatBaht } from '../../api/schemas';
import { uploadSelectedOrDemoPhoto } from '../../domain/photo-picker';
import { VoiceCreatedOrder } from '../../domain/voice-order-state';
import { IconCheckCircle, IconRefresh } from '../icons/ActionIcons';
import { PromptPayQrCard } from '../PromptPayQrCard';

interface Props {
  order: VoiceCreatedOrder;
  customerUser: string;
  onGoTrack: (orderId: string) => void;
  onStartNewOrder: () => void;
  onNotify: (msg: string) => void;
}

export const VoiceOrderSuccessCard: React.FC<Props> = ({
  order,
  customerUser,
  onGoTrack,
  onStartNewOrder,
  onNotify,
}) => {
  const [payStatus, setPayStatus] = useState<'UNPAID' | 'PENDING_VERIFY' | 'PAID'>(
    (order.paymentStatus as 'UNPAID' | 'PENDING_VERIFY' | 'PAID') || 'UNPAID',
  );
  const [busySlip, setBusySlip] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleUploadSlip = async (file: File | null) => {
    setBusySlip(true);
    try {
      const slipUrl = await uploadSelectedOrDemoPhoto(file, `slip-${order.code}.png`);
      await customerApi.submitSlip(order.id, slipUrl, `VOICE-${Date.now()}`, customerUser);
      setPayStatus('PENDING_VERIFY');
      onNotify(`แนบสลิปสำหรับออเดอร์ #${order.code} เรียบร้อยแล้วครับ`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'แนบสลิปไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setBusySlip(false);
    }
  };

  return (
    <section className="ilife-success-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#047857', fontWeight: 800, fontSize: 15.5 }}>
          <span className="ilife-ping-dot" />
          <IconCheckCircle size={18} />
          <span>เปิดออเดอร์ #{order.code} สำเร็จแล้ว!</span>
        </div>
        <span style={{ padding: '3px 10px', borderRadius: 999, background: '#D1FAE5', color: '#065F46', fontSize: 11.5, fontWeight: 800 }}>
          {order.paymentMethod === 'PROMPTPAY' ? 'พร้อมชำระเงิน' : 'ยืนยันออเดอร์แล้ว'}
        </span>
      </div>

      <div style={{ background: '#FFFFFF', border: '1px solid #A7F3D0', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: '#475569' }}>ยอดชำระสุทธิ</span>
          <strong className="dg-num" style={{ fontSize: 16, color: '#0284C7' }}>{formatBaht(order.totalSatang)}</strong>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: '#475569' }}>รหัส OTP ส่งมอบ (แจ้งไรเดอร์)</span>
          <span className="dg-num" style={{ fontSize: 16, fontWeight: 800, letterSpacing: '0.12em', padding: '2px 10px', borderRadius: 8, background: '#FDF2F8', color: '#BE185D', border: '1px solid #F9A8D4' }}>
            {order.deliveryOtp}
          </span>
        </div>
        <div style={{ fontSize: 12.5, color: '#334155', paddingTop: 4, borderTop: '1px dashed #E2E8F0' }}>
          <div><strong>ที่อยู่จัดส่ง:</strong> {order.addressDetail}</div>
          {order.stationName && <div><strong>ตู้กดน้ำ:</strong> {order.stationName}</div>}
          {order.expectBagReturn > 0 && <div><strong>แจ้งคืนถุงเปล่า:</strong> {order.expectBagReturn} ใบ</div>}
          {order.pushedToLine && <div style={{ color: '#059669', fontWeight: 700, marginTop: 2 }}>✓ ส่งการ์ดคำสั่งซื้อเข้าแชท LINE เรียบร้อยแล้ว</div>}
        </div>
      </div>

      {order.paymentMethod === 'PROMPTPAY' && (
        <>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              e.target.value = '';
              void handleUploadSlip(f);
            }}
          />
          <PromptPayQrCard
            totalSatang={order.totalSatang}
            paymentStatus={payStatus}
            busy={busySlip}
            compact
            onSubmitSlip={() => fileRef.current?.click()}
          />
        </>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button
          type="button"
          onClick={() => onGoTrack(order.id)}
          className="ilife-btn-primary"
          style={{ flex: 1, minHeight: 44, padding: '0 16px', fontSize: 13.5 }}
        >
          <span>ติดตามสถานะออเดอร์</span>
        </button>
        <button
          type="button"
          onClick={onStartNewOrder}
          className="dg-btn-icon"
          style={{ minHeight: 44, padding: '0 14px', borderRadius: 999, border: '1px solid #BAE6FD', background: '#FFFFFF', color: '#0369A1', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
        >
          <IconRefresh size={14} />
          <span>สั่งออเดอร์ใหม่</span>
        </button>
      </div>
    </section>
  );
};
