/**
 * DISABLED & DEPRECATED FOR SECURITY (SEC-01)
 *
 * Direct unauthenticated proxying of the Cashfree orders API from the frontend
 * serverless function has been permanently disabled to prevent unauthorized order
 * creation, financial API quota exhaustion, and merchant credential misuse.
 *
 * All payment orders must be initialized through the authenticated FastAPI backend
 * routes (e.g., /membership-cashfree-orders, /cashfree-orders, /adhibas-cashfree-orders,
 * /donate-cashfree-order), where pricing, attendee counts, and business rules are
 * strictly enforced server-side.
 */

export default async function handler(req: any, res: any) {
  res.setHeader('Allow', '');
  return res.status(403).json({
    error: 'Forbidden: Direct public proxy to Cashfree orders is permanently disabled. Orders must be created via backend API endpoints.',
    status: 403,
  });
}

