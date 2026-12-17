import React, { useCallback, useEffect, useState } from 'react';
import { AdminVoiceConfig, UpdateVoiceConfigPayload, voiceApi } from '../api/voice-api';
import { useI18n } from '../i18n/I18nContext';
import { IconAlert, IconCheck, IconCheckCircle, IconTrash } from './icons/ActionIcons';
import { IconKey, IconLineChat, IconMic } from './icons/Icons';

interface Props { onNotify: (msg: string) => void; }

const inputStyle: React.CSSProperties = {
  minHeight: 40, padding: '0 10px', borderRadius: 8, border: '1px solid #CBD5E1',
  fontSize: 13.5, color: '#0F172A', background: '#FFFFFF', width: '100%', boxSizing: 'border-box',
};
const labelStyle: React.CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, fontWeight: 600, color: '#475569',
};

const SwitchRow: React.FC<{
  title: string; desc: string; checked: boolean; disabled: boolean; color: string; onToggle: () => void; icon?: React.ReactNode;
}> = ({ title, desc, checked, disabled, color, onToggle, icon }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
    <div>
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 700, color: '#0F172A' }}>
        {icon}<span>{title}</span>
      </div>
      <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>{desc}</div>
    </div>
    <button
      type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={onToggle}
      style={{
        width: 46, height: 25, borderRadius: 999, border: 'none', padding: 3, cursor: disabled ? 'not-allowed' : 'pointer',
        background: checked ? color : '#CBD5E1', display: 'inline-flex', alignItems: 'center',
        justifyContent: checked ? 'flex-end' : 'flex-start', flexShrink: 0,
      }}
    >
      <span style={{ width: 19, height: 19, borderRadius: '50%', background: '#FFFFFF', boxShadow: '0 1px 3px rgba(15,23,42,0.25)' }} />
    </button>
  </div>
);

export const AdminVoiceConfigPanel: React.FC<Props> = ({ onNotify }) => {
  const { t } = useI18n();
  const [config, setConfig] = useState<AdminVoiceConfig | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [lineEnabled, setLineEnabled] = useState(true);
  const [webEnabled, setWebEnabled] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [model, setModel] = useState('gemini-2.5-flash-native-audio-preview-12-2025');
  const [chatModel, setChatModel] = useState('gemini-2.5-flash');
  const [voiceName, setVoiceName] = useState('Aoede');
  const [botName, setBotName] = useState('น้องดริ้งก์');
  const [maxDurationSec, setMaxDurationSec] = useState(300);
  const [silenceTimeoutSec, setSilenceTimeoutSec] = useState(45);
  const [systemPromptExtra, setSystemPromptExtra] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  const applyConfig = useCallback((next: AdminVoiceConfig) => {
    setConfig(next); setEnabled(next.enabled); setLineEnabled(next.lineEnabled); setWebEnabled(next.webEnabled);
    setModel(next.model); setChatModel(next.chatModel); setVoiceName(next.voiceName); setBotName(next.botName);
    setMaxDurationSec(next.maxDurationSec); setSilenceTimeoutSec(next.silenceTimeoutSec); setSystemPromptExtra(next.systemPromptExtra);
  }, []);

  const load = useCallback(async () => {
    try { applyConfig(await voiceApi.getAdmin()); }
    catch (e) { onNotify(e instanceof Error ? e.message : t('voiceSaveFailed')); }
  }, [applyConfig, onNotify, t]);

  useEffect(() => { void load(); }, [load]);

  const commit = async (patch: UpdateVoiceConfigPayload, msg: string) => {
    setSaving(true);
    try { applyConfig(await voiceApi.updateAdmin(patch)); setApiKeyInput(''); onNotify(msg); }
    catch (e) { onNotify(e instanceof Error ? e.message : t('voiceSaveFailed')); }
    finally { setSaving(false); }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: UpdateVoiceConfigPayload = {
      enabled, lineEnabled, webEnabled, model: model.trim(), chatModel: chatModel.trim(), voiceName,
      botName: botName.trim(), maxDurationSec: Number(maxDurationSec), silenceTimeoutSec: Number(silenceTimeoutSec), systemPromptExtra,
    };
    if (apiKeyInput.trim()) payload.geminiApiKey = apiKeyInput.trim();
    void commit(payload, t('voiceConfigSaved'));
  };

  const handleTest = async () => {
    setTesting(true); setTestResult(null);
    try {
      const res = await voiceApi.testConnection({ apiKey: apiKeyInput.trim() || undefined, model: chatModel.trim() || undefined });
      setTestResult({ ok: true, text: `${t('voiceTestOk')} (${res.model} · ${res.latencyMs} ms)` });
      onNotify(t('voiceTestOk'));
    } catch (e) {
      const msg = e instanceof Error ? e.message : t('voiceTestFailed');
      setTestResult({ ok: false, text: msg }); onNotify(msg);
    } finally { setTesting(false); }
  };

  const isReady = Boolean(config?.hasApiKey);
  const badge = !isReady
    ? { bg: '#FEF2F2', border: '#FECACA', color: '#B91C1C', label: t('voiceBadgeNoKey') }
    : enabled
      ? { bg: '#F0FDF4', border: '#BBF7D0', color: '#15803D', label: t('voiceBadgeEnabled') }
      : { bg: '#FFFBEB', border: '#FDE68A', color: '#B45309', label: t('voiceBadgeDisabled') };

  return (
    <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 760 }}>
      <div className="dg-card" style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 700, color: '#0F172A' }}>
            <IconMic size={17} style={{ color: '#059669' }} /><span>{t('voiceConfigTitle')}</span>
          </div>
          <div style={{ fontSize: 12, color: '#64748B', marginTop: 3 }}>{t('voiceConfigSubtitle')}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: 999, border: `1px solid ${badge.border}`, background: badge.bg, color: badge.color, fontSize: 12, fontWeight: 700 }}>
            {isReady && enabled ? <IconCheckCircle size={14} /> : <IconAlert size={14} />}<span>{badge.label}</span>
          </span>
          <button type="submit" disabled={saving} className="dg-btn-icon" style={{ minHeight: 38, padding: '0 14px', borderRadius: 8, border: 'none', background: '#1D4ED8', color: '#FFFFFF', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            <IconCheck size={14} /><span>{saving ? t('shopSavingBtn') : t('shopSaveBtn')}</span>
          </button>
        </div>
      </div>

      <div className="dg-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <SwitchRow title={t('voiceEnableLabel')} desc={t('voiceEnableDesc')} checked={enabled} disabled={saving} color="#16A34A" onToggle={() => { const v = !enabled; setEnabled(v); void commit({ enabled: v }, t('voiceConfigSaved')); }} />
        <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <SwitchRow icon={<IconLineChat size={15} style={{ color: '#06C755' }} />} title={t('voiceLineChannelLabel')} desc={t('voiceLineChannelDesc')} checked={lineEnabled} disabled={saving} color="#06C755" onToggle={() => { const v = !lineEnabled; setLineEnabled(v); void commit({ lineEnabled: v }, t('voiceConfigSaved')); }} />
          <SwitchRow icon={<IconMic size={15} style={{ color: '#64748B' }} />} title={t('voiceWebChannelLabel')} desc={t('voiceWebChannelDesc')} checked={webEnabled} disabled={saving} color="#2563EB" onToggle={() => { const v = !webEnabled; setWebEnabled(v); void commit({ webEnabled: v }, t('voiceConfigSaved')); }} />
        </div>

        <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
              <IconKey size={15} style={{ color: '#D97706' }} /><span>{t('voiceApiKeyLabel')}</span>
            </span>
            {config?.hasApiKey && (
              <span style={{ fontSize: 12, color: '#15803D', fontWeight: 600 }}>
                {config.apiKeyMasked} ({config.apiKeySource === 'database' ? 'DB Encrypted' : 'ENV'})
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input type="password" value={apiKeyInput} onChange={(e) => setApiKeyInput(e.target.value)} placeholder={config?.hasApiKey ? t('voiceApiKeyReplacePlaceholder') : 'AIzaSy...'} autoComplete="new-password" style={{ ...inputStyle, flex: 1, minWidth: 220 }} />
            <button type="button" onClick={() => void handleTest()} disabled={testing || saving} className="dg-btn-icon" style={{ minHeight: 40, padding: '0 12px', borderRadius: 8, border: '1px solid #1D4ED8', background: '#EFF6FF', color: '#1D4ED8', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
              <IconCheckCircle size={14} /><span>{testing ? t('voiceTestingBtn') : t('voiceTestBtn')}</span>
            </button>
            {config?.apiKeySource === 'database' && (
              <button type="button" onClick={() => void commit({ clearApiKey: true }, t('voiceKeyCleared'))} disabled={saving} className="dg-btn-icon" style={{ minHeight: 40, padding: '0 12px', borderRadius: 8, border: '1px solid #FECACA', background: '#FEF2F2', color: '#B91C1C', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
                <IconTrash size={14} /><span>{t('voiceClearKeyBtn')}</span>
              </button>
            )}
          </div>
          {testResult && (
            <div style={{ fontSize: 12, fontWeight: 600, padding: '8px 10px', borderRadius: 8, background: testResult.ok ? '#F0FDF4' : '#FEF2F2', color: testResult.ok ? '#15803D' : '#B91C1C', border: `1px solid ${testResult.ok ? '#BBF7D0' : '#FECACA'}` }}>
              {testResult.text}
            </div>
          )}
        </div>
      </div>

      <div className="dg-card" style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
        <label style={labelStyle}><span>{t('voiceBotNameLabel')}</span><input value={botName} onChange={(e) => setBotName(e.target.value)} style={inputStyle} /></label>
        <label style={labelStyle}><span>{t('voiceChatModelLabel')}</span><input value={chatModel} onChange={(e) => setChatModel(e.target.value)} style={inputStyle} /></label>
        <label style={labelStyle}><span>{t('voiceLiveModelLabel')}</span><input value={model} onChange={(e) => setModel(e.target.value)} style={inputStyle} /></label>
        <label style={labelStyle}>
          <span>{t('voicePresetLabel')}</span>
          <select value={voiceName} onChange={(e) => setVoiceName(e.target.value)} style={inputStyle}>
            {(config?.allowedVoices ?? ['Aoede', 'Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir']).map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </label>
        <label style={labelStyle}><span>{t('voiceMaxDurationLabel')}</span><input type="number" min={60} max={600} value={maxDurationSec} onChange={(e) => setMaxDurationSec(Number(e.target.value))} style={inputStyle} /></label>
        <label style={labelStyle}><span>{t('voiceSilenceTimeoutLabel')}</span><input type="number" min={15} max={120} value={silenceTimeoutSec} onChange={(e) => setSilenceTimeoutSec(Number(e.target.value))} style={inputStyle} /></label>
        <label style={{ ...labelStyle, gridColumn: '1 / -1' }}>
          <span>{t('voicePromptExtraLabel')}</span>
          <textarea rows={3} value={systemPromptExtra} onChange={(e) => setSystemPromptExtra(e.target.value)} placeholder={t('voicePromptExtraPlaceholder')} style={{ ...inputStyle, minHeight: 74, padding: 10, resize: 'vertical', fontFamily: 'inherit' }} />
        </label>
      </div>
    </form>
  );
};
