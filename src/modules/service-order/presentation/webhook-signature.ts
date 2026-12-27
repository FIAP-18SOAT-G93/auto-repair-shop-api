import { createHmac, timingSafeEqual } from 'node:crypto';

const TOLERANCE_SECONDS = 5 * 60;
const TIMESTAMP = /^\d{1,12}$/;
const SIGNATURE = /^sha256=([0-9a-f]{64})$/;

export interface SignedWebhook {
  secret: string;
  now: Date;
  timestamp?: string;
  signature?: string;
  body?: Buffer;
}

export function isValidWebhookSignature({
  secret,
  now,
  timestamp,
  signature,
  body,
}: SignedWebhook): boolean {
  const received = SIGNATURE.exec(signature ?? '')?.[1];
  if (!body || !received || !timestamp || !TIMESTAMP.test(timestamp)) {
    return false;
  }

  const ageInSeconds = Math.abs(now.getTime() / 1000 - Number(timestamp));
  if (ageInSeconds > TOLERANCE_SECONDS) return false;

  const expected = createHmac('sha256', secret)
    .update(`${timestamp}.`)
    .update(body)
    .digest();
  return timingSafeEqual(expected, Buffer.from(received, 'hex'));
}
