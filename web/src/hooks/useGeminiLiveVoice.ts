import { useCallback, useEffect, useRef, useState } from 'react';
import { voiceApi, VoiceCartAction } from '../api/voice-api';
import { createPcmPlayer, MicCaptureController, PcmAudioPlayer, startMicCapture } from '../domain/pcm-audio';
import { appendVoiceLog, isVoiceCallActive, MicMode, VoiceCallStatus, VoiceLogEntry } from '../domain/voice-call-state';
import { processLiveServerMessage } from '../domain/voice-live-protocol';

export { isVoiceCallActive };
export type { MicMode, VoiceCallStatus, VoiceLogEntry };

interface Options {
  customerUser: string;
  initialMicMode?: MicMode;
  onActions: (actions: VoiceCartAction[]) => string[];
  onErrorNotice: (msg: string) => void;
}

const WS_BASE = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained';
const GREETING_PROMPT = 'เริ่มทักทายลูกค้าสั้นๆ เป็นภาษาไทยตอนนี้เลยครับ';

export function useGeminiLiveVoice({ customerUser, initialMicMode = 'PTT', onActions, onErrorNotice }: Options) {
  const [status, setStatus] = useState<VoiceCallStatus>('idle');
  const [micMode, setMicMode] = useState<MicMode>(initialMicMode);
  const [pttActive, setPttActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [remainingSec, setRemainingSec] = useState(0);
  const [logs, setLogs] = useState<VoiceLogEntry[]>([]);
  const [errorText, setErrorText] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const micRef = useRef<MicCaptureController | null>(null);
  const playerRef = useRef<PcmAudioPlayer | null>(null);
  const setupReadyRef = useRef(false);
  const startNewBubbleRef = useRef(true);
  const lastActivityRef = useRef(Date.now());
  const silenceSecRef = useRef(45);
  const maxDurationRef = useRef(180);
  const botNameRef = useRef('น้องดริ้งก์');
  const micModeRef = useRef<MicMode>(initialMicMode);
  const pttActiveRef = useRef(false);
  const isMutedRef = useRef(false);
  micModeRef.current = micMode;
  pttActiveRef.current = pttActive;
  isMutedRef.current = isMuted;

  const isConnected = isVoiceCallActive(status);

  const pushLog = useCallback((sender: VoiceLogEntry['sender'], text: string, forceNew = false) => {
    setLogs((prev) => appendVoiceLog(prev, sender, text, forceNew || startNewBubbleRef.current));
    if (sender !== 'system') startNewBubbleRef.current = false;
  }, []);

  const disconnect = useCallback((reason?: string) => {
    setupReadyRef.current = false;
    micRef.current?.stop(); micRef.current = null;
    playerRef.current?.close(); playerRef.current = null;
    if (wsRef.current) { try { wsRef.current.close(); } catch { /* ignore */ } wsRef.current = null; }
    setPttActive(false); setIsMuted(false); setMicLevel(0); setStatus('idle'); setRemainingSec(0);
    if (reason) pushLog('system', reason, true);
  }, [pushLog]);

  useEffect(() => () => disconnect(), [disconnect]);

  useEffect(() => {
    if (!isConnected) return;
    const timer = window.setInterval(() => {
      setRemainingSec((cur) => {
        if (cur <= 1) { disconnect('หมดเวลาสนทนาอัตโนมัติแล้วครับ'); return 0; }
        return cur - 1;
      });
      if (Date.now() - lastActivityRef.current > silenceSecRef.current * 1000) {
        disconnect('วางสายอัตโนมัติเนื่องจากไม่มีเสียงสนทนา');
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isConnected, disconnect]);

  useEffect(() => {
    if (!isConnected || !micRef.current) return;
    const muted = micMode === 'PTT' ? !pttActive : isMuted;
    micRef.current.setMuted(muted);
    if (muted) setMicLevel(0);
  }, [micMode, pttActive, isMuted, isConnected]);

  const handleSetupComplete = useCallback(() => {
    if (setupReadyRef.current) return;
    setupReadyRef.current = true;
    lastActivityRef.current = Date.now();
    setRemainingSec(maxDurationRef.current);
    setStatus('listening');
    micRef.current?.setMuted(micModeRef.current === 'PTT' ? !pttActiveRef.current : isMutedRef.current);
    pushLog('system', `เชื่อมต่อสายคุยสดกับ${botNameRef.current}แล้ว พูดสั่งน้ำดื่มหรือถามสถานะได้เลยครับ`, true);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        clientContent: { turns: [{ role: 'user', parts: [{ text: GREETING_PROMPT }] }], turnComplete: true },
      }));
    }
  }, [pushLog]);

  const connect = useCallback(async () => {
    setErrorText(null); setIsMuted(false); setPttActive(false); setMicLevel(0); setStatus('connecting');
    setupReadyRef.current = false; startNewBubbleRef.current = true;
    try {
      const session = await voiceApi.createSession(customerUser);
      silenceSecRef.current = session.silenceTimeoutSec;
      maxDurationRef.current = session.maxDurationSec;
      botNameRef.current = session.botName;
      lastActivityRef.current = Date.now();

      playerRef.current = createPcmPlayer((speaking) => {
        setStatus((cur) => (isVoiceCallActive(cur) ? (speaking ? 'speaking' : 'listening') : cur));
      });
      micRef.current = await startMicCapture((b64, hasVoice, level) => {
        if (!setupReadyRef.current) return;
        setMicLevel(level);
        if (hasVoice) lastActivityRef.current = Date.now();
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ realtimeInput: { audio: { mimeType: 'audio/pcm;rate=16000', data: b64 } } }));
        }
      }, true);

      const ws = new WebSocket(`${WS_BASE}?access_token=${encodeURIComponent(session.token)}`);
      wsRef.current = ws;
      ws.onopen = () => {
        const model = session.model.startsWith('models/') ? session.model : `models/${session.model}`;
        ws.send(JSON.stringify({ setup: { model } }));
      };
      ws.onmessage = async (ev) => {
        const text = ev.data instanceof Blob ? await ev.data.text() : String(ev.data);
        await processLiveServerMessage(text, {
          customerUser, ws: wsRef.current, player: playerRef.current,
          onAction: (action) => {
            const notes = onActions([action]);
            notes.forEach((n) => pushLog('system', n, true));
            return { ok: true, notes };
          },
          onSetupComplete: handleSetupComplete,
          onActivity: () => { lastActivityRef.current = Date.now(); },
          onStartNewBubble: () => { startNewBubbleRef.current = true; },
          onLog: pushLog,
        });
      };
      ws.onerror = () => {
        const msg = 'การเชื่อมต่อเสียงกับ Google Gemini ขัดข้อง กรุณาลองใหม่หรือใช้แท็บแชทพิมพ์';
        setErrorText(msg); onErrorNotice(msg); disconnect(); setStatus('error');
      };
      ws.onclose = () => { if (wsRef.current === ws) disconnect(); };
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'ไม่สามารถเริ่มสนทนาด้วยเสียงได้';
      setErrorText(msg); setStatus('error'); onErrorNotice(msg);
      micRef.current?.stop(); micRef.current = null;
      playerRef.current?.close(); playerRef.current = null;
    }
  }, [customerUser, disconnect, handleSetupComplete, onActions, onErrorNotice, pushLog]);

  const sendTextInCall = useCallback((text: string) => {
    const clean = text.trim();
    if (!clean || wsRef.current?.readyState !== WebSocket.OPEN) return;
    lastActivityRef.current = Date.now();
    pushLog('user', clean, true);
    startNewBubbleRef.current = true;
    wsRef.current.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: clean }] }], turnComplete: true } }));
  }, [pushLog]);

  const setHoldToTalk = useCallback((holding: boolean) => {
    setPttActive(holding);
    if (holding) { playerRef.current?.stopAll(); lastActivityRef.current = Date.now(); }
    else {
      setMicLevel(0);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
      }
    }
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => { if (!prev) setMicLevel(0); return !prev; });
  }, []);

  const finishSpeaking = useCallback(() => {
    if (wsRef.current?.readyState !== WebSocket.OPEN) return;
    lastActivityRef.current = Date.now();
    wsRef.current.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
  }, []);

  return {
    status, isConnected, micMode, setMicMode, pttActive, setHoldToTalk, isMuted, toggleMute,
    micLevel, remainingSec, logs, errorText, connect, disconnect, sendTextInCall, finishSpeaking,
  };
}
