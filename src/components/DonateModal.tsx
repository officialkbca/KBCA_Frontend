import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Donate from './Donate';

interface DonateModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function DonateModal({ isOpen, onClose }: DonateModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return createPortal(
    <>
      <div
        className={`meetup-backdrop ${isOpen ? 'open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`meetup-drawer ${isOpen ? 'open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Donate"
      >
        <button className="meetup-close" onClick={onClose} aria-label="Close">
        </button>
        <div className="meetup-page" style={{ padding: '40px 16px' }}>
          <Donate isModal={true} />
        </div>
      </div>
    </>,
    document.body
  );
}
