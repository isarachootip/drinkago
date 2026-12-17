import React, { useEffect, useRef, useState } from 'react';
import { VoiceLogEntry } from '../../domain/voice-call-state';
import { useI18n } from '../../i18n/I18nContext';
import { IconLineChat, IconSend } from '../icons/Icons';

interface Props {
  botName: string;
  logs: VoiceLogEntry[];
  isConnected: boolean;
  onSendText: (text: string) => void;
}

export const VoiceTranscriptBox: React.FC<Props> = ({ botName, logs, isConnected, onSendText }) => {
  const { t } = useI18n();
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const lastText = logs[logs.length - 1]?.text ?? '';

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [logs.length, lastText]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendText(draft);
    setDraft('');
  };

  return (
    <section className="dg-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderBottom: '1px solid #E2E8F0', paddingBottom: 8 }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 700, color: '#0F172A' }}>
          <IconLineChat size={15} style={{ color: '#16A34A' }} />
          <span>การสนทนาสดกับ{botName}</span>
        </div>
        <span style={{ fontSize: 11, color: '#64748B' }}>Real-time</span>
      </div>

      <div style={{ flex: 1, minHeight: 140, maxHeight: 260, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, paddingRight: 2 }}>
        {logs.length === 0 ? (
          <div style={{ flex: 1, minHeight: 120, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', color: '#64748B', padding: '12px 10px', gap: 4 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: '#334155' }}>พร้อมรับออเดอร์แล้วครับ</div>
            <div style={{ fontSize: 12, lineHeight: 1.55, maxWidth: 320 }}>
              แตะปุ่มโทรศัพท์สีแดงด้านบนเพื่อเริ่มต่อสาย พอเปลี่ยนเป็นสีเขียวก็กดปุ่มพูดสั่งน้ำได้เลย ข้อความสนทนาจะแสดงที่นี่แบบ Real-time ครับ
            </div>
          </div>
        ) : (
          logs.map((entry) => (
            <div
              key={entry.id}
              style={{
                alignSelf: entry.sender === 'user' ? 'flex-end' : entry.sender === 'system' ? 'center' : 'flex-start',
                maxWidth: '88%',
                padding: entry.sender === 'system' ? '4px 10px' : '8px 12px',
                borderRadius: entry.sender === 'system' ? 999 : 14,
                fontSize: entry.sender === 'system' ? 11.5 : 13,
                lineHeight: 1.5,
                background: entry.sender === 'user' ? '#DCFCE7' : entry.sender === 'system' ? '#F1F5F9' : '#F8FAFC',
                color: entry.sender === 'system' ? '#475569' : '#0F172A',
                border: entry.sender === 'system' ? 'none' : `1px solid ${entry.sender === 'user' ? '#86EFAC' : '#E2E8F0'}`,
              }}
            >
              {entry.sender !== 'system' && (
                <div style={{ fontSize: 10.5, fontWeight: 700, color: entry.sender === 'user' ? '#15803D' : '#475569', marginBottom: 2 }}>
                  {entry.sender === 'user' ? 'คุณ' : botName}
                </div>
              )}
              <div>{entry.text}</div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {isConnected && (
        <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 6, paddingTop: 4, borderTop: '1px solid #F1F5F9' }}>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t('voiceInCallTextPlaceholder')}
            style={{ flex: 1, minHeight: 38, padding: '0 10px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 12.5 }}
          />
          <button type="submit" style={{ minHeight: 38, padding: '0 12px', borderRadius: 10, border: 'none', background: '#0F172A', color: '#FFFFFF', cursor: 'pointer' }}>
            <IconSend size={14} />
          </button>
        </form>
      )}
    </section>
  );
};
