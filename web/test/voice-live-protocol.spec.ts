import { describe, expect, it, vi } from 'vitest';
import { processLiveServerMessage } from '../src/domain/voice-live-protocol';

function createDeps() {
  const logs: Array<{ sender: string; text: string }> = [];
  return {
    logs,
    deps: {
      customerUser: 'dev-customer',
      ws: null,
      player: null,
      onAction: vi.fn().mockReturnValue({ ok: true }),
      onSetupComplete: vi.fn(),
      onActivity: vi.fn(),
      onModelTurnDone: vi.fn(),
      onStartNewBubble: vi.fn(),
      onUsageMetadata: vi.fn(),
      onLog: (sender: 'user' | 'bot' | 'system', text: string) => {
        logs.push({ sender, text });
      },
    },
  };
}

describe('processLiveServerMessage thought filtering', () => {
  it('กรอง part.thought ของ Gemini ออกและแสดงเฉพาะคำพูดจริงจาก outputTranscription', async () => {
    const { logs, deps } = createDeps();

    await processLiveServerMessage(
      JSON.stringify({
        serverContent: {
          modelTurn: {
            parts: [
              {
                thought: true,
                text: '**Address current store operating hours**\n\nI note the user brief input and recognize our store is closed.',
              },
            ],
          },
        },
      }),
      deps,
    );

    await processLiveServerMessage(
      JSON.stringify({
        serverContent: {
          outputTranscription: {
            text: 'ตอนนี้ร้านยังไม่เปิดทำการอยู่นะครับ เปิดอีกทีเวลา 09:00 น. ครับ',
          },
        },
      }),
      deps,
    );

    expect(logs).toEqual([
      { sender: 'bot', text: 'ตอนนี้ร้านยังไม่เปิดทำการอยู่นะครับ เปิดอีกทีเวลา 09:00 น. ครับ' },
    ]);
  });

  it('กรองข้อความคิดวิเคราะห์ภาษาอังกฤษที่ขึ้นต้นด้วยหัวข้อ **...** แม้ไม่มีธง thought', async () => {
    const { logs, deps } = createDeps();

    await processLiveServerMessage(
      JSON.stringify({
        serverContent: {
          modelTurn: {
            parts: [
              {
                text: '**Formulate polite Thai greeting**\n\nI am formulating a polite, direct response to inform them of our standard business hours.',
              },
            ],
          },
        },
      }),
      deps,
    );

    expect(logs).toHaveLength(0);
  });

  it('ยังคงแสดงข้อความภาษาไทยปกติจาก modelTurn หากไม่ใช่ thought', async () => {
    const { logs, deps } = createDeps();

    await processLiveServerMessage(
      JSON.stringify({
        serverContent: {
          modelTurn: {
            parts: [{ text: 'รับน้ำดื่มกี่ถังดีครับ' }],
          },
        },
      }),
      deps,
    );

    expect(logs).toEqual([{ sender: 'bot', text: 'รับน้ำดื่มกี่ถังดีครับ' }]);
  });
});
