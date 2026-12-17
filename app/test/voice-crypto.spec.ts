import { decryptSecret, encryptSecret, maskApiKey } from '../src/voice/voice-crypto';

describe('voice-crypto', () => {
  const secret = 'test-master-encryption-secret-32-chars';

  it('เข้ารหัสและถอดรหัส AES-256-GCM ได้ตรงค่าเดิม', () => {
    const raw = 'AIzaSyTestExampleKey1234567890';
    const enc = encryptSecret(raw, secret);
    expect(enc).not.toContain(raw);
    expect(enc.startsWith('v1:')).toBe(true);
    expect(decryptSecret(enc, secret)).toBe(raw);
  });

  it('สุ่ม IV ใหม่ทุกครั้งทำให้ ciphertext ของค่าเดียวกันไม่ซ้ำกัน', () => {
    const raw = 'AIzaSyRepeatKey9876543210';
    const enc1 = encryptSecret(raw, secret);
    const enc2 = encryptSecret(raw, secret);
    expect(enc1).not.toBe(enc2);
    expect(decryptSecret(enc1, secret)).toBe(raw);
    expect(decryptSecret(enc2, secret)).toBe(raw);
  });

  it('ถอดรหัสไม่สำเร็จเมื่อใช้ secret ผิดหรือข้อมูลเสียหาย (คืน null)', () => {
    const enc = encryptSecret('AIzaSySecretKey', secret);
    expect(decryptSecret(enc, 'wrong-secret')).toBeNull();
    expect(decryptSecret('invalid-payload', secret)).toBeNull();
    expect(decryptSecret(null, secret)).toBeNull();
  });

  it('maskApiKey แสดงเฉพาะส่วนหัวและท้ายโดยไม่เปิดเผยรหัสเต็ม', () => {
    expect(maskApiKey('AIzaSyD1234567890ABCD')).toBe('AIza••••ABCD');
    expect(maskApiKey('short')).toBe('••••');
    expect(maskApiKey(null)).toBeNull();
  });
});
