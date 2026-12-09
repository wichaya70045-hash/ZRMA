import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const PREFIX = 'enc:v1:';

function deriveKey(masterSecret: string): Buffer {
  return crypto.createHash('sha256').update(masterSecret, 'utf8').digest();
}

export function encryptSecret(plaintext: string, masterSecret?: string): string {
  const secret = (masterSecret ?? process.env.API_KEY_ENCRYPTION_SECRET ?? '').trim();
  if (!secret || secret.length < 16) {
    throw new Error('API_KEY_ENCRYPTION_SECRET must be at least 16 characters');
  }

  const key = deriveKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString('base64url')}:${authTag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptSecret(payload: string, masterSecret?: string): string {
  const raw = payload.trim();
  if (!raw.startsWith(PREFIX)) {
    throw new Error('Invalid encrypted secret format');
  }

  const secret = (masterSecret ?? process.env.API_KEY_ENCRYPTION_SECRET ?? '').trim();
  if (!secret) {
    throw new Error('Missing API_KEY_ENCRYPTION_SECRET for decrypting API keys');
  }

  const parts = raw.slice(PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted secret payload');
  }

  const [ivB64, tagB64, dataB64] = parts;
  const key = deriveKey(secret);
  const iv = Buffer.from(ivB64, 'base64url');
  const authTag = Buffer.from(tagB64, 'base64url');
  const encrypted = Buffer.from(dataB64, 'base64url');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8').trim();
}

/**
 * Resolves an API key on the server only.
 * Prefers AES-256-GCM encrypted env var (`*_ENC`), with optional fallback to a standard env var.
 */
export function resolveServerApiKey(encEnvName: string, fallbackEnvName?: string): string | null {
  const encVal = process.env[encEnvName]?.trim();
  if (encVal) {
    if (encVal.startsWith(PREFIX)) {
      return decryptSecret(encVal);
    }
    return encVal;
  }

  if (fallbackEnvName) {
    const plainVal = process.env[fallbackEnvName]?.trim();
    if (plainVal) return plainVal;
  }

  return null;
}
