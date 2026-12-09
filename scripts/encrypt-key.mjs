import crypto from 'crypto';

/**
 * Utility script to encrypt API keys with AES-256-GCM before storing in .env or Vercel Env Vars.
 * Usage:
 *   node scripts/encrypt-key.mjs "<API_KEY_VALUE>" "<OPTIONAL_MASTER_SECRET>"
 */
const ALGORITHM = 'aes-256-gcm';
const PREFIX = 'enc:v1:';

const value = process.argv[2];
if (!value) {
  console.error('Usage: node scripts/encrypt-key.mjs "<SECRET_VALUE>" ["<MASTER_SECRET>"]');
  process.exit(1);
}

const masterSecret =
  process.argv[3] ||
  process.env.API_KEY_ENCRYPTION_SECRET ||
  crypto.randomBytes(32).toString('hex');

const key = crypto.createHash('sha256').update(masterSecret, 'utf8').digest();
const iv = crypto.randomBytes(12);
const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
const authTag = cipher.getAuthTag();
const payload = `${PREFIX}${iv.toString('base64url')}:${authTag.toString('base64url')}:${encrypted.toString('base64url')}`;

if (!process.argv[3] && !process.env.API_KEY_ENCRYPTION_SECRET) {
  console.log(`API_KEY_ENCRYPTION_SECRET="${masterSecret}"`);
}
console.log(payload);
