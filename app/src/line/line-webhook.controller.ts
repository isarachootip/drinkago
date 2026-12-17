import { Body, Controller, ForbiddenException, Get, Headers, HttpCode, Inject, Logger, Optional, Post, Req } from '@nestjs/common';
import { Request } from 'express';
import { z } from 'zod';
import { Public, Roles, User } from '../common/auth';
import { parse } from '../common/validate';
import { APP_CONFIG, AppConfig } from '../config';
import { Db, DB } from '../db/db';
import { lineWebhookEvents } from '../db/schema';
import { MeetupEventsService } from '../events/meetup-events.service';
import { isStationRegion, parseStationRegionFromText, StationRegion } from '../stations/station-regions';
import { StationsService } from '../stations/stations.service';
import { LineCartService } from './line-cart.service';
import { LineCheckoutService } from './line-checkout.service';
import {
  buildContactAndShareMessages, buildMeetupEventsFlex, buildShareOaFlex,
  buildStationRegionPickerFlex, buildStationsCarouselFlex, buildVisitUsFlex, LineMessage,
} from './line-flex.templates';
import { LinePaymentReorderService } from './line-payment-reorder.service';
import { LineRichMenuService } from './line-rich-menu.service';
import { LineStatusService } from './line-status.service';
import { LineVoiceAiService } from './line-voice-ai.service';
import { postLineReply, summarizeLineReplies, verifyLineSignature } from './line-http.helper';
import { ChatInboxService } from '../chat/chat-inbox.service';

export { verifyLineSignature };

const syncRichMenuSchema = z.object({ imageUrl: z.string().trim().max(500).nullable().optional() });

interface LineEvent {
  type: string; webhookEventId: string; replyToken?: string; source?: { userId?: string };
  message?: { id?: string; type: string; text?: string; latitude?: number; longitude?: number; address?: string };
  postback?: { data?: string };
}

@Controller()
export class LineWebhookController {
  private readonly log = new Logger('LineWebhook');

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly eventsService: MeetupEventsService,
    private readonly stations: StationsService,
    private readonly cart: LineCartService,
    private readonly checkout: LineCheckoutService,
    private readonly paymentReorder: LinePaymentReorderService,
    private readonly richMenu: LineRichMenuService,
    private readonly statusService: LineStatusService,
    @Optional() private readonly lineVoiceAi?: LineVoiceAiService,
    @Optional() private readonly chatInbox?: ChatInboxService,
  ) {}

  @Post('line/webhook')
  @Public()
  @HttpCode(200)
  async webhook(@Req() req: Request & { rawBody?: Buffer }, @Headers('x-line-signature') sig?: string) {
    const secret = this.cfg.LINE_CHANNEL_SECRET;
    if (!secret) throw new ForbiddenException('ยังไม่ได้ตั้งค่า LINE_CHANNEL_SECRET');
    if (!req.rawBody || !verifyLineSignature(req.rawBody, sig, secret)) throw new ForbiddenException('ลายเซ็นไม่ถูกต้อง');
    const events: LineEvent[] = (req.body?.events ?? []) as LineEvent[];
    return { ok: true, replies: await this.process(events) };
  }

  @Get('admin/line/rich-menu') @Roles('admin', 'warehouse')
  getRichMenuSpec() { return this.richMenu.buildRichMenuDefinition(); }

  @Post('admin/line/rich-menu/sync') @Roles('admin', 'warehouse')
  syncRichMenu(@Body() body?: unknown) { return this.richMenu.syncDefaultRichMenu(parse(syncRichMenuSchema, body ?? {}).imageUrl); }

  async process(events: LineEvent[]): Promise<LineMessage[][]> {
    const allReplies: LineMessage[][] = [];
    for (const ev of events) {
      const fresh = await this.db.insert(lineWebhookEvents).values({ webhookEventId: ev.webhookEventId, type: ev.type }).onConflictDoNothing().returning();
      if (fresh.length === 0 || !ev.source?.userId) continue;
      const customer = await this.statusService.ensureCustomerFromLine(ev.source.userId);
      try {
        const messages = await this.dispatchEvent(customer, ev);
        allReplies.push(messages);
        if (ev.replyToken && this.cfg.LINE_CHANNEL_ACCESS_TOKEN && messages.length > 0) await postLineReply(ev.replyToken, messages, this.cfg.LINE_CHANNEL_ACCESS_TOKEN, this.log);
      } catch (e) {
        const errMsg: LineMessage = { type: 'text', text: `⚠️ ${(e as Error).message}` };
        allReplies.push([errMsg]);
        if (ev.replyToken && this.cfg.LINE_CHANNEL_ACCESS_TOKEN) await postLineReply(ev.replyToken, [errMsg], this.cfg.LINE_CHANNEL_ACCESS_TOKEN, this.log);
      }
    }
    return allReplies;
  }

  private async dispatchEvent(customer: User, ev: LineEvent): Promise<LineMessage[]> {
    const shareInput = { oaBasicId: this.cfg.LINE_OA_BASIC_ID, publicWebUrl: this.cfg.PUBLIC_WEB_URL };
    const visitInput = { ...shareInput, facebookUrl: this.cfg.FACEBOOK_PAGE_URL };
    if (ev.type === 'follow') {
      return [await this.statusService.buildStatusFlex(customer), ...(await this.cart.showMenu(this.cfg.PUBLIC_WEB_URL))];
    }
    if (ev.type === 'postback') {
      const params = new URLSearchParams(ev.postback?.data ?? '');
      const action = params.get('action');
      if (action === 'menu') return this.withVoiceChip(customer, await this.cart.showMenu(this.cfg.PUBLIC_WEB_URL));
      if (action === 'events') return [buildMeetupEventsFlex(await this.eventsService.listPublic({ window: '30d' }), this.cfg.PUBLIC_WEB_URL, customer.lineUserId)];
      if (action === 'find_stations') return this.replyStationDiscovery(customer);
      if (action === 'stations_by_region') return this.replyStationDiscovery(customer, params.get('region'));
      if (action === 'visit_us') return [buildVisitUsFlex(visitInput)];
      if (action === 'share_oa') return [buildShareOaFlex(shareInput)];
      if (action === 'contact') return buildContactAndShareMessages(shareInput);
      if (action === 'quick_add') return this.cart.addItem(customer.lineUserId, Number(params.get('productId')));
      if (action === 'increase') return this.cart.changeQty(customer.lineUserId, Number(params.get('productId')), 1);
      if (action === 'decrease') return this.cart.changeQty(customer.lineUserId, Number(params.get('productId')), -1);
      if (action === 'view_cart') return this.cart.viewCart(customer.lineUserId);
      if (action === 'clear_cart') return this.cart.clearCart(customer.lineUserId);
      if (action === 'checkout') return this.checkout.startCheckout(customer);
      if (action === 'use_address') return this.checkout.proceedAfterAddress(customer, params.get('addressId') ?? '');
      if (action === 'new_address') return this.checkout.promptNewAddress(customer.lineUserId);
      if (action === 'skip_location') return this.checkout.saveAddressAndProceed(customer);
      if (action === 'select_station') { const s = await this.cart.getSession(customer.lineUserId); return this.checkout.proceedAfterStation(customer, s.tempData?.addressId ?? '', Number(params.get('stationId') ?? 1)); }
      if (action === 'set_bag_return') { const s = await this.cart.getSession(customer.lineUserId); return this.checkout.promptPaymentMethod(customer, s.tempData?.addressId ?? '', Number(params.get('qty') ?? 0), s.tempData?.stationId); }
      if (action === 'pay_method') return this.checkout.completeCheckout(customer, (params.get('method') ?? 'CASH') as 'CASH' | 'PROMPTPAY' | 'CREDIT');
      if (action === 'cancel_order') return this.checkout.cancelOrderFromLine(customer, params.get('orderId') ?? '');
      if (action === 'reorder') return this.paymentReorder.handleQuickReorder(customer);
      if (action === 'voice_call') return this.lineVoiceAi ? this.lineVoiceAi.buildLaunchCard(customer) : [];
      if (action === 'status') return this.withVoiceChip(customer, [await this.statusService.buildStatusFlex(customer)]);
    }

    if (ev.type === 'message' && ev.message) {
      if (ev.message.type === 'location') {
        const lat = ev.message.latitude ?? 13.7563;
        const lng = ev.message.longitude ?? 100.5018;
        const session = await this.cart.getSession(customer.lineUserId);
        if (session.state === 'AWAITING_LOCATION') return this.checkout.saveAddressAndProceed(customer, { lat, lng });
        const nearest = await this.stations.suggestStations(lat, lng);
        return [buildStationsCarouselFlex(nearest.slice(0, 6), { subtitle: 'ตู้เติมน้ำที่ใกล้คุณที่สุด', publicWebUrl: this.cfg.PUBLIC_WEB_URL, lineUserId: customer.lineUserId })];
      }
      if (ev.message.type === 'image') return this.paymentReorder.handleSlipImage(customer, ev.message.id ?? 'img');
      if (ev.message.type === 'audio') return this.handleLineAudio(customer, ev.message.id ?? '');
      if (ev.message.type === 'text') return this.handleLineText(customer, (ev.message.text ?? '').trim(), visitInput, shareInput);
    }
    return [];
  }

  private async handleLineAudio(customer: User, messageId: string): Promise<LineMessage[]> {
    const inbox = this.chatInbox
      ? await this.chatInbox.recordIncomingCustomerMessage({ channel: 'LINE', externalId: customer.lineUserId, customerName: customer.name, userId: customer.id, content: '[ส่งข้อความเสียงผ่าน LINE]', checkHandoff: false })
      : null;
    if (inbox?.mode === 'HUMAN') return [];
    const replies = this.lineVoiceAi ? await this.lineVoiceAi.handleAudioMessage(customer, messageId) : [];
    if (inbox && replies[0]?.type === 'text') await this.chatInbox?.recordBotReply(inbox.threadId, replies[0].text);
    return replies;
  }

  private async handleLineText(customer: User, text: string, visitInput: { oaBasicId: string; publicWebUrl: string; facebookUrl: string }, shareInput: { oaBasicId: string; publicWebUrl: string }): Promise<LineMessage[]> {
    const inbox = this.chatInbox
      ? await this.chatInbox.recordIncomingCustomerMessage({ channel: 'LINE', externalId: customer.lineUserId, customerName: customer.name, userId: customer.id, content: text })
      : null;
    if (inbox?.mode === 'HUMAN') return inbox.handoffReply ? [{ type: 'text', text: inbox.handoffReply }] : [];

    const reply = await this.routeLineText(customer, text, visitInput, shareInput);
    if (inbox && reply.length > 0) await this.chatInbox?.recordBotReply(inbox.threadId, summarizeLineReplies(reply));
    return reply;
  }

  private async routeLineText(customer: User, text: string, visitInput: { oaBasicId: string; publicWebUrl: string; facebookUrl: string }, shareInput: { oaBasicId: string; publicWebUrl: string }): Promise<LineMessage[]> {
    if (/^(ยกเลิก|ล้างตะกร้า|cancel)$/i.test(text)) return this.cart.clearCart(customer.lineUserId);
    const session = await this.cart.getSession(customer.lineUserId);
    if (session.state === 'AWAITING_ADDRESS_DETAIL') return this.checkout.handleAddressDetailText(customer, text);
    if (session.state === 'AWAITING_BAG_RETURN' && /^\d+$/.test(text)) return this.checkout.promptPaymentMethod(customer, session.tempData?.addressId ?? '', Number(text), session.tempData?.stationId);
    if (session.state === 'AWAITING_PAYMENT_METHOD' && /(เงินสด|cash|โอน|promptpay|เครดิต|credit)/i.test(text)) {
      return this.checkout.completeCheckout(customer, /โอน|promptpay/i.test(text) ? 'PROMPTPAY' : /เครดิต|credit/i.test(text) ? 'CREDIT' : 'CASH');
    }
    if (/^(โทรคุย|คุยเสียง|คุยเสียงสด|คุยกับบอท|สั่งด้วยเสียง|โทรหาบอท|voice|call)$/i.test(text) && this.lineVoiceAi) return this.lineVoiceAi.buildLaunchCard(customer);
    if (/^(เมนู|สั่งน้ำ|สั่งน้ำดื่ม|สั่งซื้อ|ส่งใบสั่งซื้อ|menu)$/i.test(text)) return this.withVoiceChip(customer, await this.cart.showMenu(this.cfg.PUBLIC_WEB_URL));
    if (/^(ติดตามสถานะ|บริการของเรา|สถานะ|เช็คสถานะ|otp|ถุงค้าง)$/i.test(text)) return this.withVoiceChip(customer, [await this.statusService.buildStatusFlex(customer)]);
    if (/^(ตะกร้า|cart|สรุป)$/i.test(text)) return this.cart.viewCart(customer.lineUserId);
    if (/กิจกรรม|กิจกรรมพบปะ|ตารางกิจกรรม|event/i.test(text)) return [buildMeetupEventsFlex(await this.eventsService.listPublic({ window: '30d' }), this.cfg.PUBLIC_WEB_URL, customer.lineUserId)];
    if (/ค้นหาตู้|ตู้เติมน้ำ|ตู้กดน้ำ|สาขา|station/i.test(text)) return this.replyStationDiscovery(customer, parseStationRegionFromText(text));
    if (/สั่งซ้ำ|โปรโมชั่น|โปรโมชัน|reorder/i.test(text)) return this.paymentReorder.handleQuickReorder(customer);
    if (/เยี่ยมชม|เยี่ยมชมเรา|facebook|เพจ|visit/i.test(text)) return [buildVisitUsFlex(visitInput)];
    if (/เป็นเพื่อน|เป็นเพื่อนกับเรา|แชร์|แนะนำเพื่อน|ติดต่อเรา|qr|share|ilife/i.test(text)) return buildContactAndShareMessages(shareInput);
    const ruleText = this.chatInbox ? await this.chatInbox.tryBuildRuleReply(text, customer.id) : null;
    if (ruleText) return this.withVoiceChip(customer, [{ type: 'text', text: ruleText }]);
    const aiReplies = this.lineVoiceAi ? await this.lineVoiceAi.handleNaturalText(customer, text) : null;
    if (aiReplies) return aiReplies;
    if (/เมนู|สั่งน้ำ|สั่งซื้อ|ส่งใบสั่งซื้อ|menu/i.test(text)) return this.cart.showMenu(this.cfg.PUBLIC_WEB_URL);
    if (/ตะกร้า|cart|สรุป/i.test(text)) return this.cart.viewCart(customer.lineUserId);
    if (/ติดตามสถานะ|บริการของเรา|สถานะ|เช็คสถานะ|otp|ถุงค้าง/i.test(text)) return [await this.statusService.buildStatusFlex(customer)];
    return [{ type: 'text', text: await this.statusService.buildReplyText(customer) }, await this.statusService.buildStatusFlex(customer)];
  }

  private async withVoiceChip(customer: User, messages: LineMessage[]): Promise<LineMessage[]> {
    return this.lineVoiceAi ? this.lineVoiceAi.maybeAttachVoiceQuickReply(customer, messages) : messages;
  }

  private async replyStationDiscovery(customer: User, regionParam?: StationRegion | string | null): Promise<LineMessage[]> {
    if (isStationRegion(regionParam)) {
      const list = await this.stations.listStations({ region: regionParam, activeOnly: true });
      return [buildStationsCarouselFlex(list, { region: regionParam, publicWebUrl: this.cfg.PUBLIC_WEB_URL, lineUserId: customer.lineUserId })];
    }
    return [buildStationRegionPickerFlex(await this.stations.listStations({ activeOnly: true }), this.cfg.PUBLIC_WEB_URL, customer.lineUserId)];
  }
}
