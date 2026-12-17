import { voiceApi, VoiceCartAction } from '../api/voice-api';
import { PcmAudioPlayer } from './pcm-audio';
import { parseLiveFunctionCall } from './voice-actions';
import { VoiceLogEntry } from './voice-call-state';
import { isPureForeignScriptNoise } from './voice-recovery';

export interface LiveToolExecutionResult {
  ok: boolean;
  [key: string]: unknown;
}

export interface LiveMessageDeps {
  customerUser: string;
  ws: WebSocket | null;
  player: PcmAudioPlayer | null;
  onAction: (action: VoiceCartAction) => Promise<LiveToolExecutionResult> | LiveToolExecutionResult;
  onSetupComplete: () => void;
  onActivity: () => void;
  onModelTurnDone?: () => void;
  onStartNewBubble: () => void;
  onUsageMetadata?: (promptTokens: number) => void;
  onLog: (sender: VoiceLogEntry['sender'], text: string, forceNew?: boolean) => void;
}

const LEAKED_ENGLISH_THOUGHT_HEADING_RE = /^\s*\*\*[A-Za-z0-9 ,.:;'"!?()/_-]{3,140}\*\*/;
const HAS_THAI_CHAR_RE = /[\u0E00-\u0E7F]/;

export function isModelThoughtPart(part: Record<string, unknown>): boolean {
  if (part.thought === true) return true;
  if (typeof part.text !== 'string') return false;
  const trimmed = part.text.trim();
  if (!trimmed) return false;
  return LEAKED_ENGLISH_THOUGHT_HEADING_RE.test(trimmed) && !HAS_THAI_CHAR_RE.test(trimmed);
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

  const usage = msg.usageMetadata as { promptTokenCount?: number } | undefined;
  if (typeof usage?.promptTokenCount === 'number' && usage.promptTokenCount > 0) {
    deps.onUsageMetadata?.(usage.promptTokenCount);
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
      if (
        !isModelThoughtPart(part) &&
        typeof part.text === 'string' &&
        part.text.trim() &&
        !isPureForeignScriptNoise(part.text)
      ) {
        deps.onLog('bot', part.text);
      }
    }
  }

  const outTrans = serverContent?.outputTranscription as { text?: string } | undefined;
  if (outTrans?.text && !isPureForeignScriptNoise(outTrans.text)) {
    deps.onActivity();
    deps.onLog('bot', outTrans.text);
  }
  const inTrans = serverContent?.inputTranscription as { text?: string } | undefined;
  if (inTrans?.text && !isPureForeignScriptNoise(inTrans.text)) {
    deps.onActivity();
    deps.onLog('user', inTrans.text);
  }
  if (serverContent?.turnComplete) {
    deps.onStartNewBubble();
    deps.onModelTurnDone?.();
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
              : { ok: false, error: 'ไม่สามารถดึงสถานะได้' },
          };
        }
        const action = parseLiveFunctionCall(name, fc.args);
        if (action) {
          const res = await deps.onAction(action);
          return { id: fc.id, name, response: res };
        }
        return { id: fc.id, name, response: { ok: false, error: `Unknown tool ${name}` } };
      }),
    );
    if (deps.ws?.readyState === WebSocket.OPEN) {
      deps.ws.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));
    }
  }
}
