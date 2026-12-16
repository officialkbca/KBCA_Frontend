import crypto from 'crypto';
import {
  getDatabasePool,
  isCashfreeOrderPaid,
  extractOrderStatus,
  upsertCashfreeOrder,
} from './_cashfreeDb.js';

const CASHFREE_SECRET = process.env.CASHFREE_SECRET;

export const config = {
  runtime: 'nodejs',
  maxDuration: 30, // allow time for a cold-starting backend
  api: {
    bodyParser: false,
  },
};

const getRawBody = async (req: any): Promise<string> =>
  new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    req.on('data', (chunk: Uint8Array) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });

const normalizeHeaderValue = (value: unknown) =>
  typeof value === 'string' ? value.trim() : '';

const normalizeSignature = (sig: string) => sig.replace(/^sha256=/i, '').trim();

const computeSignature = (secret: string, payload: string) =>
  crypto.createHmac('sha256', secret).update(payload, 'utf8').digest();

// Only the documented Cashfree v3 format: timestamp + body
const signatureMatches = (
  signatureHeader: string,
  timestamp: string,
  body: string,
  secret: string,
): boolean => {
  const signature = normalizeSignature(signatureHeader);
  if (!signature || !timestamp) return false;

  const digest = computeSignature(secret, `${timestamp}${body}`);
  const hex = digest.toString('hex');
  const base64 = digest.toString('base64');
  const safeEqual = (a: string, b: string) => {
    const ab = Buffer.from(a);
    const bb = Buffer.from(b);
    return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
  };
  return (
    safeEqual(signature, hex) ||
    safeEqual(signature, base64) ||
    safeEqual(signature, base64.replace(/=+$/, ''))
  );
};

const extractOrderId = (payload: any): string | null =>
  payload?.data?.order?.order_id
  || payload?.order_id
  || payload?.data?.order_id
  || payload?.payload?.order_id
  || payload?.order?.order_id
  || null;

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const signatureHeader = normalizeHeaderValue(req.headers['x-webhook-signature']);
  const timestampHeader = normalizeHeaderValue(req.headers['x-webhook-timestamp']);
  const secret = CASHFREE_SECRET;

  if (!secret) {
    return res.status(500).json({ error: 'Cashfree secret is not configured.' });
  }

  // Require a numeric timestamp (used for signature verification).
  // NOTE: No staleness window — Cashfree retries webhooks for up to 24 hours
  // using the original timestamp. Security is maintained by HMAC-SHA256
  // signature verification + backend idempotency guards.
  if (!timestampHeader || isNaN(parseInt(timestampHeader, 10))) {
    return res.status(400).json({ error: 'Missing webhook timestamp.' });
  }

  let rawBody: string;
  try {
    rawBody = await getRawBody(req);
  } catch {
    return res.status(500).json({ error: 'Unable to read webhook body.' });
  }

  // Reject oversized payloads before parsing (64 KB limit)
  if (rawBody.length > 65536) {
    return res.status(413).json({ error: 'Payload too large.' });
  }

  if (!signatureMatches(signatureHeader, timestampHeader, rawBody, secret)) {
    return res.status(401).json({ error: 'Webhook signature verification failed.' });
  }

  let payload: any;
  try {
    payload = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    return res.status(400).json({ error: 'Invalid JSON payload.' });
  }

  const orderId = extractOrderId(payload);
  if (!orderId) {
    // Cashfree "Test" button sends a payload without a real order_id — return 200 so it turns green
    return res.status(200).json({ success: true, message: 'Test payload received successfully' });
  }

  const pool = getDatabasePool();
  if (pool) {
    try {
      await upsertCashfreeOrder(pool, orderId, payload, 'webhook');
    } catch {
      // non-fatal — the backend verifies the order directly with Cashfree below
    } finally {
      await pool.end();
    }
  }

  // If payment is confirmed PAID, notify the backend so it can finalise the registration
  // (and send the confirmation email) even if the user never returns to the site.
  if (isCashfreeOrderPaid(extractOrderStatus(payload))) {
    const backendUrl = process.env.BACKEND_URL || process.env.VITE_API_URL || process.env.API_URL;
    const internalSecret = process.env.INTERNAL_WEBHOOK_SECRET;
    if (!backendUrl || !internalSecret) {
      // Misconfiguration: ask Cashfree to retry rather than silently dropping a paid order.
      return res.status(500).json({ error: 'Backend forwarding is not configured.' });
    }

    let forwardStatus = 0;
    try {
      const forwardRes = await fetch(`${backendUrl.trim().replace(/\/$/, '')}/internal/payment-webhook`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-webhook-secret': internalSecret,
        },
        body: JSON.stringify({ order_id: orderId }),
        signal: AbortSignal.timeout(25000),
      });
      forwardStatus = forwardRes.status;
    } catch {
      forwardStatus = 0; // network error / timeout (e.g. backend cold start)
    }

    // Retryable: network failure, backend 5xx, or rate-limited. Cashfree re-delivers the
    // webhook on non-2xx, and the backend is idempotent, so retrying is safe.
    if (forwardStatus === 0 || forwardStatus >= 500 || forwardStatus === 429) {
      return res.status(502).json({ error: 'Backend unavailable, please retry.' });
    }
  }

  return res.status(200).json({ success: true, order_id: orderId });
}
