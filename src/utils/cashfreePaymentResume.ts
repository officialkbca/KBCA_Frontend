export type CashfreePaymentFlow = 'membership' | 'membership_2027' | 'donate' | 'donate_modal' | 'bijoya' | 'chaduibhati' | 'haate_khori';

export interface PendingCashfreePayment {
  flow: CashfreePaymentFlow;
  cashfree_order_id: string;
  payment_session_id?: string;
  payload: Record<string, any>;
  created_at: number;
}

const STORAGE_KEY = 'kbca_cashfree_pending_cashfree_payment';

// Cashfree orders expire after ~2 hours; we use the same TTL to auto-clear stale pending payments
export const PENDING_PAYMENT_TTL_MS = 2 * 60 * 60 * 1000;

export const isPendingPaymentExpired = (pending: PendingCashfreePayment): boolean =>
  Date.now() - pending.created_at > PENDING_PAYMENT_TTL_MS;

const getStorage = (): Storage | null => {
  if (typeof window === 'undefined') {
    return null;
  }
  return window.localStorage;
};

export const savePendingCashfreePayment = (pending: PendingCashfreePayment) => {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(pending));
  } catch {
    // non-fatal — the payment flow will still work via Cashfree's return URL
  }
};

export const loadPendingCashfreePayment = (): PendingCashfreePayment | null => {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PendingCashfreePayment) : null;
  } catch {
    return null;
  }
};

export const clearPendingCashfreePayment = () => {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
};

export const buildCashfreeReturnUrl = (baseHref: string, flow: CashfreePaymentFlow) => {
  try {
    const url = new URL(baseHref);
    url.searchParams.set('cashfree_return', '1');
    url.searchParams.set('cashfree_flow', flow);
    return url.toString();
  } catch {
    return baseHref;
  }
};

export const buildCashfreeNotifyUrl = () => {
  if (typeof window === 'undefined') {
    return '';
  }

  try {
    return `${window.location.origin}/api/cashfree-webhook`;
  } catch {
    return '/api/cashfree-webhook';
  }
};

export const isCashfreeReturnUrl = () => {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('cashfree_return') === '1';
};

export const removeCashfreeReturnParams = () => {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  url.searchParams.delete('cashfree_return');
  url.searchParams.delete('cashfree_flow');
  url.searchParams.delete('order_id');
  window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
};
