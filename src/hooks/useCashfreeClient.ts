import { useState, useEffect } from 'react';
import { loadCashfreeSdk } from '../utils/cashfree';

interface UseCashfreeClientResult {
  client: any;
  error: string;
}

/**
 * Loads the Cashfree JS SDK and instantiates a client in the configured mode.
 * The SDK script is shared globally — calling this hook multiple times is safe.
 */
export function useCashfreeClient(): UseCashfreeClientResult {
  const [client, setClient] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    loadCashfreeSdk()
      .then(() => {
        if (!active) return;
        if (window.Cashfree) {
          const mode = (import.meta.env.VITE_CASHFREE_MODE as 'sandbox' | 'production') || 'sandbox';
          setClient(window.Cashfree({ mode }));
        } else {
          setError('Cashfree SDK loaded but the client is unavailable.');
        }
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      });

    return () => {
      active = false;
    };
  }, []);

  return { client, error };
}
