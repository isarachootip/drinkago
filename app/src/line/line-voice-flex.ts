import { buildSignedCustomerUrl } from '../common/password';
import { LineFlexMessage, LineMessage, LineQuickReplyItem } from './line-flex.templates';

export interface VoiceLaunchLinkInput {
  botName: string;
  publicWebUrl: string;
  liffId?: string | null;
  lineUserId: string;
  rawSecret?: string;
}

export function buildVoiceLiffUrl(input: Omit<VoiceLaunchLinkInput, 'botName'>, external = false): string {
  const cleanLiff = (input.liffId ?? '').trim();
  if (!external && cleanLiff) {
    return `https://liff.line.me/${encodeURIComponent(cleanLiff)}?tab=voice`;
  }
  const signed = buildSignedCustomerUrl(input.publicWebUrl, input.lineUserId, input.rawSecret);
  return `${signed}&tab=voice${external ? '&openExternalBrowser=1' : ''}`;
}

export function buildVoiceCallLaunchFlex(input: VoiceLaunchLinkInput): LineFlexMessage {
  const liffUrl = buildVoiceLiffUrl(input, false);
  const externalUrl = buildVoiceLiffUrl(input, true);

  return {
    type: 'flex',
    altText: `🎙️ คุยเสียงสดกับ${input.botName} (AI Voice Call)`,
    contents: {
      type: 'bubble',
      size: 'mega',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#0F172A',
        paddingAll: '16px',
        contents: [
          { type: 'text', text: 'LIVE AI VOICE CALL', size: 'xxs', color: '#FACC15', weight: 'bold' },
          { type: 'text', text: `🎙️ คุยเสียงสดกับ${input.botName}`, size: 'lg', color: '#FFFFFF', weight: 'bold', margin: 'xs' },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '16px',
        spacing: 'sm',
        contents: [
          {
            type: 'text',
            text: 'พูดคุยโต้ตอบแบบต่อเนื่องได้เลยเหมือนโทรคุย สั่งน้ำลงตะกร้า แจ้งคืนถุง หรือเช็คสถานะออเดอร์ เสร็จแล้วส่งการ์ดตะกร้ากลับเข้าแชท LINE ทันทีครับ',
            size: 'sm',
            color: '#334155',
            wrap: true,
          },
          {
            type: 'text',
            text: '• ไม่ต้องล็อกอินใหม่ (เชื่อมบัญชี LINE อัตโนมัติ)\n• ส่งการ์ดตะกร้ากลับแชท LINE เพื่อกดยืนยันได้ทันที',
            size: 'xs',
            color: '#64748B',
            wrap: true,
            margin: 'sm',
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        paddingAll: '14px',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#1D4ED8',
            height: 'md',
            action: { type: 'uri', label: `🎙️ เริ่มคุยเสียงสดกับ${input.botName}`, uri: liffUrl },
          },
          {
            type: 'button',
            style: 'secondary',
            height: 'sm',
            action: { type: 'uri', label: '🌐 เปิดไมค์ผ่านเบราว์เซอร์ (สำหรับ iOS)', uri: externalUrl },
          },
        ],
      },
    },
  };
}

export function attachVoiceQuickReply(messages: LineMessage[], input: VoiceLaunchLinkInput): LineMessage[] {
  if (messages.length === 0) return messages;
  const last = messages[messages.length - 1];
  const liffUrl = buildVoiceLiffUrl(input, false);
  const voiceItem: LineQuickReplyItem = {
    type: 'action',
    action: { type: 'uri', label: `🎙️ คุยเสียงสด`, uri: liffUrl },
  };
  const existing = last.quickReply?.items ?? [];
  if (existing.some((i) => i.action.uri === liffUrl)) return messages;
  const nextLast: LineMessage = {
    ...last,
    quickReply: { items: [voiceItem, ...existing].slice(0, 13) },
  };
  return [...messages.slice(0, -1), nextLast];
}
