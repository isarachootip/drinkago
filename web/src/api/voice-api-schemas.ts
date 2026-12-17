import { z } from 'zod';

export const voicePaymentMethodSchema = z.enum(['PROMPTPAY', 'CASH', 'CREDIT']);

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

export const voiceSavedAddressSchema = z.object({
  id: z.string(),
  label: z.string(),
  detail: z.string(),
  lat: z.number(),
  lng: z.number(),
});

export const voiceStationSchema = z.object({
  id: z.number(),
  code: z.string(),
  name: z.string(),
  addressDetail: z.string(),
  region: z.string(),
  lat: z.number(),
  lng: z.number(),
});

export const voiceSnapshotSchema = z.object({
  customerName: z.string(),
  bagBalance: z.number(),
  creditLimitSatang: z.number().optional().default(100000),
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
  savedAddresses: z.array(voiceSavedAddressSchema).optional().default([]),
  stations: z.array(voiceStationSchema).optional().default([]),
  defaultStationId: z.number().nullable().optional().default(null),
  orders: z.array(voiceOrderSummarySchema),
});

export const voiceCartActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('set_cart_item'), productId: z.number(), qty: z.number() }),
  z.object({ type: z.literal('set_return_bags'), qty: z.number() }),
  z.object({ type: z.literal('clear_cart') }),
  z.object({
    type: z.literal('set_delivery_details'),
    useSavedAddress: z.boolean().optional(),
    addressId: z.string().optional(),
    newAddressDetail: z.string().optional(),
    stationId: z.number().optional(),
    paymentMethod: voicePaymentMethodSchema.optional(),
    note: z.string().optional(),
  }),
  z.object({ type: z.literal('submit_confirmed_order'), confirmedByCustomer: z.boolean() }),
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

export const createVoiceOrderResponseSchema = z.object({
  order: z.object({
    id: z.string(),
    code: z.string(),
    status: z.string(),
    totalSatang: z.number(),
    paymentMethod: voicePaymentMethodSchema,
    paymentStatus: z.string(),
    expectBagReturn: z.number(),
    deliveryOtp: z.string(),
    addressDetail: z.string(),
    stationName: z.string().nullable(),
  }),
  pushedToLine: z.boolean(),
  lineOaUrl: z.string(),
});

export type VoicePaymentMethod = z.infer<typeof voicePaymentMethodSchema>;
export type PublicVoiceConfig = z.infer<typeof publicVoiceConfigSchema>;
export type AdminVoiceConfig = z.infer<typeof adminVoiceConfigSchema>;
export type VoiceSavedAddress = z.infer<typeof voiceSavedAddressSchema>;
export type VoiceStationItem = z.infer<typeof voiceStationSchema>;
export type VoiceSnapshot = z.infer<typeof voiceSnapshotSchema>;
export type VoiceCartAction = z.infer<typeof voiceCartActionSchema>;
export type VoiceSessionPayload = z.infer<typeof voiceSessionSchema>;
export type VoiceChatReply = z.infer<typeof voiceChatResponseSchema>;
export type CreateVoiceOrderResponse = z.infer<typeof createVoiceOrderResponseSchema>;
