/**
 * Shared helpers for the Cashfree Vercel API functions.
 * Prefixed with _ so Vercel does not treat this file as a route.
 */
import { Pool } from "pg";

const DATABASE_URL =
  process.env.SUPABASE_DB_URL?.trim() || process.env.DATABASE_URL?.trim() || "";

// ── Database pool ──────────────────────────────────────────────────────────

export const getSslConfig = (): { rejectUnauthorized: boolean; ca?: string } => {
  const ca = process.env.DB_CA_CERT || process.env.SUPABASE_SSL_CA;
  if (ca) {
    return { rejectUnauthorized: true, ca };
  }
  if (process.env.DB_SSL_REJECT_UNAUTHORIZED === "false") {
    return { rejectUnauthorized: false };
  }
  return process.env.NODE_ENV === "production"
    ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED === "true" }
    : { rejectUnauthorized: false };
};

export const getDatabasePool = (): Pool | null => {
  if (!DATABASE_URL) return null;
  return new Pool({
    connectionString: DATABASE_URL,
    ssl: getSslConfig(),
  });
};

export const ensureCashfreeOrderTable = async (pool: Pool): Promise<void> => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS cashfree_orders (
      order_id text PRIMARY KEY,
      order_status text,
      payment_status text,
      status text,
      raw_payload jsonb,
      source text,
      updated_at timestamptz default now(),
      last_updated_at timestamptz default now()
    );
  `);
};

// ── Status utilities ───────────────────────────────────────────────────────

export const normalize = (value: unknown): string =>
  typeof value === "string" ? value.trim().toUpperCase() : "";

export const isCashfreeOrderPaid = (status: unknown): boolean =>
  /PAID|CAPTURED|SUCCESS|AUTH_SUCCESS/.test(normalize(status));

export const isCashfreeOrderFinal = (status: unknown): boolean =>
  /PAID|CAPTURED|SUCCESS|AUTH_SUCCESS|FAILED|CANCELLED|EXPIRED/.test(normalize(status));

const rankStatus = (status: unknown): number => {
  const s = normalize(status);
  if (/PAID|CAPTURED|SUCCESS|AUTH_SUCCESS/.test(s)) return 4;
  if (/FAILED|CANCELLED|EXPIRED/.test(s)) return 3;
  if (s) return 2;
  return 1;
};

export const shouldOverrideStatus = (
  existingStatus: unknown,
  incomingStatus: unknown,
): boolean => {
  if (!existingStatus) return true;
  return rankStatus(incomingStatus) >= rankStatus(existingStatus);
};

// ── Order status extractor ────────────────────────────────────────────────

export const extractOrderStatus = (payload: any): string | null =>
  payload?.data?.order?.order_status
  ?? payload?.data?.payment?.payment_status
  ?? payload?.order_status
  ?? payload?.payment_status
  ?? payload?.status
  ?? null;

// ── Upsert ─────────────────────────────────────────────────────────────────

export const upsertCashfreeOrder = async (
  pool: Pool,
  orderId: string,
  payload: any,
  source: string,
): Promise<void> => {
  await ensureCashfreeOrderTable(pool);

  const incomingStatus = extractOrderStatus(payload);
  const incomingPaymentStatus: string | null = payload?.payment_status ?? null;
  const incomingStatusText = incomingStatus ?? incomingPaymentStatus ?? null;

  const { rows } = await pool.query(
    "SELECT order_status, payment_status FROM cashfree_orders WHERE order_id = $1",
    [orderId],
  );
  let existing = rows[0];

  if (!existing) {
    try {
      await pool.query(
        `INSERT INTO cashfree_orders (order_id, order_status, payment_status, status, raw_payload, source)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [orderId, incomingStatus, incomingPaymentStatus, incomingStatusText, payload, source],
      );
      return;
    } catch (error: any) {
      if (error.code === '23505') { // Postgres unique_violation
        // Race condition: another request inserted it just now. Fetch it and continue to UPDATE.
        const { rows: newRows } = await pool.query(
          "SELECT order_status, payment_status FROM cashfree_orders WHERE order_id = $1",
          [orderId],
        );
        existing = newRows[0];
      } else {
        throw error;
      }
    }
  }

  if (existing) {
    const override = shouldOverrideStatus(
      existing?.order_status ?? existing?.payment_status,
      incomingStatusText,
    );

    if (override) {
      await pool.query(
        `UPDATE cashfree_orders
         SET order_status = $2,
             payment_status = $3,
             status = $4,
             raw_payload = $5,
             source = $6,
             updated_at = now(),
             last_updated_at = now()
         WHERE order_id = $1`,
        [orderId, incomingStatus, incomingPaymentStatus, incomingStatusText, payload, source],
      );
    } else {
      await pool.query(
        `UPDATE cashfree_orders
         SET raw_payload = raw_payload || $2,
             source = $3,
             last_updated_at = now()
         WHERE order_id = $1`,
        [orderId, payload, source],
      );
    }
  }
};
