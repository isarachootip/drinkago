import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const VERSION_PREFIX = 'v1';
const IV_BYTES = 12;

function deriveKey(secret: string): Buffer {
  return createHash('sha256').update(secret).digest();
}

/** เข้ารหัสความลับด้วย AES-256-GCM คืนรูป v1:<iv>:<tag>:<ciphertext> (base64url) */
export function encryptSecret(plainText: string, secret: string): string {
  const key = deriveKey(secret);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    VERSION_PREFIX,
    iv.toString('base64url'),
    tag.toString('base64url'),
    encrypted.toString('base64url'),
  ].join(':');
}

/** ถอดรหัสข้อความที่เข้ารหัสด้วย encryptSecret (คืน null หากคีย์ผิดหรือข้อมูลเสียหาย) */
export function decryptSecret(payload: string | null | undefined, secret: string): string | null {
  if (!payload) return null;
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== VERSION_PREFIX) return null;
  try {
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const data = Buffer.from(parts[3], 'base64url');
    if (iv.length !== IV_BYTES) return null;
    const decipher = createDecipheriv('aes-256-gcm', deriveKey(secret), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

/** ปกปิด API Key เพื่อแสดงผลในหน้า Admin โดยไม่เปิดเผยค่าเต็ม */
export function maskApiKey(key: string | null | undefined): string | null {
  if (!key) return null;
  const trimmed = key.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 10) return '••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}
