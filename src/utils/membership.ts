import { apiFetch } from '../api';

export type TierId = 'bronze' | 'silver' | 'gold';

export interface Plan {
  tier: TierId;
  name: string;
  primary_fee: number;
  additional_fee: number | null;
  max_people: number;
}

export interface MembershipYear {
  year: string;
  starts_on: string;
  ends_on: string;
  is_open: boolean;
  plans: Plan[];
}

export interface RegisteredPerson {
  position: number;
  first_name: string;
  last_name: string;
  relation: string | null;
}

export interface Benefits {
  is_active: boolean;
  source: 'founding' | 'lifetime' | 'membership' | 'yearly' | 'yearly_individual' | null;
  tier: TierId | null;
  label: string | null;
  membership_no: string | null;
  people_covered: number;
  max_people: number;
  valid_until: string | null;
}

export interface HeldMembership {
  membership_no: string;
  tier: TierId;
  name: string;
  year: string;
  status: string;
  valid_from: string;
  valid_until: string;
  people: RegisteredPerson[];
}

/** One registered person's digital card. */
export interface MembershipCard {
  card_no: string;
  style: TierId | 'founding' | 'lifetime' | 'yearly' | 'yearly_individual';
  label: string;
  name: string;
  relation: string | null;
  valid_until: string | null;
}

export interface MyMemberships {
  benefits: Benefits;
  cards: MembershipCard[];
  memberships: HeldMembership[];
  permanent_member_people: RegisteredPerson[];
}

export interface Quote {
  kind: 'new' | 'renewal' | 'upgrade';
  year: string;
  tier: TierId;
  tier_name: string;
  people_count: number;
  full_year_price: number;
  months_charged: number;
  contribution: number;
  already_paid: number;
  amount: number;
  starts_on: string;
  ends_on: string;
}

export interface PersonInput {
  first_name: string;
  last_name: string;
  relation: string;
}

export interface OrderRequest {
  tier: TierId;
  year: string;
  primary?: { first_name: string; last_name: string };
  additional_people: PersonInput[];
  phone?: string;
  accept_policy: boolean;
}

export interface ConfirmedOrder {
  status: 'paid' | 'review';
  message: string;
  kind?: Quote['kind'];
  amount_paid?: number;
  membership_no?: string;
  tier_name?: string;
  people_count?: number;
  valid_from?: string;
  valid_until?: string;
}

export const TIER_RANK: Record<TierId, number> = { bronze: 1, silver: 2, gold: 3 };
export const UPGRADE_WINDOW_DAYS = 30;

/** Shown only when the back end can't be reached, so the page still explains the tiers. */
export const FALLBACK_YEAR: MembershipYear = {
  year: '2026-27',
  starts_on: '2026-09-01',
  ends_on: '2027-08-31',
  is_open: false,
  plans: [
    { tier: 'bronze', name: 'Bronze Belong', primary_fee: 750, additional_fee: null, max_people: 1 },
    { tier: 'silver', name: 'Silver Participate', primary_fee: 1500, additional_fee: 1400, max_people: 6 },
    { tier: 'gold', name: 'Gold Celebrate', primary_fee: 4500, additional_fee: 4000, max_people: 6 },
  ],
};

// Dates are plain "YYYY-MM-DD" strings in Indian time, so they also compare correctly as text.
export const todayIst = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

const toUtc = (iso: string) => new Date(`${iso}T00:00:00Z`);

export const formatDate = (iso: string): string =>
  toUtc(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export const monthName = (iso: string): string =>
  toUtc(iso).toLocaleDateString('en-IN', { month: 'long', timeZone: 'UTC' });

export const addDays = (iso: string, days: number): string =>
  new Date(toUtc(iso).getTime() + days * 864e5).toISOString().slice(0, 10);

export const inr = (n: number): string => `₹${n.toLocaleString('en-IN')}`;
export const membersLabel = (n: number): string => (n === 1 ? '1 member' : `${n} members`);

/** Months charged: the joining month counts in full. */
export const monthsLeft = (start: string, end: string): number => {
  const [sy, sm] = start.split('-').map(Number);
  const [ey, em] = end.split('-').map(Number);
  return (ey - sy) * 12 + em - sm + 1;
};

export const fullYearPrice = (plan: Plan, people: number): number =>
  plan.primary_fee + (plan.additional_fee ?? 0) * (people - 1);

/** Nearest ₹10, halves up. For display only: the server sets the amount that is charged. */
export const prorate = (price: number, months: number): number =>
  Math.floor((price * months * 2 + 120) / 240) * 10;

/** An error from the back end that is safe to show. */
export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function request<T>(path: string, body?: unknown, method = 'POST'): Promise<T> {
  const response = await apiFetch(`/memberships${path}`, body === undefined && method === 'POST' ? { cache: 'no-store' } : {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    const detail = typeof data?.detail === 'string' ? data.detail : '';
    const message = response.status === 401 ? 'Please log in again to continue.'
      : response.status === 429 ? 'Too many attempts. Please wait a minute and try again.'
      : detail || 'Something went wrong. Please check your details and try again.';
    throw new ApiError(message, response.ok ? 502 : response.status);
  }
  return data as T;
}

export const fetchPlans = () => request<MembershipYear[]>('/plans');
export const fetchMine = () => request<MyMemberships>('/mine');
export const fetchQuote = (tier: TierId, addedPeople: number, year: string) =>
  request<Quote>('/quote', { tier, added_people: addedPeople, year });
export const createOrder = (order: OrderRequest & { return_url: string; notify_url: string }) =>
  request<{ order_id: string; payment_session_id: string; quote: Quote }>('/orders', order);
export const addPermanentPeople = (people: PersonInput[]) => request('/permanent-people', { people });
export const updatePermanentPerson = (position: number, person: PersonInput) =>
  request(`/permanent-people/${position}`, person, 'PUT');
export const removePermanentPerson = (position: number) =>
  request(`/permanent-people/${position}`, undefined, 'DELETE');

/** Returns null while the payment hasn't gone through. Safe to call again and again. */
export const confirmOrder = async (orderId: string): Promise<ConfirmedOrder | null> => {
  try {
    return await request<ConfirmedOrder>('/orders/confirm', { cashfree_order_id: orderId });
  } catch (error) {
    if (error instanceof ApiError && error.status === 400 && /not complete/i.test(error.message)) return null;
    throw error;
  }
};
