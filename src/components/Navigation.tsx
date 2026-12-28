import { useEffect, useRef, useState } from 'react';
import stampBengali from '../assets/stamp_bengali.svg';
import './Navigation.css';

interface NavigationProps {
  onOpenMembership?: () => void;
  onOpenProfile?: () => void;
  isLoggedIn?: boolean;
  userName?: string | null;
  userPicture?: string | null;
}

export default function Navigation({
  onOpenMembership,
  onOpenProfile,
  isLoggedIn,
  userName,
  userPicture,
}: NavigationProps) {
  const [isScrolled, setIsScrolled] = useState(false);
  const [logoInNav, setLogoInNav] = useState(false);
  const [isBentoOpen, setIsBentoOpen] = useState(false);
  const bentoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleScroll = () => {
      const y = window.scrollY;
      setIsScrolled(y > 60);
      setLogoInNav(y > 280);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Handle outside click & Escape key
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (bentoRef.current && !bentoRef.current.contains(e.target as Node)) {
        setIsBentoOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsBentoOpen(false);
      }
    };

    if (isBentoOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isBentoOpen]);

  return (
    <nav className={isScrolled ? 'scrolled' : ''}>
      {/* Logo slides into nav once user scrolls past the hero logo */}
      <a
        className={`nav-logo${logoInNav ? ' nav-logo--visible' : ''}`}
        href="#hero"
        style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
        aria-label="KBCA home"
      >
        <img
          src={stampBengali}
          alt="KBCA Stamp"
          style={{ width: '44px', height: '44px', objectFit: 'contain' }}
        />
      </a>

      {/* ═══════ EXPLORE DROPDOWN MENU ═══════ */}
      <div
        className="nav-bento-wrapper"
        ref={bentoRef}
        onMouseEnter={() => setIsBentoOpen(true)}
        onMouseLeave={() => setIsBentoOpen(false)}
      >
        <button
          type="button"
          className={`nav-bento-trigger ${isBentoOpen ? 'active' : ''}`}
          onClick={() => setIsBentoOpen((prev) => !prev)}
          aria-expanded={isBentoOpen}
          aria-haspopup="true"
        >
          <span>Explore</span>
          <svg
            className={`bento-chevron ${isBentoOpen ? 'rotated' : ''}`}
            width="11"
            height="11"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>

        <div className={`explore-dropdown ${isBentoOpen ? 'open' : ''}`}>
          <a
            href="#about"
            className="explore-dropdown-item"
            onClick={() => setIsBentoOpen(false)}
          >
            About KBCA
          </a>
          <a
            href="#events"
            className="explore-dropdown-item"
            onClick={() => setIsBentoOpen(false)}
          >
            Events
          </a>
          <a
            href="#team"
            className="explore-dropdown-item"
            onClick={() => setIsBentoOpen(false)}
          >
            Leadership Team
          </a>
          <a
            href="/membership"
            className="explore-dropdown-item"
            onClick={() => setIsBentoOpen(false)}
          >
            Membership
          </a>
        </div>
      </div>

      {isLoggedIn ? (
        <div className="nav-user-cluster" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {userName && (
            <span
              className="nav-user-name"
              style={{
                color: 'var(--gold)',
                fontSize: '0.7rem',
                fontWeight: 500,
                fontFamily: "'DM Sans', sans-serif",
                letterSpacing: '0.3em',
                textTransform: 'uppercase',
              }}
            >
              {userName.split(' ')[0]}
            </span>
          )}
          <button
            className="nav-cta profile-btn"
            onClick={onOpenProfile}
            style={{
              width: '40px',
              height: '40px',
              padding: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '50%',
              overflow: 'hidden',
            }}
            title="User Profile"
          >
            {userPicture ? (
              <img
                src={userPicture}
                alt={userName || 'User Profile'}
                referrerPolicy="no-referrer"
                style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }}
                onError={(e) => {
                  (e.currentTarget as HTMLElement).style.display = 'none';
                }}
              />
            ) : (
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="12" cy="7" r="4"></circle>
              </svg>
            )}
          </button>
        </div>
      ) : (
        <button className="nav-cta" onClick={onOpenMembership}>
          <span className="nav-cta-text-full">Login / Register</span>
          <span className="nav-cta-text-short">Login</span>
        </button>
      )}
    </nav>
  );
}
