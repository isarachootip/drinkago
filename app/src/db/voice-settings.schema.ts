import { boolean, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const DEFAULT_VOICE_MODEL = 'gemini-2.5-flash-native-audio-preview-12-2025';
export const DEFAULT_CHAT_MODEL = 'gemini-2.5-flash';
export const DEFAULT_VOICE_NAME = 'Aoede';
export const DEFAULT_BOT_NAME = 'น้องดริ้งก์';
export const DEFAULT_MAX_DURATION_SEC = 300;
export const DEFAULT_SILENCE_TIMEOUT_SEC = 45;

export const ALLOWED_VOICE_NAMES = ['Aoede', 'Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir'] as const;
export type GeminiVoiceName = (typeof ALLOWED_VOICE_NAMES)[number];

/** ตั้งค่า Google Gemini Voicebot (singleton id = 1) */
export const voiceSettings = pgTable('voice_settings', {
  id: integer('id').primaryKey().default(1),
  enabled: boolean('enabled').notNull().default(false),
  /** เปิดใช้งานโต้ตอบผ่าน LINE OA (ข้อความเสียง + แชทภาษาธรรมชาติ) เป็นช่องทางหลัก */
  lineEnabled: boolean('line_enabled').notNull().default(true),
  /** เปิดปุ่มไมค์ลอยบนหน้า Webapp (ปิดเป็นค่าเริ่มต้น) */
  webEnabled: boolean('web_enabled').notNull().default(false),
  /** Google Gemini API Key เข้ารหัส AES-256-GCM เสมอ ห้ามเก็บ plain text หรือส่งออกนอกเซิร์ฟเวอร์ */
  geminiApiKeyEnc: text('gemini_api_key_enc'),
  model: text('model').notNull().default(DEFAULT_VOICE_MODEL),
  chatModel: text('chat_model').notNull().default(DEFAULT_CHAT_MODEL),
  voiceName: text('voice_name').notNull().default(DEFAULT_VOICE_NAME),
  botName: text('bot_name').notNull().default(DEFAULT_BOT_NAME),
  maxDurationSec: integer('max_duration_sec').notNull().default(DEFAULT_MAX_DURATION_SEC),
  silenceTimeoutSec: integer('silence_timeout_sec').notNull().default(DEFAULT_SILENCE_TIMEOUT_SEC),
  systemPromptExtra: text('system_prompt_extra').notNull().default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type VoiceSettingsRow = typeof voiceSettings.$inferSelect;
