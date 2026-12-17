import React, { useEffect, useRef } from 'react';
import { VoiceLogEntry } from '../../domain/voice-call-state';
import { IconLineChat } from '../icons/Icons';

interface Props {
  botName: string;
  logs: VoiceLogEntry[];
}

export const VoiceTranscriptFeed: React.FC<Props> = ({ botName, logs }) => {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const lastText = logs[logs.length - 1]?.text ?? '';

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [logs.length, lastText]);

  return (
    <section className="ilife-panel" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
          borderBottom: '1px solid #E0F2FE', paddingBottom: 10,
        }}
      >
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 14.5, fontWeight: 800, color: '#0F2942' }}>
          <IconLineChat size={16} style={{ color: '#E11D8F' }} />
          <span>การสนทนาสดกับ{botName}</span>
        </div>
        <span style={{ fontSize: 11.5, color: '#64748B' }}>พูดหรือสลับเป็นพิมพ์ด้านล่างได้ทันที</span>
      </div>

      <div
        style={{
          minHeight: 240,
          maxHeight: 390,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          paddingRight: 4,
        }}
      >
        {logs.length === 0 ? (
          <div
            style={{
              height: 220,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              padding: '0 16px',
              gap: 6,
            }}
          >
            <div style={{ fontSize: 14.5, fontWeight: 700, color: '#0369A1' }}>พร้อมรับออเดอร์น้ำดื่มอัลคาไลน์ ilife แล้วครับ</div>
            <div style={{ fontSize: 12.5, color: '#64748B', maxWidth: 340, lineHeight: 1.55 }}>
              กดปุ่มเริ่มคุยด้านล่าง หรือสลับเป็นโหมดพิมพ์ (Key) เพื่อสั่งน้ำดื่ม แจ้งที่อยู่ คืนถุง และยืนยันออเดอร์ได้เลย ข้อความสนทนาจะแสดงที่นี่แบบ Real-time ครับ
            </div>
          </div>
        ) : (
          logs.map((entry) =>
            entry.sender === 'system' ? (
              <div
                key={entry.id}
                style={{
                  alignSelf: 'center',
                  fontSize: 11.5,
                  color: '#0369A1',
                  background: '#F0F9FF',
                  border: '1px solid #E0F2FE',
                  padding: '3px 12px',
                  borderRadius: 999,
                  textAlign: 'center',
                }}
              >
                {entry.text}
              </div>
            ) : (
              <div
                key={entry.id}
                className={entry.sender === 'user' ? 'ilife-bubble-user' : 'ilife-bubble-bot'}
                style={{ padding: '9px 13px', fontSize: 13.5, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}
              >
                <div style={{ fontSize: 10.5, fontWeight: 800, opacity: 0.78, marginBottom: 2 }}>
                  {entry.sender === 'user' ? 'คุณ' : botName}
                </div>
                <div>{entry.text}</div>
              </div>
            ),
          )
        )}
        <div ref={bottomRef} />
      </div>
    </section>
  );
};
