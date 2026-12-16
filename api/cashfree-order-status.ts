import * as crypto from 'crypto';
import {
  getDatabasePool,
  ensureCashfreeOrderTable,
  isCashfreeOrderFinal,
  upsertCashfreeOrder,
} from './_cashfreeDb.js';

const CASHFREE_ENV = process.env.CASHFREE_ENV || 'sandbox';
const CASHFREE_API_URL =
  CASHFREE_ENV.toLowerCase() === 'production'
    ? 'https://api.cashfree.com/pg/orders'
    : 'https://sandbox.cashfree.com/pg/orders';
const CASHFREE_APP_ID = process.env.CASHFREE_APP_ID;
const CASHFREE_SECRET = process.env.CASHFREE_SECRET;

async function isCallerCommitteeMember(req: any, pool: any): Promise<boolean> {
  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  if (!authHeader || typeof authHeader !== 'string') return false;
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
  if (!token) return false;

  const secret = process.env.SECRET_KEY?.trim();
  if (secret) {
    try {
      const parts = token.split('.');
      if (parts.length === 3) {
        const [headerB64, payloadB64, sigB64] = parts;
        const expectedSig = crypto
          .createHmac('sha256', secret)
          .update(`${headerB64}.${payloadB64}`)
          .digest('base64url');
        if (sigB64 === expectedSig) {
          const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
          if (payload.exp && Date.now() >= payload.exp * 1000) return false;
          if (payload.type === 'refresh') return false;
          if (payload.sub && pool) {
            const email = String(payload.sub).toLowerCase();
            const checkRes = await pool.query(
              `SELECT u.id 
               FROM users u 
               LEFT JOIN founding_members fm ON u.id = fm.user_id 
               LEFT JOIN executive_committee ec ON u.id = ec.user_id 
               WHERE LOWER(u.email) = $1 AND (fm.id IS NOT NULL OR ec.id IS NOT NULL)
               LIMIT 1`,
              [email],
            );
            return checkRes.rows.length > 0;
          }
        }
      }
    } catch {
      return false;
    }
  }
  return false;
}

const getOrderId = (query: any): string | null =>
  typeof query?.order_id === 'string' ? query.order_id.trim() : null;

const fetchCashfreeOrder = async (orderId: string): Promise<any> => {
  if (!CASHFREE_APP_ID || !CASHFREE_SECRET) {
    throw new Error('Cashfree credentials are not configured.');
  }

  const response = await fetch(`${CASHFREE_API_URL}/${encodeURIComponent(orderId)}`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'x-client-id': CASHFREE_APP_ID,
      'x-client-secret': CASHFREE_SECRET,
      'x-api-version': process.env.CASHFREE_API_VERSION ?? '2025-01-01',
    },
  });

  const text = await response.text();
  if (!text) throw new Error(`Unexpected empty response from Cashfree (${response.status})`);

  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Unable to parse Cashfree response.');
  }

  if (!response.ok) {
    throw new Error(`Cashfree fetch failed: ${data?.message ?? data?.error ?? response.statusText}`);
  }

  return data;
};

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const orderId = getOrderId(req.query);
  if (!orderId) {
    return res.status(400).json({ error: 'order_id query parameter is required' });
  }

  const allowFallback =
    String(req.query?.fallback || '').toLowerCase() === '1' ||
    String(req.query?.fallback || '').toLowerCase() === 'true';

  const pool = getDatabasePool();
  let isCommittee = false;

  if (pool) {
    try {
      isCommittee = await isCallerCommitteeMember(req, pool);
      await ensureCashfreeOrderTable(pool);
      const result = await pool.query(
        'SELECT * FROM cashfree_orders WHERE order_id = $1',
        [orderId],
      );
      if (result.rows.length > 0) {
        const record = result.rows[0];
        const dbStatus = record.order_status ?? record.payment_status ?? record.status ?? '';

        // If DB has a terminal status, return it immediately — no need to hit Cashfree
        // If DB status is non-terminal but fallback is allowed, fall through to direct lookup
        if (isCashfreeOrderFinal(dbStatus) || !allowFallback) {
          const responsePayload: any = {
            order_id: record.order_id,
            order_status: record.order_status,
            payment_status: record.payment_status,
            status: record.status,
            found: true,
            source: 'database',
            updated_at: record.updated_at,
            last_updated_at: record.last_updated_at,
          };

          // SEC-05: Only committee members can access raw payload and customer PII
          if (isCommittee) {
            responsePayload.raw_payload = record.raw_payload;
          }

          return res.status(200).json(responsePayload);
        }
        // Non-terminal + fallback allowed: fall through to Cashfree direct lookup below
      }
    } catch {
      // fall through to fallback if possible
    }
  }

  if (!allowFallback) {
    return res.status(200).json({
      order_id: orderId,
      order_status: 'PENDING',
      found: false,
      source: pool ? 'database' : 'backend',
    });
  }

  try {
    const orderData = await fetchCashfreeOrder(orderId);
    if (pool) {
      try {
        await upsertCashfreeOrder(pool, orderId, orderData, 'cashfree');
      } catch {
        // non-fatal — status was already retrieved from Cashfree
      }
    }

    // SEC-05: If committee member, return full Cashfree details.
    // If non-committee caller, return strictly sanitized status with zero customer PII.
    if (isCommittee) {
      return res.status(200).json({ ...orderData, found: true, source: 'cashfree' });
    }

    return res.status(200).json({
      order_id: orderData?.order_id || orderId,
      order_status: orderData?.order_status,
      payment_status: orderData?.payment_status || orderData?.order_status,
      status: orderData?.order_status,
      found: true,
      source: 'cashfree',
    });
  } catch (error: any) {
    return res.status(500).json({
      error: error?.message || 'Unable to fetch Cashfree order status',
    });
  } finally {
    if (pool) await pool.end();
  }
}
