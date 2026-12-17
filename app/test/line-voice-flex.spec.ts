import { attachVoiceQuickReply, buildVoiceCallLaunchFlex, buildVoiceLiffUrl } from '../src/line/line-voice-flex';

describe('line-voice-flex (LIFF Live Voice Call)', () => {
  const input = {
    botName: 'น้องดริ้งก์',
    publicWebUrl: 'https://idrink.tamadee.online',
    liffId: '2012276679-cVW55jug',
    lineUserId: 'U-test-123',
    rawSecret: 'unit-secret',
  };

  it('สร้างลิงก์ LIFF ?tab=voice และลิงก์เบราว์เซอร์ภายนอกพร้อม signed token + openExternalBrowser=1', () => {
    expect(buildVoiceLiffUrl(input, false)).toBe('https://liff.line.me/2012276679-cVW55jug?tab=voice');
    const ext = buildVoiceLiffUrl(input, true);
    expect(ext).toContain('tab=voice');
    expect(ext).toContain('openExternalBrowser=1');
    expect(ext).toContain('lineToken=');
  });

  it('สร้างการ์ด Flex ปุ่มเริ่มคุยเสียงสดครบทั้งปุ่ม LIFF และปุ่มเบราว์เซอร์ iOS', () => {
    const flex = buildVoiceCallLaunchFlex(input);
    expect(flex.type).toBe('flex');
    const raw = JSON.stringify(flex.contents);
    expect(raw).toContain('https://liff.line.me/2012276679-cVW55jug?tab=voice');
    expect(raw).toContain('openExternalBrowser=1');
  });

  it('attachVoiceQuickReply แนบปุ่มลัดคุยเสียงสดที่ข้อความสุดท้ายโดยไม่ซ้ำซ้อน', () => {
    const once = attachVoiceQuickReply([{ type: 'text', text: 'สวัสดี' }], input);
    expect(once[0].quickReply?.items[0].action.uri).toBe('https://liff.line.me/2012276679-cVW55jug?tab=voice');

    const twice = attachVoiceQuickReply(once, input);
    expect(twice[0].quickReply?.items).toHaveLength(1);
  });
});
