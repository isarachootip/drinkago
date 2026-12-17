import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { APP_CONFIG, AppConfig } from '../config';
import { DomainError } from '../common/errors';
import { Db, DB, DbOrTx } from '../db/db';
import {
  ALLOWED_VOICE_NAMES,
  DEFAULT_BOT_NAME,
  DEFAULT_CHAT_MODEL,
  DEFAULT_MAX_DURATION_SEC,
  DEFAULT_SILENCE_TIMEOUT_SEC,
  DEFAULT_VOICE_MODEL,
  DEFAULT_VOICE_NAME,
  voiceSettings,
  VoiceSettingsRow,
} from '../db/voice-settings.schema';
import { decryptSecret, encryptSecret, maskApiKey } from './voice-crypto';
import { VOICE_GEMINI_CLIENT, VoiceGeminiClient } from './voice-gemini.client';

const SINGLETON_ID = 1;

export interface UpdateVoiceConfigInput {
  enabled?: boolean; lineEnabled?: boolean; webEnabled?: boolean; geminiApiKey?: string; clearApiKey?: boolean;
  model?: string; chatModel?: string; voiceName?: string; botName?: string;
  maxDurationSec?: number; silenceTimeoutSec?: number; systemPromptExtra?: string;
}

export interface PublicVoiceConfig {
  enabled: boolean; lineEnabled: boolean; webEnabled: boolean; liffVoiceEnabled: boolean; ready: boolean;
  botName: string; maxDurationSec: number; silenceTimeoutSec: number;
}

export interface AdminVoiceConfig {
  enabled: boolean; lineEnabled: boolean; webEnabled: boolean; hasApiKey: boolean;
  apiKeySource: 'database' | 'env' | 'none'; apiKeyMasked: string | null;
  model: string; chatModel: string; voiceName: string; allowedVoices: readonly string[];
  botName: string; maxDurationSec: number; silenceTimeoutSec: number;
  systemPromptExtra: string; updatedAt: string;
}

@Injectable()
export class VoiceConfigService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    @Inject(VOICE_GEMINI_CLIENT) private readonly gemini: VoiceGeminiClient,
  ) {}

  private getEncryptionSecret(): string {
    return this.cfg.VOICE_ENCRYPTION_KEY || this.cfg.DEV_AUTH_KEY || this.cfg.DATABASE_URL;
  }

  async ensureRow(executor: DbOrTx = this.db): Promise<VoiceSettingsRow> {
    const [existing] = await executor
      .select()
      .from(voiceSettings)
      .where(eq(voiceSettings.id, SINGLETON_ID))
      .limit(1);
    if (existing) return existing;

    const [created] = await executor
      .insert(voiceSettings)
      .values({
        id: SINGLETON_ID, enabled: false, lineEnabled: true, webEnabled: false,
        model: DEFAULT_VOICE_MODEL, chatModel: DEFAULT_CHAT_MODEL, voiceName: DEFAULT_VOICE_NAME,
        botName: DEFAULT_BOT_NAME, maxDurationSec: DEFAULT_MAX_DURATION_SEC,
        silenceTimeoutSec: DEFAULT_SILENCE_TIMEOUT_SEC, systemPromptExtra: '',
      })
      .onConflictDoNothing()
      .returning();
    if (created) return created;

    const [reloaded] = await executor
      .select()
      .from(voiceSettings)
      .where(eq(voiceSettings.id, SINGLETON_ID))
      .limit(1);
    return reloaded;
  }

  resolveApiKey(row: VoiceSettingsRow): { apiKey: string | null; source: 'database' | 'env' | 'none' } {
    const dbKey = decryptSecret(row.geminiApiKeyEnc, this.getEncryptionSecret())?.trim();
    if (dbKey) return { apiKey: dbKey, source: 'database' };
    const envKey = this.cfg.GEMINI_API_KEY?.trim();
    if (envKey) return { apiKey: envKey, source: 'env' };
    return { apiKey: null, source: 'none' };
  }

  private toAdminView(row: VoiceSettingsRow): AdminVoiceConfig {
    const resolved = this.resolveApiKey(row);
    return {
      enabled: row.enabled,
      lineEnabled: row.lineEnabled,
      webEnabled: row.webEnabled,
      hasApiKey: Boolean(resolved.apiKey),
      apiKeySource: resolved.source,
      apiKeyMasked: maskApiKey(resolved.apiKey),
      model: row.model,
      chatModel: row.chatModel,
      voiceName: row.voiceName,
      allowedVoices: ALLOWED_VOICE_NAMES,
      botName: row.botName,
      maxDurationSec: row.maxDurationSec,
      silenceTimeoutSec: row.silenceTimeoutSec,
      systemPromptExtra: row.systemPromptExtra,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async getPublicConfig(): Promise<PublicVoiceConfig> {
    const row = await this.ensureRow();
    const { apiKey } = this.resolveApiKey(row);
    const ready = Boolean(apiKey);
    return {
      enabled: row.enabled && row.webEnabled && ready,
      lineEnabled: row.enabled && row.lineEnabled && ready,
      webEnabled: row.webEnabled,
      liffVoiceEnabled: row.enabled && (row.lineEnabled || row.webEnabled) && ready,
      ready,
      botName: row.botName,
      maxDurationSec: row.maxDurationSec,
      silenceTimeoutSec: row.silenceTimeoutSec,
    };
  }

  async getActiveLineRuntime(): Promise<{ row: VoiceSettingsRow; apiKey: string } | null> {
    const row = await this.ensureRow();
    if (!row.enabled || !row.lineEnabled) return null;
    const { apiKey } = this.resolveApiKey(row);
    return apiKey ? { row, apiKey } : null;
  }

  async getAdminConfig(): Promise<AdminVoiceConfig> {
    const row = await this.ensureRow();
    return this.toAdminView(row);
  }

  async updateAdminConfig(input: UpdateVoiceConfigInput): Promise<AdminVoiceConfig> {
    const current = await this.ensureRow();
    let nextKeyEnc = current.geminiApiKeyEnc;

    if (input.clearApiKey) {
      nextKeyEnc = null;
    } else if (input.geminiApiKey !== undefined && input.geminiApiKey.trim().length > 0) {
      nextKeyEnc = encryptSecret(input.geminiApiKey.trim(), this.getEncryptionSecret());
    }

    const [updated] = await this.db
      .update(voiceSettings)
      .set({
        enabled: input.enabled ?? current.enabled,
        lineEnabled: input.lineEnabled ?? current.lineEnabled,
        webEnabled: input.webEnabled ?? current.webEnabled,
        geminiApiKeyEnc: nextKeyEnc,
        model: input.model?.trim() || current.model,
        chatModel: input.chatModel?.trim() || current.chatModel,
        voiceName: input.voiceName?.trim() || current.voiceName,
        botName: input.botName?.trim() || current.botName,
        maxDurationSec: input.maxDurationSec ?? current.maxDurationSec,
        silenceTimeoutSec: input.silenceTimeoutSec ?? current.silenceTimeoutSec,
        systemPromptExtra: input.systemPromptExtra !== undefined ? input.systemPromptExtra.trim() : current.systemPromptExtra,
        updatedAt: new Date(),
      })
      .where(eq(voiceSettings.id, SINGLETON_ID))
      .returning();

    return this.toAdminView(updated);
  }

  async testConnection(override?: { apiKey?: string; model?: string }) {
    const row = await this.ensureRow();
    const resolved = this.resolveApiKey(row);
    const apiKey = override?.apiKey?.trim() || resolved.apiKey;
    if (!apiKey) {
      throw new DomainError(400, 'GEMINI_KEY_MISSING', 'กรุณาระบุ Google Gemini API Key ก่อนทดสอบการเชื่อมต่อ');
    }
    const model = override?.model?.trim() || row.chatModel || DEFAULT_CHAT_MODEL;
    return this.gemini.testConnection({ apiKey, model });
  }
}
