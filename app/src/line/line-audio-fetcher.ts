import { Injectable } from '@nestjs/common';

export const LINE_AUDIO_FETCHER = Symbol('LINE_AUDIO_FETCHER');

export interface LineAudioFetcher {
  fetchAudio(messageId: string, accessToken: string): Promise<{ dataBase64: string; mimeType: string }>;
}

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

@Injectable()
export class DefaultLineAudioFetcher implements LineAudioFetcher {
  async fetchAudio(messageId: string, accessToken: string): Promise<{ dataBase64: string; mimeType: string }> {
    const url = `https://api-data.line.me/v2/bot/message/${encodeURIComponent(messageId)}/content`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!res.ok) throw new Error(`ดาวน์โหลดเสียงจาก LINE ไม่สำเร็จ (HTTP ${res.status})`);
    const rawMime = (res.headers.get('content-type') ?? 'audio/mp4').split(';')[0].trim();
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > MAX_AUDIO_BYTES) {
      throw new Error('ขนาดไฟล์เสียงไม่ถูกต้องหรือเกิน 10 MB');
    }
    return { dataBase64: buf.toString('base64'), mimeType: rawMime || 'audio/mp4' };
  }
}
