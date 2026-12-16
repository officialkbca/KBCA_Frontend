import { useState, useEffect, useRef } from 'react';
import { apiFetch, getCashfreeOrderStatus, pollCashfreeOrderStatus, isCashfreeOrderPaid, isCashfreeOrderFailed } from '../api';
import { buildCashfreeNotifyUrl, buildCashfreeReturnUrl, clearPendingCashfreePayment, isCashfreeReturnUrl, isPendingPaymentExpired, loadPendingCashfreePayment, removeCashfreeReturnParams, savePendingCashfreePayment } from '../utils/cashfreePaymentResume';
import { loadCashfreeSdk } from '../utils/cashfree';
import checkCircleIcon from '../assets/check-circle.svg';
import searchCircleIcon from '../assets/search-circle.svg';
import celebrationBurstIcon from '../assets/celebration-burst.svg';


interface MembershipRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  userEmail: string | null;
  onRegistrationChange?: (registered: boolean) => void;
  initialUpgrade?: boolean;
}

interface MembershipRegistrationDetails {
  membership_type: 'yearly' | 'yearly_individual' | 'lifetime';
  amount_paid: number;
}

const YEARLY_RATE = 3000;
const YEARLY_INDIVIDUAL_RATE = 1000;
const LIFETIME_RATE = 10000;
export const IS_MEMBERSHIP_PAUSED = true;

function RegistrationDetails({ registration }: { registration: MembershipRegistrationDetails }) {
  return (
    <div style={{ marginTop: '24px', width: 'min(100%, 560px)', marginLeft: 'auto', marginRight: 'auto', padding: '20px 22px', borderRadius: '18px', border: '1px solid var(--border-strong)', background: 'linear-gradient(135deg, rgba(255,215,130,0.12), rgba(250,247,242,0.03))', boxShadow: '0 10px 30px rgba(0,0,0,0.2)' }}>
      <div style={{ fontSize: '0.72rem', letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--gold)', marginBottom: '14px', fontWeight: 700 }}>
        Membership details
      </div>
      <div style={{ display: 'grid', gap: '10px', textAlign: 'left', color: 'var(--cream)', fontSize: '0.95rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', paddingBottom: '8px', borderBottom: '1px solid rgba(255,215,130,0.14)' }}><span style={{ color: 'var(--gold-dim)' }}>Membership Type</span><strong style={{ textAlign: 'right', textTransform: 'capitalize' }}>{registration.membership_type}</strong></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}><span style={{ color: 'var(--gold-dim)' }}>Amount paid</span><strong style={{ color: 'var(--gold)', textAlign: 'right' }}>₹{registration.amount_paid.toLocaleString('en-IN')}</strong></div>
      </div>
    </div>
  );
}

export default function MembershipRegistrationModal({ isOpen, onClose, userEmail, onRegistrationChange, initialUpgrade }: MembershipRegistrationModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<'yearly' | 'yearly_individual' | 'lifetime'>('yearly');
  const [isUpgradeMode, setIsUpgradeMode] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [existingRegistration, setExistingRegistration] = useState<MembershipRegistrationDetails | null>(null);
  const [successfulRegistration, setSuccessfulRegistration] = useState<MembershipRegistrationDetails | null>(null);
  const [isCheckingRegistration, setIsCheckingRegistration] = useState(false);
  const [registrationCheckError, setRegistrationCheckError] = useState('');
  const [cashfreeClient, setCashfreeClient] = useState<any>(null);
  const [userPhone, setUserPhone] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [pendingPaymentSessionId, setPendingPaymentSessionId] = useState<string | null>(null);
  const [pendingCashfreeOrderId, setPendingCashfreeOrderId] = useState<string | null>(null);
  const [pendingPaymentPayload, setPendingPaymentPayload] = useState<Record<string, any> | null>(null);
  const checkoutMountRef = useRef<HTMLDivElement | null>(null);
  const hasAttemptedResume = useRef(false);
  const [hasAgreedToTerms, setHasAgreedToTerms] = useState(false);

  const upgradeAmount = existingRegistration?.membership_type === 'yearly' ? 7000 : existingRegistration?.membership_type === 'yearly_individual' ? 9000 : 10000;
  const total = isUpgradeMode ? upgradeAmount : (selectedPlan === 'yearly' ? YEARLY_RATE : selectedPlan === 'yearly_individual' ? YEARLY_INDIVIDUAL_RATE : LIFETIME_RATE);
  const planDisplayName = isUpgradeMode ? 'Lifetime' : (selectedPlan === 'yearly' ? 'Yearly' : selectedPlan === 'yearly_individual' ? 'Yearly (Individual)' : 'Lifetime');
  const successfulRegistrationSummary = successfulRegistration
    ? `${{ yearly: 'Yearly', yearly_individual: 'Yearly (Individual)', lifetime: 'Lifetime' }[successfulRegistration.membership_type] || successfulRegistration.membership_type} Membership · ₹${successfulRegistration.amount_paid.toLocaleString('en-IN')}`
    : null;

  const isOrderPaid = (orderData: any) => {
    const status = orderData?.order_status ?? orderData?.payment_status ?? orderData?.status ?? '';
    return isCashfreeOrderPaid(status);
  };

  const attemptMembershipResumeFromOrder = async (orderId: string | null, payload?: Record<string, any>) => {
    if (!orderId) {
      return false;
    }

    try {
      // Check DB first (webhook may have already written the status)
      let orderData = await getCashfreeOrderStatus(orderId);
      // If not yet paid in DB, hit Cashfree directly for the authoritative answer
      if (!isOrderPaid(orderData)) {
        orderData = await getCashfreeOrderStatus(orderId, { fallback: true });
      }
      if (!isOrderPaid(orderData)) {
        return false;
      }

      if (!userEmail) {
        setPaymentError('Please log in before completing membership payment.');
        return false;
      }

      const registrationResponse = await apiFetch('/membership-registration', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          membership_type: payload?.membership_type ?? selectedPlan,
          cashfree_order_id: orderId,
        }),
      });

      if (!registrationResponse.ok) {
        const errorText = await registrationResponse.text();
        throw new Error(errorText || 'Failed to record membership after payment');
      }

      clearPendingCashfreePayment();
      setPendingPaymentPayload(null);
      onRegistrationChange?.(true);
      setSuccessfulRegistration({
        membership_type: payload?.membership_type ?? selectedPlan,
        amount_paid: payload?.amount_paid ?? total,
      });
      setSubmitted(true);
      setIsProcessing(false);
      return true;
    } catch (error) {
      setPaymentError((error as Error)?.message || 'Unable to verify payment status after checkout.');
      return false;
    }
  };

  useEffect(() => {
    if (successfulRegistration) {
      onRegistrationChange?.(true);
    }
  }, [successfulRegistration, onRegistrationChange]);

  useEffect(() => {
    if (!isOpen) {
      hasAttemptedResume.current = false;
      setTimeout(() => {
        setSelectedPlan('yearly');
        setIsUpgradeMode(false);
        setSubmitted(false);
        setExistingRegistration(null);
        setSuccessfulRegistration(null);
        setRegistrationCheckError('');
        setUserPhone(null);
        setIsCheckingRegistration(false);
        setPendingCashfreeOrderId(null);
        setHasAgreedToTerms(false);
      }, 500);
    } else if (initialUpgrade) {
      setIsUpgradeMode(true);
      setSelectedPlan('lifetime');
    }
  }, [isOpen, initialUpgrade]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    if (isOpen) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    const originalBodyOverflow = document.body.style.overflow;
    const originalHtmlOverflow = document.documentElement.style.overflow;

    if (isOpen || checkoutOpen) {
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = originalBodyOverflow;
      document.documentElement.style.overflow = originalHtmlOverflow;
    }

    return () => {
      document.body.style.overflow = originalBodyOverflow;
      document.documentElement.style.overflow = originalHtmlOverflow;
    };
  }, [isOpen, checkoutOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    let active = true;

    const checkExistingRegistration = async () => {
      if (!userEmail) {
        setExistingRegistration(null);
        setUserPhone(null);
        setRegistrationCheckError('');
        setIsCheckingRegistration(false);
        return;
      }

      setIsCheckingRegistration(true);
      setRegistrationCheckError('');

      try {
        const response = await apiFetch('/me');

        if (!active) return;

        if (!response.ok) {
          if (response.status === 401) {
            setExistingRegistration(null);
            return;
          }
          throw new Error('Unable to verify your membership status right now.');
        }

        const data = await response.json();
        if (!active) return;

        const phoneFromProfile = typeof data.phone === 'string' ? data.phone.trim() : '';
        setUserPhone(phoneFromProfile || null);

        if (data.yearly_membership || data.yearly_individual_membership || data.lifetime_membership) {
          onRegistrationChange?.(true);
          const type = data.lifetime_membership ? 'lifetime' : data.yearly_individual_membership ? 'yearly_individual' : 'yearly';
          const amountMap: Record<string, number> = { yearly: YEARLY_RATE, yearly_individual: YEARLY_INDIVIDUAL_RATE, lifetime: LIFETIME_RATE };
          setExistingRegistration({
            membership_type: type,
            amount_paid: amountMap[type] ?? YEARLY_RATE,
          });
          if (initialUpgrade && type !== 'lifetime') {
            setIsUpgradeMode(true);
            setSelectedPlan('lifetime');
          }
        } else {
          onRegistrationChange?.(false);
          setExistingRegistration(null);
        }
      } catch (error) {
        if (!active) return;
        setExistingRegistration(null);
        setUserPhone(null);
        setRegistrationCheckError((error as Error)?.message || 'Unable to verify your membership status right now.');
      } finally {
        if (active) {
          setIsCheckingRegistration(false);
        }
      }
    };

    checkExistingRegistration();

    loadCashfreeSdk()
      .then(() => {
        if (!active) return;
        if (window.Cashfree) {
          const cashfreeMode = (import.meta.env.VITE_CASHFREE_MODE as 'sandbox' | 'production') || 'sandbox';
          setCashfreeClient(window.Cashfree({ mode: cashfreeMode }));
        } else {
          setPaymentError('Cashfree SDK loaded but the client is unavailable.');
        }
      })
      .catch((error) => {
        if (active) setPaymentError((error as Error).message);
      });

    return () => {
      active = false;
    };
  }, [isOpen, userEmail]);

  useEffect(() => {
    if (!isOpen || hasAttemptedResume.current) {
      return;
    }

    const pending = loadPendingCashfreePayment();
    if (!pending || pending.flow !== 'membership' || !pending.cashfree_order_id) {
      return;
    }

    // Auto-clear expired pending payments (Cashfree orders expire after ~2 hours)
    if (isPendingPaymentExpired(pending)) {
      clearPendingCashfreePayment();
      return;
    }

    hasAttemptedResume.current = true;
    setPendingPaymentPayload(pending.payload ?? null);

    const isReturnUrl = isCashfreeReturnUrl();

    const resumeMembershipRegistration = async () => {
      setIsProcessing(true);
      setPaymentError('');
      setStatusMessage(
        isReturnUrl
          ? "Verifying your payment, please don't close this window..."
          : 'We found a pending payment. Checking its status…'
      );

      try {
        // Return URL: poll briefly since webhook may be slightly delayed after redirect
        // Recovery (no return URL): webhook had ample time to fire — check DB then Cashfree directly
        const orderData = isReturnUrl
          ? await pollCashfreeOrderStatus(pending.cashfree_order_id, { intervalMs: 2500, timeoutMs: 12000 })
          : await getCashfreeOrderStatus(pending.cashfree_order_id, { fallback: true });

        if (isOrderPaid(orderData)) {
          const registrationResponse = await apiFetch('/membership-registration', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              membership_type: pending.payload.membership_type,
              cashfree_order_id: pending.cashfree_order_id,
            }),
          });

          if (!registrationResponse.ok) {
            const errorText = await registrationResponse.text();
            throw new Error(errorText || 'Failed to record membership after payment');
          }

          clearPendingCashfreePayment();
          setSuccessfulRegistration({
            membership_type: pending.payload.membership_type ?? selectedPlan,
            amount_paid: pending.payload.amount_paid
              ?? ({ yearly: YEARLY_RATE, yearly_individual: YEARLY_INDIVIDUAL_RATE, lifetime: LIFETIME_RATE }[pending.payload.membership_type as string] ?? YEARLY_RATE),
          });
          setSubmitted(true);
        } else if (isCashfreeOrderFailed(orderData?.order_status ?? orderData?.status ?? '')) {
          // Definitively failed/cancelled/expired — clear stale pending data
          clearPendingCashfreePayment();
          setPaymentError('Your previous payment was not completed. Please try again.');
        }
        // Status still PENDING: webhook may be delayed — keep localStorage entry silently
      } catch (error) {
        setPaymentError((error as Error)?.message || 'Unable to verify payment status. Please try again.');
      } finally {
        setIsProcessing(false);
        setStatusMessage('');
        removeCashfreeReturnParams();
      }
    };

    resumeMembershipRegistration();
  }, [isOpen]);

  useEffect(() => {
    if (!pendingPaymentSessionId || !cashfreeClient || !checkoutOpen || !checkoutMountRef.current) {
      return;
    }

    const paymentSessionId = pendingPaymentSessionId;

    cashfreeClient.checkout({
      paymentSessionId,
      redirectTarget: checkoutMountRef.current,
      appearance: {
        width: '100%',
        height: '100%',
      },
    }).then(async (result: any) => {
      const orderIdForRegistration = pendingCashfreeOrderId;
      setCheckoutOpen(false);
      setPendingPaymentSessionId(null);
      setPendingCashfreeOrderId(null);

      if (result.error) {
        if (await attemptMembershipResumeFromOrder(orderIdForRegistration, pendingPaymentPayload ?? undefined)) {
          return;
        }

        setPaymentError(result.error.message || 'Payment failed in checkout');
        setIsProcessing(false);
        return;
      }

      if (result.paymentDetails) {
        if (!orderIdForRegistration) {
          setPaymentError('Payment completed but the order ID is missing. Please contact support.');
          setIsProcessing(false);
          return;
        }

        if (!userEmail) {
          setPaymentError('Please log in before completing membership payment.');
          setIsProcessing(false);
          return;
        }

        const registrationResponse = await apiFetch('/membership-registration', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            membership_type: selectedPlan,
            cashfree_order_id: orderIdForRegistration,
          }),
        });

        if (!registrationResponse.ok) {
          const errorText = await registrationResponse.text();
          throw new Error(errorText || 'Failed to record membership after payment');
        }

        clearPendingCashfreePayment();

        onRegistrationChange?.(true);
        setSuccessfulRegistration({
          membership_type: selectedPlan,
          amount_paid: total,
        });
        setSubmitted(true);
        setIsProcessing(false);
        return;
      }

      if (orderIdForRegistration && await attemptMembershipResumeFromOrder(orderIdForRegistration, pendingPaymentPayload ?? undefined)) {
        return;
      }

      if (isCashfreeReturnUrl()) {
        setCheckoutOpen(false);
        setPendingPaymentSessionId(null);
        setIsProcessing(false);
        return;
      }

      clearPendingCashfreePayment();
      setPaymentError('Payment was cancelled. You can try again.');
      setIsProcessing(false);
    }).catch((error: any) => {
      setCheckoutOpen(false);
      setPendingPaymentSessionId(null);
      setPendingCashfreeOrderId(null);
      setPaymentError(error?.message || 'Payment failed in checkout');
      setIsProcessing(false);
    });
  }, [pendingPaymentSessionId, pendingCashfreeOrderId, cashfreeClient, checkoutOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentError('');

    if (IS_MEMBERSHIP_PAUSED) {
      setPaymentError('Membership registration is temporarily paused. We will be back soon.');
      return;
    }

    if (!hasAgreedToTerms) {
      setPaymentError('Please agree to the Terms & Conditions before paying.');
      return;
    }

    if (!cashfreeClient) {
      setPaymentError('Payment system is loading. Please try again in a moment.');
      return;
    }

    setIsProcessing(true);
    setPendingCashfreeOrderId(null);

    try {
      if (!userEmail) {
        throw new Error('Please log in before making a payment.');
      }

      const normalizedPhone = userPhone?.replace(/\D/g, '').trim();
      if (!normalizedPhone) {
        throw new Error('Please add a phone number to your profile before paying.');
      }

      const response = await apiFetch('/membership-cashfree-orders', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          membership_type: selectedPlan,
          return_url: buildCashfreeReturnUrl(window.location.href, 'membership'),
          notify_url: buildCashfreeNotifyUrl(),
        }),
      });

      const text = await response.text();
      let data: any = {};
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = { message: text };
        }
      }

      if (!response.ok) {
        const backendMessage = data?.message || data?.error;
        throw new Error(backendMessage || response.statusText || 'Failed to create payment order');
      }

      const paymentSessionId = data.payment_session_id ?? data.paymentSessionId;
      if (!paymentSessionId) {
        throw new Error('Payment session ID not provided by Cashfree');
      }

      const orderId = data.order_id ?? null;
      if (orderId) {
        savePendingCashfreePayment({
          flow: 'membership',
          cashfree_order_id: orderId,
          payment_session_id: paymentSessionId,
          payload: { membership_type: selectedPlan, amount_paid: total },
          created_at: Date.now(),
        });
        setPendingPaymentPayload({ membership_type: selectedPlan, amount_paid: total });
      }

      setPendingCashfreeOrderId(orderId);
      setCheckoutOpen(true);
      setPendingPaymentSessionId(paymentSessionId);
    } catch (error) {
      setPaymentError((error as Error)?.message || 'Payment failed, please try again.');
      setIsProcessing(false);
    }
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className={`meetup-backdrop ${isOpen ? 'open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Full-screen right-slide drawer */}
      <div
        className={`meetup-drawer ${isOpen ? 'open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Membership Registration"
      >
        <button className="meetup-close" onClick={onClose} aria-label="Close">
        </button>

        <div className="meetup-page">

          {isCheckingRegistration ? (
            <div className="meetup-success">
              <div className="meetup-success-icon">
                <img src={searchCircleIcon} alt="Searching" style={{ width: '40px', height: '40px' }} />
              </div>
              <div className="meetup-eyebrow" style={{ justifyContent: 'center' }}>Checking status</div>
              <h2 className="meetup-success-title">Looking up your Membership…</h2>
              <p className="meetup-success-desc">
                We’re confirming whether you already have a membership.
              </p>
            </div>
          ) : (existingRegistration && !isUpgradeMode) ? (
            <div className="meetup-success">
              <div className="meetup-success-icon">
                <img src={checkCircleIcon} alt="Success" style={{ width: '40px', height: '40px' }} />
              </div>
              <div className="meetup-eyebrow" style={{ justifyContent: 'center' }}>Already a Member</div>
              <h2 className="meetup-success-title">You’re a <em>Member!</em></h2>
              <p className="meetup-success-desc">
                We found your KBCA Membership. Here are the details:
              </p>

              <RegistrationDetails registration={existingRegistration} />
              {registrationCheckError && <p className="meetup-error" style={{ marginTop: '16px' }}>{registrationCheckError}</p>}

              {/* If existing registration is yearly or yearly individual, show the upgrade offer! */}
              {existingRegistration.membership_type !== 'lifetime' && (
                IS_MEMBERSHIP_PAUSED ? (
                  <div style={{ marginTop: '24px', width: 'min(100%, 560px)', marginLeft: 'auto', marginRight: 'auto', padding: '18px 20px', borderRadius: '16px', background: 'rgba(255, 215, 130, 0.05)', border: '1px solid rgba(201, 168, 76, 0.25)', textAlign: 'center' }}>
                    <div style={{ color: 'var(--gold)', fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: '6px' }}>
                      Membership Upgrades
                    </div>
                    <p style={{ color: 'var(--cream)', fontSize: '0.9rem', margin: 0, lineHeight: '1.5' }}>
                      Membership upgrades are currently paused. We will be back soon.
                    </p>
                  </div>
                ) : (
                  <div style={{ marginTop: '24px', width: 'min(100%, 560px)', marginLeft: 'auto', marginRight: 'auto', padding: '18px 20px', borderRadius: '16px', background: 'linear-gradient(135deg, rgba(155, 81, 224, 0.12), rgba(107, 181, 255, 0.05))', border: '1px solid rgba(155, 81, 224, 0.3)', textAlign: 'center' }}>
                    <div style={{ color: '#c38bfa', fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: '6px' }}>
                      Special Upgrade Privilege
                    </div>
                    <p style={{ color: 'var(--cream)', fontSize: '0.88rem', margin: '0 0 14px', lineHeight: '1.4' }}>
                      Upgrade to <strong>Lifetime Membership</strong> for only{' '}
                      <strong style={{ color: 'var(--gold)' }}>
                        ₹{upgradeAmount.toLocaleString('en-IN')}
                      </strong>{' '}
                      (your ₹{existingRegistration.amount_paid.toLocaleString('en-IN')} contribution is credited towards the ₹10,000 fee).
                    </p>
                    <button
                      className="btn-primary"
                      onClick={() => {
                        setIsUpgradeMode(true);
                        setSelectedPlan('lifetime');
                      }}
                      style={{ background: 'linear-gradient(135deg, #9b51e0, #6bb5ff)', border: 'none', color: '#fff', padding: '10px 24px', fontSize: '0.78rem' }}
                    >
                      Upgrade to Lifetime (Pay ₹{upgradeAmount.toLocaleString('en-IN')})
                    </button>
                  </div>
                )
              )}

              <button className="btn-ghost" onClick={onClose} style={{ fontSize: '0.82rem', padding: '12px 40px', marginTop: '24px' }}>
                Close
              </button>
            </div>
          ) : !submitted ? (
            IS_MEMBERSHIP_PAUSED ? (
              <div className="meetup-success" style={{ textAlign: 'center', padding: '48px 20px' }}>
                <div
                  style={{
                    width: '64px',
                    height: '64px',
                    margin: '0 auto 20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, rgba(201, 168, 76, 0.2), rgba(201, 168, 76, 0.05))',
                    border: '1px solid rgba(201, 168, 76, 0.3)',
                    fontSize: '1.8rem',
                  }}
                >
                  ⏳
                </div>
                <div className="meetup-eyebrow" style={{ justifyContent: 'center' }}>
                  সদস্যপদ · Membership
                </div>
                <h2 className="meetup-success-title" style={{ marginTop: '12px', marginBottom: '14px', fontSize: '1.9rem' }}>
                  We will be <em>back soon.</em>
                </h2>
                <p className="meetup-success-desc" style={{ maxWidth: '440px', margin: '0 auto 28px', lineHeight: '1.7', fontSize: '1rem', color: 'var(--cream)' }}>
                  Membership registration is currently paused. We will be back soon with exciting updates for our community.
                </p>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={onClose}
                  style={{ padding: '12px 36px', fontSize: '0.85rem' }}
                >
                  Close
                </button>
              </div>
            ) : (
              <>
                {/* ── Header ── */}
              <div className="meetup-header">
                <div className="meetup-eyebrow">
                  {isUpgradeMode ? 'সদস্যপদ আপগ্রেড · Membership Upgrade' : 'সদস্যপদ · Membership'}
                </div>
                <h1 className="meetup-title">
                  {isUpgradeMode ? <>Upgrade to <em>Lifetime.</em></> : <>Become a <em>Member.</em></>}
                </h1>
                <p className="meetup-desc">
                  {isUpgradeMode
                    ? `Upgrade your membership to Lifetime. Your ₹${(10000 - upgradeAmount).toLocaleString('en-IN')} prior contribution has been automatically credited toward the ₹10,000 lifetime fee.`
                    : 'Join the KBCA family and support our cultural initiatives. Choose a membership plan that suits you.'}
                </p>
              </div>

              {/* ── Form ── */}
              <form onSubmit={handleSubmit} className="meetup-section meetup-form">
                {isUpgradeMode ? (
                  <div style={{ padding: '20px', borderRadius: '16px', background: 'linear-gradient(135deg, rgba(155, 81, 224, 0.12), rgba(107, 181, 255, 0.05))', border: '1px solid rgba(155, 81, 224, 0.3)', marginBottom: '20px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                      <div>
                        <div style={{ color: '#c38bfa', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase' }}>
                          Target Plan
                        </div>
                        <div style={{ color: 'var(--cream)', fontSize: '1.25rem', fontFamily: "'Cormorant Garamond', serif", fontWeight: 600 }}>
                          Lifetime Membership
                        </div>
                      </div>
                      <span style={{ background: 'linear-gradient(90deg,#9b51e0,#6bb5ff)', color: '#fff', padding: '4px 12px', borderRadius: '600px', fontSize: '0.65rem', fontWeight: 700, letterSpacing: '0.05em' }}>
                        LIFETIME
                      </span>
                    </div>
                    <div style={{ borderTop: '1px solid rgba(155, 81, 224, 0.2)', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.85rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'rgba(250,247,242,0.7)' }}>
                        <span>Standard Lifetime Fee</span>
                        <span>₹10,000</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#43e97b' }}>
                        <span>
                          Prior Credit ({existingRegistration?.membership_type === 'yearly' ? 'Yearly Family' : 'Yearly Individual'})
                        </span>
                        <span>-₹{(10000 - upgradeAmount).toLocaleString('en-IN')}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--gold)', fontWeight: 700, fontSize: '1.05rem', borderTop: '1px solid rgba(155, 81, 224, 0.2)', paddingTop: '10px', marginTop: '4px' }}>
                        <span>Net Upgrade Fee</span>
                        <span>₹{upgradeAmount.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="meetup-section-label">Select Plan</div>

                    <div className="meetup-counter-field" onClick={() => setSelectedPlan('yearly')} style={{ cursor: 'pointer', padding: '16px 20px', borderRadius: '12px', marginBottom: '12px', border: selectedPlan === 'yearly' ? '1px solid var(--gold)' : '1px solid var(--border)', background: selectedPlan === 'yearly' ? 'rgba(255,215,130,0.05)' : 'transparent', transition: 'all 0.2s' }}>
                      <div className="meetup-counter-header" style={{ alignItems: 'flex-start' }}>
                        <div>
                          <label className="meetup-counter-label" style={{ cursor: 'pointer' }}>Yearly Membership</label>
                          <div className="meetup-counter-sub">Valid for one year from date of payment</div>
                        </div>
                        <div className="meetup-counter-rate-tag" style={{ marginTop: '0', fontSize: '0.85rem', color: 'var(--gold)', fontStyle: 'normal', fontWeight: '500' }}>₹3,000</div>
                      </div>
                    </div>

                    <div className="meetup-counter-field" onClick={() => setSelectedPlan('yearly_individual')} style={{ cursor: 'pointer', padding: '16px 20px', borderRadius: '12px', marginBottom: '12px', border: selectedPlan === 'yearly_individual' ? '1px solid var(--gold)' : '1px solid var(--border)', background: selectedPlan === 'yearly_individual' ? 'rgba(255,215,130,0.05)' : 'transparent', transition: 'all 0.2s' }}>
                      <div className="meetup-counter-header" style={{ alignItems: 'flex-start' }}>
                        <div>
                          <label className="meetup-counter-label" style={{ cursor: 'pointer' }}>Yearly Membership (Individual)</label>
                          <div className="meetup-counter-sub">Valid for one year · Single person only</div>
                        </div>
                        <div className="meetup-counter-rate-tag" style={{ marginTop: '0', fontSize: '0.85rem', color: 'var(--gold)', fontStyle: 'normal', fontWeight: '500' }}>₹1,000</div>
                      </div>
                    </div>

                    <div className="meetup-counter-field" onClick={() => setSelectedPlan('lifetime')} style={{ cursor: 'pointer', padding: '16px 20px', borderRadius: '12px', marginBottom: '16px', border: selectedPlan === 'lifetime' ? '1px solid var(--gold)' : '1px solid var(--border)', background: selectedPlan === 'lifetime' ? 'rgba(255,215,130,0.05)' : 'transparent', transition: 'all 0.2s' }}>
                      <div className="meetup-counter-header" style={{ alignItems: 'flex-start' }}>
                        <div>
                          <label className="meetup-counter-label" style={{ cursor: 'pointer' }}>Lifetime Membership</label>
                          <div className="meetup-counter-sub">One-time payment for lifetime access</div>
                        </div>
                        <div className="meetup-counter-rate-tag" style={{ marginTop: '0', fontSize: '0.85rem', color: 'var(--gold)', fontStyle: 'normal', fontWeight: '500' }}>₹10,000</div>
                      </div>
                    </div>
                  </>
                )}

                {/* Live total */}
                <div className="meetup-total">
                  <div className="meetup-total-left">
                    <div className="meetup-total-label">Total Payable</div>
                    <div className="meetup-total-breakdown">
                      {planDisplayName} Membership
                    </div>
                  </div>
                  <div className="meetup-total-amount">₹{total.toLocaleString('en-IN')}</div>
                </div>

                <div className="meetup-terms-container" style={{ marginTop: '24px', marginBottom: '16px', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px' }}>
                  {selectedPlan === 'yearly' ? (
                    <>
                      <h3 style={{ fontSize: '0.9rem', color: 'var(--gold)', marginBottom: '12px', fontFamily: 'var(--font-heading)' }}>Annual Membership Terms & Conditions (Provisional)</h3>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', maxHeight: '200px', overflowY: 'auto', paddingRight: '8px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div>
                          <strong style={{ color: 'var(--cream)' }}>1. Membership Validity & Cycle</strong><br />
                          <span style={{ color: 'var(--cream)' }}>Fixed Term Structure:</span> To account for the moving dates of traditional festivals (based on the lunar calendar) and to ensure that a single annual membership strictly covers only one (1) Durga Puja cycle, the membership year is defined as a fixed 12-month term running from October 1st to September 30th of the following calendar year.<br />
                          <span style={{ color: 'var(--cream)' }}>No Overlap Guarantee:</span> Under no circumstances shall a single annual membership entitle a member to benefits across two consecutive Durga Puja festivals. If a festival falls early or late in a shifting calendar year, the boundary of the October–September cycle remains absolute.
                        </div>
                        <div>
                          <strong style={{ color: 'var(--cream)' }}>2. Membership Benefits</strong><br />
                          Benefits are strictly capped and apply to the following core events within the membership cycle:
                          <ul style={{ paddingLeft: '20px', marginTop: '6px', marginBottom: '6px', lineHeight: '1.6' }}>
                            <li><strong>Durga Puja:</strong> Daily Bhog coupons for up to 4 members</li>
                            <li><strong>Lakshmi Puja:</strong> Bhog coupons for up to 4 members</li>
                            <li><strong>Saraswati Puja:</strong> Bhog coupons for up to 4 members</li>
                            <li><strong>Annual Cultural Program:</strong> Complimentary entry for up to 4 members</li>
                            <li><strong>Annual Picnic:</strong> Priority registration/privilege to attend (Subject to additional charges per head)</li>
                          </ul>
                        </div>
                        <div>
                          <strong style={{ color: 'var(--cream)' }}>3. General Terms & Non-Transferability</strong><br />
                          <span style={{ color: 'var(--cream)' }}>Beneficiary Caps:</span> The number of individuals tracking benefits per event (4 members) is a strict maximum per day/event.<br />
                          <span style={{ color: 'var(--cream)' }}>Annual Picnic Charges:</span> Membership guarantees the right to participate and reserve spots for the annual community picnic; however, actual logistical costs for food, transport, or venue for the picnic are separate and will be charged on a per-head basis at the time of the event.<br />
                          <span style={{ color: 'var(--cream)' }}>Provisional Nature:</span> These terms are established to facilitate immediate operations for the current festival cycle. The Association reserves the right to lay down a more meticulous, permanent constitutional framework in the subsequent year.
                        </div>
                      </div>
                    </>
                  ) : selectedPlan === 'yearly_individual' ? (
                    <>
                      <h3 style={{ fontSize: '0.9rem', color: 'var(--gold)', marginBottom: '12px', fontFamily: 'var(--font-heading)' }}>Annual Individual Membership Terms & Conditions (Provisional)</h3>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', maxHeight: '200px', overflowY: 'auto', paddingRight: '8px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div>
                          <strong style={{ color: 'var(--cream)' }}>1. Membership Validity & Cycle</strong><br />
                          <span style={{ color: 'var(--cream)' }}>Fixed Term Structure:</span> The membership year is defined as a fixed 12-month term running from October 1st to September 30th of the following calendar year, covering one (1) Durga Puja cycle.<br />
                          <span style={{ color: 'var(--cream)' }}>No Overlap Guarantee:</span> A single annual individual membership entitles only the registered member — no additional family members or guests are covered under this plan.
                        </div>
                        <div>
                          <strong style={{ color: 'var(--cream)' }}>2. Membership Benefits</strong><br />
                          Benefits apply strictly to the registered individual only and cover the following core events within the membership cycle:
                          <ul style={{ paddingLeft: '20px', marginTop: '6px', marginBottom: '6px', lineHeight: '1.6' }}>
                            <li><strong>Durga Puja:</strong> Daily Bhog coupon for 1 person</li>
                            <li><strong>Lakshmi Puja:</strong> Bhog coupon for 1 person</li>
                            <li><strong>Saraswati Puja:</strong> Bhog coupon for 1 person</li>
                            <li><strong>Annual Cultural Program:</strong> Complimentary entry for 1 person</li>
                            <li><strong>Annual Picnic:</strong> Priority registration/privilege to attend (Subject to additional charges per head)</li>
                          </ul>
                        </div>
                        <div>
                          <strong style={{ color: 'var(--cream)' }}>3. General Terms & Non-Transferability</strong><br />
                          <span style={{ color: 'var(--cream)' }}>Individual Only:</span> This membership is strictly non-transferable and covers only the registered account holder. Benefits cannot be shared with or passed on to other persons.<br />
                          <span style={{ color: 'var(--cream)' }}>Annual Picnic Charges:</span> Membership guarantees the right to participate in the annual community picnic; however, logistical costs are separate and will be charged on a per-head basis at the time of the event.<br />
                          <span style={{ color: 'var(--cream)' }}>Provisional Nature:</span> These terms are established to facilitate immediate operations for the current festival cycle. The Association reserves the right to revise the framework in subsequent years.
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <h3 style={{ fontSize: '0.9rem', color: 'var(--gold)', marginBottom: '12px', fontFamily: 'var(--font-heading)' }}>Lifetime Membership Terms & Conditions</h3>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', maxHeight: '200px', overflowY: 'auto', paddingRight: '8px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div>
                          <strong style={{ color: 'var(--cream)' }}>1. Membership Validity</strong><br />
                          There is no timebound for this membership. Once purchased, the benefits apply for lifetime.
                        </div>
                        <div>
                          <strong style={{ color: 'var(--cream)' }}>2. Membership Benefits</strong><br />
                          Benefits apply to the following core events:
                          <ul style={{ paddingLeft: '20px', marginTop: '6px', marginBottom: '6px', lineHeight: '1.6' }}>
                            <li><strong>Durga Puja:</strong> Everyday bhog for 6 members</li>
                            <li><strong>Lakshmi Puja:</strong> Bhog for 6 members</li>
                            <li><strong>Saraswati Puja:</strong> Bhog for 6 members</li>
                            <li><strong>Annual Cultural Program:</strong> Free entry for 6 members</li>
                            <li><strong>Annual Picnic:</strong> Privilege to be part of picnic with charges</li>
                          </ul>
                        </div>
                      </div>
                    </>
                  )}
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', marginTop: '16px', cursor: 'pointer', paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                    <input
                      type="checkbox"
                      checked={hasAgreedToTerms}
                      onChange={(e) => setHasAgreedToTerms(e.target.checked)}
                      style={{ marginTop: '3px', accentColor: 'var(--gold)', width: '16px', height: '16px' }}
                    />
                    <span style={{ fontSize: '0.85rem', color: 'var(--cream)', lineHeight: '1.4' }}>
                      I have read and agree to the {selectedPlan === 'yearly' ? 'Annual Membership Terms & Conditions (Provisional)' : selectedPlan === 'yearly_individual' ? 'Annual Individual Membership Terms & Conditions (Provisional)' : 'Lifetime Membership Terms & Conditions'}.
                    </span>
                  </label>
                </div>

                <button type="submit" id="meetup-register-submit" className="btn-primary meetup-submit" disabled={isProcessing || checkoutOpen}>
                  {isProcessing ? `Opening payment...` : `Pay ₹${total.toLocaleString('en-IN')}`}
                </button>

                {statusMessage && <p className="meetup-info">{statusMessage}</p>}
                {paymentError && <p className="meetup-error">{paymentError}</p>}

                <p className="meetup-footnote">
                  *Do not close this page until your registration is confirmed.
                </p>
              </form>
            </>
            )
          ) : (
            /* ── Success state ── */
            <div className="meetup-success">
              <div className="meetup-success-icon">
                <img src={celebrationBurstIcon} alt="Success" style={{ width: '40px', height: '40px' }} />
              </div>
              <div className="meetup-eyebrow" style={{ justifyContent: 'center' }}>সফল · Success</div>
              <h2 className="meetup-success-title">Welcome to the <em>Family!</em></h2>
              <p className="meetup-success-desc">
                {successfulRegistrationSummary || 'Your membership has been confirmed.'}
              </p>

              {successfulRegistration && (
                <RegistrationDetails registration={successfulRegistration} />
              )}

              <button className="btn-ghost" onClick={onClose} style={{ fontSize: '0.82rem', padding: '12px 40px', marginTop: '24px' }}>
                Close
              </button>
            </div>
          )}

        </div>
      </div>

      {checkoutOpen && (
        <div className="meetup-payment-overlay open">
          <div className="meetup-payment-modal" role="dialog" aria-modal="true" aria-label="Payment checkout">
            <button
              type="button"
              className="meetup-payment-close"
              aria-label="Close payment"
              onClick={() => {
                setCheckoutOpen(false);
                setPendingPaymentSessionId(null);
                setIsProcessing(false);
              }}
            >
              ✕
            </button>
            <div className="meetup-checkout-container" ref={checkoutMountRef} />
          </div>
        </div>
      )}
    </>
  );
}
