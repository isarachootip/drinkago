import { Content, FunctionCall, FunctionDeclaration, GoogleGenAI, Modality } from '@google/genai';
import { Injectable } from '@nestjs/common';
import { DomainError } from '../common/errors';

export const VOICE_GEMINI_CLIENT = Symbol('VOICE_GEMINI_CLIENT');

export interface EphemeralTokenParams {
  apiKey: string;
  model: string;
  voiceName: string;
  maxDurationSec: number;
  systemInstruction: string;
  functionDeclarations: FunctionDeclaration[];
}

export interface TextChatTurn {
  role: 'user' | 'model';
  text: string;
}

export interface TextChatParams {
  apiKey: string;
  model: string;
  systemInstruction: string;
  history: TextChatTurn[];
  message?: string;
  audio?: { dataBase64: string; mimeType: string };
  functionDeclarations: FunctionDeclaration[];
  resolveStatusTool: () => Promise<Record<string, unknown>>;
}

export interface TextChatToolResult {
  reply: string;
  functionCalls: Array<{ name: string; args: Record<string, unknown> }>;
}

export interface VoiceGeminiClient {
  createEphemeralToken(params: EphemeralTokenParams): Promise<{ token: string; expireTime: string }>;
  generateTextReply(params: TextChatParams): Promise<TextChatToolResult>;
  testConnection(params: { apiKey: string; model: string }): Promise<{ ok: true; model: string; latencyMs: number }>;
}

function normalizeModelName(model: string): string {
  const clean = model.trim();
  return clean.startsWith('models/') ? clean : `models/${clean}`;
}

function toRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val) ? (val as Record<string, unknown>) : {};
}

@Injectable()
export class DefaultVoiceGeminiClient implements VoiceGeminiClient {
  async createEphemeralToken(params: EphemeralTokenParams): Promise<{ token: string; expireTime: string }> {
    const ai = new GoogleGenAI({ apiKey: params.apiKey, httpOptions: { apiVersion: 'v1alpha' } });
    const now = Date.now();
    const expireTime = new Date(now + Math.max(params.maxDurationSec + 120, 300) * 1000).toISOString();
    const newSessionExpireTime = new Date(now + 90 * 1000).toISOString();

    try {
      const created = await ai.authTokens.create({
        config: {
          uses: 1,
          expireTime,
          newSessionExpireTime,
          liveConnectConstraints: {
            model: normalizeModelName(params.model),
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: params.voiceName } } },
              systemInstruction: params.systemInstruction,
              tools: [{ functionDeclarations: params.functionDeclarations }],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
            },
          },
        },
      });
      if (!created.name) {
        throw new DomainError(502, 'GEMINI_TOKEN_FAILED', 'Google Gemini ไม่ได้คืนโทเคนชั่วคราว');
      }
      return { token: created.name, expireTime };
    } catch (err) {
      if (err instanceof DomainError) throw err;
      const msg = err instanceof Error ? err.message : 'เชื่อมต่อ Google Gemini ไม่สำเร็จ';
      throw new DomainError(502, 'GEMINI_LIVE_ERROR', `สร้างเซสชันเสียง Gemini ไม่สำเร็จ: ${msg}`);
    }
  }

  async generateTextReply(params: TextChatParams): Promise<TextChatToolResult> {
    const ai = new GoogleGenAI({ apiKey: params.apiKey });
    const userParts: NonNullable<Content['parts']> = [];
    if (params.audio) {
      userParts.push({ inlineData: { mimeType: params.audio.mimeType, data: params.audio.dataBase64 } });
    }
    const promptText = params.message?.trim() || 'ฟังข้อความเสียงของลูกค้าและดำเนินการช่วยเหลือ (จัดตะกร้าสินค้า หรือเช็คสถานะออเดอร์) พร้อมตอบกลับอย่างสุภาพกระชับ';
    userParts.push({ text: promptText });
    const contents: Content[] = [
      ...params.history.slice(-10).map((turn) => ({ role: turn.role, parts: [{ text: turn.text }] })),
      { role: 'user', parts: userParts },
    ];
    try {
      const first = await ai.models.generateContent({
        model: params.model,
        contents,
        config: {
          systemInstruction: params.systemInstruction,
          tools: [{ functionDeclarations: params.functionDeclarations }],
        },
      });
      const calls: FunctionCall[] = first.functionCalls ?? [];
      const extracted = calls
        .filter((c): c is FunctionCall & { name: string } => Boolean(c.name))
        .map((c) => ({ name: c.name, args: toRecord(c.args) }));

      if (extracted.length === 0) {
        return { reply: (first.text ?? '').trim() || 'รับทราบครับ มีอะไรให้ช่วยเพิ่มเติมไหมครับ', functionCalls: [] };
      }

      const toolResponses = await Promise.all(
        extracted.map(async (call) => ({
          functionResponse: {
            name: call.name,
            response: call.name === 'get_order_status' ? await params.resolveStatusTool() : { ok: true, applied: call.args },
          },
        })),
      );
      const modelParts = first.candidates?.[0]?.content?.parts ?? [];
      const second = await ai.models.generateContent({
        model: params.model,
        contents: [...contents, { role: 'model', parts: modelParts }, { role: 'user', parts: toolResponses }],
        config: { systemInstruction: params.systemInstruction },
      });
      const reply = (second.text ?? first.text ?? '').trim() || 'อัปเดตรายการเรียบร้อยแล้วครับ';
      return { reply, functionCalls: extracted };
    } catch (err) {
      if (err instanceof DomainError) throw err;
      const msg = err instanceof Error ? err.message : 'เชื่อมต่อ Google Gemini ไม่สำเร็จ';
      throw new DomainError(502, 'GEMINI_CHAT_ERROR', `ไม่สามารถติดต่อ Gemini ได้: ${msg}`);
    }
  }

  async testConnection(params: { apiKey: string; model: string }): Promise<{ ok: true; model: string; latencyMs: number }> {
    const started = Date.now();
    const ai = new GoogleGenAI({ apiKey: params.apiKey });
    try {
      const info = await ai.models.get({ model: params.model });
      return { ok: true, model: info.name ?? params.model, latencyMs: Date.now() - started };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'API Key หรือชื่อโมเดลไม่ถูกต้อง';
      throw new DomainError(400, 'GEMINI_CONNECTION_FAILED', `ทดสอบการเชื่อมต่อ Gemini ไม่สำเร็จ: ${msg}`);
    }
  }
}
