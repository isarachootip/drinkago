import React, { useEffect, useRef } from 'react';
import { VoiceLogEntry } from '../../domain/voice-call-state';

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
    <div className="ilife-chat-feed">
      {logs.length === 0 ? (
        <div
          style={{
            margin: 'auto',
            textAlign: 'center',
            padding: '18px 14px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0369A1' }}>
            พร้อมรับออเดอร์กับ{botName}แล้วครับ
          </div>
          <div style={{ fontSize: 12, color: '#64748B', maxWidth: 280, lineHeight: 1.45 }}>
            กดปุ่มไมค์ด้านล่างเพื่อเริ่มคุย หรือสลับเป็นโหมดพิมพ์เพื่อสั่งน้ำดื่มได้เลยครับ
          </div>
        </div>
      ) : (
        logs.map((entry) =>
          entry.sender === 'system' ? (
            <div key={entry.id} className="ilife-bubble-sys">
              {entry.text}
            </div>
          ) : (
            <div
              key={entry.id}
              className={entry.sender === 'user' ? 'ilife-bubble-user' : 'ilife-bubble-bot'}
            >
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  color: entry.sender === 'user' ? '#BE185D' : '#0369A1',
                  marginBottom: 2,
                }}
              >
                {entry.sender === 'user' ? 'คุณ' : botName}
              </div>
              <div>{entry.text}</div>
            </div>
          ),
        )
      )}
      <div ref={bottomRef} />
    </div>
  );
};
