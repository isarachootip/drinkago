import { VoiceSnapshot } from '../api/voice-api';
import { VoiceLogEntry } from './voice-call-state';
import {
  getMissingVoiceOrderFields,
  getVoiceCartItems,
  MISSING_FIELD_LABELS,
  VoiceOrderDraft,
} from './voice-order-state';

export const MAX_VOICE_AUTO_RECOVERY_ATTEMPTS = 4;
export const PROACTIVE_ROLLOVER_AGE_MS = 120_000;
export const PROACTIVE_ROLLOVER_PROMPT_TOKENS = 15_000;
export const VOICE_TURN_WATCHDOG_MS = 15_000;

const SNAPSHOT_KEY = 'drinkgo_ilife_voice_snapshot_v1';
const SNAPSHOT_TTL_MS = 30 * 60 * 1000;

const FOREIGN_ONLY_NOISE_RE =
  /[\u0400-\u04FF\u0590-\u06FF\u0900-\u097F\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/;
const VALID_THAI_LATIN_DIGIT_RE = /[\u0E00-\u0E7FA-Za-z0-9]/;
const FATAL_CLOSE_REASON_RE = /quota|exhausted|429|billing|api key|auth|token|permission|403|401/i;

export function isPureForeignScriptNoise(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  return FOREIGN_ONLY_NOISE_RE.test(trimmed) && !VALID_THAI_LATIN_DIGIT_RE.test(trimmed);
}

export function isFatalLiveCloseReason(ev: { code?: number; reason?: string }): boolean {
  return FATAL_CLOSE_REASON_RE.test((ev.reason ?? '').trim());
}

export function shouldTriggerProactiveRollover(params: {
  socketAgeMs: number;
  lastPromptTokens: number;
}): boolean {
  return (
    params.socketAgeMs >= PROACTIVE_ROLLOVER_AGE_MS ||
    params.lastPromptTokens >= PROACTIVE_ROLLOVER_PROMPT_TOKENS
  );
}

export function hasResumableVoiceSession(
  draft: VoiceOrderDraft,
  logs: VoiceLogEntry[],
): boolean {
  if (getVoiceCartItems(draft).length > 0) return true;
  if (draft.addressId || draft.addressDetail.trim() || draft.paymentMethod) return true;
  return logs.some((m) => (m.sender === 'user' || m.sender === 'bot') && !isPureForeignScriptNoise(m.text));
}

export function buildVoiceTranscriptSummary(logs: VoiceLogEntry[], botName: string): string {
  return logs
    .filter((m) => (m.sender === 'user' || m.sender === 'bot') && !isPureForeignScriptNoise(m.text))
    .slice(-8)
    .map((m) => `${m.sender === 'user' ? 'ลูกค้า' : botName}: ${m.text.slice(0, 160)}`)
    .join('\n');
}

export function buildVoiceResumeContext(
  draft: VoiceOrderDraft,
  snapshot: VoiceSnapshot | null,
  logs: VoiceLogEntry[],
  botName: string,
): string {
  const byId = new Map((snapshot?.catalog ?? []).map((p) => [p.id, p]));
  const items = getVoiceCartItems(draft);
  const itemLines =
    items.length > 0
      ? items.map((i) => `- ${byId.get(i.productId)?.name ?? `สินค้า #${i.productId}`} x${i.qty}`).join('\n')
      : '- ยังไม่มีสินค้าในตะกร้า';

  const details: string[] = [];
  if (draft.addressDetail) details.push(`ที่อยู่: ${draft.addressDetail}`);
  if (draft.expectBagReturn > 0) details.push(`คืนถุงเปล่า: ${draft.expectBagReturn} ใบ`);
  if (draft.paymentMethod) details.push(`วิธีชำระเงิน: ${draft.paymentMethod}`);
  if (draft.note) details.push(`หมายเหตุ: ${draft.note}`);

  const missing = getMissingVoiceOrderFields(draft);
  const nextStep =
    missing.length === 0
      ? 'ข้อมูลครบแล้ว เหลือทวนรายการและยอดรวมสั้นๆ 1 ประโยคแล้วถามยืนยัน หากลูกค้าตกลงให้เรียก submit_confirmed_order ทันที'
      : `ข้อมูลที่ยังขาด: ${missing.map((m) => MISSING_FIELD_LABELS[m]).join(', ')} — ถามเฉพาะส่วนที่ยังขาด ห้ามถามซ้ำ`;

  const recent = buildVoiceTranscriptSummary(logs.slice(-6), botName);
  return [
    `รายการในตะกร้าปัจจุบัน:\n${itemLines}`,
    `ข้อมูลจัดส่ง: ${details.length > 0 ? details.join(' | ') : 'ยังไม่ระบุ'}`,
    `ขั้นตอนถัดไป: ${nextStep}`,
    recent ? `บทสนทนาล่าสุด:\n${recent}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export interface SavedVoiceSnapshot {
  customerUser: string;
  draft: VoiceOrderDraft;
  logs: VoiceLogEntry[];
  savedAt: number;
}

export function saveVoiceSnapshot(customerUser: string, draft: VoiceOrderDraft, logs: VoiceLogEntry[]): void {
  try {
    const payload: SavedVoiceSnapshot = {
      customerUser,
      draft,
      logs: logs.slice(-30),
      savedAt: Date.now(),
    };
    window.sessionStorage.setItem(SNAPSHOT_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function loadVoiceSnapshot(customerUser: string): SavedVoiceSnapshot | null {
  try {
    const raw = window.sessionStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedVoiceSnapshot;
    if (parsed.customerUser !== customerUser || Date.now() - parsed.savedAt > SNAPSHOT_TTL_MS) {
      window.sessionStorage.removeItem(SNAPSHOT_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearVoiceSnapshot(): void {
  try {
    window.sessionStorage.removeItem(SNAPSHOT_KEY);
  } catch {
    // ignore
  }
}
