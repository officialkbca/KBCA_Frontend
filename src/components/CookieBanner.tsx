import { useState, useEffect } from 'react';
import { hasCookieConsent, setCookieConsent } from '../utils/cookies';
import './CookieBanner.css';

export default function CookieBanner() {
  const [visible, setVisible] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    // Only display if the user has not yet accepted or acknowledged cookie consent
    if (!hasCookieConsent()) {
      const timer = setTimeout(() => {
        setVisible(true);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleDismiss = (type: 'all' | 'essential') => {
    setIsClosing(true);
    setTimeout(() => {
      setCookieConsent(type);
      setVisible(false);
    }, 280);
  };

  if (!visible) return null;

  return (
    <aside
      className="kbca-cookie-banner"
      role="dialog"
      aria-label="Cookie consent notice"
      style={{
        transition: 'opacity 0.28s ease, transform 0.28s ease',
        opacity: isClosing ? 0 : 1,
        transform: isClosing ? 'translateY(16px) scale(0.96)' : 'translateY(0) scale(1)',
      }}
    >
      <div className="kbca-cookie-banner__inner">
        <button
          type="button"
          className="kbca-cookie-banner__close"
          onClick={() => handleDismiss('essential')}
          aria-label="Close cookie notice"
          title="Dismiss"
        >
          ×
        </button>

        <div className="kbca-cookie-banner__header">
          <span className="kbca-cookie-banner__icon" aria-hidden="true">🍪</span>
          <h3 className="kbca-cookie-banner__title">Cookie & Privacy Notice</h3>
        </div>

        <p className="kbca-cookie-banner__text">
          We use cookies to keep your session secure, remember your personal profile preferences, and enhance your festival experience.
        </p>

        <div className="kbca-cookie-banner__actions">
          <button
            type="button"
            className="kbca-cookie-banner__btn kbca-cookie-banner__btn--primary"
            onClick={() => handleDismiss('all')}
          >
            Accept All
          </button>
          <button
            type="button"
            className="kbca-cookie-banner__btn kbca-cookie-banner__btn--ghost"
            onClick={() => handleDismiss('essential')}
          >
            Essential Only
          </button>
        </div>
      </div>
    </aside>
  );
}
