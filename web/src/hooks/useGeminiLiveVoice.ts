import { useCallback, useEffect, useRef, useState } from 'react';
import { voiceApi, VoiceCartAction } from '../api/voice-api';
import { createPcmPlayer, MicCaptureController, PcmAudioPlayer, startMicCapture } from '../domain/pcm-audio';
import { parseLiveFunctionCall } from '../domain/voice-actions';

export type VoiceCallStatus = 'idle' | 'connecting' | 'connected' | 'error';
export type MicMode = 'PTT' | 'AUTO';

export interface VoiceLogEntry {
  id: string;
  sender: 'user' | 'bot' | 'system';
  text: string;
}

interface Options {
  customerUser: string;
  initialMicMode?: MicMode;
  onActions: (actions: VoiceCartAction[]) => string[];
  onErrorNotice: (msg: string) => void;
}

const WS_BASE = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained';

export function useGeminiLiveVoice({ customerUser, initialMicMode = 'PTT', onActions, onErrorNotice }: Options) {
  const [status, setStatus] = useState<VoiceCallStatus>('idle');
  const [micMode, setMicMode] = useState<MicMode>(initialMicMode);
  const [pttActive, setPttActive] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);
  const [logs, setLogs] = useState<VoiceLogEntry[]>([]);
  const [errorText, setErrorText] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const micRef = useRef<MicCaptureController | null>(null);
  const playerRef = useRef<PcmAudioPlayer | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const silenceSecRef = useRef<number>(45);
  const micModeRef = useRef<MicMode>(initialMicMode);
  micModeRef.current = micMode;

  const pushLog = useCallback((sender: VoiceLogEntry['sender'], text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setLogs((prev) => [...prev.slice(-30), { id: `${Date.now()}-${Math.random()}`, sender, text: clean }]);
  }, []);

  const disconnect = useCallback((reason?: string) => {
    micRef.current?.stop(); micRef.current = null;
    playerRef.current?.close(); playerRef.current = null;
    if (wsRef.current) { try { wsRef.current.close(); } catch { /* ignore */ } wsRef.current = null; }
    setPttActive(false); setStatus('idle'); setRemainingSec(0);
    if (reason) pushLog('system', reason);
  }, [pushLog]);

  useEffect(() => () => disconnect(), [disconnect]);

  useEffect(() => {
    if (status !== 'connected') return;
    const timer = window.setInterval(() => {
      setRemainingSec((cur) => {
        if (cur <= 1) {
          disconnect('หมดเวลาสนทนาอัตโนมัติแล้วครับ');
          return 0;
        }
        return cur - 1;
      });
      if (Date.now() - lastActivityRef.current > silenceSecRef.current * 1000) {
        disconnect('วางสายอัตโนมัติเนื่องจากไม่มีเสียงสนทนา');
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status, disconnect]);

  useEffect(() => {
    if (status === 'connected' && micRef.current) {
      micRef.current.setMuted(micMode === 'PTT' ? !pttActive : false);
    }
  }, [micMode, pttActive, status]);

  const handleServerMessage = useCallback(async (raw: string) => {
    let msg: Record<string, unknown>;
    try { msg = JSON.parse(raw) as Record<string, unknown>; } catch { return; }

    const serverContent = msg.serverContent as Record<string, unknown> | undefined;
    if (serverContent?.interrupted) playerRef.current?.stopAll();

    const modelTurn = serverContent?.modelTurn as { parts?: Array<Record<string, unknown>> } | undefined;
    if (modelTurn?.parts) {
      lastActivityRef.current = Date.now();
      for (const part of modelTurn.parts) {
        const inline = part.inlineData as { data?: string; mimeType?: string } | undefined;
        if (inline?.data && inline.mimeType?.startsWith('audio/pcm')) {
          playerRef.current?.enqueueBase64(inline.data);
        }
        if (typeof part.text === 'string' && part.text.trim()) pushLog('bot', part.text);
      }
    }

    const outTrans = serverContent?.outputTranscription as { text?: string } | undefined;
    if (outTrans?.text) pushLog('bot', outTrans.text);
    const inTrans = serverContent?.inputTranscription as { text?: string } | undefined;
    if (inTrans?.text) pushLog('user', inTrans.text);

    const toolCall = msg.toolCall as { functionCalls?: Array<{ id?: string; name?: string; args?: Record<string, unknown> }> } | undefined;
    if (toolCall?.functionCalls?.length && wsRef.current?.readyState === WebSocket.OPEN) {
      lastActivityRef.current = Date.now();
      const responses = await Promise.all(
        toolCall.functionCalls.map(async (fc) => {
          const name = fc.name ?? '';
          if (name === 'get_order_status') {
            const snap = await voiceApi.getMyStatus(customerUser).catch(() => null);
            return { id: fc.id, name, response: snap ? { bagBalance: snap.bagBalance, orders: snap.orders, shopOpen: snap.shopOpen } : { error: 'ไม่สามารถดึงสถานะได้' } };
          }
          const action = parseLiveFunctionCall(name, fc.args);
          if (action) {
            const notes = onActions([action]);
            notes.forEach((n) => pushLog('system', n));
            return { id: fc.id, name, response: { ok: true, notes } };
          }
          return { id: fc.id, name, response: { ok: false } };
        }),
      );
      wsRef.current.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));
    }
  }, [customerUser, onActions, pushLog]);

  const connect = useCallback(async () => {
    setErrorText(null);
    setStatus('connecting');
    try {
      const session = await voiceApi.createSession(customerUser);
      silenceSecRef.current = session.silenceTimeoutSec;
      lastActivityRef.current = Date.now();

      const player = createPcmPlayer();
      playerRef.current = player;

      const mic = await startMicCapture((b64, hasVoice) => {
        if (hasVoice) lastActivityRef.current = Date.now();
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ realtimeInput: { audio: { mimeType: 'audio/pcm;rate=16000', data: b64 } } }));
        }
      }, micModeRef.current === 'PTT');
      micRef.current = mic;

      const ws = new WebSocket(`${WS_BASE}?access_token=${encodeURIComponent(session.token)}`);
      wsRef.current = ws;

      ws.onopen = () => {
        const model = session.model.startsWith('models/') ? session.model : `models/${session.model}`;
        ws.send(JSON.stringify({ setup: { model } }));
        setRemainingSec(session.maxDurationSec);
        setStatus('connected');
        pushLog('system', `เชื่อมต่อ ${session.botName} เรียบร้อยแล้ว`);
      };
      ws.onmessage = async (ev) => {
        const text = ev.data instanceof Blob ? await ev.data.text() : String(ev.data);
        await handleServerMessage(text);
      };
      ws.onerror = () => {
        const msg = 'การเชื่อมต่อเสียงกับ Google Gemini ขัดข้อง กรุณาลองใหม่หรือใช้แท็บแชทพิมพ์';
        setErrorText(msg);
        onErrorNotice(msg);
        disconnect();
      };
      ws.onclose = () => {
        if (wsRef.current === ws) disconnect();
      };
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'ไม่สามารถเริ่มสนทนาด้วยเสียงได้';
      setErrorText(msg); setStatus('error'); onErrorNotice(msg);
      micRef.current?.stop(); micRef.current = null;
      playerRef.current?.close(); playerRef.current = null;
    }
  }, [customerUser, disconnect, handleServerMessage, onErrorNotice, pushLog]);

  const sendTextInCall = useCallback((text: string) => {
    const clean = text.trim();
    if (!clean || wsRef.current?.readyState !== WebSocket.OPEN) return;
    lastActivityRef.current = Date.now();
    pushLog('user', clean);
    wsRef.current.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: clean }] }], turnComplete: true } }));
  }, [pushLog]);

  const setHoldToTalk = useCallback((holding: boolean) => {
    setPttActive(holding);
    if (!holding && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
    }
  }, []);

  return { status, micMode, setMicMode, pttActive, setHoldToTalk, remainingSec, logs, errorText, connect, disconnect, sendTextInCall };
}
