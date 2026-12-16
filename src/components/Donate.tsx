import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  fetchSaraswatiDonationCategories,
  createSaraswatiDonateOrder,
  confirmSaraswatiDonateOrder,
  getSaraswatiDonationDetails,
} from '../api';
import {
  buildCashfreeReturnUrl,
  buildCashfreeNotifyUrl,
  savePendingCashfreePayment,
  loadPendingCashfreePayment,
  clearPendingCashfreePayment,
  isCashfreeReturnUrl,
  isPendingPaymentExpired,
  removeCashfreeReturnParams,
} from '../utils/cashfreePaymentResume';
import './Donate.css';
import stampBengali from '../assets/stamp_bengali.svg';
import { useCurrentUser } from '../hooks/useCurrentUser';

declare global {
  interface Window {
    Cashfree?: (options: { mode: 'sandbox' | 'production' }) => any;
  }
}

const CASHFREE_SDK_SRC = 'https://sdk.cashfree.com/js/v3/cashfree.js';
const QUICK_AMOUNTS = [501, 1001, 2001, 5001];

const loadCashfreeSdk = (): Promise<void> => {
  if (window.Cashfree) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-cashfree-sdk]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Cashfree SDK failed to load')));
      return;
    }
    const script = document.createElement('script');
    script.src = CASHFREE_SDK_SRC;
    script.async = true;
    script.dataset.cashfreeSdk = 'true';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Cashfree SDK failed to load'));
    document.body.appendChild(script);
  });
};

interface SaraswatiDonationCategory {
  id: number;
  group: 'general' | 'item' | 'bulk';
  name: string;
  amount: number;
  pledged_amount: number | null;
  max_slots: number | null;
  filled_slots: number;
  tier: 'gold' | 'silver' | 'copper' | null;
  sort_order?: number;
  is_active: boolean;
}

const formatInr = (n: number) => `₹${Number(n).toLocaleString('en-IN')}`;

const Donate: React.FC<{ isModal?: boolean }> = ({ isModal }) => {
  const [categories, setCategories] = useState<SaraswatiDonationCategory[]>([]);
  const [isFetchingCategories, setIsFetchingCategories] = useState(true);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);

  const { isLoggedIn, userName, userEmail, userPhone } = useCurrentUser();

  const [formData, setFormData] = useState({
    name: userName || '',
    email: userEmail || '',
    phone: userPhone || '',
    customAmount: '', // Used only for General Donation where amount is variable
    units: '1',
  });

  // Keep form data in sync if user details load after mount
  useEffect(() => {
    if (isLoggedIn) {
      setFormData((prev) => ({
        ...prev,
        name: prev.name || userName || '',
        email: prev.email || userEmail || '',
        phone: prev.phone || userPhone || '',
      }));
    }
  }, [isLoggedIn, userName, userEmail, userPhone]);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState('');

  const [cashfreeClient, setCashfreeClient] = useState<any>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [pendingPaymentSessionId, setPendingPaymentSessionId] = useState<string | null>(null);
  const [pendingCashfreeOrderId, setPendingCashfreeOrderId] = useState<string | null>(null);
  const checkoutMountRef = useRef<HTMLDivElement | null>(null);
  const hasAttemptedResume = useRef(false);
  const formRef = useRef<HTMLFormElement | null>(null);

  const [successData, setSuccessData] = useState<any>(null);
  const [redirectCountdown, setRedirectCountdown] = useState<number | null>(null);

  // Fetch Categories
  useEffect(() => {
    const loadCategories = async () => {
      try {
        setIsFetchingCategories(true);
        const data: SaraswatiDonationCategory[] = await fetchSaraswatiDonationCategories();
        setCategories(data);
      } catch (err) {
        console.error('Failed to load Saraswati donation categories:', err);
      } finally {
        setIsFetchingCategories(false);
      }
    };
    loadCategories();
  }, []);

  // Load Cashfree SDK on mount
  useEffect(() => {
    let active = true;
    loadCashfreeSdk()
      .then(() => {
        if (!active) return;
        if (window.Cashfree) {
          const cashfreeMode = (import.meta.env.VITE_CASHFREE_MODE as 'sandbox' | 'production') || 'sandbox';
          setCashfreeClient(window.Cashfree({ mode: cashfreeMode }));
        } else {
          setError('Cashfree SDK loaded but the client is unavailable.');
        }
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      });
    return () => {
      active = false;
    };
  }, []);

  // Resume pending payment on page load
  useEffect(() => {
    if (hasAttemptedResume.current) return;

    const pending = loadPendingCashfreePayment();
    const expectedFlow = isModal ? 'donate_modal' : 'donate';
    if (
      !pending ||
      (pending.flow !== expectedFlow && pending.flow !== 'donate') ||
      !pending.cashfree_order_id ||
      !pending.cashfree_order_id.startsWith('saraswati_donate_')
    ) {
      return;
    }

    if (isPendingPaymentExpired(pending)) {
      clearPendingCashfreePayment();
      return;
    }

    hasAttemptedResume.current = true;

    const isReturnUrl = isCashfreeReturnUrl();

    const resumePayment = async () => {
      setIsLoading(true);
      setError(null);
      setStatusMessage(
        isReturnUrl
          ? "Verifying your payment, please don't close this window..."
          : 'We found a pending payment. Checking its status…'
      );

      try {
        const result = await confirmSaraswatiDonateOrder(pending.cashfree_order_id);
        if (result.status === 'success') {
          const details = await getSaraswatiDonationDetails(pending.cashfree_order_id);
          clearPendingCashfreePayment();
          setSuccessData(details);
        }
      } catch (err: any) {
        setError(err.message || 'Unable to verify payment status.');
      } finally {
        setIsLoading(false);
        setStatusMessage('');
        removeCashfreeReturnParams();
      }
    };

    resumePayment();
  }, [isModal]);

  // Mount Cashfree checkout inside overlay
  useEffect(() => {
    if (!pendingPaymentSessionId || !cashfreeClient || !checkoutOpen || !checkoutMountRef.current) return;

    const paymentSessionId = pendingPaymentSessionId;
    const orderIdForConfirmation = pendingCashfreeOrderId;

    cashfreeClient
      .checkout({
        paymentSessionId,
        redirectTarget: checkoutMountRef.current,
        appearance: { width: '100%', height: '100%' },
      })
      .then(async (result: any) => {
        setCheckoutOpen(false);
        setPendingPaymentSessionId(null);
        setPendingCashfreeOrderId(null);

        if (result.error) {
          if (orderIdForConfirmation) {
            try {
              const confirmResult = await confirmSaraswatiDonateOrder(orderIdForConfirmation);
              if (confirmResult.status === 'success') {
                const details = await getSaraswatiDonationDetails(orderIdForConfirmation);
                clearPendingCashfreePayment();
                setSuccessData(details);
                return;
              }
            } catch {
              /* fall through to error */
            }
          }
          setError(result.error.message || 'Payment failed in checkout');
          setIsLoading(false);
          return;
        }

        if (result.paymentDetails && orderIdForConfirmation) {
          setIsLoading(true);
          setStatusMessage('Confirming your payment...');
          try {
            await confirmSaraswatiDonateOrder(orderIdForConfirmation);
            const details = await getSaraswatiDonationDetails(orderIdForConfirmation);
            clearPendingCashfreePayment();
            setSuccessData(details);
          } catch (err: any) {
            setError(err.message || 'Failed to confirm payment.');
          } finally {
            setIsLoading(false);
            setStatusMessage('');
          }
        }
      })
      .catch((e: any) => {
        setCheckoutOpen(false);
        setPendingPaymentSessionId(null);
        setPendingCashfreeOrderId(null);
        setError(e?.message || 'An error occurred during checkout.');
        setIsLoading(false);
      });
  }, [pendingPaymentSessionId, cashfreeClient, checkoutOpen]);

  // Auto-redirect countdown after success
  useEffect(() => {
    if (!successData) return;
    setRedirectCountdown(5);
    const interval = setInterval(() => {
      setRedirectCountdown((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(interval);
          window.location.href = '/donate';
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [successData]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const getMaxUnits = (cat: SaraswatiDonationCategory | undefined) => {
    if (!cat || cat.max_slots === null) return Infinity;
    return Math.max(1, cat.max_slots - cat.filled_slots);
  };

  const handleUnitStep = (delta: number) => {
    const max = getMaxUnits(categories.find((c) => c.id === selectedCategoryId));
    const current = Math.max(1, parseInt(formData.units) || 1);
    const next = Math.min(max === Infinity ? 9999 : max, Math.max(1, current + delta));
    setFormData((prev) => ({ ...prev, units: String(next) }));
  };

  const handleUnitChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const max = getMaxUnits(categories.find((c) => c.id === selectedCategoryId));
    const val = Math.max(1, Math.min(max === Infinity ? 9999 : max, parseInt(e.target.value) || 1));
    setFormData((prev) => ({ ...prev, units: String(val) }));
  };

  const selectedCategory = categories.find((c) => c.id === selectedCategoryId);
  const pujaCategories = categories.filter((c) => c.group !== 'bulk');
  const bulkCategories = categories.filter((c) => c.group === 'bulk');

  const selectCategory = (cat: SaraswatiDonationCategory) => {
    const isFull = cat.max_slots !== null && cat.filled_slots >= cat.max_slots;
    if (isFull) return;
    setSelectedCategoryId(cat.id);
    setFormData((prev) => ({ ...prev, units: '1' }));
    setError(null);
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cashfreeClient) {
      setError('Payment gateway is not ready yet. Please wait a moment.');
      return;
    }

    if (!selectedCategory) {
      setError('Please select a donation category first.');
      return;
    }

    const units = selectedCategory.group === 'item' ? Math.max(1, parseInt(formData.units) || 1) : 1;
    let finalAmount = selectedCategory.amount * units;
    if (selectedCategory.group === 'general') {
      finalAmount = Number(formData.customAmount);
      if (!finalAmount || isNaN(finalAmount) || finalAmount < 1) {
        setError('Please enter a valid amount for General Donation.');
        return;
      }
    }

    setIsLoading(true);
    setError(null);

    try {
      const payload = {
        category_id: selectedCategory.id,
        name: formData.name || undefined,
        email: formData.email || undefined,
        phone: formData.phone || undefined,
        amount: finalAmount,
        units,
        return_url: buildCashfreeReturnUrl(window.location.href, isModal ? 'donate_modal' : 'donate'),
        notify_url: buildCashfreeNotifyUrl(),
      };

      const response = await createSaraswatiDonateOrder(payload);

      if (response.payment_session_id && response.order_id) {
        savePendingCashfreePayment({
          flow: isModal ? 'donate_modal' : 'donate',
          cashfree_order_id: response.order_id,
          payment_session_id: response.payment_session_id,
          payload: { ...payload },
          created_at: Date.now(),
        });

        setPendingCashfreeOrderId(response.order_id);
        setPendingPaymentSessionId(response.payment_session_id);
        setCheckoutOpen(true);
      } else {
        setError('Failed to initiate payment. Invalid response from server.');
      }
    } catch (err: any) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  if (successData) {
    return (
      <div className="donate-page">
        <div className="donate-success-container">
          <div className="success-icon">✓</div>
          <h2>Thank You for Your Donation!</h2>
          <a href="/" style={{ display: 'inline-block', margin: '20px 0 10px', opacity: 0.9 }}>
            <img src={stampBengali} alt="KBCA Logo" style={{ height: '90px' }} />
          </a>
          <p className="success-msg">
            Your generosity helps make our Saraswati Vandana a beautiful celebration.
          </p>

          <div className="success-details">
            {successData.name && (
              <div className="detail-row">
                <span>Name:</span> <strong>{successData.name}</strong>
              </div>
            )}
            <div className="detail-row">
              <span>Category:</span> <strong>{successData.category_name}</strong>
            </div>
            {successData.group === 'item' && successData.units && (
              <div className="detail-row">
                <span>Slots:</span> <strong>{successData.units}</strong>
              </div>
            )}
            <div className="detail-row">
              <span>Amount:</span> <strong>{formatInr(successData.amount)}</strong>
            </div>
            {successData.email && (
              <p className="email-note">A confirmation has been sent to {successData.email}.</p>
            )}
          </div>

          <p style={{ marginTop: '24px', color: 'rgba(250, 247, 242, 0.5)', fontSize: '0.85rem' }}>
            Redirecting to Donate page in {redirectCountdown ?? 0}s...
          </p>
          <button
            className="btn-primary"
            onClick={() => (window.location.href = '/donate')}
            style={{ marginTop: '12px' }}
          >
            Donate Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className={isModal ? 'donate-modal-inner' : 'donate-page'}>
        <div className="donate-container">
          <div className="donate-header">
            <div className="donate-bn-eyebrow">
              <span lang="bn">সরস্বতী বন্দনা</span>
              <span className="donate-date-sep">·</span>
              <span>11th &amp; 12th February 2027</span>
            </div>
            <h2>
              <em>KBCA Saraswati Vandana 2027</em> Donation
            </h2>
            <a href="/" style={{ display: 'inline-block', margin: '16px 0', opacity: 0.9 }}>
              <img src={stampBengali} alt="KBCA Logo" style={{ height: '90px' }} />
            </a>
            <p>
              Seek Maa Saraswati&apos;s blessings for knowledge, music and the arts. Sponsor a part
              of the puja, or give any amount you wish.
            </p>
          </div>

          {isFetchingCategories ? (
            <div
              style={{
                textAlign: 'center',
                padding: '60px 20px',
                color: 'rgba(250, 247, 242, 0.7)',
                minHeight: '300px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                width: '100%',
              }}
            >
              <div className="donate-loader"></div>
            </div>
          ) : categories.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '40px',
                color: 'rgba(250, 247, 242, 0.7)',
                minHeight: '300px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                width: '100%',
              }}
            >
              <p>No donation categories available at the moment.</p>
            </div>
          ) : (
            <>
              <div className="donate-section-label">Contribute to the puja</div>
              <div className="donation-categories-scroll">
                {pujaCategories.map((cat) => {
                  const isFull = cat.max_slots !== null && cat.filled_slots >= cat.max_slots;
                  const isSelected = selectedCategoryId === cat.id;
                  const slotsLeft =
                    cat.max_slots !== null ? Math.max(0, cat.max_slots - cat.filled_slots) : null;
                  const raised = cat.filled_slots * cat.amount;
                  const pct =
                    cat.pledged_amount && cat.pledged_amount > 0
                      ? Math.min(100, (raised / cat.pledged_amount) * 100)
                      : 0;

                  return (
                    <div
                      key={cat.id}
                      className={`category-card ${cat.group === 'general' ? 'general-card' : ''} ${isSelected ? 'selected' : ''} ${isFull ? 'disabled' : ''}`}
                      onClick={() => selectCategory(cat)}
                    >
                      <h3>{cat.name}</h3>
                      {cat.group === 'general' ? (
                        <>
                          <div className="category-price">Any Amount</div>
                          <div className="category-pledge">Give whatever your heart says</div>
                        </>
                      ) : (
                        <>
                          <div className="category-price">
                            {formatInr(cat.amount)}
                            {cat.max_slots !== null ? ` × up to ${cat.max_slots} slots` : ''}
                          </div>
                          {cat.pledged_amount !== null && (
                            <div className="category-pledge">
                              Pledged <strong>{formatInr(cat.pledged_amount)}</strong>
                            </div>
                          )}
                          {cat.pledged_amount !== null && (
                            <div className="category-progress-bar" aria-hidden="true">
                              <div
                                className="category-progress-fill"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          )}
                          {cat.max_slots !== null && (
                            <div className="category-slots">
                              <span>
                                {isFull
                                  ? 'No slots left'
                                  : `${slotsLeft} slot${slotsLeft !== 1 ? 's' : ''} left`}
                              </span>
                              {isFull ? (
                                <span className="slots-full-badge">FULL</span>
                              ) : (
                                <span>{formatInr(raised)} raised</span>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {bulkCategories.length > 0 && (
                <>
                  <div className="donate-section-label">Bulk donation opportunities</div>
                  <div className="donation-bulk-grid">
                    {bulkCategories.map((cat) => {
                      const isSelected = selectedCategoryId === cat.id;
                      const tierKey = cat.tier || 'gold';
                      const tierLabel =
                        tierKey === 'gold'
                          ? 'Gold Tier'
                          : tierKey === 'silver'
                            ? 'Silver Tier'
                            : 'Copper Tier';
                      return (
                        <div
                          key={cat.id}
                          className={`category-card bulk-card tier-${tierKey} ${isSelected ? 'selected' : ''}`}
                          onClick={() => selectCategory(cat)}
                        >
                          <span className="bulk-tier-badge">{tierLabel}</span>
                          <div className="bulk-amount">{formatInr(cat.amount)}</div>
                          <span className="bulk-sub">One-time contribution</span>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}

          {selectedCategory && (
            <form ref={formRef} onSubmit={handleSubmit} className="donate-form">
              <h3>
                {selectedCategory.group === 'bulk'
                  ? `${selectedCategory.name} · ${formatInr(selectedCategory.amount)}`
                  : selectedCategory.group === 'general'
                    ? selectedCategory.name
                    : `Sponsor ${selectedCategory.name}`}
              </h3>
              {error && <div className="error-banner">{error}</div>}
              {statusMessage && <div className="info-banner">{statusMessage}</div>}

              {selectedCategory.group === 'general' && (
                <div className="form-group">
                  <label htmlFor="customAmount">
                    Amount (₹) <span className="required">*</span>
                  </label>
                  <input
                    type="number"
                    id="customAmount"
                    name="customAmount"
                    value={formData.customAmount}
                    onChange={handleChange}
                    placeholder="Enter amount"
                    min="1"
                    required
                    disabled={isLoading || checkoutOpen}
                  />
                  <div className="quick-amount-chips">
                    {QUICK_AMOUNTS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        className={`quick-amount-chip${Number(formData.customAmount) === amt ? ' active' : ''}`}
                        onClick={() => setFormData((prev) => ({ ...prev, customAmount: String(amt) }))}
                        disabled={isLoading || checkoutOpen}
                      >
                        {formatInr(amt)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {selectedCategory.group === 'item' && (() => {
                const maxUnits = getMaxUnits(selectedCategory);
                const currentUnits = parseInt(formData.units) || 1;
                const atMax = maxUnits !== Infinity && currentUnits >= maxUnits;
                return (
                  <div className="form-group units-stepper-group">
                    <div className="units-stepper-row">
                      <label htmlFor="units">Slots</label>
                      <div className={`units-stepper${isLoading || checkoutOpen ? ' disabled' : ''}`}>
                        <button
                          type="button"
                          className="stepper-btn"
                          onClick={() => handleUnitStep(-1)}
                          disabled={isLoading || checkoutOpen || currentUnits <= 1}
                          aria-label="Decrease slots"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          id="units"
                          name="units"
                          className="stepper-input"
                          value={formData.units}
                          onChange={handleUnitChange}
                          min="1"
                          max={maxUnits === Infinity ? undefined : maxUnits}
                          step="1"
                          disabled={isLoading || checkoutOpen}
                          aria-label="Number of slots"
                        />
                        <button
                          type="button"
                          className="stepper-btn"
                          onClick={() => handleUnitStep(1)}
                          disabled={isLoading || checkoutOpen || atMax}
                          aria-label="Increase slots"
                        >
                          +
                        </button>
                      </div>
                      <div className="units-total-pill">
                        <span className="units-total-label">Total</span>
                        <span className="units-total-amount">
                          {formatInr(currentUnits * selectedCategory.amount)}
                        </span>
                        {currentUnits > 1 && (
                          <span className="units-total-breakdown">
                            {currentUnits} × {formatInr(selectedCategory.amount)}
                          </span>
                        )}
                      </div>
                      {maxUnits !== Infinity && (
                        <span className="units-slots-hint">
                          {maxUnits} slot{maxUnits !== 1 ? 's' : ''} left
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}

              {selectedCategory.group === 'bulk' && (
                <div className="info-banner" style={{ marginBottom: '24px' }}>
                  One-time bulk contribution of <strong>{formatInr(selectedCategory.amount)}</strong>{' '}
                  towards KBCA Saraswati Vandana 2027.
                </div>
              )}

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="name">
                    Name <span>(Optional)</span>
                  </label>
                  <input
                    type="text"
                    id="name"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="Your full name"
                    disabled={isLoading || checkoutOpen}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="phone">
                    Phone Number <span>(Optional)</span>
                  </label>
                  <input
                    type="tel"
                    id="phone"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="Your phone number"
                    disabled={isLoading || checkoutOpen}
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="email">
                  Email Address <span>(Optional)</span>
                </label>
                <input
                  type="email"
                  id="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="For payment receipt"
                  disabled={isLoading || checkoutOpen}
                />
              </div>

              <button
                type="submit"
                className="btn-primary donate-submit"
                disabled={isLoading || checkoutOpen || !cashfreeClient}
              >
                {isLoading
                  ? 'Processing...'
                  : `Pay ${
                      selectedCategory.group === 'general'
                        ? formData.customAmount
                          ? formatInr(Number(formData.customAmount))
                          : ''
                        : selectedCategory.group === 'bulk'
                          ? formatInr(selectedCategory.amount)
                          : formatInr((parseInt(formData.units) || 1) * selectedCategory.amount)
                    }`}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Cashfree overlay popup */}
      {checkoutOpen &&
        createPortal(
          <div className="meetup-payment-overlay open">
            <div className="meetup-payment-modal" role="dialog" aria-modal="true" aria-label="Payment checkout">
              <button
                type="button"
                className="meetup-payment-close"
                aria-label="Close payment"
                onClick={() => {
                  setCheckoutOpen(false);
                  setPendingPaymentSessionId(null);
                  setIsLoading(false);
                }}
              >
                ✕
              </button>
              <div className="meetup-checkout-container" ref={checkoutMountRef} />
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export default Donate;
