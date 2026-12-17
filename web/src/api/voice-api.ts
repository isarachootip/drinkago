import { z } from 'zod';
import { requestJson } from './role-api';

export const publicVoiceConfigSchema = z.object({
  enabled: z.boolean(),
  lineEnabled: z.boolean().default(false),
  webEnabled: z.boolean().default(false),
  liffVoiceEnabled: z.boolean().default(false),
  ready: z.boolean(),
  botName: z.string(),
  maxDurationSec: z.number(),
  silenceTimeoutSec: z.number(),
});

export const adminVoiceConfigSchema = z.object({
  enabled: z.boolean(),
  lineEnabled: z.boolean(),
  webEnabled: z.boolean(),
  hasApiKey: z.boolean(),
  apiKeySource: z.enum(['database', 'env', 'none']),
  apiKeyMasked: z.string().nullable(),
  model: z.string(),
  chatModel: z.string(),
  voiceName: z.string(),
  allowedVoices: z.array(z.string()),
  botName: z.string(),
  maxDurationSec: z.number(),
  silenceTimeoutSec: z.number(),
  systemPromptExtra: z.string(),
  updatedAt: z.string(),
});

export const voiceOrderSummarySchema = z.object({
  id: z.string(),
  code: z.string(),
  status: z.string(),
  statusLabelTh: z.string(),
  totalBaht: z.number(),
  paymentMethod: z.string(),
  paymentStatus: z.string(),
  expectBagReturn: z.number(),
  deliveryOtp: z.string().nullable(),
  createdAt: z.string(),
});

export const voiceSnapshotSchema = z.object({
  customerName: z.string(),
  bagBalance: z.number(),
  shopOpen: z.boolean(),
  shopStatus: z.enum(['OPEN', 'CLOSED', 'BUSY']),
  shopMessage: z.string(),
  catalog: z.array(
    z.object({
      id: z.number(),
      sku: z.string(),
      name: z.string(),
      priceSatang: z.number(),
      isReturnable: z.boolean(),
    }),
  ),
  orders: z.array(voiceOrderSummarySchema),
});

export const voiceCartActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('set_cart_item'), productId: z.number(), qty: z.number() }),
  z.object({ type: z.literal('set_return_bags'), qty: z.number() }),
  z.object({ type: z.literal('clear_cart') }),
  z.object({ type: z.literal('open_track_page'), orderId: z.string().optional() }),
]);

export const voiceSessionSchema = z.object({
  token: z.string(),
  expireTime: z.string(),
  apiVersion: z.literal('v1alpha'),
  model: z.string(),
  voiceName: z.string(),
  botName: z.string(),
  maxDurationSec: z.number(),
  silenceTimeoutSec: z.number(),
  snapshot: voiceSnapshotSchema,
});

export const voiceChatResponseSchema = z.object({
  reply: z.string(),
  actions: z.array(voiceCartActionSchema),
  snapshot: voiceSnapshotSchema,
});

export const voiceTestResponseSchema = z.object({
  ok: z.literal(true),
  model: z.string(),
  latencyMs: z.number(),
});

export const voiceExternalLinkSchema = z.object({
  url: z.string(),
  liffUrl: z.string().nullable(),
  lineOaUrl: z.string(),
});

export const syncLineCartResponseSchema = z.object({
  syncedCount: z.number(),
  totalSatang: z.number(),
  expectBagReturn: z.number(),
  pushedToLine: z.boolean(),
  lineOaUrl: z.string(),
});

export type PublicVoiceConfig = z.infer<typeof publicVoiceConfigSchema>;
export type AdminVoiceConfig = z.infer<typeof adminVoiceConfigSchema>;
export type VoiceSnapshot = z.infer<typeof voiceSnapshotSchema>;
export type VoiceCartAction = z.infer<typeof voiceCartActionSchema>;
export type VoiceSessionPayload = z.infer<typeof voiceSessionSchema>;
export type VoiceChatReply = z.infer<typeof voiceChatResponseSchema>;

export interface UpdateVoiceConfigPayload {
  enabled?: boolean;
  lineEnabled?: boolean;
  webEnabled?: boolean;
  geminiApiKey?: string;
  clearApiKey?: boolean;
  model?: string;
  chatModel?: string;
  voiceName?: string;
  botName?: string;
  maxDurationSec?: number;
  silenceTimeoutSec?: number;
  systemPromptExtra?: string;
}

export const voiceApi = {
  getPublic: async (): Promise<PublicVoiceConfig> =>
    publicVoiceConfigSchema.parse(await requestJson('/voice/public-config')),

  getAdmin: async (user = 'dev-admin'): Promise<AdminVoiceConfig> =>
    adminVoiceConfigSchema.parse(
      await requestJson('/admin/voice-config', { useStaffToken: true, userOverride: user }),
    ),

  updateAdmin: async (body: UpdateVoiceConfigPayload, user = 'dev-admin'): Promise<AdminVoiceConfig> =>
    adminVoiceConfigSchema.parse(
      await requestJson('/admin/voice-config', { method: 'PATCH', body, useStaffToken: true, userOverride: user }),
    ),

  testConnection: async (body: { apiKey?: string; model?: string } = {}, user = 'dev-admin') =>
    voiceTestResponseSchema.parse(
      await requestJson('/admin/voice-config/test', { method: 'POST', body, useStaffToken: true, userOverride: user }),
    ),

  createSession: async (customerUser: string): Promise<VoiceSessionPayload> =>
    voiceSessionSchema.parse(
      await requestJson('/voice/session', { method: 'POST', body: {}, userOverride: customerUser }),
    ),

  chat: async (
    body: { message: string; history: Array<{ role: 'user' | 'model'; text: string }> },
    customerUser: string,
  ): Promise<VoiceChatReply> =>
    voiceChatResponseSchema.parse(
      await requestJson('/voice/chat', { method: 'POST', body, userOverride: customerUser }),
    ),

  getMyStatus: async (customerUser: string): Promise<VoiceSnapshot> =>
    voiceSnapshotSchema.parse(await requestJson('/voice/my-status', { userOverride: customerUser })),

  getExternalLink: async (customerUser: string) =>
    voiceExternalLinkSchema.parse(await requestJson('/voice/external-link', { userOverride: customerUser })),

  syncLineCart: async (
    body: { items: Array<{ productId: number; qty: number }>; expectBagReturn?: number; pushToLine?: boolean },
    customerUser: string,
  ) =>
    syncLineCartResponseSchema.parse(
      await requestJson('/voice/sync-line-cart', { method: 'POST', body, userOverride: customerUser }),
    ),
};
