// Maxfiy sozlamalarni (parol, API kalit) bazada shifrlangan saqlash: AES-256-GCM.
// Kalit: HISOBON_SECRET muhit o'zgaruvchisi yoki server/data/secret.key (bir marta avtomatik yaratiladi).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function makeCipher(dataDir) {
  const keyFile = path.join(dataDir, 'secret.key');
  let secret = process.env.HISOBON_SECRET ? crypto.createHash('sha256').update(process.env.HISOBON_SECRET).digest() : null;
  if (!secret) {
    if (!fs.existsSync(keyFile)) fs.writeFileSync(keyFile, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
    secret = Buffer.from(fs.readFileSync(keyFile, 'utf8').trim(), 'hex');
  }
  const enc = (obj) => {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', secret, iv);
    const data = Buffer.concat([c.update(JSON.stringify(obj ?? {}), 'utf8'), c.final()]);
    return [iv, c.getAuthTag(), data].map((b) => b.toString('base64')).join('.');
  };
  const dec = (s) => {
    if (!s) return {};
    const [iv, tag, data] = s.split('.').map((x) => Buffer.from(x, 'base64'));
    const d = crypto.createDecipheriv('aes-256-gcm', secret, iv);
    d.setAuthTag(tag);
    return JSON.parse(Buffer.concat([d.update(data), d.final()]).toString('utf8'));
  };
  return { enc, dec };
}

/** Webhook imzosi: HMAC-SHA256(body, secret), hex */
export const sign = (body, secret) => crypto.createHmac('sha256', String(secret)).update(body).digest('hex');
