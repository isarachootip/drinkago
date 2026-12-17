import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { CurrentUser, Public, Roles, User } from '../common/auth';
import { parse } from '../common/validate';
import { ALLOWED_VOICE_NAMES } from '../db/voice-settings.schema';
import { VoiceConfigService } from './voice-config.service';
import { VoiceLineSyncService } from './voice-line-sync.service';
import { VoiceSessionService } from './voice-session.service';

const updateVoiceConfigSchema = z
  .object({
    enabled: z.boolean().optional(),
    lineEnabled: z.boolean().optional(),
    webEnabled: z.boolean().optional(),
    geminiApiKey: z.string().max(300).optional(),
    clearApiKey: z.boolean().optional(),
    model: z.string().min(3).max(120).optional(),
    chatModel: z.string().min(3).max(120).optional(),
    voiceName: z.enum(ALLOWED_VOICE_NAMES).optional(),
    botName: z.string().min(1).max(60).optional(),
    maxDurationSec: z.number().int().min(60).max(600).optional(),
    silenceTimeoutSec: z.number().int().min(15).max(120).optional(),
    systemPromptExtra: z.string().max(2000).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'ต้องระบุข้อมูลที่ต้องการอัปเดตอย่างน้อย 1 รายการ',
  });

const testVoiceConfigSchema = z.object({
  apiKey: z.string().max(300).optional(),
  model: z.string().min(3).max(120).optional(),
});

const voiceChatSchema = z.object({
  message: z.string().trim().min(1, 'กรุณาพิมพ์ข้อความ').max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'model']),
        text: z.string().max(1000),
      }),
    )
    .max(20)
    .default([]),
});

const syncLineCartSchema = z.object({
  items: z.array(z.object({ productId: z.number().int().positive(), qty: z.number().int().min(0).max(99) })).max(30),
  expectBagReturn: z.number().int().min(0).max(999).optional(),
  pushToLine: z.boolean().optional(),
});

@Controller()
export class VoiceController {
  constructor(
    private readonly voiceConfig: VoiceConfigService,
    private readonly voiceSession: VoiceSessionService,
    private readonly lineSync: VoiceLineSyncService,
  ) {}

  @Get('voice/public-config')
  @Public()
  getPublicConfig() {
    return this.voiceConfig.getPublicConfig();
  }

  @Get('voice/my-status')
  @Roles('customer', 'admin')
  getMyStatus(@CurrentUser() user: User) {
    return this.voiceSession.getCustomerSnapshot(user);
  }

  @Get('voice/external-link')
  @Roles('customer', 'admin')
  getExternalVoiceLink(@CurrentUser() user: User) {
    return this.lineSync.buildExternalVoiceUrl(user);
  }

  @Post('voice/sync-line-cart')
  @Roles('customer', 'admin')
  @Throttle({ default: { ttl: 60000, limit: 20 } })
  syncLineCart(@CurrentUser() user: User, @Body() body: unknown) {
    return this.lineSync.syncCartToLine(user, parse(syncLineCartSchema, body));
  }

  @Post('voice/session')
  @Roles('customer', 'admin')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  createSession(@CurrentUser() user: User) {
    return this.voiceSession.createLiveSession(user);
  }

  @Post('voice/chat')
  @Roles('customer', 'admin')
  @Throttle({ default: { ttl: 60000, limit: 25 } })
  chat(@CurrentUser() user: User, @Body() body: unknown) {
    const input = parse(voiceChatSchema, body);
    return this.voiceSession.chat(user, input);
  }

  @Get('admin/voice-config')
  @Roles('admin')
  getAdminConfig() {
    return this.voiceConfig.getAdminConfig();
  }

  @Patch('admin/voice-config')
  @Roles('admin')
  updateAdminConfig(@Body() body: unknown) {
    return this.voiceConfig.updateAdminConfig(parse(updateVoiceConfigSchema, body));
  }

  @Post('admin/voice-config/test')
  @Roles('admin')
  @Throttle({ default: { ttl: 60000, limit: 15 } })
  testAdminConfig(@Body() body: unknown) {
    return this.voiceConfig.testConnection(parse(testVoiceConfigSchema, body ?? {}));
  }
}
