import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import logo from '../assets/kbca_white_logo_320.png';
import { MATRIX, MATRIX_NOTES, RELATIONS, TIERS } from '../content/membership';
import faqHtml from '../content/membership-faq.html?raw';
import policyHtml from '../content/membership-policy-2027.html?raw';
import { useMembershipPayment } from '../hooks/useMembershipPayment';
import {
  ConfirmedOrder,
  FALLBACK_YEAR,
  MembershipYear,
  MyMemberships,
  PersonInput,
  RegisteredPerson,
  Quote,
  TIER_RANK,
  TierId,
  UPGRADE_WINDOW_DAYS,
  addDays,
  addPermanentPeople,
  removePermanentPerson,
  updatePermanentPerson,
  fetchMine,
  fetchPlans,
  fetchQuote,
  formatDate,
  fullYearPrice,
  inr,
  membersLabel,
  monthName,
  monthsLeft,
  prorate,
  todayIst,
} from '../utils/membership';
import CashfreeCheckoutOverlay from './CashfreeCheckoutOverlay';
import MembershipCards from './MembershipCards';
import './Membership.css';

const PERMANENT_MAX_PEOPLE = 6;
const FAQ_COUNT = faqHtml.split('<details').length - 1;

// Same width as the phone layout in Membership.css
const phoneQuery = window.matchMedia('(max-width:700px)');
const watchPhone = (onChange: () => void) => {
  phoneQuery.addEventListener('change', onChange);
  return () => phoneQuery.removeEventListener('change', onChange);
};
const useIsPhone = () => useSyncExternalStore(watchPhone, () => phoneQuery.matches);
const EMPTY_PERSON: PersonInput = { first_name: '', last_name: '', relation: '' };
const BENEFIT_COUNT = MATRIX.reduce((sum, section) => sum + section.rows.length, 0);
const POLICY_SECTIONS = [...policyHtml.matchAll(/<section id="([^"]+)"><h2>(.*?)<\/h2>/g)].map(([, id, title]) => ({
  id,
  title: title.replace(/<[^>]+>/g, '').replace(/^\d+\.\s*/, ''),
}));

const resize = (people: PersonInput[], length: number): PersonInput[] =>
  Array.from({ length }, (_, i) => people[i] ?? EMPTY_PERSON);

/* ---- Dialog ---- */

function Dialog({ labelledBy, className = '', onClose, children }: {
  labelledBy: string;
  className?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    boxRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      // With two dialogs open, only the top one closes.
      const open = document.querySelectorAll('.kbm .modal');
      if (e.key === 'Escape' && open[open.length - 1] === boxRef.current) onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = overflow;
      opener?.focus();
    };
  }, []);

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${className}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy} tabIndex={-1} ref={boxRef}>
        <button type="button" className="x" aria-label="Close" onClick={onClose}>✕</button>
        {children}
      </div>
    </div>
  );
}

function PolicyDialog({ onClose }: { onClose: () => void }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const goTo = (id: string) => {
    const body = bodyRef.current;
    const section = body?.querySelector<HTMLElement>(`#${id}`);
    if (body && section) body.scrollTo({ top: section.offsetTop - body.offsetTop, behavior: 'smooth' });
  };
  return (
    <Dialog labelledBy="kbm-policy-title" className="pol" onClose={onClose}>
      <div className="phead">
        <h2 id="kbm-policy-title">KBCA Membership Policy 2027</h2>
        <p>Kondapur Bengali Cultural Association · Registration No. 569/2026</p>
      </div>
      <div className="pnav">
        {POLICY_SECTIONS.map((s) => <button type="button" key={s.id} onClick={() => goTo(s.id)}>{s.title}</button>)}
      </div>
      <div className="pbody" ref={bodyRef} dangerouslySetInnerHTML={{ __html: policyHtml }} />
      <div className="pfoot">
        <a className="sbtn" href="/membership/policy" target="_blank" rel="noopener">Open as full page ↗</a>
        <button type="button" className="sbtn go" onClick={onClose}>Close</button>
      </div>
    </Dialog>
  );
}

/** The policy on its own page, for sharing and printing. */
export function MembershipPolicy() {
  return (
    <div className="kbm">
      <main className="page">
        <div className="polpage pol">
          <div className="topnav"><a href="/membership">← Back to membership</a></div>
          <h1>KBCA Membership Policy 2027</h1>
          <p>Kondapur Bengali Cultural Association · Registration No. 569/2026</p>
          <div dangerouslySetInnerHTML={{ __html: policyHtml }} />
        </div>
      </main>
    </div>
  );
}

/* ---- Names of the people covered ---- */

function NameFields({ id, value, primary, onChange }: {
  id: string;
  value: { first_name: string; last_name: string };
  primary?: boolean;
  onChange: (patch: Partial<PersonInput>) => void;
}) {
  return (
    <div className="row">
      <div className="group">
        <label htmlFor={`${id}-first`}>First name <span className="req">*</span></label>
        <input id={`${id}-first`} required maxLength={100} autoComplete={primary ? 'given-name' : 'off'} placeholder="As per Govt ID"
          value={value.first_name} onChange={(e) => onChange({ first_name: e.target.value })} />
      </div>
      <div className="group">
        <label htmlFor={`${id}-last`}>Last name <span className="req">*</span></label>
        <input id={`${id}-last`} required maxLength={100} autoComplete={primary ? 'family-name' : 'off'} placeholder="As per Govt ID"
          value={value.last_name} onChange={(e) => onChange({ last_name: e.target.value })} />
      </div>
    </div>
  );
}

function PeopleFields({ people, firstNumber, onChange }: {
  people: PersonInput[];
  firstNumber: number;
  onChange: (people: PersonInput[]) => void;
}) {
  const update = (index: number, patch: Partial<PersonInput>) =>
    onChange(people.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  return (
    <>
      {people.map((person, i) => {
        const id = `kbm-person-${firstNumber + i}`;
        return (
          <div className="person" key={id}>
            <h4>Person {firstNumber + i}</h4>
            <NameFields id={id} value={person} onChange={(patch) => update(i, patch)} />
            <div className="group">
              <label htmlFor={`${id}-relation`}>Relation to primary member <span className="req">*</span></label>
              <select id={`${id}-relation`} required value={person.relation} onChange={(e) => update(i, { relation: e.target.value })}>
                <option value="">Choose</option>
                {RELATIONS.map((r) => <option key={r}>{r}</option>)}
              </select>
            </div>
          </div>
        );
      })}
    </>
  );
}

const trimmed = (people: PersonInput[]): PersonInput[] =>
  people.map((p) => ({ ...p, first_name: p.first_name.trim(), last_name: p.last_name.trim() }));

const missingPerson = (people: PersonInput[], firstNumber: number): string => {
  const index = trimmed(people).findIndex((p) => !p.first_name || !p.last_name || !p.relation);
  return index < 0 ? '' : `Please complete the name and relation for person ${firstNumber + index}.`;
};

/* ---- Founding and Lifetime Members ---- */

/** One registered person, with Update and Remove. Only Founding and Lifetime Members see this. */
function RegisteredPersonRow({ person, onChanged }: { person: RegisteredPerson; onChanged: () => Promise<void> }) {
  const [draft, setDraft] = useState<PersonInput | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const name = `${person.first_name} ${person.last_name}`;
  const id = `kbm-registered-${person.position}`;

  const run = async (action: () => Promise<unknown>) => {
    setError('');
    setSaving(true);
    try {
      await action();
      setDraft(null);
      await onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const problem = missingPerson([draft], person.position);
    if (problem) {
      setError(problem.replace(`person ${person.position}`, 'this person'));
      return;
    }
    void run(() => updatePermanentPerson(person.position, trimmed([draft])[0]));
  };

  const remove = () => {
    if (window.confirm(`Remove ${name}? Their membership card will stop working.`)) {
      void run(() => removePermanentPerson(person.position));
    }
  };

  if (draft) {
    return (
      <li className="editing">
        <form onSubmit={save} noValidate>
          <NameFields id={id} value={draft} onChange={(patch) => setDraft({ ...draft, ...patch })} />
          <div className="group">
            <label htmlFor={`${id}-relation`}>Relation to primary member <span className="req">*</span></label>
            <select id={`${id}-relation`} required value={draft.relation} onChange={(e) => setDraft({ ...draft, relation: e.target.value })}>
              <option value="">Choose</option>
              {RELATIONS.map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>
          {error && <div className="error" role="alert">{error}</div>}
          <button type="submit" className="btn" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
          {' '}
          <button type="button" className="linkbtn" onClick={() => { setDraft(null); setError(''); }}>Cancel</button>
        </form>
      </li>
    );
  }

  return (
    <li>
      <span>{name} · {person.relation}</span>
      <span className="acts">
        <button type="button" className="linkbtn" disabled={saving} aria-label={`Update ${name}`}
          onClick={() => setDraft({ first_name: person.first_name, last_name: person.last_name, relation: person.relation ?? '' })}>Update</button>
        <button type="button" className="linkbtn" disabled={saving} aria-label={`Remove ${name}`} onClick={remove}>{saving ? 'Removing…' : 'Remove'}</button>
      </span>
      {error && <div className="error" role="alert">{error}</div>}
    </li>
  );
}

function PermanentMemberPanel({ mine, onChanged }: { mine: MyMemberships; onChanged: () => Promise<void> }) {
  const registered = mine.permanent_member_people;
  const room = PERMANENT_MAX_PEOPLE - 1 - registered.length;
  const firstNumber = registered.length + 2; // labels only (Person 2, 3 ...); the server picks card numbers
  const [people, setPeople] = useState<PersonInput[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = missingPerson(people, firstNumber);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setSaving(true);
    try {
      await addPermanentPeople(trimmed(people));
      setPeople([]);
      await onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="panel">
      <h2>You are a {mine.benefits.label}</h2>
      <p>You have every <b>Gold Celebrate</b> benefit, every year, for life. There is nothing to renew or pay.</p>
      <p>Your benefits cover up to <b>{PERMANENT_MAX_PEOPLE} people</b>, including you. Everyone must be registered by name.</p>
      {registered.length > 0 && (
        <ul className="regd">
          {registered.map((p) => (
            <RegisteredPersonRow key={p.position} person={p} onChanged={onChanged} />
          ))}
        </ul>
      )}
      {room > 0 && people.length === 0 && (
        <button type="button" className="btn" onClick={() => setPeople([EMPTY_PERSON])}>Register someone ({room} {room === 1 ? 'place' : 'places'} left)</button>
      )}
      {people.length > 0 && (
        <form onSubmit={submit} noValidate>
          <PeopleFields people={people} firstNumber={firstNumber} onChange={setPeople} />
          {people.length < room && (
            <p><button type="button" className="linkbtn" onClick={() => setPeople([...people, EMPTY_PERSON])}>+ Add another person</button></p>
          )}
          <p>Please check the names. You can update or remove people later.</p>
          {error && <div className="error" role="alert">{error}</div>}
          <button type="submit" className="btn" disabled={saving}>{saving ? 'Saving…' : `Register ${people.length === 1 ? '1 person' : `${people.length} people`}`}</button>
          {' '}
          <button type="button" className="linkbtn" onClick={() => { setPeople([]); setError(''); }}>Cancel</button>
        </form>
      )}
    </div>
  );
}

/* ---- Benefits matrix ---- */

function Matrix() {
  const [phoneOpen, setPhoneOpen] = useState(false); // on a phone the table opens on tap
  const [showAll, setShowAll] = useState(false);
  const [diffOnly, setDiffOnly] = useState(false);
  const isSame = (r: (typeof MATRIX)[number]['rows'][number]) => r[1] === r[2] && r[2] === r[3];
  const sections = MATRIX
    .slice(0, showAll || diffOnly ? undefined : 2)
    .map((s) => ({ ...s, rows: diffOnly ? s.rows.filter((r) => !isSame(r)) : s.rows }))
    .filter((s) => s.rows.length > 0);

  return (
    <>
      <div className="label">Membership benefits matrix</div>
      <button type="button" className="mtog" aria-expanded={phoneOpen} aria-controls="kbm-matrix" onClick={() => setPhoneOpen(!phoneOpen)}>
        Compare all benefits side by side
      </button>
      <div id="kbm-matrix" className={`cmpd${phoneOpen ? ' open' : ''}`}>
        <p className="mnote">All Gold members receive identical privileges regardless of the number of members. Bronze covers the essentials, and Silver adds priority slots and bookings.</p>
        <label className="difftog">
          <input type="checkbox" checked={diffOnly} onChange={(e) => setDiffOnly(e.target.checked)} /> <span>Show only differences</span>
        </label>
        <div className="tw">
          <table className="cmp">
            <thead>
              <tr>
                <th scope="col"><span className="sr">Benefit</span></th>
                {TIERS.map((t) => <th scope="col" key={t.id}><span className={`chip ${t.id}`}>{t.name} {t.alt}</span></th>)}
              </tr>
            </thead>
            {sections.map((section) => (
              <tbody key={section.group}>
                <tr className="grp"><th colSpan={4} scope="colgroup">{section.group}</th></tr>
                {section.rows.map(([label, ...cells]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    {cells.map((v, i) => v === true ? <td key={i} className="yes" aria-label="Included">✓</td>
                      : v === false ? <td key={i} className="no" aria-label="Not included">—</td>
                      : <td key={i}>{v}</td>)}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
        {!diffOnly && (
          <button type="button" className="showall" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Show fewer ▴' : `Show all benefits (${BENEFIT_COUNT}) ▾`}
          </button>
        )}
        <div className="fn">{MATRIX_NOTES.map((note) => <p key={note}>{note}</p>)}</div>
      </div>
    </>
  );
}

/* ---- Page ---- */

interface MembershipProps {
  isLoggedIn: boolean;
  userName: string | null;
  userEmail: string | null;
  userPhone: string | null;
  onOpenLogin: () => void;
  onOpenProfile: () => void;
  onMembershipChanged: () => void;
}

export default function Membership({
  isLoggedIn, userName, userEmail, userPhone, onOpenLogin, onOpenProfile, onMembershipChanged,
}: MembershipProps) {
  const [years, setYears] = useState<MembershipYear[] | null>(null);
  const [plansFailed, setPlansFailed] = useState(false);
  const [yearLabel, setYearLabel] = useState('');
  const [tierId, setTierId] = useState<TierId>('silver');
  const [count, setCount] = useState(1);
  const isPhone = useIsPhone();
  const [benefitsOpen, setBenefitsOpen] = useState(false); // wider screens: all three tiles together
  const [openTier, setOpenTier] = useState<TierId | null>(null); // phone: one tile at a time
  const [allFaqs, setAllFaqs] = useState(false);
  const [mine, setMine] = useState<MyMemberships | null>(null);
  const [mineError, setMineError] = useState('');

  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [wantsToJoin, setWantsToJoin] = useState(false); // pressed Continue before logging in
  const [primary, setPrimary] = useState({ first_name: '', last_name: '' });
  const [phone, setPhone] = useState('');
  const [people, setPeople] = useState<PersonInput[]>([]);
  const [agreed, setAgreed] = useState(false);
  const [formError, setFormError] = useState('');
  const [done, setDone] = useState<ConfirmedOrder | null>(null);

  const today = todayIst();

  const loadMine = useCallback(async () => {
    try {
      setMine(await fetchMine());
      setMineError('');
    } catch (e) {
      setMineError((e as Error).message);
    }
  }, []);

  const payment = useMembershipPayment(isLoggedIn, (order) => {
    setFormOpen(false);
    setDone(order);
    void loadMine();
    onMembershipChanged();
    window.scrollTo({ top: 0 });
  });
  const { clearError } = payment;

  useEffect(() => {
    fetchPlans()
      .then((list) => {
        if (!Array.isArray(list) || list.length === 0) throw new Error('No membership year');
        setYears(list);
      })
      .catch(() => {
        setYears([FALLBACK_YEAR]);
        setPlansFailed(true);
      });
  }, []);

  useEffect(() => {
    setMine(null);
    setMineError('');
    if (isLoggedIn) void loadMine();
  }, [isLoggedIn, loadMine]);

  useEffect(() => {
    const words = (userName || '').trim().split(/\s+/).filter(Boolean);
    const last = words.length > 1 ? words[words.length - 1] : '';
    setPrimary({ first_name: last ? words.slice(0, -1).join(' ') : words.join(' '), last_name: last });
  }, [userName]);

  const openYears = (years ?? []).filter((y) => y.is_open);
  const year =
    openYears.find((y) => y.year === yearLabel)
    ?? openYears[0]
    ?? years?.find((y) => y.starts_on <= today)
    ?? years?.[0]
    ?? FALLBACK_YEAR;

  const isPermanent = mine?.benefits.source === 'founding' || mine?.benefits.source === 'lifetime';
  const isLegacy = mine?.benefits.source === 'yearly' || mine?.benefits.source === 'yearly_individual';
  const current = mine?.memberships.find((m) => m.year === year.year && m.status === 'active') ?? null;
  const currentCount = current?.people.length ?? 0;
  const upgradeUntil = current ? addDays(current.valid_from, UPGRADE_WINDOW_DAYS) : '';
  const isComplete = !!current && current.tier === 'gold'
    && currentCount >= (year.plans.find((p) => p.tier === 'gold')?.max_people ?? 6);
  const canUpgrade = !!current && year.is_open && today <= upgradeUntil && !isComplete;
  const showBuilder = !isPermanent && (!current || canUpgrade);

  // Start an upgrade from what the member already has.
  useEffect(() => {
    if (!current) return;
    setTierId(current.tier);
    setCount(currentCount);
  }, [current?.membership_no, current?.tier, currentCount]);

  const plan = year.plans.find((p) => p.tier === tierId) ?? year.plans[0];
  const tier = TIERS.find((t) => t.id === tierId)!;
  const people_count = Math.min(count, plan.max_people);
  const minCount = Math.max(1, currentCount);
  const added = people_count - minCount + (current ? 0 : minCount - 1);
  const noChange = !!current && current.tier === tierId && added === 0;

  const startsOn = today > year.starts_on ? today : year.starts_on;
  const months = monthsLeft(startsOn, year.ends_on);
  const fullPrice = fullYearPrice(plan, people_count);
  const due = prorate(fullPrice, months);

  // The server's price is the one that counts. An upgrade has no other: it depends on what was paid before.
  useEffect(() => {
    setQuote(null);
    setQuoteError('');
    if (!isLoggedIn || !mine || !year.is_open || !showBuilder || noChange) return;
    let active = true;
    const timer = window.setTimeout(() => {
      fetchQuote(tierId, added, year.year)
        .then((q) => active && setQuote(q))
        .catch((e) => active && setQuoteError((e as Error).message));
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isLoggedIn, mine, year.year, year.is_open, showBuilder, noChange, tierId, added]);

  const openForm = useCallback(() => {
    setPeople((prev) => resize(prev, added));
    setAgreed(false);
    setFormError('');
    clearError();
    setFormOpen(true);
  }, [added, clearError]);

  const onContinue = () => {
    if (!isLoggedIn) {
      setWantsToJoin(true);
      onOpenLogin();
      return;
    }
    openForm();
  };

  // Carry on where they left off after logging in.
  useEffect(() => {
    if (!wantsToJoin || !isLoggedIn) return;
    if (mine && (isPermanent || current)) setWantsToJoin(false); // nothing to buy, or an upgrade to look at first
    else if (quote) {
      setWantsToJoin(false);
      openForm();
    }
  }, [wantsToJoin, isLoggedIn, mine, isPermanent, current, quote, openForm]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quote) return;
    const first_name = primary.first_name.trim();
    const last_name = primary.last_name.trim();
    const digits = phone.replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '');
    const problem =
      (!current && (!first_name || !last_name) && 'Please enter the first and last name of the primary member.')
      || (!userPhone && !/^[6-9]\d{9}$/.test(digits) && 'Please enter a valid 10-digit mobile number.')
      || missingPerson(people, minCount + 1)
      || (!agreed && 'Please confirm the declaration to continue.');
    setFormError(problem || '');
    if (problem) return;
    void payment.pay({
      tier: tierId,
      year: year.year,
      ...(current ? {} : { primary: { first_name, last_name } }),
      additional_people: trimmed(people),
      ...(userPhone ? {} : { phone: digits }),
      accept_policy: agreed,
    });
  };

  const doneMembership = useMemo(
    () => mine?.memberships.find((m) => m.membership_no === done?.membership_no),
    [mine, done],
  );

  const tierButton = (id: TierId, name: string, locked: boolean) => {
    if (locked) return 'Not available';
    if (current?.tier === id) return `✓ Your tier`;
    return id === tierId ? `✓ ${name} selected` : `Choose ${name}`;
  };

  return (
    <>
      <div className="kbm">
        <main className="page">
          <div className="container">
            <div className="topnav">
              <a href="/">← Home</a>
              {isLoggedIn
                ? <button type="button" className="linkbtn" onClick={onOpenProfile}>My profile</button>
                : <button type="button" className="linkbtn" onClick={onOpenLogin}>Already a member? Log in</button>}
            </div>

            {done ? (
              <section className="success" aria-live="polite">
                <span className="logo"><img src={logo} alt="KBCA logo" width={112} height={112} /></span>
                {done.status === 'review' ? (
                  <>
                    <h2>We have your payment</h2>
                    <p>{done.message}</p>
                  </>
                ) : (
                  <>
                    <h2>{done.kind === 'upgrade' ? 'Membership upgraded!' : done.kind === 'renewal' ? 'Thank you for renewing!' : 'Welcome to KBCA!'}</h2>
                    <p>Your membership is registered. We have also emailed you a confirmation.</p>
                    <div className="details">
                      <div><span>Membership</span><strong>{done.tier_name}</strong></div>
                      <div><span>Membership number</span><strong>{done.membership_no}</strong></div>
                      <div><span>Amount paid</span><strong>{inr(done.amount_paid ?? 0)}</strong></div>
                      {done.valid_from && done.valid_until && (
                        <div><span>Valid</span><strong>{formatDate(done.valid_from)} – {formatDate(done.valid_until)}</strong></div>
                      )}
                      {doneMembership?.people.map((p) => (
                        <div key={p.position}>
                          <span>{p.position === 1 ? 'Primary member' : `Person ${p.position}`}</span>
                          <strong>{p.first_name} {p.last_name}{p.relation ? ` · ${p.relation}` : ''}</strong>
                        </div>
                      ))}
                    </div>
                  </>
                )}
                <button type="button" className="btn" onClick={() => setDone(null)}>View {doneMembership && doneMembership.people.length > 1 ? 'our digital cards' : 'my digital card'}</button>
              </section>
            ) : (
              <section>
                <header className="header">
                  <a className="logo" href="/" aria-label="KBCA home">
                    <img src={logo} alt="Kondapur Bengali Cultural Association logo" width={160} height={160} />
                  </a>
                  <div>
                    <p className="bn"><span lang="bn">সদস্যপদ</span></p>
                    <h1>{current || isPermanent ? 'Your KBCA Membership' : 'Become a KBCA Member'}</h1>
                    <p className="tagline">A year of traditions, celebrations and togetherness.</p>
                    <p className="lead">Join the Kondapur Bengali Cultural Association and be part of a vibrant community that celebrates our culture, strengthens our connections and creates lasting memories. Choose the membership that best reflects your way of belonging. Silver and Gold members enjoy preferential pricing for additional members.</p>
                    <p className="motto">Belong <span aria-hidden="true">·</span> Participate <span aria-hidden="true">·</span> Celebrate</p>
                    <p className="polline">Read the membership policy here: <button type="button" className="polink" onClick={() => setPolicyOpen(true)}>KBCA Membership Policy 2027</button></p>
                  </div>
                </header>

                {payment.status && <div className="status" role="status">{payment.status}</div>}
                {payment.error && !formOpen && <div className="error" role="alert">{payment.error}</div>}
                {mineError && <div className="error" role="alert">We couldn't load your membership. {mineError}</div>}

                {mine && mine.cards.length > 0 && <MembershipCards cards={mine.cards} />}

                {mine && isPermanent && <PermanentMemberPanel mine={mine} onChanged={loadMine} />}
                {mine && isLegacy && !current && (
                  <div className="panel">
                    <h2>You are a {mine.benefits.label}</h2>
                    <p>Your membership stays valid until <b>{formatDate(mine.benefits.valid_until!)}</b>, so you don't need to do anything now. To continue after that, choose Bronze, Silver or Gold.</p>
                    <p>You can also join a new tier before then. It costs the normal price, with no credit for your current membership.</p>
                  </div>
                )}
                {current && (
                  <div className="panel">
                    <h2>You are a {current.name} member</h2>
                    <p>Membership number <b>{current.membership_no}</b> · valid until <b>{formatDate(current.valid_until)}</b></p>
                    <ul>{current.people.map((p) => <li key={p.position}>{p.first_name} {p.last_name}{p.relation ? ` · ${p.relation}` : ' · Primary member'}</li>)}</ul>
                    {canUpgrade && <p>Until <b>{formatDate(upgradeUntil)}</b> you can move to a higher tier, add members, or both. You pay only the difference.</p>}
                    {!canUpgrade && !isComplete && today > upgradeUntil && <p>Upgrades closed on {formatDate(upgradeUntil)}, {UPGRADE_WINDOW_DAYS} days after your membership started.</p>}
                  </div>
                )}

                {openYears.length > 1 && !isPermanent && (
                  <>
                    <div className="label">Membership year</div>
                    <div className="years">
                      {openYears.map((y) => (
                        <button type="button" key={y.year} aria-pressed={y.year === year.year} onClick={() => setYearLabel(y.year)}>
                          {formatDate(y.starts_on)} – {formatDate(y.ends_on)}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {showBuilder && <div className="label"><span className="step">1</span> {current ? 'Keep or upgrade your tier' : 'Choose your tier'}</div>}
                {!showBuilder && <div className="label">The three tiers</div>}
                <div className={`tiers${benefitsOpen ? ' open' : ''}`} role={showBuilder ? 'radiogroup' : undefined} aria-label="Tier">
                  {TIERS.map((t) => {
                    const p = year.plans.find((x) => x.tier === t.id);
                    if (!p) return null;
                    const locked = !!current && TIER_RANK[t.id] < TIER_RANK[current.tier];
                    const selected = showBuilder && t.id === tierId;
                    const opened = isPhone ? openTier === t.id : benefitsOpen;
                    const pick = () => {
                      if (!showBuilder || locked) return;
                      setTierId(t.id);
                      setCount(Math.min(count, p.max_people));
                    };
                    return (
                      <div key={t.id} className={`tier ${t.id}${selected ? ' sel' : ''}${showBuilder && locked ? ' off' : ''}${openTier === t.id ? ' opened' : ''}`} onClick={pick}>
                        <span className="rib" aria-hidden="true"><span>{t.ribbon}</span></span><span className="sr">{t.ribbon}</span>
                        <span className="name">{t.name} <i className="sep">|</i> <small>{t.alt}</small></span>
                        <span className="price">{inr(p.primary_fee)} <small>per year</small></span>
                        <span className="from">{p.additional_fee === null ? 'Individual membership only.' : <>{inr(p.additional_fee)} per additional member<span className="wide"> you add</span></>}</span>
                        <ul className="hl">{t.highlights.map((x) => <li key={x}>{x}</li>)}</ul>
                        <ul className="hlm">{t.shortHighlights.map((x) => <li key={x}>{x}</li>)}</ul>
                        <button type="button" className="more" aria-expanded={opened} onClick={(e) => {
                          e.stopPropagation();
                          if (isPhone) setOpenTier(opened ? null : t.id);
                          else setBenefitsOpen(!benefitsOpen);
                        }}>
                          {opened ? 'Hide benefits' : 'All benefits'}
                        </button>
                        {t.intro && <p className="intro">{t.intro}</p>}
                        <div className="perks">
                          {t.perks.map(([group, items]) => (
                            <div key={group}>
                              <p className="pg">{group}</p>
                              <ul>{items.map((x) => <li key={x}>{t.id === 'gold' && people_count === 1 ? x.replace('for up to 2 members', 'for 1 member') : x}</li>)}</ul>
                            </div>
                          ))}
                        </div>
                        {showBuilder && (
                          <button type="button" className="pick2" role="radio" aria-checked={selected} disabled={locked}>{tierButton(t.id, t.name, locked)}</button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {showBuilder && (
                  <>
                    <div className="label"><span className="step">2</span> How many members?</div>
                    <div className="builder">
                      <div className="count">
                        <div className="stepper">
                          <button type="button" className="stp" aria-label="Remove a member" disabled={people_count <= minCount} onClick={() => setCount(people_count - 1)}>−</button>
                          <output className="n" aria-live="polite">{people_count}</output>
                          <button type="button" className="stp" aria-label="Add a member" disabled={people_count >= plan.max_people} onClick={() => setCount(people_count + 1)}>+</button>
                        </div>
                        <p className="cnote">
                          {plan.max_people === 1 ? 'Bronze is an individual membership'
                            : current ? `${currentCount} already registered · up to ${plan.max_people} in total`
                            : `Including you · up to ${plan.max_people - 1} additional members`}
                        </p>
                        <div className="bands">
                          {plan.additional_fee === null ? <span className="on">Individual · {inr(plan.primary_fee)}</span> : (
                            <>
                              <span className="on">Primary member · {inr(plan.primary_fee)}</span>
                              <span className={people_count > 1 ? 'on' : ''}>Each additional · {inr(plan.additional_fee)} <small>(save {inr(plan.primary_fee - plan.additional_fee)})</small></span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className={`summary ${tierId}`}>
                        <span className="what">{tier.name} {tier.alt} · {membersLabel(people_count)}</span>
                        {current ? (
                          noChange ? (
                            <p className="tip">This is what you have now. Choose a higher tier or add a member to see the price.</p>
                          ) : (
                            <>
                              <span className="tot">{quote ? inr(quote.amount) : '…'} <small>to upgrade</small></span>
                              {quote && <p className="tip">{inr(quote.contribution)} from your start date to 31 August, less {inr(quote.already_paid)} already paid.</p>}
                            </>
                          )
                        ) : (
                          <>
                            <span className="tot">{inr(fullPrice)} <small>per year</small></span>
                            {people_count > 1 && plan.additional_fee !== null && (
                              <span className="save">{inr(plan.primary_fee)} + {people_count - 1} × {inr(plan.additional_fee)} · you save {inr((people_count - 1) * (plan.primary_fee - plan.additional_fee))}</span>
                            )}
                            {plan.max_people === 1
                              ? <p className="tip addl">Want to add members? Silver and Gold offer preferential pricing for additional members.</p>
                              : people_count < plan.max_people && plan.additional_fee !== null && <p className="tip addl">Each additional member adds {inr(plan.additional_fee)}, {inr(plan.primary_fee - plan.additional_fee)} less than the primary rate.</p>}
                            {months < 12 && <p className="tip">Joining this month: <b>{inr(due)}</b>, pro-rated for {months} {months === 1 ? 'month' : 'months'}.</p>}
                          </>
                        )}
                        {quoteError && <p className="warn" role="alert">{quoteError}</p>}
                        <button type="button" className="cta" onClick={onContinue}
                          disabled={!years || !year.is_open || noChange || payment.isBusy || (isLoggedIn && !quote)}>
                          {!years ? 'Loading…'
                            : plansFailed ? 'Joining is not available right now'
                            : !year.is_open ? 'Joining opens soon'
                            : current ? 'Continue: Upgrade'
                            : !isLoggedIn ? 'Log in or sign up to join'
                            : `Continue: Register ${people_count} ${people_count === 1 ? 'Member' : 'Members'}`}
                        </button>
                      </div>
                    </div>
                  </>
                )}

                <Matrix />

                <div className="label">Frequently asked questions</div>
                <div id="kbm-faq" className={`faq${allFaqs ? ' all' : ''}`} dangerouslySetInnerHTML={{ __html: faqHtml }} />
                <button type="button" className="mtog faqtog" aria-expanded={allFaqs} aria-controls="kbm-faq" onClick={() => setAllFaqs(!allFaqs)}>
                  {allFaqs ? 'Show fewer questions' : `Show all ${FAQ_COUNT} questions`}
                </button>
              </section>
            )}
          </div>
        </main>

        {formOpen && quote && (
          <Dialog labelledBy="kbm-form-title" onClose={() => !payment.isBusy && setFormOpen(false)}>
            <form onSubmit={submit} noValidate>
              <h2 id="kbm-form-title">{quote.tier_name}</h2>
              <p className="sub">
                {membersLabel(quote.people_count)} · {inr(quote.full_year_price)} for a full year. Every member must be registered.
              </p>
              <div className="period">
                <span>Valid from <b>{formatDate(quote.starts_on)}</b> to <b>{formatDate(quote.ends_on)}</b></span>
                {quote.months_charged < 12 && (
                  <span>Pro-rated for <b>{quote.months_charged} {quote.months_charged === 1 ? 'month' : 'months'}</b> ({monthName(quote.starts_on)} to August): <b>{inr(quote.contribution)}</b> instead of {inr(quote.full_year_price)}</span>
                )}
                {quote.already_paid > 0 && <span>Already paid: <b>{inr(quote.already_paid)}</b></span>}
              </div>

              {!current && (
                <div className="person">
                  <h4>Primary member</h4>
                  <NameFields id="kbm-primary" primary value={primary} onChange={(patch) => setPrimary({ ...primary, ...patch })} />
                  {!userPhone && (
                    <div className="group">
                      <label htmlFor="kbm-phone">Mobile number <span className="req">*</span></label>
                      <input id="kbm-phone" type="tel" required autoComplete="tel" inputMode="numeric" placeholder="10-digit mobile" value={phone} onChange={(e) => setPhone(e.target.value)} />
                    </div>
                  )}
                  <p className="sub">Your account: {userEmail}{userPhone ? ` · ${userPhone}` : ''}</p>
                </div>
              )}
              <PeopleFields people={people} firstNumber={minCount + 1} onChange={setPeople} />

              <label className="check">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                <span>I confirm these details are accurate and agree to follow KBCA's bye-laws and{' '}
                  <button type="button" className="linkbtn" onClick={() => setPolicyOpen(true)}>Membership Policy 2027</button>. Contributions are non-refundable, and registered people cannot be changed later.</span>
              </label>
              {(formError || payment.error) && <div className="error" role="alert">{formError || payment.error}</div>}
              {payment.status && <div className="status" role="status">{payment.status}</div>}
              <button type="submit" className="btn" disabled={payment.isBusy || payment.checkoutOpen}>
                {payment.isBusy ? 'Please wait…' : `Pay ${inr(quote.amount)}`}
              </button>
            </form>
          </Dialog>
        )}
        {policyOpen && <PolicyDialog onClose={() => setPolicyOpen(false)} />}
      </div>

      <CashfreeCheckoutOverlay isOpen={payment.checkoutOpen} mountRef={payment.mountRef} onClose={payment.closeCheckout} />
    </>
  );
}
