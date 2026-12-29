import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildCashfreeNotifyUrl,
  buildCashfreeReturnUrl,
  clearPendingCashfreePayment,
  isCashfreeReturnUrl,
  isPendingPaymentExpired,
  loadPendingCashfreePayment,
  removeCashfreeReturnParams,
  savePendingCashfreePayment,
} from '../utils/cashfreePaymentResume';
import {
  ConfirmedBooking,
  HaateKhoriOrder,
  confirmHaateKhoriOrder as confirmOrder,
  createHaateKhoriOrder as createOrder,
} from '../utils/haateKhori';
import { useCashfreeClient } from './useCashfreeClient';

const FLOW = 'haate_khori' as const;
const RETURN_MESSAGE = 'kbca_haate_khori_return';
const NOT_COMPLETED =
  'Payment was not completed, so you can try again. If money was deducted, wait a minute and refresh this page: your booking will appear by itself.';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Haat-e-Khori checkout: creates the order, hosts Cashfree checkout and confirms the result.
 * Parents don't need to log in. The Cashfree webhook confirms the same order, so a closed
 * browser loses nothing, and reopening the page picks up a payment left half-way.
 */
export function useHaateKhoriPayment(onConfirmed: (booking: ConfirmedBooking) => void) {
  const { client, error: clientError } = useCashfreeClient();
  const [checkout, setCheckout] = useState<{ orderId: string; sessionId: string } | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const mountRef = useRef<HTMLDivElement>(null);
  const settledRef = useRef(true); // true once the current order's outcome is being handled
  const resumedRef = useRef(false);
  const onConfirmedRef = useRef(onConfirmed);
  onConfirmedRef.current = onConfirmed;

  const succeed = useCallback((order: ConfirmedBooking) => {
    clearPendingCashfreePayment();
    removeCashfreeReturnParams();
    setError('');
    onConfirmedRef.current(order);
  }, []);

  /** Close checkout and ask the back end what happened. Runs once per order. */
  const settle = useCallback(async (orderId: string, tries: number, failure = NOT_COMPLETED) => {
    if (settledRef.current) return;
    settledRef.current = true;
    setCheckout(null);
    setIsBusy(true);
    setStatus("Checking your payment. Please don't close this window…");
    try {
      for (let attempt = 1; attempt <= tries; attempt += 1) {
        const order = await confirmOrder(orderId);
        if (order) {
          succeed(order);
          return;
        }
        if (attempt < tries) await wait(2500);
      }
      setError(failure);
    } catch (e) {
      setError(`We couldn't check your payment yet. ${(e as Error).message} If you have paid, refresh this page in a minute.`);
    } finally {
      setIsBusy(false);
      setStatus('');
    }
  }, [succeed]);

  const pay = async (order: HaateKhoriOrder) => {
    setError('');
    if (!client) {
      setError(clientError || 'The payment window is still loading. Please try again in a moment.');
      return;
    }
    setIsBusy(true);
    try {
      const created = await createOrder({
        ...order,
        return_url: buildCashfreeReturnUrl(`${window.location.origin}/haate-khori`, FLOW),
        notify_url: buildCashfreeNotifyUrl(),
      });
      savePendingCashfreePayment({
        flow: FLOW,
        cashfree_order_id: created.order_id,
        payment_session_id: created.payment_session_id,
        payload: {},
        created_at: Date.now(),
      });
      settledRef.current = false;
      setCheckout({ orderId: created.order_id, sessionId: created.payment_session_id });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setIsBusy(false);
    }
  };

  // Open Cashfree inside the overlay, and keep checking in case it never reports back.
  useEffect(() => {
    if (!checkout || !client || !mountRef.current) return;
    const { orderId, sessionId } = checkout;

    client
      .checkout({
        paymentSessionId: sessionId,
        redirectTarget: mountRef.current,
        appearance: { width: '100%', height: '100%' },
      })
      .then((result: any) =>
        result?.error ? settle(orderId, 1, result.error.message || NOT_COMPLETED) : settle(orderId, 5))
      .catch(() => settle(orderId, 1));

    const poll = window.setInterval(async () => {
      if (settledRef.current) return;
      const order = await confirmOrder(orderId).catch(() => null);
      if (!order || settledRef.current) return;
      settledRef.current = true;
      setCheckout(null);
      succeed(order);
    }, 5000);
    const onMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.data?.type === RETURN_MESSAGE) void settle(orderId, 5);
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.clearInterval(poll);
      window.removeEventListener('message', onMessage);
    };
  }, [checkout, client, settle, succeed]);

  // Coming back from Cashfree, or reopening the page after leaving in the middle of a payment.
  useEffect(() => {
    if (resumedRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const isReturn = isCashfreeReturnUrl() && params.get('cashfree_flow') === FLOW;

    if (isReturn && window.self !== window.top) {
      // Cashfree redirected inside its own frame: let the real page take over.
      resumedRef.current = true;
      window.top?.postMessage({ type: RETURN_MESSAGE }, window.location.origin);
      return;
    }
    resumedRef.current = true;
    const pending = loadPendingCashfreePayment();
    const pendingId = pending?.flow === FLOW && !isPendingPaymentExpired(pending) ? pending.cashfree_order_id : '';
    if (isReturn) {
      const orderId = params.get('order_id') || pendingId;
      if (!orderId) return;
      settledRef.current = false;
      void settle(orderId, 5).finally(removeCashfreeReturnParams);
    } else if (pendingId) {
      confirmOrder(pendingId).then((order) => order && succeed(order)).catch(() => undefined);
    }
  }, [settle, succeed]);

  return {
    pay,
    isBusy,
    status,
    error,
    clearError: useCallback(() => setError(''), []),
    checkoutOpen: checkout !== null,
    mountRef,
    closeCheckout: () => checkout && void settle(checkout.orderId, 1),
  };
}
