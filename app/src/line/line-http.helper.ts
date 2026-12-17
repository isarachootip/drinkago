import { Logger } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { LineMessage } from './line-flex.templates';

export function verifyLineSignature(rawBody: Buffer, signature: string | undefined, secret: string): boolean {
  if (!signature) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  try {
    const given = Buffer.from(signature, 'base64');
    return given.length === expected.length && timingSafeEqual(given, expected);
  } catch {
    return false;
  }
}

export function summarizeLineReplies(messages: LineMessage[]): string {
  return messages.map((m) => (m.type === 'text' ? m.text : `[Flex] ${m.altText}`)).join('\n');
}

export async function postLineReply(
  replyToken: string,
  messages: LineMessage[],
  accessToken: string,
  log: Logger,
): Promise<void> {
  try {
    const res = await fetch('https://api.line.me/v2/bot/message/reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ replyToken, messages: messages.slice(0, 5) }),
    });
    if (!res.ok) log.warn(`LINE reply HTTP ${res.status}: ${await res.text()}`);
  } catch (e) {
    log.warn(`LINE reply failed: ${(e as Error).message}`);
  }
}
