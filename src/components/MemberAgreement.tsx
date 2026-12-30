import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../api';
import policyHtml from '../content/membership-policy-2027.html?raw';
import { AGREEMENT_TERMS, AGREEMENT_VERSION } from '../content/memberAgreement';
import './Membership.css';
import './MemberAgreement.css';

/**
 * Shown once to every active member until they accept the current Member Agreement.
 * It can't be closed: the only ways out are accepting or logging out.
 */
export default function MemberAgreement({
  userName,
  onAccepted,
  onLogout,
}: {
  userName: string | null;
  onAccepted: () => void;
  onLogout: () => void;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [readToEnd, setReadToEnd] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const checkScrolled = useCallback(() => {
    const body = bodyRef.current;
    if (body && body.scrollTop + body.clientHeight >= body.scrollHeight - 24) setReadToEnd(true);
  }, []);

  useEffect(() => {
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    boxRef.current?.focus();
    checkScrolled(); // a tall screen may show it all at once
    return () => {
      document.documentElement.style.overflow = overflow;
    };
  }, [checkScrolled]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreed || saving) return;
    setSaving(true);
    setError('');
    try {
      const res = await apiFetch('/memberships/agreement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: AGREEMENT_VERSION, accepted: true }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(typeof data?.detail === 'string' ? data.detail : 'Could not save your acceptance. Please try again.');
      }
      onAccepted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your acceptance. Please try again.');
      setSaving(false);
    }
  };

  const name = (userName || '').trim();

  return (
    <div className="kbm agr">
      <div className="overlay">
        <div className="modal pol" role="dialog" aria-modal="true" aria-labelledby="agr-title" aria-describedby="agr-intro" tabIndex={-1} ref={boxRef}>
          <div className="phead">
            <h2 id="agr-title">KBCA Member Agreement</h2>
            <p id="agr-intro">
              Before you continue, please read the agreement and the KBCA Membership Policy 2027, then accept them.
              You only need to do this once.
            </p>
          </div>

          <div className="pbody" ref={bodyRef} onScroll={checkScrolled}>
            <section>
              <h2>Member Agreement</h2>
              <p>As a member of Kondapur Bengali Cultural Association (Registration No. 569/2026), I agree that:</p>
              <ol className="agr-terms">
                {AGREEMENT_TERMS.map(([title, text]) => (
                  <li key={title}><b>{title}.</b> {text}</li>
                ))}
              </ol>
            </section>
            <div className="agr-policy" dangerouslySetInnerHTML={{ __html: policyHtml }} />
          </div>

          <form className="agr-foot" onSubmit={submit}>
            {!readToEnd && <p className="agr-hint">Scroll to the end of the agreement to continue.</p>}
            <label className={`agr-check${readToEnd ? '' : ' off'}`}>
              <input
                type="checkbox"
                checked={agreed}
                disabled={!readToEnd}
                onChange={(e) => setAgreed(e.target.checked)}
              />
              <span>
                I{name ? <>, <b>{name}</b>,</> : ''} have read and agree to the KBCA Member Agreement and the
                KBCA Membership Policy 2027.
              </span>
            </label>
            {error && <p className="agr-error" role="alert">{error}</p>}
            <div className="agr-actions">
              <button type="button" className="sbtn" onClick={onLogout}>Log out</button>
              <button type="submit" className="sbtn go" disabled={!agreed || saving}>
                {saving ? 'Saving…' : 'Accept and continue'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
