const getApiBaseUrl = () => import.meta.env.VITE_API_URL?.trim().replace(/\/$/, '') || '';

const resolveApiUrl = (url: string) => {
  if (!url) {
    return getApiBaseUrl();
  }

  if (/^https?:\/\//.test(url)) {
    return url;
  }

  if (url.startsWith('/')) {
    return `${getApiBaseUrl()}${url}`;
  }

  const baseUrl = getApiBaseUrl();
  return baseUrl ? `${baseUrl}/${url}` : `/${url}`;
};

const parseJsonResponse = async (response: Response) => {
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return response.json();
  }

  const text = await response.text();
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
};

let refreshPromise: Promise<string> | null = null;

const clearSession = () => {
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  window.dispatchEvent(new Event('auth-expired'));
};

const withAuthHeader = (options: RequestInit, token: string): RequestInit => {
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${token}`);
  return { ...options, headers };
};

const refreshAccessToken = (refreshToken: string): Promise<string> => {
  if (!refreshPromise) {
    refreshPromise = fetch(resolveApiUrl('/refresh'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
      .then(async (refreshRes) => {
        if (!refreshRes.ok) {
          throw new Error('Refresh failed');
        }

        const data = await parseJsonResponse(refreshRes);
        if (!data?.access_token) {
          throw new Error('Unable to refresh session');
        }
        localStorage.setItem('access_token', data.access_token);
        localStorage.setItem('refresh_token', data.refresh_token);
        return data.access_token as string;
      })
      .catch((error) => {
        clearSession();
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
};

export const apiFetch = async (url: string, options: RequestInit = {}): Promise<Response> => {
  const token = localStorage.getItem('access_token');
  const authenticatedOptions = token ? withAuthHeader(options, token) : options;
  const response = await fetch(resolveApiUrl(url), authenticatedOptions);

  if (response.status !== 401) {
    return response;
  }

  const refreshToken = localStorage.getItem('refresh_token');
  if (!refreshToken) {
    clearSession();
    return response;
  }

  const newToken = await refreshAccessToken(refreshToken);
  return fetch(resolveApiUrl(url), withAuthHeader(options, newToken));
};


export const getCashfreeOrderStatus = async (orderId: string, options?: { fallback?: boolean }) => {
  const params = new URLSearchParams({ order_id: orderId });
  if (options?.fallback) {
    params.set('fallback', '1');
  }

  let response: Response | null = null;
  try {
    response = await apiFetch(`/cashfree-order-status?${params.toString()}`);
  } catch {
    response = null;
  }

  // Fallback to Vercel serverless function /api/cashfree-order-status if backend fails
  if (!response || !response.ok) {
    try {
      const vercelRes = await fetch(`/api/cashfree-order-status?${params.toString()}`);
      if (vercelRes.ok) {
        response = vercelRes;
      }
    } catch {
      // ignore fallback error and evaluate original response below
    }
  }

  if (!response) {
    throw new Error('Unable to connect to order status service');
  }

  let data: any = null;

  try {
    data = await response.json();
  } catch {
    throw new Error('Unable to parse order status response');
  }

  if (!response.ok) {
    throw new Error(data?.message || data?.error || data?.detail || response.statusText || 'Unable to fetch order status');
  }

  return data;
};

const isTerminalStatus = (data: any): boolean => {
  const status = data?.order_status ?? data?.payment_status ?? data?.status ?? '';
  return isCashfreeOrderPaid(status) || isCashfreeOrderFailed(status);
};

export const pollCashfreeOrderStatus = async (
  orderId: string,
  options: { intervalMs?: number; timeoutMs?: number } = {},
) => {
  const intervalMs = options.intervalMs ?? 2500;
  const timeoutMs = options.timeoutMs ?? 15000;
  const startTime = Date.now();
  let lastData: any = null;

  while (Date.now() - startTime < timeoutMs) {
    try {
      const data = await getCashfreeOrderStatus(orderId);
      lastData = data;
      // Only return early if we have a definitive terminal status (PAID/FAILED/CANCELLED/EXPIRED)
      // Keep polling if status is still PENDING — webhook may not have arrived yet
      if (isTerminalStatus(data)) {
        return data;
      }
    } catch {
      // DB might be temporarily unreachable; keep trying
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  // Polling timed out without a terminal status — hit Cashfree directly for the authoritative answer.
  // Fall back to the last successful poll result if the direct call also fails.
  try {
    return await getCashfreeOrderStatus(orderId, { fallback: true });
  } catch {
    return lastData;
  }
};

export const isCashfreeOrderPaid = (status: string | null | undefined) => {
  const normalized = typeof status === 'string' ? status.trim().toUpperCase() : '';
  return /PAID|CAPTURED|SUCCESS|AUTH_SUCCESS/.test(normalized);
};

export const isCashfreeOrderFailed = (status: string | null | undefined) => {
  const normalized = typeof status === 'string' ? status.trim().toUpperCase() : '';
  return /FAILED|CANCELLED|EXPIRED/.test(normalized);
};

export const createContributeOrder = async (payload: { name?: string; email?: string; phone?: string; amount: number; return_url?: string; notify_url?: string }) => {
  const response = await apiFetch('/contribute-cashfree-orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to create contribution order');
  }
  return response.json();
};

export const confirmContributeOrder = async (cashfreeOrderId: string) => {
  const response = await apiFetch('/contribute-confirmation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cashfree_order_id: cashfreeOrderId }),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to confirm contribution order');
  }
  return response.json();
};

export const getContributionDetails = async (orderId: string) => {
  const response = await apiFetch(`/contributions/${orderId}`);
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to fetch contribution details');
  }
  return response.json();
};

export const fetchDonationCategories = async () => {
  const response = await apiFetch('/donation-categories');
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to fetch donation categories');
  }
  return response.json();
};

export const createDonateOrder = async (payload: { category_id: number; name?: string; email?: string; phone?: string; amount: number; return_url?: string; notify_url?: string }) => {
  const response = await apiFetch('/donate-cashfree-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to create donation order');
  }
  return response.json();
};

export const confirmDonateOrder = async (cashfreeOrderId: string) => {
  const response = await apiFetch('/donate-confirmation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cashfree_order_id: cashfreeOrderId }),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to confirm donation order');
  }
  return response.json();
};

export const getDonationDetails = async (orderId: string) => {
  const response = await apiFetch(`/donations/${orderId}`);
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to fetch donation details');
  }
  return response.json();
};

export const fetchSaraswatiDonationCategories = async () => {
  const response = await apiFetch('/saraswati-donation-categories');
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to fetch Saraswati donation categories');
  }
  return response.json();
};

export const createSaraswatiDonateOrder = async (payload: {
  category_id: number;
  name?: string;
  email?: string;
  phone?: string;
  amount: number;
  units?: number;
  return_url?: string;
  notify_url?: string;
}) => {
  const response = await apiFetch('/saraswati-donate-cashfree-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to create Saraswati donation order');
  }
  return response.json();
};

export const confirmSaraswatiDonateOrder = async (cashfreeOrderId: string) => {
  const response = await apiFetch('/saraswati-donate-confirmation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cashfree_order_id: cashfreeOrderId }),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to confirm Saraswati donation order');
  }
  return response.json();
};

export const getSaraswatiDonationDetails = async (orderId: string) => {
  const response = await apiFetch(`/saraswati-donations/${orderId}`);
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to fetch Saraswati donation details');
  }
  return response.json();
};
