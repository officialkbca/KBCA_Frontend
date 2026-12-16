import { useCallback, useEffect, useRef, useState } from 'react';
import {
  apiFetch,
  getCashfreeOrderStatus,
  isCashfreeOrderFailed,
  isCashfreeOrderPaid,
  pollCashfreeOrderStatus,
} from '../api';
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
  BIJOYA_MAIN_CURRIES,
  BijoyaCurryKey,
  BijoyaMainCurryCounts,
  EMPTY_BIJOYA_CURRIES,
  computeBijoyaAmount,
  sumBijoyaCurries,
} from '../utils/bijoya';
import { useCashfreeClient } from './useCashfreeClient';

export interface BijoyaPricing {
  tier: string;
  member_rate: number;
  non_member_rate: number;
  discount_slots_by_tier?: Record<string, number>;
  discount_slots_total: number;
  discount_slots_remaining: number;
  max_persons: number;
  already_registered_persons: number;
  already_registered_children_under_6?: number;
  already_paid: number;
  bijoya_code?: string | null;
  event: { date: string; time: string; venue: string };
}

export interface BijoyaSuccess {
  order_persons: number;
  order_children_under_6: number;
  order_amount: number;
  registered_persons: number;
  registered_children_under_6: number;
  amount_paid: number;
  mutton_curry?: number;
  chicken_kosha?: number;
  chhanar_dalna?: number;
}

interface UseBijoyaPaymentOptions {
  resumeOnMount?: boolean;
  isActive?: boolean;
}

type VerifyOutcome = 'confirmed' | 'failed' | 'pending' | 'error';

const isOrderPaid = (orderData: any): boolean =>
  isCashfreeOrderPaid(orderData?.order_status ?? orderData?.payment_status ?? orderData?.status ?? '');

const readJson = async (response: Response): Promise<any> => {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
};

export function useBijoyaPayment(
  isLoggedIn: boolean,
  { resumeOnMount = true, isActive = true }: UseBijoyaPaymentOptions = {},
) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [hasSavedPhone, setHasSavedPhone] = useState(false);

  const [pricing, setPricing] = useState<BijoyaPricing | null>(null);
  const [persons, setPersonsState] = useState(1);
  const [childrenUnder6, setChildrenUnder6State] = useState(0);
  const [mainCurries, setMainCurries] = useState<BijoyaMainCurryCounts>(EMPTY_BIJOYA_CURRIES);

  const personsRef = useRef(persons);
  personsRef.current = persons;
  const childrenUnder6Ref = useRef(childrenUnder6);
  childrenUnder6Ref.current = childrenUnder6;
  const totalAttendeesRef = useRef(persons + childrenUnder6);
  totalAttendeesRef.current = persons + childrenUnder6;

  const trimCurriesToTotal = useCallback((maxTotal: number) => {
    setMainCurries((prev) => {
      let excess = sumBijoyaCurries(prev) - maxTotal;
      if (excess <= 0) return prev;
      const updated = { ...prev };
      for (let i = BIJOYA_MAIN_CURRIES.length - 1; i >= 0 && excess > 0; i -= 1) {
        const key = BIJOYA_MAIN_CURRIES[i].key;
        const reduceBy = Math.min(updated[key], excess);
        updated[key] -= reduceBy;
        excess -= reduceBy;
      }
      return updated;
    });
  }, []);

  const setPersons = useCallback(
    (nextValue: number) => {
      setPersonsState(nextValue);
      trimCurriesToTotal(nextValue + childrenUnder6Ref.current);
    },
    [trimCurriesToTotal],
  );

  const setChildrenUnder6 = useCallback(
    (nextValue: number) => {
      setChildrenUnder6State(nextValue);
      trimCurriesToTotal(personsRef.current + nextValue);
    },
    [trimCurriesToTotal],
  );

  const selectSingleMainCurry = useCallback((key: BijoyaCurryKey) => {
    setMainCurries({
      ...EMPTY_BIJOYA_CURRIES,
      [key]: 1,
    });
    setError('');
  }, []);

  const adjustMainCurry = useCallback((key: BijoyaCurryKey, delta: number) => {
    setMainCurries((prev) => {
      const otherTotal = sumBijoyaCurries(prev) - prev[key];
      const maxForKey = Math.max(0, totalAttendeesRef.current - otherTotal);
      const next = Math.max(0, Math.min(maxForKey, prev[key] + delta));
      if (next === prev[key]) return prev;
      return { ...prev, [key]: next };
    });
    setError('');
  }, []);

  const [success, setSuccess] = useState<BijoyaSuccess | null>(null);
  const [bijoyaCode, setBijoyaCode] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const activeOrderIdRef = useRef<string | null>(null);
  const checkoutSettledRef = useRef(false);
  const checkoutMountRef = useRef<HTMLDivElement>(null);
  const hasAttemptedResume = useRef(false);

  const { client: cashfreeClient, error: cashfreeClientError } = useCashfreeClient();

  useEffect(() => {
    if (cashfreeClientError) setError(cashfreeClientError);
  }, [cashfreeClientError]);

  const loadPricing = useCallback(async () => {
    try {
      const response = await apiFetch('/bijoya-pricing', { cache: 'no-store' });
      if (!response.ok) return;
      const data: BijoyaPricing = await response.json();
      setPricing(data);
      if (data.bijoya_code) {
        setBijoyaCode((prev) => prev || data.bijoya_code || null);
      }
    } catch {
      // pricing display falls back to the non-member rate card
    }
  }, []);

  useEffect(() => {
    if (!isLoggedIn) {
      setFullName('');
      setEmail('');
      setPhone('');
      setHasSavedPhone(false);
      void loadPricing();
      return;
    }
    void loadPricing();
    let active = true;
    apiFetch('/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => {
        if (!active || !me) return;
        const derivedName =
          me.full_name ||
          [me.first_name, me.last_name].filter(Boolean).join(' ').trim() ||
          (me.email ? me.email.split('@')[0] : '');
        setFullName(derivedName);
        setEmail(me.email || '');
        if (me.phone) {
          setPhone(me.phone);
          setHasSavedPhone(true);
        }
        if (me.bijoya_code) {
          setBijoyaCode((prev) => prev || me.bijoya_code);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isLoggedIn, loadPricing]);

  // Keep fetching fresh pricing, slot counts, and event info from the DB whenever active/visible.
  useEffect(() => {
    if (!isActive) return;
    void loadPricing();

    const refreshIfVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void loadPricing();
    };

    window.addEventListener('focus', refreshIfVisible);
    document.addEventListener('visibilitychange', refreshIfVisible);
    const intervalId = window.setInterval(() => {
      if (success || checkoutOpen) return;
      refreshIfVisible();
    }, 15000);

    return () => {
      window.removeEventListener('focus', refreshIfVisible);
      document.removeEventListener('visibilitychange', refreshIfVisible);
      window.clearInterval(intervalId);
    };
  }, [isActive, isLoggedIn, success, checkoutOpen, loadPricing]);

  const slotsRemaining = isLoggedIn ? (pricing?.discount_slots_remaining ?? 0) : 0;
  const quote = computeBijoyaAmount(
    persons,
    slotsRemaining,
    pricing?.member_rate,
    pricing?.non_member_rate,
  );

  const applyConfirmedSuccess = useCallback(
    (data: any) => {
      setSuccess({
        order_persons: Number(data.order_persons ?? 0),
        order_children_under_6: Number(data.order_children_under_6 ?? 0),
        order_amount: Number(data.order_amount ?? 0),
        registered_persons: Number(data.registered_persons ?? 0),
        registered_children_under_6: Number(data.registered_children_under_6 ?? 0),
        amount_paid: Number(data.amount_paid ?? 0),
        mutton_curry: Number(data.mutton_curry || 0),
        chicken_kosha: Number(data.chicken_kosha || 0),
        chhanar_dalna: Number(data.chhanar_dalna || 0),
      });
      if (data.bijoya_code) {
        setBijoyaCode(data.bijoya_code);
      }
      void loadPricing();
    },
    [loadPricing],
  );

  /** Ask the backend to verify payment with Cashfree and record the registration (idempotent). */
  const confirmRegistration = async (orderId: string): Promise<void> => {
    const response = await apiFetch('/bijoya-registration', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cashfree_order_id: orderId }),
    });
    const data = await readJson(response);
    if (!response.ok) {
      throw new Error(data?.detail || data?.message || 'Failed to record registration after payment.');
    }
    clearPendingCashfreePayment();
    applyConfirmedSuccess(data);
  };

  /** Verify payment status and idempotently confirm registration on the backend. */
  const verifyAndConfirm = async (orderId: string, { poll }: { poll: boolean }): Promise<VerifyOutcome> => {
    let orderData: any = null;
    let statusLookupFailed = false;
    try {
      orderData = poll
        ? await pollCashfreeOrderStatus(orderId, { intervalMs: 2500, timeoutMs: 12000 })
        : await getCashfreeOrderStatus(orderId, { fallback: true });
    } catch {
      statusLookupFailed = true;
      orderData = null;
    }

    if (isOrderPaid(orderData)) {
      try {
        await confirmRegistration(orderId);
        return 'confirmed';
      } catch {
        return 'error';
      }
    }

    const status = orderData?.order_status ?? orderData?.payment_status ?? orderData?.status ?? '';
    if (isCashfreeOrderFailed(status)) {
      clearPendingCashfreePayment();
      return 'failed';
    }

    // Fallback: ask the backend confirmation endpoint directly, which verifies against Cashfree
    // even if /cashfree-order-status was unavailable or lagging behind the webhook.
    try {
      await confirmRegistration(orderId);
      return 'confirmed';
    } catch {
      return statusLookupFailed ? 'error' : 'pending';
    }
  };

  // Resume after the Cashfree redirect / page reload (works for both logged-in users and guests).
  useEffect(() => {
    if (!resumeOnMount || hasAttemptedResume.current) return;

    const isReturn = isCashfreeReturnUrl();
    const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const urlOrderId = searchParams?.get('order_id')?.trim() || '';
    const urlFlow = searchParams?.get('cashfree_flow')?.trim() || '';

    const pending = loadPendingCashfreePayment();
    const validPending = pending && pending.flow === 'bijoya' && pending.cashfree_order_id && !isPendingPaymentExpired(pending)
      ? pending
      : null;

    if (pending && pending.flow === 'bijoya' && isPendingPaymentExpired(pending)) {
      clearPendingCashfreePayment();
    }

    const resumeOrderId =
      validPending?.cashfree_order_id ||
      (isReturn && (urlFlow === 'bijoya' || urlOrderId.startsWith('bijoya_')) ? urlOrderId : '');

    if (!resumeOrderId) return;

    if (isReturn && typeof window !== 'undefined' && window.self !== window.top && window.top) {
      try {
        window.top.postMessage({ type: 'kbca_bijoya_return', orderId: resumeOrderId }, window.location.origin);
        hasAttemptedResume.current = true;
        return;
      } catch {
        // cross-origin top window — fall through to verify here
      }
    }

    hasAttemptedResume.current = true;
    if (validPending?.payload?.fullName) setFullName((prev) => prev || validPending.payload.fullName);
    if (validPending?.payload?.email) setEmail((prev) => prev || validPending.payload.email);

    (async () => {
      setIsProcessing(true);
      setError('');
      setStatusMessage(
        isReturn
          ? "Verifying your payment, please don't close this window..."
          : 'We found a pending payment. Checking its status…',
      );
      let outcome: VerifyOutcome = 'error';
      try {
        outcome = await verifyAndConfirm(resumeOrderId, { poll: isReturn });
        if (outcome !== 'confirmed' && isReturn) {
          setError(
            outcome === 'failed'
              ? 'Your previous payment was not completed. Please try again.'
              : 'Your payment has not been confirmed yet. If money was deducted, please refresh this page in a few seconds — your registration will be confirmed automatically and you will receive an email.',
          );
        }
      } catch (e) {
        if (isReturn) setError((e as Error)?.message || 'Unable to complete registration after payment.');
      } finally {
        setIsProcessing(false);
        setStatusMessage('');
        if (outcome === 'confirmed' || outcome === 'failed') {
          removeCashfreeReturnParams();
        }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeOnMount]);

  // Safety net: while the inline Cashfree overlay is open, watch order status (and return messages
  // if Cashfree redirected inside the checkout iframe) so we always confirm and show the success view.
  useEffect(() => {
    const orderId = activeOrderIdRef.current ?? activeOrderId;
    if (!checkoutOpen || !orderId) return;

    let cancelled = false;
    let pollTick = 0;

    const handleSettledOrder = async (targetOrderId: string) => {
      if (cancelled || checkoutSettledRef.current) return;
      checkoutSettledRef.current = true;
      setCheckoutOpen(false);
      setSessionId(null);
      setStatusMessage("Verifying your payment, please don't close this window...");
      try {
        const outcome = await verifyAndConfirm(targetOrderId, { poll: true });
        if (outcome === 'failed') {
          setError('Payment was not completed. You can try again.');
        } else if (outcome !== 'confirmed') {
          setError('Payment is still being verified. Please refresh this page in a few seconds to view your pass.');
        }
      } catch (e) {
        setError((e as Error)?.message || 'Payment succeeded, but confirmation failed.');
      } finally {
        setIsProcessing(false);
        setStatusMessage('');
      }
    };

    const pollWhileOpen = async () => {
      if (cancelled || checkoutSettledRef.current) return;
      const useFallback = pollTick >= 1;
      pollTick += 1;
      try {
        const orderData = await getCashfreeOrderStatus(orderId, { fallback: useFallback });
        if (cancelled || checkoutSettledRef.current) return;
        if (isOrderPaid(orderData)) {
          await handleSettledOrder(orderId);
        }
      } catch {
        // ignore transient errors while checkout modal is still active
      }
    };

    const onWindowMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type !== 'kbca_bijoya_return') return;
      const msgOrderId = typeof event.data.orderId === 'string' && event.data.orderId ? event.data.orderId : orderId;
      void handleSettledOrder(msgOrderId);
    };

    window.addEventListener('message', onWindowMessage);
    const intervalId = window.setInterval(() => {
      void pollWhileOpen();
    }, 3500);

    return () => {
      cancelled = true;
      window.removeEventListener('message', onWindowMessage);
      window.clearInterval(intervalId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutOpen, activeOrderId]);

  // Open the embedded Cashfree checkout once we have a session.
  useEffect(() => {
    if (!sessionId || !cashfreeClient || !checkoutOpen || !checkoutMountRef.current) return;

    const orderId = activeOrderIdRef.current ?? activeOrderId;
    checkoutSettledRef.current = false;

    cashfreeClient
      .checkout({
        paymentSessionId: sessionId,
        redirectTarget: checkoutMountRef.current,
        appearance: { width: '100%', height: '100%' },
      })
      .then(async (result: any) => {
        if (checkoutSettledRef.current) return;
        checkoutSettledRef.current = true;

        setCheckoutOpen(false);
        setSessionId(null);

        if (!orderId) {
          setIsProcessing(false);
          return;
        }

        setStatusMessage("Verifying your payment, please don't close this window...");
        try {
          if (result?.paymentDetails) {
            try {
              await confirmRegistration(orderId);
              return;
            } catch {
              const outcome = await verifyAndConfirm(orderId, { poll: true });
              if (outcome !== 'confirmed') {
                setError('Payment was processed, but confirmation is still pending. Check your email or refresh in a moment.');
              }
              return;
            }
          }

          const outcome = await verifyAndConfirm(orderId, { poll: Boolean(result?.redirect) || !result?.error });
          if (outcome === 'confirmed') return;

          if (result?.error) {
            setError(result.error.message || 'Payment failed in checkout');
          } else if (outcome === 'failed') {
            setError('Payment was not completed. You can try again.');
          } else if (!result?.redirect && !isCashfreeReturnUrl()) {
            if (outcome === 'pending') {
              clearPendingCashfreePayment();
              setError('Payment was not completed. You can try again.');
            } else {
              setError('Unable to verify payment status right now. Please refresh this page in a few seconds.');
            }
          }
        } catch (e) {
          setError((e as Error)?.message || 'Unable to verify payment.');
        } finally {
          setIsProcessing(false);
          setStatusMessage('');
        }
      })
      .catch(async (e: any) => {
        if (checkoutSettledRef.current) return;
        checkoutSettledRef.current = true;
        setCheckoutOpen(false);
        setSessionId(null);
        if (orderId) {
          setStatusMessage('Checking payment status...');
          try {
            const outcome = await verifyAndConfirm(orderId, { poll: false });
            if (outcome === 'confirmed') return;
          } catch {
            // fall through to display checkout error
          } finally {
            setStatusMessage('');
          }
        }
        setError(e?.message || 'Payment failed in checkout');
        setIsProcessing(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, cashfreeClient, checkoutOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const maxPersons = pricing?.max_persons ?? 20;
    if (persons < 0 || persons > maxPersons || childrenUnder6 < 0 || childrenUnder6 > maxPersons) {
      setError('Please choose a valid number of attendees.');
      return;
    }

    const totalAttendees = persons + childrenUnder6;
    if (totalAttendees < 1) {
      setError('Please add at least 1 attendee.');
      return;
    }

    const totalCurries = sumBijoyaCurries(mainCurries);
    if (totalCurries !== totalAttendees) {
      setError(
        totalAttendees === 1
          ? 'Please select a main course option for your attendee.'
          : `Please select a main course for all ${totalAttendees} attendees (${totalCurries}/${totalAttendees} selected).`,
      );
      return;
    }

    const digits = phone.replace(/\D/g, '');
    const normalizedPhone = digits.length >= 10 ? digits.slice(-10) : undefined;

    if (!isLoggedIn) {
      if (!fullName.trim()) {
        setError('Please enter your full name.');
        return;
      }
      if (!email.trim()) {
        setError('Please enter your email address.');
        return;
      }
      if (!normalizedPhone) {
        setError('Please enter a valid 10-digit mobile number.');
        return;
      }
    } else if (!hasSavedPhone && !normalizedPhone) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }

    const contactPayload = {
      ...(!isLoggedIn
        ? {
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
        }
        : {}),
      ...(normalizedPhone ? { phone: normalizedPhone } : {}),
    };

    if (persons === 0) {
      setIsProcessing(true);
      setStatusMessage('Completing free registration...');
      try {
        const response = await apiFetch('/bijoya-free-registration', {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            persons: 0,
            children_under_6: childrenUnder6,
            mutton_curry: mainCurries.mutton_curry,
            chicken_kosha: mainCurries.chicken_kosha,
            chhanar_dalna: mainCurries.chhanar_dalna,
            ...contactPayload,
          }),
        });
        const data = await readJson(response);
        if (!response.ok) {
          throw new Error(data?.detail || data?.message || 'Failed to complete registration.');
        }
        applyConfirmedSuccess(data);
      } catch (err) {
        setError((err as Error)?.message || 'Registration failed, please try again.');
      } finally {
        setIsProcessing(false);
        setStatusMessage('');
      }
      return;
    }

    if (!cashfreeClient) {
      setError('Payment system is loading. Please try again in a moment.');
      return;
    }

    setIsProcessing(true);

    try {
      const response = await apiFetch('/bijoya-cashfree-orders', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          persons,
          children_under_6: childrenUnder6,
          mutton_curry: mainCurries.mutton_curry,
          chicken_kosha: mainCurries.chicken_kosha,
          chhanar_dalna: mainCurries.chhanar_dalna,
          ...contactPayload,
          return_url: buildCashfreeReturnUrl(window.location.href, 'bijoya'),
          notify_url: buildCashfreeNotifyUrl(),
        }),
      });
      const data = await readJson(response);
      if (!response.ok) {
        throw new Error(data?.detail || data?.message || 'Failed to create payment order');
      }

      const paymentSessionId = data.payment_session_id ?? data.paymentSessionId;
      const orderId = data.order_id ?? null;
      if (!paymentSessionId || !orderId) throw new Error('Payment session was not provided by Cashfree');

      savePendingCashfreePayment({
        flow: 'bijoya',
        cashfree_order_id: orderId,
        payment_session_id: paymentSessionId,
        payload: {
          persons,
          children_under_6: childrenUnder6,
          ...mainCurries,
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
        },
        created_at: Date.now(),
      });
      activeOrderIdRef.current = orderId;
      setActiveOrderId(orderId);
      setCheckoutOpen(true);
      setSessionId(paymentSessionId);
    } catch (err) {
      setError((err as Error)?.message || 'Payment failed, please try again.');
      setIsProcessing(false);
    }
  };

  const closeCheckout = () => {
    const orderId = activeOrderIdRef.current ?? activeOrderId;
    checkoutSettledRef.current = true;
    setCheckoutOpen(false);
    setSessionId(null);

    if (!orderId) {
      setIsProcessing(false);
      return;
    }

    setStatusMessage('Checking payment status...');
    void (async () => {
      try {
        await verifyAndConfirm(orderId, { poll: false });
      } catch {
        // user dismissed checkout before paying
      } finally {
        setIsProcessing(false);
        setStatusMessage('');
      }
    })();
  };

  const reset = () => {
    hasAttemptedResume.current = false;
    activeOrderIdRef.current = null;
    setActiveOrderId(null);
    setPersons(1);
    setChildrenUnder6(0);
    setMainCurries(EMPTY_BIJOYA_CURRIES);
    setSuccess(null);
    setIsProcessing(false);
    setError('');
    setStatusMessage('');
    setCheckoutOpen(false);
    setSessionId(null);
  };

  return {
    fullName,
    setFullName,
    email,
    setEmail,
    phone,
    setPhone,
    hasSavedPhone,
    pricing,
    persons,
    setPersons,
    childrenUnder6,
    setChildrenUnder6,
    mainCurries,
    selectSingleMainCurry,
    adjustMainCurry,
    quote,
    slotsRemaining,
    success,
    bijoyaCode,
    isProcessing,
    error,
    statusMessage,
    checkoutOpen,
    checkoutMountRef,
    handleSubmit,
    closeCheckout,
    reset,
  };
}
