import { apiFetch } from '../api';

export interface HaateKhoriInfo {
  is_open: boolean;
  capacity: number;
  seats_left: number;
  fee_per_child: number;
  min_age: number;
  max_age: number;
  event: { date: string; time: string; venue: string };
}

export interface ChildInput {
  name: string;
  age: number;
}

export interface HaateKhoriOrder {
  parent_name: string;
  email: string;
  phone: string;
  children: ChildInput[];
}

export interface ConfirmedBooking {
  already_confirmed: boolean;
  parent_name: string;
  email: string;
  children: ChildInput[];
  amount_paid: number;
  order_id: string;
  code: string;
}

/** Shown when the back end can't be reached, so the page still explains Haat-e-Khori. */
export const FALLBACK_INFO: HaateKhoriInfo = {
  is_open: false,
  capacity: 10,
  seats_left: 10,
  fee_per_child: 351,
  min_age: 3,
  max_age: 5,
  event: {
    date: 'Thursday, 11 February 2027',
    time: 'Morning of Saraswati Puja (time to be announced)',
    venue: 'Rangbhoomi Hyderabad',
  },
};

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function request<T>(path: string, body?: unknown): Promise<T> {
  const response = await apiFetch(`/haate-khori${path}`, body === undefined ? { cache: 'no-store' } : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    const detail = typeof data?.detail === 'string' ? data.detail : '';
    const message = response.status === 429 ? 'Too many attempts. Please wait a minute and try again.'
      : detail || 'Something went wrong. Please check your details and try again.';
    throw new ApiError(message, response.ok ? 502 : response.status);
  }
  return data as T;
}

export const fetchHaateKhori = () => request<HaateKhoriInfo>('');

export const HAATE_KHORI_PATHS = ['/haate-khori', '/haate-khori/', '/haate_khori', '/haate_khori/'];

let early: Promise<HaateKhoriInfo> | null = null;

/** Ask for the seats as soon as the site starts, before the page's own code has downloaded. */
export const prefetchHaateKhori = () => {
  if (!early) {
    early = fetchHaateKhori();
    early.catch(() => {}); // handled when the page takes it
  }
};

/** The early answer once, then fresh requests (after a booking, for example). */
export const loadHaateKhori = () => {
  const answer = early ?? fetchHaateKhori();
  early = null;
  return answer;
};

export const createHaateKhoriOrder = (order: HaateKhoriOrder & { return_url: string; notify_url: string }) =>
  request<{ order_id: string; payment_session_id: string; amount: number }>('/orders', order);

/** Returns null while the payment hasn't gone through. Safe to call again and again. */
export const confirmHaateKhoriOrder = async (orderId: string): Promise<ConfirmedBooking | null> => {
  try {
    return await request<ConfirmedBooking>('/orders/confirm', { cashfree_order_id: orderId });
  } catch (error) {
    if (error instanceof ApiError && error.status === 400 && /not complete/i.test(error.message)) return null;
    throw error;
  }
};

export const inr = (n: number): string => `₹${n.toLocaleString('en-IN')}`;
