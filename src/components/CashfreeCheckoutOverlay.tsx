interface CashfreeCheckoutOverlayProps {
  isOpen: boolean;
  mountRef: React.RefObject<HTMLDivElement>;
  onClose: () => void;
}

/**
 * Full-screen overlay that hosts the Cashfree embedded checkout iframe.
 * Shared across all payment flows that use the inline checkout widget.
 */
export default function CashfreeCheckoutOverlay({ isOpen, mountRef, onClose }: CashfreeCheckoutOverlayProps) {
  if (!isOpen) return null;

  return (
    <div className="meetup-payment-overlay open">
      <div className="meetup-payment-modal" role="dialog" aria-modal="true" aria-label="Payment checkout">
        <button
          type="button"
          className="meetup-payment-close"
          aria-label="Close payment"
          onClick={onClose}
        >
          ✕
        </button>
        <div className="meetup-checkout-container" ref={mountRef} />
      </div>
    </div>
  );
}
