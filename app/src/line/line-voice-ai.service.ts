import { Inject, Injectable, Logger } from '@nestjs/common';
import { User } from '../common/auth';
import { APP_CONFIG, AppConfig } from '../config';
import { LineCartItem } from '../db/schema';
import { VoiceConfigService } from '../voice/voice-config.service';
import { TextChatTurn, VOICE_GEMINI_CLIENT, VoiceGeminiClient } from '../voice/voice-gemini.client';
import { buildVoiceSystemPrompt, buildVoiceToolDeclarations } from '../voice/voice-prompt';
import { VoiceSessionService } from '../voice/voice-session.service';
import { LineCartService } from './line-cart.service';
import { buildCartFlex, LineMessage } from './line-flex.templates';
import { LineStatusService } from './line-status.service';
import { attachVoiceQuickReply, buildVoiceCallLaunchFlex } from './line-voice-flex';
import { DefaultLineAudioFetcher, LINE_AUDIO_FETCHER, LineAudioFetcher } from './line-audio-fetcher';

export { DefaultLineAudioFetcher, LINE_AUDIO_FETCHER, type LineAudioFetcher };

@Injectable()
export class LineVoiceAiService {
  private readonly log = new Logger('LineVoiceAi');

  constructor(
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly voiceConfig: VoiceConfigService,
    private readonly voiceSession: VoiceSessionService,
    private readonly cart: LineCartService,
    private readonly statusService: LineStatusService,
    @Inject(VOICE_GEMINI_CLIENT) private readonly gemini: VoiceGeminiClient,
    @Inject(LINE_AUDIO_FETCHER) private readonly audioFetcher: LineAudioFetcher,
  ) {}

  async buildLaunchCard(customer: User): Promise<LineMessage[]> {
    const runtime = await this.voiceConfig.getActiveLineRuntime();
    if (!runtime) return [{ type: 'text', text: 'ขณะนี้ระบบคุยเสียงสด AI ปิดใช้งานอยู่ครับ สามารถพิมพ์ "เมนู" เพื่อสั่งน้ำได้เลยครับ' }];
    return [buildVoiceCallLaunchFlex({ botName: runtime.row.botName, publicWebUrl: this.cfg.PUBLIC_WEB_URL, liffId: this.cfg.LINE_LIFF_ID, lineUserId: customer.lineUserId, rawSecret: this.cfg.DEV_AUTH_KEY ?? this.cfg.LINE_CHANNEL_SECRET })];
  }

  async maybeAttachVoiceQuickReply(customer: User, messages: LineMessage[]): Promise<LineMessage[]> {
    if (messages.length === 0) return messages;
    const runtime = await this.voiceConfig.getActiveLineRuntime();
    if (!runtime) return messages;
    return attachVoiceQuickReply(messages, { botName: runtime.row.botName, publicWebUrl: this.cfg.PUBLIC_WEB_URL, liffId: this.cfg.LINE_LIFF_ID, lineUserId: customer.lineUserId, rawSecret: this.cfg.DEV_AUTH_KEY ?? this.cfg.LINE_CHANNEL_SECRET });
  }

  async handleAudioMessage(customer: User, messageId: string): Promise<LineMessage[]> {
    const runtime = await this.voiceConfig.getActiveLineRuntime();
    if (!runtime) {
      return [
        {
          type: 'text',
          text: 'ขณะนี้ผู้ช่วยรับคำสั่งเสียง AI บน LINE ปิดใช้งานอยู่ครับ สามารถพิมพ์ "เมนู" เพื่อสั่งน้ำ หรือ "สถานะ" เพื่อติดตามออเดอร์ได้เลยครับ',
        },
      ];
    }
    const token = this.cfg.LINE_CHANNEL_ACCESS_TOKEN;
    if (!token) {
      return [{ type: 'text', text: '⚠️ ระบบยังไม่ได้ตั้งค่า LINE_CHANNEL_ACCESS_TOKEN สำหรับรับไฟล์เสียงครับ' }];
    }
    void this.sendLoadingAnimation(customer.lineUserId, token);
    try {
      const audio = await this.audioFetcher.fetchAudio(messageId, token);
      return await this.runAiTurn(customer, runtime.row.chatModel, runtime.row.botName, runtime.row.systemPromptExtra, runtime.apiKey, {
        audio,
        historyLabel: '[ข้อความเสียงจากลูกค้า]',
      });
    } catch (e) {
      this.log.warn(`LINE audio AI error: ${(e as Error).message}`);
      return [{ type: 'text', text: 'ขออภัยครับ ไม่สามารถรับฟังข้อความเสียงได้ในขณะนี้ ลองส่งใหม่อีกครั้งหรือพิมพ์สั่งได้เลยครับ' }];
    }
  }

  async handleNaturalText(customer: User, text: string): Promise<LineMessage[] | null> {
    const runtime = await this.voiceConfig.getActiveLineRuntime();
    if (!runtime) return null;
    if (this.cfg.LINE_CHANNEL_ACCESS_TOKEN) {
      void this.sendLoadingAnimation(customer.lineUserId, this.cfg.LINE_CHANNEL_ACCESS_TOKEN);
    }
    try {
      return await this.runAiTurn(customer, runtime.row.chatModel, runtime.row.botName, runtime.row.systemPromptExtra, runtime.apiKey, {
        message: text,
        historyLabel: text,
      });
    } catch (e) {
      this.log.warn(`LINE text AI error: ${(e as Error).message}`);
      return null;
    }
  }

  private async runAiTurn(
    customer: User,
    chatModel: string,
    botName: string,
    systemPromptExtra: string,
    apiKey: string,
    input: { message?: string; audio?: { dataBase64: string; mimeType: string }; historyLabel: string },
  ): Promise<LineMessage[]> {
    const [snapshot, session] = await Promise.all([
      this.voiceSession.getCustomerSnapshot(customer),
      this.cart.getSession(customer.lineUserId),
    ]);
    const history: TextChatTurn[] = (session.tempData?.aiHistory ?? []).slice(-8);
    const systemInstruction = buildVoiceSystemPrompt({
      botName,
      systemPromptExtra,
      channel: 'line',
      snapshot,
    });

    const result = await this.gemini.generateTextReply({
      apiKey,
      model: chatModel,
      systemInstruction,
      history,
      message: input.message,
      audio: input.audio,
      functionDeclarations: buildVoiceToolDeclarations(),
      resolveStatusTool: async () => {
        const latest = await this.voiceSession.getCustomerSnapshot(customer);
        return { bagBalance: latest.bagBalance, shopOpen: latest.shopOpen, orders: latest.orders };
      },
    });

    let cartUpdated = false;
    let latestItems: LineCartItem[] = session.items ?? [];
    let blockedNotice: string | null = null;
    let wantStatus = false;
    let wantMenu = false;

    for (const call of result.functionCalls) {
      if (call.name === 'set_cart_item') {
        const productId = Math.trunc(Number(call.args.productId));
        const qty = Math.trunc(Number(call.args.qty));
        if (Number.isFinite(productId) && Number.isFinite(qty)) {
          const res = await this.cart.setItemQty(customer.lineUserId, productId, qty);
          if (res.blockedMessage) {
            blockedNotice = res.blockedMessage;
          } else {
            cartUpdated = true;
            latestItems = res.items;
          }
        }
      } else if (call.name === 'set_return_bags') {
        const rawQty = Math.trunc(Number(call.args.qty));
        if (Number.isFinite(rawQty)) {
          const clamped = Math.max(0, Math.min(Math.max(0, snapshot.bagBalance), rawQty));
          await this.cart.patchTempData(customer.lineUserId, { expectBagReturn: clamped });
        }
      } else if (call.name === 'clear_cart') {
        await this.cart.clearCart(customer.lineUserId);
        cartUpdated = true;
        latestItems = [];
      } else if (call.name === 'get_order_status' || call.name === 'open_track_page') {
        wantStatus = true;
      } else if (call.name === 'show_menu') {
        wantMenu = true;
      }
    }

    const nextHistory: TextChatTurn[] = [
      ...history,
      { role: 'user' as const, text: input.historyLabel.slice(0, 300) },
      { role: 'model' as const, text: result.reply.slice(0, 400) },
    ].slice(-8);
    await this.cart.patchTempData(customer.lineUserId, { aiHistory: nextHistory });

    const messages: LineMessage[] = [{ type: 'text', text: blockedNotice ?? result.reply }];
    if (cartUpdated && latestItems.length > 0 && !blockedNotice) {
      messages.push(buildCartFlex(latestItems));
    } else if (wantMenu) {
      messages.push(...(await this.cart.showMenu(this.cfg.PUBLIC_WEB_URL)));
    }
    if (wantStatus) {
      messages.push(await this.statusService.buildStatusFlex(customer));
    }
    return messages.slice(0, 5);
  }

  private async sendLoadingAnimation(lineUserId: string, accessToken: string) {
    try {
      await fetch('https://api.line.me/v2/bot/chat/loading/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ chatId: lineUserId, loadingSeconds: 20 }),
      });
    } catch { /* ignore non-critical loading indicator failure */ }
  }
}
