/**
 * Utility functions for browser cookies in KBCA.
 */
import type { Benefits } from './membership';

export function setCookie(name: string, value: string, days = 30): void {
  if (typeof document === 'undefined') return;
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  const secure = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax${secure}`;
}

export function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(
    new RegExp('(?:^|; )' + encodeURIComponent(name).replace(/([.$?*|{}()[\]\\/+^])/g, '\\$1') + '=([^;]*)')
  );
  return match ? decodeURIComponent(match[1]) : null;
}

export function deleteCookie(name: string): void {
  if (typeof document === 'undefined') return;
  const secure = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${encodeURIComponent(name)}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax${secure}`;
}

/**
 * Cookie keys for Personal Profile Data
 */
export const PROFILE_COOKIE_KEYS = {
  PHONE: 'kbca_user_phone',
  ADDRESS: 'kbca_user_address',
  BIRTHDAY: 'kbca_user_birthday',
} as const;

export interface PersonalProfileCookies {
  phone: string | null;
  address: string | null;
  birthday: string | null;
}

/**
 * Saves personal profile data (address, phone, birthday) in cookies.
 */
export function savePersonalProfileCookies(data: Partial<PersonalProfileCookies>): void {
  if (data.phone !== undefined) {
    if (data.phone) setCookie(PROFILE_COOKIE_KEYS.PHONE, data.phone);
    else deleteCookie(PROFILE_COOKIE_KEYS.PHONE);
  }
  if (data.address !== undefined) {
    if (data.address) setCookie(PROFILE_COOKIE_KEYS.ADDRESS, data.address);
    else deleteCookie(PROFILE_COOKIE_KEYS.ADDRESS);
  }
  if (data.birthday !== undefined) {
    if (data.birthday) setCookie(PROFILE_COOKIE_KEYS.BIRTHDAY, data.birthday);
    else deleteCookie(PROFILE_COOKIE_KEYS.BIRTHDAY);
  }
}

/**
 * Reads all personal profile data from cookies.
 */
export function getPersonalProfileCookies(): PersonalProfileCookies {
  return {
    phone: getCookie(PROFILE_COOKIE_KEYS.PHONE),
    address: getCookie(PROFILE_COOKIE_KEYS.ADDRESS),
    birthday: getCookie(PROFILE_COOKIE_KEYS.BIRTHDAY),
  };
}

/**
 * Clears personal profile data from cookies on logout.
 */
export function clearPersonalProfileCookies(): void {
  deleteCookie(PROFILE_COOKIE_KEYS.PHONE);
  deleteCookie(PROFILE_COOKIE_KEYS.ADDRESS);
  deleteCookie(PROFILE_COOKIE_KEYS.BIRTHDAY);
}

/**
 * Cookie consent banner helpers
 */
export const CONSENT_COOKIE_KEY = 'kbca_cookie_consent';

export function hasCookieConsent(): boolean {
  return getCookie(CONSENT_COOKIE_KEY) !== null;
}

export function setCookieConsent(consent: 'all' | 'essential' = 'all'): void {
  // Store consent for 1 year
  setCookie(CONSENT_COOKIE_KEY, consent, 365);
}

/** Is this person a member today? Falls back to the older fields if the back end doesn't send `membership`. */
export function isActiveMember(user: Partial<CachedUserProfileInfo> | null | undefined): boolean {
  if (!user) return false;
  if (user.membership) return user.membership.is_active;
  return Boolean(user.founding_member || user.yearly_membership || user.yearly_individual_membership || user.lifetime_membership);
}

/**
 * Full User Profile Info Cookie Caching
 */
export const PROFILE_INFO_COOKIE_KEY = 'kbca_user_info';

export interface CachedUserProfileInfo {
  email: string;
  full_name: string;
  phone: string | null;
  address: string | null;
  birthday: string | null;
  picture_url?: string | null;
  founding_member?: boolean;
  yearly_membership?: boolean;
  yearly_individual_membership?: boolean;
  lifetime_membership?: boolean;
  membership?: Benefits | null;
  executive_role?: string | null;

  cached_at?: number;
}

export function saveUserInfoCookie(info: Partial<CachedUserProfileInfo>): void {
  try {
    const existing = getUserInfoCookie() || ({} as Partial<CachedUserProfileInfo>);
    const updated: CachedUserProfileInfo = {
      email: info.email ?? existing.email ?? '',
      full_name: info.full_name ?? existing.full_name ?? '',
      phone: info.phone !== undefined ? info.phone : (existing.phone ?? null),
      address: info.address !== undefined ? info.address : (existing.address ?? null),
      birthday: info.birthday !== undefined ? info.birthday : (existing.birthday ?? null),
      picture_url: info.picture_url !== undefined ? info.picture_url : (existing.picture_url ?? null),
      founding_member: info.founding_member ?? existing.founding_member,
      yearly_membership: info.yearly_membership ?? existing.yearly_membership,
      yearly_individual_membership: info.yearly_individual_membership ?? existing.yearly_individual_membership,
      lifetime_membership: info.lifetime_membership ?? existing.lifetime_membership,
      membership: info.membership !== undefined ? info.membership : (existing.membership ?? null),
      executive_role: info.executive_role !== undefined ? info.executive_role : (existing.executive_role ?? null),
      cached_at: Date.now(),
    };
    setCookie(PROFILE_INFO_COOKIE_KEY, JSON.stringify(updated), 30);
  } catch (err) {
    console.error('Failed to save user info cookie', err);
  }
}

export function getUserInfoCookie(): CachedUserProfileInfo | null {
  try {
    const raw = getCookie(PROFILE_INFO_COOKIE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function clearUserInfoCookie(): void {
  deleteCookie(PROFILE_INFO_COOKIE_KEY);
}


