import React, { useState } from 'react';
import { voiceApi, VoiceCartAction } from '../../api/voice-api';
import { useI18n } from '../../i18n/I18nContext';
import { IconSend } from '../icons/Icons';

interface ChatItem {
  id: string;
  role: 'user' | 'model';
  text: string;
  badges?: string[];
}

interface Props {
  customerUser: string;
  botName: string;
  onActions: (actions: VoiceCartAction[]) => string[];
  onNotify: (msg: string) => void;
}

export const VoiceTextTab: React.FC<Props> = ({ customerUser, botName, onActions, onNotify }) => {
  const { t } = useI18n();
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const quickPrompts = [
    t('voiceQuickOrder'),
    t('voiceQuickStatus'),
    t('voiceQuickBags'),
  ];

  const sendText = async (text: string) => {
    const clean = text.trim();
    if (!clean || sending) return;
    setSending(true);
    setInput('');
    const history = messages.map((m) => ({ role: m.role, text: m.text }));
    const userItem: ChatItem = { id: `u-${Date.now()}`, role: 'user', text: clean };
    setMessages((prev) => [...prev, userItem]);

    try {
      const res = await voiceApi.chat({ message: clean, history }, customerUser);
      const badges = res.actions.length > 0 ? onActions(res.actions) : [];
      setMessages((prev) => [...prev, { id: `m-${Date.now()}`, role: 'model', text: res.reply, badges }]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : t('voiceChatFailed');
      onNotify(msg);
      setMessages((prev) => [...prev, { id: `e-${Date.now()}`, role: 'model', text: msg }]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {messages.length === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ padding: 12, borderRadius: 12, background: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: 12.5, color: '#475569', lineHeight: 1.55 }}>
              {t('voiceTextWelcome', { botName })}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {quickPrompts.map((q) => (
                <button key={q} type="button" onClick={() => void sendText(q)} style={{ padding: '6px 10px', borderRadius: 999, border: '1px solid #BFDBFE', background: '#EFF6FF', color: '#1D4ED8', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            style={{
              alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: '88%',
              padding: '8px 11px',
              borderRadius: 12,
              fontSize: 13,
              lineHeight: 1.45,
              whiteSpace: 'pre-wrap',
              background: m.role === 'user' ? '#1D4ED8' : '#FFFFFF',
              color: m.role === 'user' ? '#FFFFFF' : '#0F172A',
              border: m.role === 'model' ? '1px solid #E2E8F0' : 'none',
            }}
          >
            <div>{m.text}</div>
            {m.badges && m.badges.length > 0 && (
              <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {m.badges.map((b, i) => (
                  <span key={`${m.id}-${i}`} style={{ fontSize: 11, fontWeight: 600, padding: '2px 7px', borderRadius: 999, background: '#ECFDF5', color: '#047857', border: '1px solid #A7F3D0' }}>
                    {b}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); void sendText(input); }}
        style={{ padding: 10, borderTop: '1px solid #E2E8F0', background: '#FFFFFF', display: 'flex', gap: 6 }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={sending}
          placeholder={t('voiceTextInputPlaceholder')}
          style={{ flex: 1, minHeight: 38, padding: '0 10px', borderRadius: 8, border: '1px solid #CBD5E1', fontSize: 13 }}
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          style={{ minHeight: 38, padding: '0 12px', borderRadius: 8, border: 'none', background: '#1D4ED8', color: '#FFFFFF', cursor: sending ? 'wait' : 'pointer' }}
        >
          <IconSend size={14} />
        </button>
      </form>
    </div>
  );
};
