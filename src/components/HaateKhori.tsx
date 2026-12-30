import { FormEvent, useCallback, useEffect, useState } from 'react';
import logo from '../assets/kbca_white_logo_320.png';
import './Membership.css';
import './HaateKhori.css';
import CashfreeCheckoutOverlay from './CashfreeCheckoutOverlay';
import { useHaateKhoriPayment } from '../hooks/useHaateKhoriPayment';
import {
  ConfirmedBooking,
  FALLBACK_INFO,
  HaateKhoriInfo,
  fetchHaateKhori,
  inr,
} from '../utils/haateKhori';

interface Props {
  userName?: string | null;
  userEmail?: string | null;
  userPhone?: string | null;
}

interface ChildRow {
  name: string;
  age: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const digits = (phone: string) => phone.replace(/\D/g, '');
const childrenLabel = (n: number) => (n === 1 ? '1 child' : `${n} children`);

export default function HaateKhori({ userName, userEmail, userPhone }: Props) {
  const [info, setInfo] = useState<HaateKhoriInfo | null>(null);
  const [offline, setOffline] = useState(false);
  const [parentName, setParentName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [children, setChildren] = useState<ChildRow[]>([{ name: '', age: '' }]);
  const [formError, setFormError] = useState('');
  const [booking, setBooking] = useState<ConfirmedBooking | null>(null);

  const load = useCallback(() => {
    fetchHaateKhori()
      .then((data) => { setInfo(data); setOffline(false); })
      .catch(() => { setInfo((current) => current ?? FALLBACK_INFO); setOffline(true); });
  }, []);

  useEffect(() => {
    document.title = 'Haat-e-Khori · KBCA Saraswati Puja';
    load();
  }, [load]);

  // Fill in what we know about a logged-in parent, without overwriting anything typed.
  useEffect(() => {
    if (userName) setParentName((v) => v || userName);
    if (userEmail) setEmail((v) => v || userEmail);
    if (userPhone) setPhone((v) => v || userPhone);
  }, [userName, userEmail, userPhone]);

  const payment = useHaateKhoriPayment((confirmed) => {
    setBooking(confirmed);
    load();
    window.scrollTo({ top: 0 });
  });

  const data = info ?? FALLBACK_INFO;
  const ages = Array.from({ length: data.max_age - data.min_age + 1 }, (_, i) => data.min_age + i);
  const soldOut = data.seats_left <= 0;
  const canBook = !!info && !offline && data.is_open && !soldOut;
  const maxChildren = Math.max(1, data.seats_left);
  const total = data.fee_per_child * children.length;

  const updateChild = (index: number, change: Partial<ChildRow>) =>
    setChildren((rows) => rows.map((row, i) => (i === index ? { ...row, ...change } : row)));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setFormError('');
    payment.clearError();
    if (!parentName.trim()) return setFormError("Please enter the parent's name.");
    if (!EMAIL.test(email.trim())) return setFormError('Please enter a valid email address. The QR code is sent there.');
    if (digits(phone).length < 10) return setFormError('Please enter a 10-digit phone number.');
    if (children.some((c) => !c.name.trim())) return setFormError("Please enter each child's name.");
    if (children.some((c) => !c.age)) return setFormError("Please choose each child's age.");
    if (children.length > data.seats_left) {
      return setFormError(`Only ${data.seats_left} seat${data.seats_left === 1 ? '' : 's'} left. Please remove a child.`);
    }
    void payment.pay({
      parent_name: parentName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      children: children.map((c) => ({ name: c.name.trim(), age: Number(c.age) })),
    });
  };

  const buttonText = !info ? 'Loading…'
    : offline ? 'Booking is unavailable right now'
    : !data.is_open ? 'Booking opens soon'
    : soldOut ? 'All seats are booked'
    : payment.isBusy ? 'Please wait…'
    : `Pay ${inr(total)}`;

  return (
    <div className="kbm hk">
      <main className="page">
        <div className="container">
          <div className="topnav"><a href="/">← KBCA home</a></div>

          {booking ? (
            <div className="success" aria-live="polite">
              <span className="logo"><img src={logo} alt="KBCA logo" width={112} height={112} /></span>
              <h2>Your <span className="hk-nw">Haat-e-Khori</span> booking is confirmed</h2>
              <p>
                We've emailed the QR code to <strong className="hk-email">{booking.email}</strong>.
                Please show it at the <span className="hk-nw">Haat-e-Khori</span> desk on the morning of Saraswati Puja.
              </p>
              <div className="details">
                <div><span>{booking.children.length === 1 ? 'Child' : 'Children'}</span>
                  <strong>{booking.children.map((c) => `${c.name} (${c.age} yrs)`).join(', ')}</strong></div>
                <div><span>When</span><strong>{data.event.date}, {data.event.time}</strong></div>
                <div><span>Where</span><strong>{data.event.venue}</strong></div>
                <div><span>Paid</span><strong>{inr(booking.amount_paid)}</strong></div>
                <div><span>Booking reference</span><strong className="hk-ref">{booking.order_id}</strong></div>
              </div>
              <p>Can't find the email? Check your spam folder, or contact the KBCA team with your booking reference.</p>
              <a className="btn" href="/">Back to KBCA home</a>
            </div>
          ) : (
            <>
              <header className="hk-head">
                <a className="logo" href="/" aria-label="KBCA home">
                  <img src={logo} alt="Kondapur Bengali Cultural Association logo" width={120} height={120} />
                </a>
                <div>
                  <p className="bn" lang="bn">হাতেখড়ি · সরস্বতী পূজা</p>
                  <h1>Haat-e-Khori</h1>
                  <p className="lead">
                    A child's first letters, written with blessings from Maa Saraswati on the morning of
                    KBCA Saraswati Puja.
                  </p>
                </div>
              </header>

              <div className="hk-grid">
                <aside className="hk-facts" aria-label="About Haat-e-Khori">
                  <dl>
                    <div><dt>When</dt><dd>{data.event.date}<br />{data.event.time}</dd></div>
                    <div><dt>Where</dt><dd>{data.event.venue}</dd></div>
                    <div><dt>For</dt><dd>Children aged {data.min_age} to {data.max_age} years</dd></div>
                    <div><dt>Fee</dt><dd>{inr(data.fee_per_child)} per child<br /><span>Includes a slate and pencil from KBCA</span></dd></div>
                    <div>
                      <dt>Seats</dt>
                      <dd>
                        {!info ? 'Checking seats…'
                          : offline ? `Up to ${data.capacity} children` : soldOut ? 'All seats are booked'
                          : `${data.seats_left} of ${data.capacity} left`}
                      </dd>
                    </div>
                  </dl>
                </aside>

                <form className="hk-form" onSubmit={submit} noValidate>
                  <h2>Book a seat</h2>

                  <h3>Parent's details</h3>
                  <div className="group">
                    <label htmlFor="hk-parent">Full name <span className="req">*</span></label>
                    <input id="hk-parent" autoComplete="name" value={parentName} onChange={(e) => setParentName(e.target.value)} />
                  </div>
                  <div className="row">
                    <div className="group">
                      <label htmlFor="hk-email">Email <span className="req">*</span></label>
                      <input id="hk-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                    </div>
                    <div className="group">
                      <label htmlFor="hk-phone">Phone <span className="req">*</span></label>
                      <input id="hk-phone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
                    </div>
                  </div>

                  <h3>Children</h3>
                  {children.map((child, i) => (
                    <div className="person" key={i}>
                      <div className="hk-child-head">
                        <h4>Child {i + 1}</h4>
                        {children.length > 1 && (
                          <button type="button" className="hk-remove" onClick={() => setChildren((rows) => rows.filter((_, j) => j !== i))}>
                            Remove
                          </button>
                        )}
                      </div>
                      <div className="hk-child-row">
                        <div className="group">
                          <label htmlFor={`hk-child-${i}`}>Child's name <span className="req">*</span></label>
                          <input id={`hk-child-${i}`} value={child.name} onChange={(e) => updateChild(i, { name: e.target.value })} />
                        </div>
                        <div className="group">
                          <label htmlFor={`hk-age-${i}`}>Age <span className="req">*</span></label>
                          <select id={`hk-age-${i}`} value={child.age} onChange={(e) => updateChild(i, { age: e.target.value })}>
                            <option value="">Choose</option>
                            {ages.map((a) => <option key={a} value={a}>{a} years</option>)}
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                  {children.length < maxChildren && (
                    <button type="button" className="hk-add" onClick={() => setChildren((rows) => [...rows, { name: '', age: '' }])}>
                      + Add another child
                    </button>
                  )}

                  <div className="hk-total">
                    <span>{childrenLabel(children.length)} × {inr(data.fee_per_child)}</span>
                    <strong>{inr(total)}</strong>
                  </div>
                  <p className="hk-note">
                    After payment we'll email a QR code{email.trim() ? <> to <strong className="hk-email">{email.trim()}</strong></> : ''}.
                    Show it at the <span className="hk-nw">Haat-e-Khori</span> desk.
                  </p>

                  {(formError || payment.error) && <div className="error" role="alert">{formError || payment.error}</div>}
                  {payment.status && <div className="status" role="status">{payment.status}</div>}
                  <button type="submit" className="btn" disabled={!canBook || payment.isBusy || payment.checkoutOpen}>
                    {buttonText}
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </main>
      <CashfreeCheckoutOverlay isOpen={payment.checkoutOpen} mountRef={payment.mountRef} onClose={payment.closeCheckout} />
    </div>
  );
}
