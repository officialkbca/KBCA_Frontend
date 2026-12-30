import { Pool } from 'pg';
import * as crypto from 'crypto';
import { getSslConfig } from './_cashfreeDb.js';

export const config = {
  runtime: 'nodejs',
};

const getDatabaseUrl = () => {
  const value = process.env.SUPABASE_DB_URL?.trim() || process.env.DATABASE_URL?.trim();
  return value || '';
};

/**
 * Verify HS256 JWT using Node's built-in crypto module.
 */
function verifyJwtHs256(token: string, secret: string): { sub?: string; exp?: number } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;

    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(`${headerB64}.${payloadB64}`)
      .digest('base64url');

    if (sigB64 !== expectedSig) return null;

    const payloadJson = Buffer.from(payloadB64, 'base64url').toString('utf8');
    const payload = JSON.parse(payloadJson);

    if (payload.exp && Date.now() >= payload.exp * 1000) {
      return null;
    }

    if (payload.type === 'refresh') {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

/**
 * Verify that the incoming request is from an authenticated founding member.
 */
async function verifyFoundingMember(
  req: any,
  pool: Pool,
): Promise<{ ok: boolean; status: number; message: string }> {
  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  if (!authHeader || typeof authHeader !== 'string') {
    return { ok: false, status: 401, message: 'Authentication required: Missing Authorization header.' };
  }

  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
  if (!token) {
    return { ok: false, status: 401, message: 'Authentication required: Missing Bearer token.' };
  }

  // 1. Verify locally with SECRET_KEY if configured in environment
  const secret = process.env.SECRET_KEY?.trim();
  if (secret) {
    const payload = verifyJwtHs256(token, secret);
    if (payload?.sub) {
      const email = String(payload.sub).toLowerCase();
      const checkRes = await pool.query(
        `SELECT fm.id 
         FROM users u 
         JOIN founding_members fm ON u.id = fm.user_id 
         WHERE LOWER(u.email) = $1 
         LIMIT 1`,
        [email],
      );
      if (checkRes.rows.length > 0) {
        return { ok: true, status: 200, message: 'Authorized' };
      }
      return { ok: false, status: 403, message: 'Forbidden: Access restricted to founding members.' };
    }
  }

  // 2. Validate token against FastAPI backend /me endpoint
  const backendUrl = (process.env.VITE_API_URL || process.env.API_URL || process.env.BACKEND_URL || '').trim().replace(/\/$/, '');
  if (backendUrl) {
    try {
      const meRes = await fetch(`${backendUrl}/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (meRes.status === 401) {
        return { ok: false, status: 401, message: 'Unauthorized: Invalid or expired session.' };
      }
      if (meRes.ok) {
        const userData: any = await meRes.json().catch(() => null);
        if (userData?.founding_member) {
          return { ok: true, status: 200, message: 'Authorized' };
        }
        return { ok: false, status: 403, message: 'Forbidden: Access restricted to founding members.' };
      }
    } catch {
      // Backend fetch failed or unreachable
    }
  }

  return { ok: false, status: 401, message: 'Unauthorized: Invalid or unverified token.' };
}

const ALLOWED_TABLES: Record<string, string> = {
  profiles: 'profiles',
  users: 'profiles',
  adhibas: 'adhibas',
  adhibas_registrations: 'adhibas',
  robibaar: 'robibaar',
  robibaar_registrations: 'robibaar',
  donate: 'donate',
  donations: 'donate',
  saraswati_donate: 'saraswati_donate',
  'saraswati donate': 'saraswati_donate',
  saraswati_donations: 'saraswati_donate',
  bijoya: 'bijoya',
  'bijoya registration': 'bijoya',
  bijoya_registrations: 'bijoya',
  chaduibhati: 'chaduibhati',
  'chaduibhati registration': 'chaduibhati',
  chaduibhati_registrations: 'chaduibhati',
  'haat-e-khori': 'haate_khori',
  haate_khori: 'haate_khori',
  haate_khori_bookings: 'haate_khori',
  cashfree_orders: 'cashfree_orders',
  members: 'members',
  'member directory': 'members',
};

// One pool per warm function instance, reused across requests. Opening a new database
// connection (TCP and TLS) for every request added several round trips to each load.
let sharedPool: Pool | null = null;
const getPool = (dbUrl: string): Pool => {
  if (!sharedPool) {
    sharedPool = new Pool({
      connectionString: dbUrl,
      ssl: getSslConfig(),
      max: 3,
      idleTimeoutMillis: 60_000,
    });
    // A dropped idle connection must not crash the function; the pool replaces it.
    sharedPool.on('error', () => {});
  }
  return sharedPool;
};

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) {
    return res.status(500).json({ error: 'Missing database configuration.' });
  }

  const pool = getPool(dbUrl);

  try {
    // ── Enforce Authentication & Founding Member Authorization ──
    const authCheck = await verifyFoundingMember(req, pool);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.message });
    }

    const requestedTable = (req.query?.table as string | undefined)?.trim() || 'profiles';
    const normalizedKey = requestedTable.toLowerCase();
    const mappedTable = ALLOWED_TABLES[normalizedKey];

    if (!mappedTable) {
      return res.status(400).json({ error: 'Invalid or unauthorized table request.' });
    }

    // ── Query cashfree_orders by order_id ──
    if (mappedTable === 'cashfree_orders') {
      const orderIdParam = (req.query?.order_id as string | undefined)?.trim();
      if (!orderIdParam) {
        return res.status(400).json({ error: 'order_id query parameter is required.' });
      }
      const result = await pool.query(
        `SELECT order_id, order_status, payment_status, status, raw_payload, source, updated_at 
         FROM cashfree_orders 
         WHERE order_id = $1 
         LIMIT 1`,
        [orderIdParam],
      );
      return res.status(200).json(result.rows[0] || null);
    }

    // ── Specific, sanitized queries for authorized tables ──
    let query = '';

    if (mappedTable === 'members') {
      // Members directory: one row per membership held, every type, member-facing fields only.
      // The column order here is the order the dashboard shows.
      query = `
        WITH held AS (
          SELECT 1 AS rank, 'Founding' AS kind, user_id, NULL::date AS starts_on, 'Lifetime' AS ends_on
            FROM founding_members
          UNION ALL
          SELECT 2, 'Lifetime', user_id, membership_start_date::date, 'Lifetime'
            FROM lifetime_members
          UNION ALL
          SELECT
            CASE p.tier WHEN 'gold' THEN 3 WHEN 'silver' THEN 4 ELSE 5 END,
            CASE p.tier WHEN 'gold' THEN 'Gold Celebrate' WHEN 'silver' THEN 'Silver Participate' ELSE 'Bronze Belong' END,
            ms.user_id, ms.starts_on, to_char(ms.ends_on, 'DD Mon YYYY')
            FROM memberships ms
            JOIN membership_plans p ON p.id = ms.plan_id
           WHERE ms.status = 'active'
          UNION ALL
          SELECT 6, 'Yearly', user_id, membership_start_date::date, '31 Aug 2027'
            FROM yearly_members
          UNION ALL
          SELECT 7, 'Yearly Individual', user_id, membership_start_date::date, '31 Aug 2027'
            FROM yearly_individual_members
        )
        SELECT
          h.kind AS "Membership Type",
          CASE
            WHEN h.kind IN ('Founding', 'Lifetime', 'Gold Celebrate') THEN 'Gold'
            WHEN h.kind IN ('Yearly', 'Yearly Individual', 'Silver Participate') THEN 'Silver'
            ELSE 'Bronze'
          END AS "Benefit Category",
          u.full_name AS "Member Name",
          u.phone AS "Phone Number",
          u.email AS "Email Id",
          COALESCE(to_char(h.starts_on, 'DD Mon YYYY'), '—') AS "Membership Start Date",
          h.ends_on AS "Membership End Date",
          u.address AS "Address",
          COALESCE(to_char(ma.accepted_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY, HH24:MI'), 'Pending') AS "Agreement Accepted"
        FROM held h
        JOIN users u ON u.id = h.user_id
        -- Keep the version in step with src/content/memberAgreement.ts
        LEFT JOIN member_agreements ma ON ma.user_id = u.id AND ma.version = '2027-1'
        ORDER BY h.rank, u.full_name ASC
        LIMIT 1000
      `;
    } else if (mappedTable === 'profiles') {
      // Exclude sensitive columns (hashed_password, otp_code, otp_expires_at, reset_token, reset_token_expires_at)
      query = `
        SELECT 
          u.id,
          u.email,
          u.full_name,
          u.phone,
          u.address,
          u.birthday,
          u.picture_url,
          u.is_verified,
          CASE WHEN fm.id IS NOT NULL THEN true ELSE false END as founding_member,
          CASE WHEN ym.id IS NOT NULL THEN true ELSE false END as yearly_membership,
          CASE WHEN yim.id IS NOT NULL THEN true ELSE false END as yearly_individual_membership,
          CASE WHEN lm.id IS NOT NULL THEN true ELSE false END as lifetime_membership,
          COALESCE(ym.membership_start_date, yim.membership_start_date, lm.membership_start_date) as membership_start_date,
          mr.muhurat_code,
          mr.muhurat_entry,
          mr.registration_status,
          mr.registered_adults,
          mr.registered_children_6_12,
          mr.registered_children_under_6,
          mr.amount_paid,
          mr.cashfree_transaction_id
        FROM users u
        LEFT JOIN founding_members fm ON u.id = fm.user_id
        LEFT JOIN yearly_members ym ON u.id = ym.user_id
        LEFT JOIN yearly_individual_members yim ON u.id = yim.user_id
        LEFT JOIN lifetime_members lm ON u.id = lm.user_id
        LEFT JOIN mahurat_registrations mr ON u.id = mr.user_id
        ORDER BY u.id DESC
        LIMIT 1000
      `;
    } else if (mappedTable === 'adhibas') {
      query = `
        SELECT 
          ar.user_id as "user id",
          u.full_name as name,
          u.email,
          u.phone,
          ar.registered_adults as "reg adult",
          ar.registered_children_under_6 as "reg children",
          ar.amount_paid as amount,
          ar.registration_status,
          ar.adhibas_entry as attendance,
          ar.adhibas_code as code,
          ar.cashfree_transaction_id
        FROM adhibas_registrations ar
        LEFT JOIN users u ON ar.user_id = u.id
        ORDER BY ar.id DESC
        LIMIT 1000
      `;
    } else if (mappedTable === 'robibaar') {
      query = `
        SELECT 
          rr.user_id as "user id",
          u.full_name as name,
          rr.registered_adults as "reg adult",
          rr.registered_children_under_6 as "reg children",
          rr.amount_paid as amount,
          rr.registration_status,
          rr.number_of_veg,
          rr.robibaar_entry as attendance,
          rr.cashfree_transaction_id
        FROM robibaar_registrations rr
        LEFT JOIN users u ON rr.user_id = u.id
        ORDER BY rr.id DESC
        LIMIT 1000
      `;
    } else if (mappedTable === 'bijoya') {
      query = `
        SELECT
          br.user_id as "user id",
          u.full_name as name,
          u.email,
          u.phone,
          br.registered_persons as "persons (>6)",
          br.registered_children_under_6 as "children (<6)",
          br.discounted_persons as "member rate persons",
          br.mutton_curry as "mutton curry",
          br.chicken_kosha as "chicken kosha",
          br.chhanar_dalna as "chhanar dalna",
          br.amount_paid as amount,
          br.registration_status,
          br.bijoya_entry as attendance,
          br.bijoya_code as code,
          br.cashfree_transaction_id
        FROM bijoya_registrations br
        LEFT JOIN users u ON br.user_id = u.id
        ORDER BY br.id DESC
        LIMIT 1000
      `;
    } else if (mappedTable === 'chaduibhati') {
      query = `
        SELECT
          cr.user_id as "user id",
          u.full_name as name,
          u.email,
          u.phone,
          cr.registered_persons as "persons (>6)",
          cr.registered_children_under_6 as "children (<6)",
          cr.discounted_persons as "member rate persons",
          cr.mutton_curry as "mutton curry",
          cr.chicken_curry as "chicken curry",
          cr.chanar_dalna as "chanar dalna",
          CASE WHEN cr.needs_transport IS TRUE THEN 'Yes' WHEN cr.needs_transport IS FALSE THEN 'No' ELSE '' END as transport,
          cr.amount_paid as amount,
          cr.registration_status,
          cr.chaduibhati_entry as attendance,
          cr.chaduibhati_code as code,
          cr.cashfree_transaction_id
        FROM chaduibhati_registrations cr
        LEFT JOIN users u ON cr.user_id = u.id
        ORDER BY cr.id DESC
        LIMIT 1000
      `;
    } else if (mappedTable === 'haate_khori') {
      // Paid bookings only, one row per family, so the collection adds up correctly.
      query = `
        SELECT
          b.parent_name AS parent,
          b.email,
          b.phone,
          b.children_count AS children,
          (
            SELECT string_agg(c.name || ' (' || c.age || ' yrs)', ', ' ORDER BY c.position)
            FROM haate_khori_children c
            WHERE c.booking_id = b.id
          ) AS "children names",
          b.amount,
          b.attended AS attendance,
          b.cashfree_order_id,
          b.created_at
        FROM haate_khori_bookings b
        WHERE b.status = 'Success'
        ORDER BY b.id DESC
        LIMIT 1000
      `;
    } else if (mappedTable === 'donate') {
      query = `
        SELECT 
          d.name,
          d.email,
          d.phone,
          dc.name as category,
          d.units,
          d.amount,
          d.status,
          d.cashfree_order_id,
          d.cashfree_transaction_id,
          d.created_at
        FROM donations d
        LEFT JOIN donation_categories dc ON d.category_id = dc.id
        ORDER BY d.id DESC
        LIMIT 1000
      `;
    } else if (mappedTable === 'saraswati_donate') {
      query = `
        SELECT
          d.name,
          d.email,
          d.phone,
          CASE
            WHEN dc."group" = 'bulk' THEN dc.name || ' (₹' || CAST(ROUND(dc.amount) AS TEXT) || ')'
            ELSE dc.name
          END as category,
          d.units,
          d.amount,
          d.status,
          d.cashfree_order_id,
          d.cashfree_transaction_id,
          d.created_at
        FROM saraswati_donations d
        LEFT JOIN saraswati_donation_categories dc ON d.category_id = dc.id
        ORDER BY d.id DESC
        LIMIT 1000
      `;
    }

    const result = await pool.query(query);
    return res.status(200).json(result.rows);
  } catch (error: any) {
    return res.status(500).json({
      error: 'Unable to query the dashboard table.',
      details: error?.message || 'Database error',
    });
  }
}
