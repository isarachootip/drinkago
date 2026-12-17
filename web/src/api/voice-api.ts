import { requestJson } from './role-api';
import {
  AdminVoiceConfig,
  adminVoiceConfigSchema,
  CreateVoiceOrderResponse,
  createVoiceOrderResponseSchema,
  PublicVoiceConfig,
  publicVoiceConfigSchema,
  syncLineCartResponseSchema,
  VoiceChatReply,
  voiceChatResponseSchema,
  voiceExternalLinkSchema,
  VoicePaymentMethod,
  VoiceSessionPayload,
  voiceSessionSchema,
  VoiceSnapshot,
  voiceSnapshotSchema,
  voiceTestResponseSchema,
} from './voice-api-schemas';

export * from './voice-api-schemas';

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

export interface CreateVoiceOrderPayload {
  items: Array<{ productId: number; qty: number }>;
  addressId?: string;
  newAddressDetail?: string;
  addressLabel?: string;
  lat?: number;
  lng?: number;
  stationId?: number;
  expectBagReturn: number;
  paymentMethod: VoicePaymentMethod;
  note?: string;
  channel?: 'LINE' | 'WEB';
  transcriptSummary?: string;
  pushToLine?: boolean;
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

  createSession: async (customerUser: string, opts?: { resumeContext?: string }): Promise<VoiceSessionPayload> =>
    voiceSessionSchema.parse(
      await requestJson('/voice/session', {
        method: 'POST',
        body: opts?.resumeContext ? { resumeContext: opts.resumeContext } : {},
        userOverride: customerUser,
      }),
    ),

  createOrder: async (body: CreateVoiceOrderPayload, customerUser: string): Promise<CreateVoiceOrderResponse> =>
    createVoiceOrderResponseSchema.parse(
      await requestJson('/voice/orders', { method: 'POST', body, userOverride: customerUser }),
    ),

  logInboxSummary: async (body: { channel: 'LINE' | 'WEB'; summary: string }, customerUser: string) =>
    requestJson<{ ok: boolean; recorded: boolean }>('/voice/inbox-log', {
      method: 'POST',
      body,
      userOverride: customerUser,
    }),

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
