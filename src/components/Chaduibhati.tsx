import React, { useEffect, useRef } from 'react';
import calendarIcon from '../assets/calendar.svg';
import celebrationBurstIcon from '../assets/celebration-burst.svg';
import clockIcon from '../assets/clock.svg';
import locationPinIcon from '../assets/location-pin.svg';
import { useChaduibhatiPayment } from '../hooks/useChaduibhatiPayment';
import {
  CHADUIBHATI_EVENT_FALLBACK,
  CHADUIBHATI_MAIN_CURRIES,
  CHADUIBHATI_MEMBER_RATE,
  CHADUIBHATI_MENU,
  CHADUIBHATI_NON_MEMBER_RATE,
  CHADUIBHATI_REGISTRATION_CLOSED,
  CHADUIBHATI_TIER_LABELS,
  CHADUIBHATI_VENUE_MAP_URL,
  formatChaduibhatiCurrySummary,
  sumChaduibhatiCurries,
} from '../utils/chaduibhati';
import { buildQrCodeUrl } from '../utils/cashfree';
import CashfreeCheckoutOverlay from './CashfreeCheckoutOverlay';
import './PublicMuhuratRegistration.css';

interface ChaduibhatiProps {
  isModal?: boolean;
  isOpen?: boolean;
  onClose?: () => void;
  isLoggedIn?: boolean;
  isMember?: boolean;
  onOpenMembership?: () => void;
  onOpenLogin?: () => void;
}

export const Chaduibhati: React.FC<ChaduibhatiProps> = ({
  isModal = false,
  isOpen = true,
  onClose,
  isLoggedIn = false,
  onOpenLogin,
}) => {
  const {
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
    needsTransport,
    setNeedsTransport,
    quote,
    slotsRemaining,
    success,
    chaduibhatiCode,
    isProcessing,
    error,
    statusMessage,
    checkoutOpen,
    checkoutMountRef,
    handleSubmit,
    closeCheckout,
    reset,
  } = useChaduibhatiPayment(isLoggedIn, {
    resumeOnMount: !isModal || isOpen,
    isActive: !isModal || isOpen,
  });

  const wasOpenRef = useRef(isOpen);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isModal) return;
    if (isOpen) {
      wasOpenRef.current = true;
      return;
    }
    if (wasOpenRef.current) {
      const id = setTimeout(() => {
        wasOpenRef.current = false;
        reset();
      }, 500);
      return () => clearTimeout(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isModal, isOpen]);

  useEffect(() => {
    if (!success) return;
    if (drawerRef.current) {
      drawerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (!isModal) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [success, isModal]);

  useEffect(() => {
    if (!isModal || !isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isModal, isOpen, onClose]);

  useEffect(() => {
    const shouldLock = (isModal && isOpen) || checkoutOpen;
    if (!shouldLock) return;

    const originalBodyOverflow = document.body.style.overflow;
    const originalHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = originalBodyOverflow;
      document.documentElement.style.overflow = originalHtmlOverflow;
    };
  }, [isModal, isOpen, checkoutOpen]);

  const event = pricing?.event ?? CHADUIBHATI_EVENT_FALLBACK;
  const memberRate = pricing?.member_rate ?? CHADUIBHATI_MEMBER_RATE;
  const nonMemberRate = pricing?.non_member_rate ?? CHADUIBHATI_NON_MEMBER_RATE;
  const tierSlots = pricing?.discount_slots_by_tier;
  const yearlyIndivSlots = tierSlots?.yearly_individual ?? 1;
  const yearlyFamilySlots = tierSlots?.yearly ?? 4;
  const lifetimeSlots = tierSlots?.lifetime ?? 6;
  const maxPersons = pricing?.max_persons ?? 20;
  const tier = pricing?.tier ?? 'none';
  const isVerifiedMember = isLoggedIn && tier !== 'none';
  const tierLabel = CHADUIBHATI_TIER_LABELS[tier] ?? 'Non-Member';
  const slotsTotal = pricing?.discount_slots_total ?? 0;
  const selectedCurriesTotal = sumChaduibhatiCurries(mainCurries);
  const successCurrySummary = success ? formatChaduibhatiCurrySummary(success) : '';

  const adjustPersons = (delta: number) =>
    setPersons(Math.max(0, Math.min(maxPersons, persons + delta)));

  const adjustChildrenUnder6 = (delta: number) =>
    setChildrenUnder6(Math.max(0, Math.min(maxPersons, childrenUnder6 + delta)));

  const totalOrderAttendees = persons + childrenUnder6;

  const breakdownText = (() => {
    const parts: string[] = [];
    if (quote.discounted > 0) {
      parts.push(`${quote.discounted} × ₹${memberRate} (Member Rate)`);
    }
    if (quote.standard > 0) {
      parts.push(`${quote.standard} × ₹${nonMemberRate} (Standard Rate)`);
    }
    if (childrenUnder6 > 0) {
      parts.push(`${childrenUnder6} × Free (Below 6 Years)`);
    }
    if (parts.length === 0) {
      return 'No attendees selected';
    }
    return parts.join(' + ');
  })();

  const handleClose = () => {
    if (onClose) onClose();
  };

  const content = (
    <div className="meetup-page">
      {/* Header */}
      <div className="meetup-header">
        <div className="meetup-eyebrow">নিবন্ধন · Registration</div>
        <h2 className="meetup-title">চড়ুইভাতি</h2>
        <p className="meetup-desc">
          Join us for <strong>Chaduibhati (চড়ুইভাতি)</strong> — KBCA&apos;s
          annual winter picnic filled with warmth, games, adda, and delicious
          food with the community at <strong>{event.venue}</strong>.
        </p>
        <div className="meetup-meta-strip">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <img src={calendarIcon} alt="" style={{ width: '20px', height: '20px' }} />
            {event.date}
          </span>
          <span className="meetup-meta-dot" />
          <a
            href={CHADUIBHATI_VENUE_MAP_URL}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              color: 'inherit',
              textDecoration: 'underline',
              textUnderlineOffset: '3px',
            }}
          >
            <img src={locationPinIcon} alt="" style={{ width: '20px', height: '20px' }} />
            {event.venue}
          </a>
          <span className="meetup-meta-dot" />
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <img src={clockIcon} alt="" style={{ width: '20px', height: '20px' }} />
            {event.time}
          </span>
        </div>
      </div>

      {!success ? (
        <>
          {/* Pricing strip */}
          <div className="meetup-section">
            <div className="meetup-section-label">Entry Charges</div>
            <div
              className="meetup-pricing-strip"
              style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}
            >
              <div className="meetup-price-card">
                <div className="meetup-price-label">Members</div>
                <div className="meetup-price-age">Above 6 Yrs · Member</div>
                <div className="meetup-price-amount">₹{memberRate}</div>
              </div>
              <div className="meetup-price-card">
                <div className="meetup-price-label">Non-Members</div>
                <div className="meetup-price-age">Above 6 Yrs · Standard</div>
                <div className="meetup-price-amount">₹{nonMemberRate}</div>
              </div>
              <div className="meetup-price-card">
                <div className="meetup-price-label">Below 6 Years</div>
                <div className="meetup-price-age">Children Under 6</div>
                <div className="meetup-price-amount">Free</div>
              </div>
            </div>
            <p
              style={{
                marginTop: '16px',
                marginBottom: '12px',
                fontSize: '0.86rem',
                color: isVerifiedMember ? 'var(--gold)' : 'var(--gold-dim)',
                lineHeight: 1.6,
              }}
            >
              {isVerifiedMember ? (
                slotsRemaining > 0 ? (
                  <>
                    ✓ <strong>{tierLabel}</strong> — you have{' '}
                    <strong>
                      {slotsRemaining} of {slotsTotal}
                    </strong>{' '}
                    discounted ₹{memberRate} slot
                    {slotsRemaining === 1 ? '' : 's'} remaining. Any additional
                    attendees are charged at ₹{nonMemberRate}/person.
                  </>
                ) : (
                  <>
                    ✓ <strong>{tierLabel}</strong> — all {slotsTotal} of your
                    discounted ₹{memberRate} slots have been used.
                    Additional attendees are ₹{nonMemberRate}/person.
                  </>
                )
              ) : isLoggedIn ? (
                <>
                  Only Yearly Individual ({yearlyIndivSlots}{' '}
                  {yearlyIndivSlots === 1 ? 'person' : 'persons'}), Yearly Family ({yearlyFamilySlots}{' '}
                  {yearlyFamilySlots === 1 ? 'person' : 'persons'}), and Lifetime ({lifetimeSlots}{' '}
                  {lifetimeSlots === 1 ? 'person' : 'persons'}) members receive the ₹
                  {memberRate} discounted rate. Non-members are charged
                  ₹{nonMemberRate}/person.
                </>
              ) : (
                <>
                  KBCA members (Yearly Individual: {yearlyIndivSlots}{' '}
                  {yearlyIndivSlots === 1 ? 'person' : 'persons'} · Yearly Family: {yearlyFamilySlots}{' '}
                  {yearlyFamilySlots === 1 ? 'person' : 'persons'} · Lifetime: {lifetimeSlots}{' '}
                  {lifetimeSlots === 1 ? 'person' : 'persons'}) need to <strong>log in</strong>{' '}
                  first to unlock the ₹{memberRate} member rate, or you
                  can register below as a guest at ₹{nonMemberRate}
                  /person.
                </>
              )}
            </p>

            {!isLoggedIn && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  marginTop: '8px',
                }}
              >
                <button
                  type="button"
                  className="nav-cta"
                  onClick={() => {
                    if (onOpenLogin) onOpenLogin();
                  }}
                >
                  Log In for Member Rate
                </button>
              </div>
            )}
          </div>

          {/* Picnic Menu */}
          <div className="meetup-section">
            <div className="meetup-section-label">
              KBCA চড়ুইভাতি ২০২৬ Menu · Sunday, 13th December 2026
            </div>
            <div
              style={{
                borderRadius: '14px',
                border: '1px solid var(--border)',
                background: 'rgba(201,168,76,0.03)',
                padding: '18px 20px',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                gap: '16px 22px',
              }}
            >
              {CHADUIBHATI_MENU.map((section) => (
                <div key={section.course}>
                  <div
                    style={{
                      fontSize: '0.7rem',
                      letterSpacing: '0.16em',
                      textTransform: 'uppercase',
                      color: 'var(--gold)',
                      fontWeight: 600,
                      marginBottom: '8px',
                    }}
                  >
                    {section.course}
                  </div>
                  <ul
                    style={{
                      margin: 0,
                      paddingLeft: '16px',
                      color: 'rgba(250,247,242,0.82)',
                      fontSize: '0.84rem',
                      lineHeight: 1.65,
                    }}
                  >
                    {section.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                    {section.choices && (
                      <li>
                        <span style={{ color: 'var(--cream)' }}>
                          {section.choiceNote || 'Choice of Main Course:'}
                        </span>
                        <ul
                          style={{
                            margin: '4px 0 0',
                            paddingLeft: '16px',
                            color: 'var(--gold)',
                            fontSize: '0.82rem',
                          }}
                        >
                          {section.choices.map((choice, idx) => (
                            <li key={choice}>
                              {choice}
                              {idx < section.choices!.length - 1 ? ' OR' : ''}
                            </li>
                          ))}
                        </ul>
                      </li>
                    )}
                    {section.afterItems &&
                      section.afterItems.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {/* Registration Form */}
          {CHADUIBHATI_REGISTRATION_CLOSED ? (
            <div
              className="meetup-section meetup-form"
              style={{ textAlign: 'center', padding: '36px 24px' }}
            >
              <div className="meetup-section-label">Registration Closed</div>
              <h3 style={{ margin: '8px 0 12px', color: 'var(--gold)' }}>
                Chaduibhati Registrations Are Closed
              </h3>
              <p style={{ opacity: 0.85, maxWidth: '520px', margin: '0 auto' }}>
                Online registrations for Chaduibhati (চড়ুইভাতি) are no longer
                open. If you have already registered, please check your email
                for your entry pass and QR code.
              </p>
            </div>
          ) : (
            <form
              className="meetup-section meetup-form"
              onSubmit={handleSubmit}
            >
              <div className="meetup-section-label">Your Details</div>

              {isLoggedIn ? (
                <div
                  style={{
                    padding: '20px 22px',
                    marginBottom: '28px',
                    borderRadius: '14px',
                    border: '1px solid rgba(201,168,76,0.28)',
                    background:
                      'linear-gradient(135deg, rgba(201,168,76,0.1), rgba(255,255,255,0.02))',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '8px',
                      marginBottom: '12px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '0.7rem',
                        letterSpacing: '0.18em',
                        textTransform: 'uppercase',
                        color: 'var(--gold)',
                        fontWeight: 600,
                      }}
                    >
                      Registering as
                    </span>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        letterSpacing: '0.08em',
                        textTransform: 'uppercase',
                        padding: '3px 10px',
                        borderRadius: '999px',
                        background: isVerifiedMember
                          ? 'rgba(201,168,76,0.2)'
                          : 'rgba(255,255,255,0.08)',
                        border: `1px solid ${isVerifiedMember
                          ? 'rgba(201,168,76,0.45)'
                          : 'rgba(255,255,255,0.15)'
                          }`,
                        color: isVerifiedMember
                          ? 'var(--gold)'
                          : 'rgba(250,247,242,0.75)',
                        fontWeight: 600,
                      }}
                    >
                      {tierLabel}
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gap: '6px',
                      fontSize: '0.95rem',
                      color: 'var(--cream)',
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: '1.05rem' }}>
                      {fullName || 'Member'}
                    </div>
                    {email && (
                      <div style={{ opacity: 0.8, fontSize: '0.88rem' }}>
                        {email}
                      </div>
                    )}
                    {hasSavedPhone && phone && (
                      <div style={{ opacity: 0.8, fontSize: '0.88rem' }}>
                        {phone}
                      </div>
                    )}
                  </div>

                  {!hasSavedPhone && (
                    <div className="form-group" style={{ marginTop: '14px', marginBottom: 0 }}>
                      <label htmlFor="chaduibhati-member-phone">
                        Phone Number (required for payment)
                      </label>
                      <input
                        id="chaduibhati-member-phone"
                        type="tel"
                        inputMode="numeric"
                        placeholder="Enter your 10-digit phone number"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        required
                        disabled={isProcessing}
                      />
                    </div>
                  )}

                  {pricing &&
                    (pricing.already_registered_persons > 0 ||
                      (pricing.already_registered_children_under_6 ?? 0) > 0) && (
                      <div
                        style={{
                          marginTop: '14px',
                          paddingTop: '14px',
                          borderTop: '1px solid rgba(255,255,255,0.08)',
                          fontSize: '0.84rem',
                          color: 'rgba(250,247,242,0.75)',
                        }}
                      >
                        Already registered:{' '}
                        <strong style={{ color: 'var(--gold)' }}>
                          {pricing.already_registered_persons} above 6 yrs
                          {(pricing.already_registered_children_under_6 ?? 0) > 0
                            ? ` · ${pricing.already_registered_children_under_6} below 6 yrs`
                            : ''}
                        </strong>{' '}
                        (₹{pricing.already_paid.toLocaleString('en-IN')} paid). You
                        can register additional attendees below.
                      </div>
                    )}
                </div>
              ) : (
                <>
                  <div className="form-group" style={{ marginBottom: '24px' }}>
                    <label htmlFor="chaduibhati-name">Full Name</label>
                    <input
                      type="text"
                      id="chaduibhati-name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                      disabled={isProcessing}
                      placeholder="Enter your full name"
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: '24px' }}>
                    <label htmlFor="chaduibhati-email">Email Address</label>
                    <input
                      type="email"
                      id="chaduibhati-email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      disabled={isProcessing}
                      placeholder="Enter your email"
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: '24px' }}>
                    <label htmlFor="chaduibhati-phone">Phone Number</label>
                    <input
                      type="tel"
                      id="chaduibhati-phone"
                      inputMode="numeric"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      required
                      disabled={isProcessing}
                      placeholder="Enter your 10-digit phone number"
                    />
                  </div>
                </>
              )}

              <div
                className="meetup-section-label"
                style={{ marginTop: isLoggedIn ? '8px' : '16px' }}
              >
                Select Attendees
              </div>

              <div className="meetup-counter-field">
                <div className="meetup-counter-header">
                  <div>
                    <span className="meetup-counter-label">
                      Number of Attendees (Above 6 Years)
                    </span>
                    <span className="meetup-counter-sub">
                      {isVerifiedMember && slotsRemaining > 0
                        ? `First ${slotsRemaining} at ₹${memberRate} · Additional at ₹${nonMemberRate}`
                        : `₹${nonMemberRate} per person`}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="meetup-counter-btn"
                      onClick={() => adjustPersons(-1)}
                      disabled={persons <= 0 || isProcessing}
                      aria-label="Decrease attendees above 6 years"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      className="meetup-counter-input"
                      value={persons}
                      min={0}
                      max={maxPersons}
                      disabled={isProcessing}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (!isNaN(val)) {
                          setPersons(Math.max(0, Math.min(maxPersons, val)));
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="meetup-counter-btn"
                      onClick={() => adjustPersons(1)}
                      disabled={persons >= maxPersons || isProcessing}
                      aria-label="Increase attendees above 6 years"
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="meetup-counter-rate-tag">
                  {persons > 0
                    ? `${persons} above 6 yrs · ₹${quote.total.toLocaleString('en-IN')}`
                    : '0 attendees above 6 years'}
                </div>
              </div>

              <div className="meetup-counter-field" style={{ marginTop: '14px' }}>
                <div className="meetup-counter-header">
                  <div>
                    <span className="meetup-counter-label">
                      Number of Attendees (Below 6 Years)
                    </span>
                    <span className="meetup-counter-sub">
                      Free Entry · ₹0 per child
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="meetup-counter-btn"
                      onClick={() => adjustChildrenUnder6(-1)}
                      disabled={childrenUnder6 <= 0 || isProcessing}
                      aria-label="Decrease attendees below 6 years"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      className="meetup-counter-input"
                      value={childrenUnder6}
                      min={0}
                      max={maxPersons}
                      disabled={isProcessing}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (!isNaN(val)) {
                          setChildrenUnder6(Math.max(0, Math.min(maxPersons, val)));
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="meetup-counter-btn"
                      onClick={() => adjustChildrenUnder6(1)}
                      disabled={childrenUnder6 >= maxPersons || isProcessing}
                      aria-label="Increase attendees below 6 years"
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="meetup-counter-rate-tag">
                  {childrenUnder6 > 0
                    ? `${childrenUnder6} below 6 yrs · Free (₹0)`
                    : 'Optional — entry is free for children under 6'}
                </div>
              </div>

              {/* Main Course Curry Choice */}
              {totalOrderAttendees > 0 && (
                <div style={{ marginTop: '22px', paddingBottom: '18px', borderBottom: '1px solid var(--border)' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px',
                      flexWrap: 'wrap',
                      marginBottom: '12px',
                    }}
                  >
                    <div>
                      <span className="meetup-counter-label" style={{ marginBottom: '2px' }}>
                        Main Course Preference
                      </span>
                      <span className="meetup-counter-sub">
                        {totalOrderAttendees === 1
                          ? 'Choose 1 main curry for lunch'
                          : `Assign 1 main curry per attendee (${selectedCurriesTotal} of ${totalOrderAttendees} selected)`}
                      </span>
                    </div>
                    <span
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        padding: '4px 10px',
                        borderRadius: '999px',
                        background:
                          selectedCurriesTotal === totalOrderAttendees
                            ? 'rgba(72, 187, 120, 0.16)'
                            : 'rgba(201, 168, 76, 0.12)',
                        color: selectedCurriesTotal === totalOrderAttendees ? '#68d391' : 'var(--gold)',
                        border:
                          selectedCurriesTotal === totalOrderAttendees
                            ? '1px solid rgba(72, 187, 120, 0.35)'
                            : '1px solid rgba(201, 168, 76, 0.3)',
                      }}
                    >
                      {selectedCurriesTotal === totalOrderAttendees
                        ? 'Selection Complete ✓'
                        : `${totalOrderAttendees - selectedCurriesTotal} left to choose`}
                    </span>
                  </div>

                  {totalOrderAttendees === 1 ? (
                    <div
                      role="radiogroup"
                      aria-label="Main Course Preference"
                      style={{ display: 'grid', gap: '10px' }}
                    >
                      {CHADUIBHATI_MAIN_CURRIES.map(({ key, label, tag }) => {
                        const selected = mainCurries[key] === 1;
                        return (
                          <button
                            key={key}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            disabled={isProcessing}
                            onClick={() => selectSingleMainCurry(key)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '12px',
                              width: '100%',
                              padding: '13px 16px',
                              borderRadius: '10px',
                              border: selected
                                ? '1px solid var(--gold)'
                                : '1px solid var(--border)',
                              background: selected
                                ? 'rgba(201, 168, 76, 0.14)'
                                : 'rgba(255, 255, 255, 0.02)',
                              color: 'var(--cream)',
                              cursor: isProcessing ? 'not-allowed' : 'pointer',
                              textAlign: 'left',
                              transition: 'border-color 0.2s, background 0.2s',
                            }}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.9rem', fontWeight: selected ? 600 : 400 }}>
                              <span
                                style={{
                                  width: '16px',
                                  height: '16px',
                                  borderRadius: '50%',
                                  border: selected ? '5px solid var(--gold)' : '1.5px solid rgba(250,247,242,0.4)',
                                  flexShrink: 0,
                                }}
                              />
                              {label}
                            </span>
                            {tag && (
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  letterSpacing: '0.08em',
                                  textTransform: 'uppercase',
                                  padding: '2px 8px',
                                  borderRadius: '999px',
                                  background: 'rgba(72, 187, 120, 0.14)',
                                  color: '#68d391',
                                  border: '1px solid rgba(72, 187, 120, 0.3)',
                                }}
                              >
                                {tag}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gap: '10px' }}>
                      {CHADUIBHATI_MAIN_CURRIES.map(({ key, label, tag }) => {
                        const count = mainCurries[key];
                        const canIncrement = selectedCurriesTotal < totalOrderAttendees;
                        return (
                          <div
                            key={key}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '12px',
                              padding: '10px 14px',
                              borderRadius: '10px',
                              border: count > 0 ? '1px solid rgba(201,168,76,0.45)' : '1px solid var(--border)',
                              background: count > 0 ? 'rgba(201,168,76,0.08)' : 'rgba(255,255,255,0.02)',
                            }}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.88rem', color: 'var(--cream)' }}>
                              {label}
                              {tag && (
                                <span
                                  style={{
                                    fontSize: '0.65rem',
                                    letterSpacing: '0.08em',
                                    textTransform: 'uppercase',
                                    padding: '2px 7px',
                                    borderRadius: '999px',
                                    background: 'rgba(72, 187, 120, 0.14)',
                                    color: '#68d391',
                                    border: '1px solid rgba(72, 187, 120, 0.3)',
                                  }}
                                >
                                  {tag}
                                </span>
                              )}
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center' }}>
                              <button
                                type="button"
                                className="meetup-counter-btn"
                                style={{ width: '34px', height: '34px', fontSize: '1.1rem', opacity: count === 0 ? 0.4 : 1 }}
                                onClick={() => adjustMainCurry(key, -1)}
                                disabled={count === 0 || isProcessing}
                                aria-label={`Decrease ${label}`}
                              >
                                −
                              </button>
                              <span
                                className="meetup-counter-input"
                                style={{
                                  width: '44px',
                                  height: '34px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: '0.92rem',
                                }}
                              >
                                {count}
                              </span>
                              <button
                                type="button"
                                className="meetup-counter-btn"
                                style={{ width: '34px', height: '34px', fontSize: '1.1rem', opacity: !canIncrement ? 0.4 : 1 }}
                                onClick={() => adjustMainCurry(key, 1)}
                                disabled={!canIncrement || isProcessing}
                                aria-label={`Increase ${label}`}
                              >
                                +
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Transport preference (mandatory) */}
              <div style={{ marginTop: '22px', paddingBottom: '18px', borderBottom: '1px solid var(--border)' }}>
                <div style={{ marginBottom: '12px' }}>
                  <span className="meetup-counter-label" style={{ marginBottom: '2px' }}>
                    Do you need transport? <span style={{ color: '#ff6b6b' }}>*</span>
                  </span>
                  <span className="meetup-counter-sub">
                    Mandatory — helps us plan group transport to Samrat Farms
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  {[
                    { value: true, label: 'Yes, I need transport' },
                    { value: false, label: 'No, I will arrange my own' },
                  ].map((option) => {
                    const selected = needsTransport === option.value;
                    return (
                      <button
                        key={String(option.value)}
                        type="button"
                        disabled={isProcessing}
                        onClick={() => setNeedsTransport(option.value)}
                        style={{
                          padding: '12px 14px',
                          borderRadius: '10px',
                          border: selected
                            ? '1.5px solid var(--gold)'
                            : '1px solid rgba(255,255,255,0.14)',
                          background: selected
                            ? 'rgba(201,168,76,0.16)'
                            : 'rgba(255,255,255,0.03)',
                          color: selected ? 'var(--gold)' : 'var(--cream)',
                          fontWeight: selected ? 600 : 400,
                          fontSize: '0.88rem',
                          cursor: isProcessing ? 'not-allowed' : 'pointer',
                          textAlign: 'center',
                          transition: 'all 0.2s ease',
                        }}
                      >
                        {selected ? `✓ ${option.label}` : option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live total */}
              <div className="meetup-total">
                <div className="meetup-total-left">
                  <div className="meetup-total-label">Total Payable</div>
                  <div className="meetup-total-breakdown">
                    {totalOrderAttendees} {totalOrderAttendees === 1 ? 'attendee' : 'attendees'} ·{' '}
                    {breakdownText}
                  </div>
                </div>
                <div className="meetup-total-amount">
                  {persons === 0 && childrenUnder6 > 0
                    ? 'Free'
                    : `₹${quote.total.toLocaleString('en-IN')}`}
                </div>
              </div>

              {statusMessage && (
                <div
                  style={{
                    color: 'var(--gold)',
                    marginTop: '12px',
                    textAlign: 'center',
                    fontSize: '0.9rem',
                  }}
                >
                  {statusMessage}
                </div>
              )}

              {error && (
                <div
                  className="meetup-error"
                  style={{
                    color: '#ff6b6b',
                    marginTop: '12px',
                    textAlign: 'center',
                  }}
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="btn-primary meetup-submit"
                disabled={isProcessing || checkoutOpen || totalOrderAttendees < 1 || needsTransport === null}
              >
                {isProcessing
                  ? persons === 0
                    ? 'Completing registration…'
                    : 'Opening payment…'
                  : persons === 0
                    ? 'Complete Free Registration'
                    : `Pay ₹${quote.total.toLocaleString('en-IN')}`}
              </button>

              <p className="meetup-footnote">
                {persons === 0
                  ? 'Children below 6 years enter free — no payment required.'
                  : 'Payments are securely processed by Cashfree. UPI, Credit/Debit Cards, and Netbanking accepted.'}
              </p>
            </form>
          )}
        </>
      ) : (
        <div className="meetup-success">
          <div className="meetup-success-icon">
            <img
              src={celebrationBurstIcon}
              alt="Success"
              style={{ width: '40px', height: '40px' }}
            />
          </div>
          <div className="meetup-eyebrow" style={{ justifyContent: 'center' }}>
            সফল · Success
          </div>
          <h2 className="meetup-success-title">
            You&apos;re on the <em>List!</em>
          </h2>
          <p className="meetup-success-desc">
            {`${event.venue} · ${event.date} · ${[
              success.order_persons > 0
                ? `${success.order_persons} above 6 yrs`
                : null,
              success.order_children_under_6 > 0
                ? `${success.order_children_under_6} below 6 yrs`
                : null,
            ]
              .filter(Boolean)
              .join(' · ')} · ${Number(success.order_amount) === 0 ? 'Free (₹0.00)' : `₹${Number(success.order_amount).toFixed(2)}`}`}
          </p>

          <div
            style={{
              marginTop: '24px',
              width: 'min(100%, 560px)',
              marginLeft: 'auto',
              marginRight: 'auto',
              padding: '20px 22px',
              borderRadius: '18px',
              border: '1px solid var(--border-strong)',
              background:
                'linear-gradient(135deg, rgba(255,215,130,0.12), rgba(250,247,242,0.03))',
              boxShadow: '0 10px 30px rgba(0,0,0,0.2)',
            }}
          >
            <div
              style={{
                fontSize: '0.72rem',
                letterSpacing: '0.22em',
                textTransform: 'uppercase',
                color: 'var(--gold)',
                marginBottom: '14px',
                fontWeight: 700,
              }}
            >
              Registration details
            </div>
            <div
              style={{
                display: 'grid',
                gap: '10px',
                textAlign: 'left',
                color: 'var(--cream)',
                fontSize: '0.95rem',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  paddingBottom: '8px',
                  borderBottom: '1px solid rgba(255,215,130,0.14)',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--gold-dim)' }}>
                  <img src={locationPinIcon} alt="" style={{ width: '16px', height: '16px', flexShrink: 0 }} />
                  Venue
                </span>
                <strong style={{ textAlign: 'right' }}>
                  <a
                    href={CHADUIBHATI_VENUE_MAP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      color: 'var(--gold)',
                      textDecoration: 'underline',
                      textUnderlineOffset: '3px',
                    }}
                  >
                    {event.venue} ↗
                  </a>
                </strong>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  paddingBottom: '8px',
                  borderBottom: '1px solid rgba(255,215,130,0.14)',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--gold-dim)' }}>
                  <img src={calendarIcon} alt="" style={{ width: '16px', height: '16px', flexShrink: 0 }} />
                  Date
                </span>
                <strong style={{ textAlign: 'right' }}>{event.date}</strong>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  paddingBottom: '8px',
                  borderBottom: '1px solid rgba(255,215,130,0.14)',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--gold-dim)' }}>
                  <img src={clockIcon} alt="" style={{ width: '16px', height: '16px', flexShrink: 0 }} />
                  Time
                </span>
                <strong style={{ textAlign: 'right' }}>{event.time}</strong>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  paddingBottom: '8px',
                  borderBottom: '1px solid rgba(255,215,130,0.14)',
                }}
              >
                <span style={{ color: 'var(--gold-dim)' }}>Attendees (Above 6 Years)</span>
                <strong style={{ textAlign: 'right' }}>{success.order_persons}</strong>
              </div>
              {success.order_children_under_6 > 0 && (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    paddingBottom: '8px',
                    borderBottom: '1px solid rgba(255,215,130,0.14)',
                  }}
                >
                  <span style={{ color: 'var(--gold-dim)' }}>
                    Attendees (Below 6 Years · Free)
                  </span>
                  <strong style={{ textAlign: 'right' }}>{success.order_children_under_6}</strong>
                </div>
              )}
              {successCurrySummary && (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    paddingBottom: '8px',
                    borderBottom: '1px solid rgba(255,215,130,0.14)',
                  }}
                >
                  <span style={{ color: 'var(--gold-dim)' }}>Main Course</span>
                  <strong style={{ textAlign: 'right' }}>
                    {successCurrySummary}
                  </strong>
                </div>
              )}
              {typeof success.needs_transport === 'boolean' && (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    paddingBottom: '8px',
                    borderBottom: '1px solid rgba(255,215,130,0.14)',
                  }}
                >
                  <span style={{ color: 'var(--gold-dim)' }}>Transport Required</span>
                  <strong style={{ textAlign: 'right' }}>
                    {success.needs_transport ? 'Yes' : 'No'}
                  </strong>
                </div>
              )}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <span style={{ color: 'var(--gold-dim)' }}>Amount paid</span>
                <strong style={{ color: 'var(--gold)', textAlign: 'right' }}>
                  {Number(success.order_amount) === 0
                    ? 'Free (₹0.00)'
                    : `₹${Number(success.order_amount).toFixed(2)}`}
                </strong>
              </div>
              {chaduibhatiCode && (
                <div
                  style={{
                    paddingTop: '8px',
                    borderTop: '1px solid rgba(255,215,130,0.14)',
                    display: 'flex',
                    justifyContent: 'center',
                  }}
                >
                  <div className="meetup-qr-card">
                    <img
                      src={buildQrCodeUrl(chaduibhatiCode)}
                      alt="Chaduibhati QR"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          <div
            style={{
              marginTop: '20px',
              padding: '12px 16px',
              borderRadius: '10px',
              background: 'rgba(255,215,130,0.07)',
              border: '1px solid rgba(255,215,130,0.2)',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              fontSize: '0.85rem',
              color: 'var(--cream)',
              textAlign: 'left',
            }}
          >
            <span style={{ fontSize: '1.1rem' }}>✉️</span>
            <span>
              A confirmation with your QR code has been sent to{' '}
              <strong style={{ color: 'var(--gold)' }}>
                {email || 'your registered email'}
              </strong>
              . Please check your inbox (and spam folder).
            </span>
          </div>

          <div style={{ marginTop: '32px' }}>
            {isModal ? (
              <button
                className="btn-ghost"
                onClick={handleClose}
                style={{ fontSize: '0.82rem', padding: '12px 40px' }}
              >
                Close
              </button>
            ) : (
              <a
                href="/"
                className="btn-primary"
                style={{ display: 'inline-block', textDecoration: 'none' }}
              >
                Go to Homepage
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );

  if (isModal) {
    return (
      <>
        <div
          className={`meetup-backdrop ${isOpen ? 'open' : ''}`}
          onClick={handleClose}
          aria-hidden="true"
        />
        <div
          ref={drawerRef}
          className={`meetup-drawer ${isOpen ? 'open' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-label="Chaduibhati Registration"
        >
          <button
            className="meetup-close"
            onClick={handleClose}
            aria-label="Close"
          />
          {content}
        </div>
        <CashfreeCheckoutOverlay
          isOpen={checkoutOpen}
          mountRef={checkoutMountRef}
          onClose={closeCheckout}
        />
      </>
    );
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--ink, #0b0c10)',
        padding: '48px 16px 72px',
      }}
    >
      <div style={{ maxWidth: '820px', margin: '0 auto' }}>{content}</div>
      <CashfreeCheckoutOverlay
        isOpen={checkoutOpen}
        mountRef={checkoutMountRef}
        onClose={closeCheckout}
      />
    </div>
  );
};
