import { voiceApi, VoiceCartAction } from '../api/voice-api';
import { PcmAudioPlayer } from './pcm-audio';
import { parseLiveFunctionCall } from './voice-actions';
import { VoiceLogEntry } from './voice-call-state';

export interface LiveMessageDeps {
  customerUser: string;
  ws: WebSocket | null;
  player: PcmAudioPlayer | null;
  onActions: (actions: VoiceCartAction[]) => string[];
  onSetupComplete: () => void;
  onActivity: () => void;
  onStartNewBubble: () => void;
  onLog: (sender: VoiceLogEntry['sender'], text: string, forceNew?: boolean) => void;
}

export async function processLiveServerMessage(raw: string, deps: LiveMessageDeps): Promise<void> {
  let msg: Record<string, unknown>;
  try {
    msg = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return;
  }

  if (msg.setupComplete !== undefined) {
    deps.onSetupComplete();
    return;
  }

  const serverContent = msg.serverContent as Record<string, unknown> | undefined;
  if (serverContent?.interrupted) {
    deps.player?.stopAll();
    deps.onStartNewBubble();
  }

  const modelTurn = serverContent?.modelTurn as { parts?: Array<Record<string, unknown>> } | undefined;
  if (modelTurn?.parts) {
    deps.onActivity();
    for (const part of modelTurn.parts) {
      const inline = part.inlineData as { data?: string; mimeType?: string } | undefined;
      if (inline?.data && inline.mimeType?.startsWith('audio/pcm')) {
        deps.player?.enqueueBase64(inline.data);
      }
      if (typeof part.text === 'string' && part.text.trim()) {
        deps.onLog('bot', part.text);
      }
    }
  }

  const outTrans = serverContent?.outputTranscription as { text?: string } | undefined;
  if (outTrans?.text) {
    deps.onActivity();
    deps.onLog('bot', outTrans.text);
  }
  const inTrans = serverContent?.inputTranscription as { text?: string } | undefined;
  if (inTrans?.text) {
    deps.onActivity();
    deps.onLog('user', inTrans.text);
  }
  if (serverContent?.turnComplete) {
    deps.onStartNewBubble();
  }

  const toolCall = msg.toolCall as {
    functionCalls?: Array<{ id?: string; name?: string; args?: Record<string, unknown> }>;
  } | undefined;
  if (toolCall?.functionCalls?.length && deps.ws?.readyState === WebSocket.OPEN) {
    deps.onActivity();
    const responses = await Promise.all(
      toolCall.functionCalls.map(async (fc) => {
        const name = fc.name ?? '';
        if (name === 'get_order_status') {
          const snap = await voiceApi.getMyStatus(deps.customerUser).catch(() => null);
          return {
            id: fc.id,
            name,
            response: snap
              ? { bagBalance: snap.bagBalance, orders: snap.orders, shopOpen: snap.shopOpen }
              : { error: 'ไม่สามารถดึงสถานะได้' },
          };
        }
        const action = parseLiveFunctionCall(name, fc.args);
        if (action) {
          const notes = deps.onActions([action]);
          notes.forEach((n) => deps.onLog('system', n, true));
          return { id: fc.id, name, response: { ok: true, notes } };
        }
        return { id: fc.id, name, response: { ok: false } };
      }),
    );
    deps.ws.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));
  }
}
