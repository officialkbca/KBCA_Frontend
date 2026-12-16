import { useEffect, useState } from 'react';
import { apiFetch } from '../api';
import {
  savePersonalProfileCookies,
  getUserInfoCookie,
  saveUserInfoCookie,
} from '../utils/cookies';
import { formatBijoyaCurrySummary } from '../utils/bijoya';
import { CHADUIBHATI_VENUE_MAP_URL, formatChaduibhatiCurrySummary } from '../utils/chaduibhati';
import { buildQrCodeUrl } from '../utils/cashfree';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLogout: () => void;
  onOpenMembershipRegistration: (isUpgrade?: boolean) => void;
  userPicture?: string | null;
}

interface UserProfile {
  email: string;
  full_name: string;
  phone: string | null;
  address: string | null;
  birthday?: string | null;
  picture_url?: string | null;
  founding_member?: boolean;
  yearly_membership?: boolean;
  yearly_individual_membership?: boolean;
  lifetime_membership?: boolean;
  executive_role?: string | null;
  bijoya_registration_status?: boolean;
  bijoya_registered_persons?: number;
  bijoya_registered_children_under_6?: number;
  bijoya_discounted_persons?: number;
  bijoya_mutton_curry?: number;
  bijoya_chicken_kosha?: number;
  bijoya_chhanar_dalna?: number;
  bijoya_amount_paid?: number;
  bijoya_code?: string | null;
  chaduibhati_registration_status?: boolean;
  chaduibhati_registered_persons?: number;
  chaduibhati_registered_children_under_6?: number;
  chaduibhati_discounted_persons?: number;
  chaduibhati_mutton_curry?: number;
  chaduibhati_chicken_curry?: number;
  chaduibhati_chanar_dalna?: number;
  chaduibhati_needs_transport?: boolean | null;
  chaduibhati_amount_paid?: number;
  chaduibhati_code?: string | null;
}

type Tab = 'info' | 'bookings' | 'notifications';

const tabStyle = (active: boolean): React.CSSProperties => ({
  flex: 1,
  padding: '12px 0 10px',
  background: 'transparent',
  border: 'none',
  borderBottom: active ? '2px solid var(--gold)' : '2px solid transparent',
  color: active ? 'var(--gold)' : 'rgba(250,247,242,0.35)',
  fontFamily: "'DM Sans', sans-serif",
  fontSize: '0.62rem',
  letterSpacing: '0.16em',
  textTransform: 'uppercase',
  fontWeight: active ? 600 : 400,
  cursor: 'pointer',
  transition: 'all 0.2s ease',
});

const fieldRowStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
  paddingBottom: '16px',
  borderBottom: '1px solid var(--border)',
  marginBottom: '16px',
};

const fieldLabelStyle: React.CSSProperties = {
  fontSize: '0.7rem',
  textTransform: 'uppercase',
  letterSpacing: '0.15em',
  color: 'var(--gold-dim)',
  fontFamily: "'DM Sans', sans-serif",
};

const fieldValueStyle: React.CSSProperties = {
  fontSize: '0.95rem',
  color: 'var(--cream)',
  fontFamily: "'DM Sans', sans-serif",
  fontWeight: 300,
};

const badgeStyle = (gradient: string, textColor: string): React.CSSProperties => ({
  background: gradient,
  color: textColor,
  padding: '4px 10px',
  borderRadius: '600px',
  fontSize: '0.6rem',
  fontWeight: 600,
  letterSpacing: '0.05em',
  whiteSpace: 'nowrap',
  fontFamily: "'DM Sans', sans-serif",
});

export default function UserProfileModal({ isOpen, onClose, onLogout, onOpenMembershipRegistration, userPicture }: UserProfileModalProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<Tab>('info');

  const [isEditingBirthday, setIsEditingBirthday] = useState(false);
  const [birthDay, setBirthDay] = useState('');
  const [birthMonth, setBirthMonth] = useState('');
  const [savingBirthday, setSavingBirthday] = useState(false);

  const [isEditingPhone, setIsEditingPhone] = useState(false);
  const [inputPhone, setInputPhone] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  // Fetch user data when opened
  useEffect(() => {
    if (isOpen) {
      setError('');

      // 1. Pre-fill profile state INSTANTLY from cookies (zero delay!)
      const cached = getUserInfoCookie();
      const hasCachedInfo = Boolean(cached && (cached.email || cached.full_name));

      if (hasCachedInfo) {
        setProfile(prev => ({
          ...(prev || {}),
          ...cached,
        } as UserProfile));
        setLoading(false);
      } else if (!profile) {
        // Only show spinner if there is NO cached data at all
        setLoading(true);
      }

      // 2. Always fetch fresh profile & booking passes from backend in background
      apiFetch('/me')
        .then(res => {
          if (!res.ok) throw new Error('Failed to fetch profile data');
          return res.json();
        })
        .then(data => {
          setProfile(data);
          savePersonalProfileCookies({
            phone: data.phone,
            address: data.address,
            birthday: data.birthday,
          });
          saveUserInfoCookie({
            email: data.email,
            full_name: data.full_name,
            phone: data.phone,
            address: data.address,
            birthday: data.birthday,
            picture_url: data.picture_url,
            founding_member: Boolean(data.founding_member),
            yearly_membership: Boolean(data.yearly_membership),
            yearly_individual_membership: Boolean(data.yearly_individual_membership),
            lifetime_membership: Boolean(data.lifetime_membership),
            executive_role: data.executive_role,
          });
        })
        .catch(err => {
          if (!hasCachedInfo && !profile) {
            setError(err.message || 'Error fetching profile data');
          }
        })
        .finally(() => setLoading(false));
    }
  }, [isOpen]);

  const handleSaveBirthday = async () => {
    if (!birthDay || !birthMonth) return;
    setSavingBirthday(true);
    try {
      const monthMap: Record<string, string> = {
        'January': '01', 'February': '02', 'March': '03', 'April': '04',
        'May': '05', 'June': '06', 'July': '07', 'August': '08',
        'September': '09', 'October': '10', 'November': '11', 'December': '12'
      };
      // Use 2000 as dummy year since we only collect day and month
      const birthdayStr = `2000-${monthMap[birthMonth]}-${birthDay}`;

      const res = await apiFetch('/me/birthday', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ birthday: birthdayStr })
      });
      if (!res.ok) {
        const errorText = await res.text().catch(() => '');
        console.error('API Error saving birthday:', res.status, errorText);
        throw new Error(`Failed to save birthday: ${errorText || res.statusText}`);
      }
      setProfile(prev => prev ? { ...prev, birthday: birthdayStr } : prev);
      savePersonalProfileCookies({ birthday: birthdayStr });
      saveUserInfoCookie({ birthday: birthdayStr });
      setIsEditingBirthday(false);
    } catch (err: any) {
      console.error('Error saving birthday:', err);
      alert(`Failed to save birthday: ${err.message || 'Please try again.'}`);
    } finally {
      setSavingBirthday(false);
    }
  };

  const handleSavePhone = async () => {
    if (!inputPhone || inputPhone.length !== 10) {
      alert("Please enter a valid 10-digit phone number.");
      return;
    }
    setSavingPhone(true);
    try {
      const res = await apiFetch('/me/phone', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: inputPhone })
      });
      if (!res.ok) {
        const errorText = await res.text().catch(() => '');
        console.error('API Error saving phone:', res.status, errorText);
        throw new Error(`Failed to save phone: ${errorText || res.statusText}`);
      }
      setProfile(prev => prev ? { ...prev, phone: inputPhone } : prev);
      savePersonalProfileCookies({ phone: inputPhone });
      saveUserInfoCookie({ phone: inputPhone });
      setIsEditingPhone(false);
    } catch (err: any) {
      console.error('Error saving phone:', err);
      alert(`Failed to save phone: ${err.message || 'Please try again.'}`);
    } finally {
      setSavingPhone(false);
    }
  };

  const isMember = profile && (
    profile.founding_member ||
    profile.lifetime_membership ||
    profile.yearly_membership ||
    profile.yearly_individual_membership
  );


  if (!isOpen && !profile) return null;

  return (
    <section className={`become-member ${isOpen ? 'open' : ''}`}>
      <div className="become-member-content profile-modal">
        <button className="close-btn" onClick={onClose} aria-label="Close profile" />

        <div className="become-member-inner">

          {/* -- Profile Picture Avatar -- */}
          {(profile?.picture_url || userPicture) && (
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '14px' }}>
              <div
                style={{
                  width: '68px',
                  height: '68px',
                  borderRadius: '50%',
                  padding: '2px',
                  border: '1.5px solid var(--gold)',
                  boxShadow: '0 4px 16px rgba(0, 0, 0, 0.4)',
                  overflow: 'hidden',
                  background: 'var(--ink)'
                }}
              >
                <img
                  src={profile?.picture_url || userPicture || ''}
                  alt={profile?.full_name || 'User Profile'}
                  referrerPolicy="no-referrer"
                  style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover', display: 'block' }}
                />
              </div>
            </div>
          )}

          {/* -- Header -- */}
          <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: '2rem', fontWeight: 300, color: 'var(--cream)', marginBottom: '4px', textAlign: 'center' }}>
            User <em>Profile</em>
          </h2>
          {profile && (
            <p style={{ textAlign: 'center', fontSize: '0.78rem', color: 'rgba(250,247,242,0.35)', fontFamily: "'DM Sans', sans-serif", margin: '0' }}>
              {profile.email}
            </p>
          )}

          {/* -- Tabs -- */}
          <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', margin: '24px 0 0' }}>

            {/* Info */}
            <button style={tabStyle(activeTab === 'info')} onClick={() => setActiveTab('info')}>
              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                Info
              </span>
            </button>

            {/* Bookings */}
            <button style={tabStyle(activeTab === 'bookings')} onClick={() => setActiveTab('bookings')}>
              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                Bookings
              </span>
            </button>

            {/* Notifications */}
            <button style={tabStyle(activeTab === 'notifications')} onClick={() => setActiveTab('notifications')}>
              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                Alerts
              </span>
            </button>

          </div>


          {/* -- Loading / Error -- */}
          {loading && (
            <div style={{ padding: '40px 0' }}>
              <div className="app-loader"></div>
            </div>
          )}
          {error && (
            <p style={{ color: '#e05a5a', textAlign: 'center', padding: '40px 0', fontFamily: "'DM Sans', sans-serif", fontSize: '0.85rem' }}>
              {error}
            </p>
          )}

          {/* -- Tab Content -- */}
          {!loading && !error && profile && (
            <div style={{ paddingTop: '28px' }}>

              {/* INFO TAB */}
              {activeTab === 'info' && (
                <div>
                  {/* Name row — plain, no badges */}
                  <div style={fieldRowStyle}>
                    <span style={fieldLabelStyle}>Full Name</span>
                    <span style={{ ...fieldValueStyle, marginTop: '4px', display: 'block' }}>{profile.full_name}</span>
                  </div>

                  {/* Phone */}
                  <div style={fieldRowStyle}>
                    <span style={fieldLabelStyle}>Phone</span>
                    {profile.phone ? (
                      <span style={fieldValueStyle}>{profile.phone}</span>
                    ) : isEditingPhone ? (
                      <div style={{ display: 'flex', gap: '12px', marginTop: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <input
                          type="tel"
                          placeholder="10-digit mobile number"
                          value={inputPhone}
                          onChange={e => {
                            const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                            setInputPhone(val);
                          }}
                          onFocus={e => e.target.select()}
                          style={{ flex: 1, minWidth: '200px', padding: '10px 12px', background: 'rgba(201, 168, 76, 0.05)', border: '1px solid var(--border)', color: 'var(--gold)', borderRadius: '6px', fontSize: '0.95rem', outline: 'none', fontFamily: "'DM Sans', sans-serif" }}
                        />
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            onClick={handleSavePhone}
                            disabled={savingPhone || inputPhone.length !== 10}
                            style={{
                              padding: '10px 20px', background: 'var(--gold)', color: '#000', border: 'none', borderRadius: '6px', fontSize: '0.85rem', fontWeight: 600, cursor: (savingPhone || inputPhone.length !== 10) ? 'not-allowed' : 'pointer', opacity: (savingPhone || inputPhone.length !== 10) ? 0.6 : 1, transition: 'all 0.2s'
                            }}
                          >
                            {savingPhone ? 'Saving\u2026' : 'Save'}
                          </button>
                          <button
                            onClick={() => { setIsEditingPhone(false); setInputPhone(''); }}
                            style={{
                              padding: '10px 16px', background: 'transparent', color: 'var(--cream)', border: '1px solid var(--border)', borderRadius: '6px', fontSize: '0.85rem', fontWeight: 500, cursor: 'pointer', transition: 'all 0.2s'
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        onClick={() => {
                          setInputPhone('');
                          setIsEditingPhone(true);
                        }}
                        style={{
                          marginTop: '6px', background: 'rgba(201, 168, 76, 0.1)', color: 'var(--gold)', border: '1px solid rgba(201, 168, 76, 0.3)', padding: '6px 12px', borderRadius: '4px', fontSize: '0.8rem', cursor: 'pointer', display: 'inline-block', width: 'fit-content'
                        }}
                      >
                        + Add Phone
                      </button>
                    )}
                  </div>

                  {/* Birthday */}
                  <div style={fieldRowStyle}>
                    <span style={fieldLabelStyle}>Birthday</span>
                    {profile.birthday ? (
                      <span style={fieldValueStyle}>
                        {new Date(profile.birthday).toLocaleDateString('en-GB', { day: '2-digit', month: 'long' })}
                      </span>
                    ) : isEditingBirthday ? (
                      <div style={{ display: 'flex', gap: '12px', marginTop: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', gap: '8px', flex: 1, minWidth: '200px' }}>
                          <input
                            type="number"
                            min="1"
                            max="31"
                            placeholder="DD"
                            value={birthDay}
                            onChange={e => {
                              const val = e.target.value;
                              if (val === '' || (Number(val) >= 1 && Number(val) <= 31)) {
                                setBirthDay(val.padStart(2, '0'));
                              }
                            }}
                            onFocus={e => e.target.select()}
                            style={{ width: '60px', padding: '10px', background: 'rgba(201, 168, 76, 0.05)', border: '1px solid var(--border)', color: 'var(--gold)', borderRadius: '6px', fontSize: '0.95rem', outline: 'none', textAlign: 'center', fontFamily: "'DM Sans', sans-serif" }}
                          />
                          <select
                            value={birthMonth}
                            onChange={e => setBirthMonth(e.target.value)}
                            style={{ flex: 1, padding: '10px 12px', background: 'rgba(201, 168, 76, 0.05)', border: '1px solid var(--border)', color: 'var(--gold)', borderRadius: '6px', fontSize: '0.95rem', outline: 'none', cursor: 'pointer', fontFamily: "'DM Sans', sans-serif" }}
                          >
                            <option value="" style={{ background: 'var(--ink)', color: 'var(--cream)' }}>Select Month</option>
                            {['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map(m => (
                              <option key={m} value={m} style={{ background: 'var(--ink)', color: 'var(--cream)' }}>{m}</option>
                            ))}
                          </select>
                        </div>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            onClick={handleSaveBirthday}
                            disabled={savingBirthday || !birthDay || !birthMonth}
                            style={{
                              padding: '10px 20px', background: 'var(--gold)', color: '#000', border: 'none', borderRadius: '6px', fontSize: '0.85rem', fontWeight: 600, cursor: (savingBirthday || !birthDay || !birthMonth) ? 'not-allowed' : 'pointer', opacity: (savingBirthday || !birthDay || !birthMonth) ? 0.6 : 1, transition: 'all 0.2s'
                            }}
                          >
                            {savingBirthday ? 'Saving\u2026' : 'Save'}
                          </button>
                          <button
                            onClick={() => { setIsEditingBirthday(false); setBirthDay(''); setBirthMonth(''); }}
                            style={{
                              padding: '10px 16px', background: 'transparent', color: 'var(--cream)', border: '1px solid var(--border)', borderRadius: '6px', fontSize: '0.85rem', fontWeight: 500, cursor: 'pointer', transition: 'all 0.2s'
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        onClick={() => setIsEditingBirthday(true)}
                        style={{
                          marginTop: '6px', background: 'rgba(201, 168, 76, 0.1)', color: 'var(--gold)', border: '1px solid rgba(201, 168, 76, 0.3)', padding: '6px 12px', borderRadius: '4px', fontSize: '0.8rem', cursor: 'pointer', display: 'inline-block', width: 'fit-content'
                        }}
                      >
                        + Add Birthday
                      </button>
                    )}
                  </div>

                  {/* Membership status */}
                  <div style={{ ...fieldRowStyle, borderBottom: 'none', marginBottom: 0 }}>
                    <span style={fieldLabelStyle}>Membership</span>
                    {isMember ? (
                      <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {/* Badges */}
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {profile.executive_role && (
                            <span style={badgeStyle('linear-gradient(90deg,#d4af37,#b8860b)', '#000')}>{profile.executive_role}</span>
                          )}
                          {profile.founding_member && (
                            <span style={badgeStyle('linear-gradient(90deg,var(--gold),var(--gold-dim))', '#111')}>Founding Member</span>
                          )}
                          {profile.lifetime_membership && (
                            <span style={badgeStyle('linear-gradient(90deg,#9b51e0,#6bb5ff)', '#fff')}>Lifetime Member</span>
                          )}
                          {!profile.lifetime_membership && profile.yearly_membership && (
                            <span style={badgeStyle('linear-gradient(90deg,#56ccf2,#2f80ed)', '#fff')}>Yearly Member</span>
                          )}
                          {!profile.lifetime_membership && profile.yearly_individual_membership && (
                            <span style={badgeStyle('linear-gradient(90deg,#43e97b,#38f9d7)', '#111')}>Individual Member</span>
                          )}
                        </div>
                        <span style={{ fontSize: '0.75rem', color: 'rgba(67,233,123,0.8)', fontFamily: "'DM Sans', sans-serif", letterSpacing: '0.05em' }}>{'●'} Active</span>

                        {/* Upgrade banner for Yearly and Individual members */}
                        {!profile.lifetime_membership && (profile.yearly_membership || profile.yearly_individual_membership) && (
                          <div style={{ marginTop: '14px', padding: '16px', background: 'linear-gradient(135deg, rgba(155, 81, 224, 0.08), rgba(107, 181, 255, 0.04))', borderRadius: '10px', border: '1px solid rgba(155, 81, 224, 0.25)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                              <span style={{ fontSize: '0.72rem', letterSpacing: '0.12em', textTransform: 'uppercase', color: '#c38bfa', fontWeight: 700, fontFamily: "'DM Sans', sans-serif" }}>
                                Upgrade to Lifetime
                              </span>
                              <span style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--gold)', fontFamily: "'DM Sans', sans-serif" }}>
                                {profile.yearly_membership ? '₹7,000' : '₹9,000'}
                              </span>
                            </div>
                            <p style={{ color: 'rgba(250,247,242,0.65)', fontSize: '0.8rem', fontFamily: "'DM Sans', sans-serif", margin: '0 0 14px', lineHeight: '1.5' }}>
                              {profile.yearly_membership
                                ? 'Pay ₹7,000 to upgrade and enjoy lifetime benefits.'
                                : 'Pay ₹9,000 to upgrade and enjoy lifetime benefits.'}
                            </p>
                            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '6px' }}>
                              <button
                                className="btn-primary"
                                onClick={() => {
                                  onClose();
                                  onOpenMembershipRegistration(true);
                                }}
                                style={{
                                  fontSize: '0.72rem',
                                  padding: '8px 24px',
                                  minWidth: 'unset',
                                  letterSpacing: '0.12em',
                                  background: 'linear-gradient(135deg, #9b51e0, #6bb5ff)',
                                  borderColor: 'transparent',
                                  color: '#fff',
                                  boxShadow: '0 4px 12px rgba(155, 81, 224, 0.3)',
                                  cursor: 'pointer'
                                }}
                              >
                                Upgrade to Lifetime
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div style={{ marginTop: '10px', padding: '16px', background: 'rgba(255,215,130,0.04)', borderRadius: '10px', border: '1px solid rgba(255,215,130,0.14)', textAlign: 'center' }}>
                        <p style={{ color: 'rgba(250,247,242,0.45)', fontSize: '0.82rem', fontFamily: "'DM Sans', sans-serif", marginBottom: '12px' }}>
                          You are not a KBCA member yet.
                        </p>
                        <button
                          className="btn-primary"
                          onClick={() => { onClose(); onOpenMembershipRegistration(); }}
                          style={{ fontSize: '0.7rem', padding: '8px 24px', minWidth: 'unset', letterSpacing: '0.12em' }}
                        >
                          Become a Member
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* BOOKINGS TAB */}
              {activeTab === 'bookings' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {profile.chaduibhati_registration_status && (
                    <div style={{ borderRadius: '12px', border: '1px solid rgba(255,215,130,0.18)', background: 'linear-gradient(135deg, rgba(255,215,130,0.05), rgba(250,247,242,0.01))', overflow: 'hidden' }}>
                      <div style={{ padding: '14px 18px', borderBottom: '1px solid rgba(255,215,130,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div>
                          <div style={{ fontSize: '0.65rem', letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--gold)', fontWeight: 700, fontFamily: "'DM Sans', sans-serif" }}>
                            Chaduibhati · চড়ুইভাতি
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'rgba(250,247,242,0.45)', fontFamily: "'DM Sans', sans-serif", marginTop: '3px' }}>
                            13th December 2026 {'·'} 8:00 AM – 6:00 PM
                          </div>
                        </div>
                        <span style={{ background: 'rgba(67,233,123,0.1)', color: '#43e97b', border: '1px solid rgba(67,233,123,0.25)', padding: '4px 10px', borderRadius: '600px', fontSize: '0.6rem', fontWeight: 600, letterSpacing: '0.08em', fontFamily: "'DM Sans', sans-serif" }}>
                          Confirmed
                        </span>
                      </div>

                      <div style={{ padding: '16px 18px', display: 'grid', gap: '10px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '10px', borderBottom: '1px solid rgba(255,215,130,0.07)' }}>
                          <span style={{ fontSize: '0.82rem', color: 'rgba(250,247,242,0.45)', fontFamily: "'DM Sans', sans-serif" }}>Venue</span>
                          <a
                            href={CHADUIBHATI_VENUE_MAP_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ fontSize: '0.82rem', color: 'var(--gold)', fontWeight: 500, fontFamily: "'DM Sans', sans-serif", textDecoration: 'underline', textUnderlineOffset: '3px' }}
                          >
                            Samrat Farms ↗
                          </a>
                        </div>
                        {[
                          { label: 'Attendees (Above 6 Years)', value: profile.chaduibhati_registered_persons || 0 },
                          ...((profile.chaduibhati_registered_children_under_6 || 0) > 0
                            ? [{
                              label: 'Attendees (Below 6 Years · Free)',
                              value: profile.chaduibhati_registered_children_under_6 || 0,
                            }]
                            : []),
                          ...(formatChaduibhatiCurrySummary({
                            mutton_curry: profile.chaduibhati_mutton_curry || 0,
                            chicken_curry: profile.chaduibhati_chicken_curry || 0,
                            chanar_dalna: profile.chaduibhati_chanar_dalna || 0,
                          })
                            ? [{
                              label: 'Main Course',
                              value: formatChaduibhatiCurrySummary({
                                mutton_curry: profile.chaduibhati_mutton_curry || 0,
                                chicken_curry: profile.chaduibhati_chicken_curry || 0,
                                chanar_dalna: profile.chaduibhati_chanar_dalna || 0,
                              }),
                            }]
                            : []),
                          ...(typeof profile.chaduibhati_needs_transport === 'boolean'
                            ? [{
                              label: 'Transport Required',
                              value: profile.chaduibhati_needs_transport ? 'Yes' : 'No',
                            }]
                            : []),
                        ].map(({ label, value }) => (
                          <div key={label} style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '10px', borderBottom: '1px solid rgba(255,215,130,0.07)' }}>
                            <span style={{ fontSize: '0.82rem', color: 'rgba(250,247,242,0.45)', fontFamily: "'DM Sans', sans-serif" }}>{label}</span>
                            <span style={{ fontSize: '0.82rem', color: 'var(--cream)', fontWeight: 500, fontFamily: "'DM Sans', sans-serif" }}>{value}</span>
                          </div>
                        ))}
                        <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '4px' }}>
                          <span style={{ fontSize: '0.82rem', color: 'rgba(250,247,242,0.45)', fontFamily: "'DM Sans', sans-serif" }}>Amount Paid</span>
                          <span style={{ fontSize: '1rem', color: 'var(--gold)', fontWeight: 600, fontFamily: "'Cormorant Garamond', serif" }}>
                            {'\u20B9'}{(profile.chaduibhati_amount_paid || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>

                      {profile.chaduibhati_code && (
                        <div style={{ padding: '0 18px 20px', display: 'flex', justifyContent: 'center' }}>
                          <div style={{
                            display: 'inline-flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '16px',
                            background: '#ffffff',
                            border: '3px solid rgba(255,215,130,0.35)',
                            borderRadius: '12px',
                            boxShadow: '0 0 24px rgba(255,215,130,0.08)',
                          }}>
                            <img
                              src={buildQrCodeUrl(profile.chaduibhati_code)}
                              alt="Chaduibhati QR Code"
                              style={{ width: '180px', height: '180px', display: 'block' }}
                            />
                            <span style={{ fontSize: '0.62rem', letterSpacing: '0.14em', color: '#888', textTransform: 'uppercase', fontFamily: "'DM Sans', sans-serif" }}>
                              Scan at entry
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {profile.bijoya_registration_status && (
                    <div style={{ borderRadius: '12px', border: '1px solid rgba(255,215,130,0.18)', background: 'linear-gradient(135deg, rgba(255,215,130,0.05), rgba(250,247,242,0.01))', overflow: 'hidden' }}>

                      {/* Card header */}
                      <div style={{ padding: '14px 18px', borderBottom: '1px solid rgba(255,215,130,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div>
                          <div style={{ fontSize: '0.65rem', letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--gold)', fontWeight: 700, fontFamily: "'DM Sans', sans-serif" }}>
                            Punascha
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'rgba(250,247,242,0.45)', fontFamily: "'DM Sans', sans-serif", marginTop: '3px' }}>
                            22nd November 2026 {'·'} 5:00 PM onwards
                          </div>
                        </div>
                        <span style={{ background: 'rgba(67,233,123,0.1)', color: '#43e97b', border: '1px solid rgba(67,233,123,0.25)', padding: '4px 10px', borderRadius: '600px', fontSize: '0.6rem', fontWeight: 600, letterSpacing: '0.08em', fontFamily: "'DM Sans', sans-serif" }}>
                          Confirmed
                        </span>
                      </div>

                      {/* Booking details */}
                      <div style={{ padding: '16px 18px', display: 'grid', gap: '10px' }}>
                        {[
                          { label: 'Venue', value: 'CCRT' },
                          { label: 'Attendees (Above 6 Years)', value: profile.bijoya_registered_persons || 0 },
                          ...((profile.bijoya_registered_children_under_6 || 0) > 0
                            ? [{
                              label: 'Attendees (Below 6 Years · Free)',
                              value: profile.bijoya_registered_children_under_6 || 0,
                            }]
                            : []),
                          ...(formatBijoyaCurrySummary({
                            mutton_curry: profile.bijoya_mutton_curry || 0,
                            chicken_kosha: profile.bijoya_chicken_kosha || 0,
                            chhanar_dalna: profile.bijoya_chhanar_dalna || 0,
                          })
                            ? [{
                              label: 'Main Course',
                              value: formatBijoyaCurrySummary({
                                mutton_curry: profile.bijoya_mutton_curry || 0,
                                chicken_kosha: profile.bijoya_chicken_kosha || 0,
                                chhanar_dalna: profile.bijoya_chhanar_dalna || 0,
                              }),
                            }]
                            : []),
                        ].map(({ label, value }) => (
                          <div key={label} style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '10px', borderBottom: '1px solid rgba(255,215,130,0.07)' }}>
                            <span style={{ fontSize: '0.82rem', color: 'rgba(250,247,242,0.45)', fontFamily: "'DM Sans', sans-serif" }}>{label}</span>
                            <span style={{ fontSize: '0.82rem', color: 'var(--cream)', fontWeight: 500, fontFamily: "'DM Sans', sans-serif" }}>{value}</span>
                          </div>
                        ))}
                        <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '4px' }}>
                          <span style={{ fontSize: '0.82rem', color: 'rgba(250,247,242,0.45)', fontFamily: "'DM Sans', sans-serif" }}>Amount Paid</span>
                          <span style={{ fontSize: '1rem', color: 'var(--gold)', fontWeight: 600, fontFamily: "'Cormorant Garamond', serif" }}>
                            {'\u20B9'}{(profile.bijoya_amount_paid || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>

                      {/* QR code */}
                      {profile.bijoya_code && (
                        <div style={{ padding: '0 18px 20px', display: 'flex', justifyContent: 'center' }}>
                          <div style={{
                            display: 'inline-flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '16px',
                            background: '#ffffff',
                            border: '3px solid rgba(255,215,130,0.35)',
                            borderRadius: '12px',
                            boxShadow: '0 0 24px rgba(255,215,130,0.08)',
                          }}>
                            <img
                              src={buildQrCodeUrl(profile.bijoya_code)}
                              alt="Bijoya Sammilani QR Code"
                              style={{ width: '180px', height: '180px', display: 'block' }}
                            />
                            <span style={{ fontSize: '0.62rem', letterSpacing: '0.14em', color: '#888', textTransform: 'uppercase', fontFamily: "'DM Sans', sans-serif" }}>
                              Scan at entry
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {!profile.chaduibhati_registration_status && !profile.bijoya_registration_status && (
                    <div style={{ textAlign: 'center', padding: '52px 0' }}>
                      <div style={{ fontSize: '2rem', marginBottom: '12px' }}>📋</div>
                      <p style={{ color: 'rgba(250,247,242,0.5)', fontFamily: "'DM Sans', sans-serif", fontSize: '0.88rem', margin: '0 0 6px' }}>
                        No active bookings.
                      </p>
                      <p style={{ color: 'rgba(250,247,242,0.25)', fontFamily: "'DM Sans', sans-serif", fontSize: '0.78rem', margin: 0 }}>
                        Upcoming event registrations will appear here.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* NOTIFICATIONS TAB */}
              {activeTab === 'notifications' && (
                <div style={{ textAlign: 'center', padding: '52px 0' }}>
                  <div style={{ fontSize: '2rem', marginBottom: '12px' }}>{'🔔'}</div>
                  <p style={{ color: 'rgba(250,247,242,0.35)', fontFamily: "'DM Sans', sans-serif", fontSize: '0.85rem' }}>
                    No notifications yet.
                  </p>
                  <p style={{ color: 'rgba(250,247,242,0.2)', fontFamily: "'DM Sans', sans-serif", fontSize: '0.75rem', marginTop: '8px' }}>
                    We'll notify you about upcoming events and announcements here.
                  </p>
                </div>
              )}

            </div>
          )}

          {/* -- Logout -- */}
          <button
            className="btn-primary"
            onClick={onLogout}
            style={{ width: '100%', marginTop: '28px', fontSize: '0.75rem', letterSpacing: '0.14em' }}
          >
            Logout
          </button>

        </div>
      </div>
    </section>
  );
}

