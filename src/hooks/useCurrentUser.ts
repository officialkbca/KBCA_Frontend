import { useState, useEffect, useCallback } from 'react';
import { apiFetch } from '../api';
import {
  getPersonalProfileCookies,
  savePersonalProfileCookies,
  clearPersonalProfileCookies,
  getUserInfoCookie,
  saveUserInfoCookie,
  clearUserInfoCookie,
  isActiveMember,
} from '../utils/cookies';

export function useCurrentUser() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const cachedUser = getUserInfoCookie();
  const [userName, setUserName] = useState<string | null>(() => cachedUser?.full_name || null);
  const [userEmail, setUserEmail] = useState<string | null>(() => cachedUser?.email || null);
  const [userPhone, setUserPhone] = useState<string | null>(() => {
    return cachedUser?.phone ?? getPersonalProfileCookies().phone;
  });
  const [userAddress, setUserAddress] = useState<string | null>(() => {
    return cachedUser?.address ?? getPersonalProfileCookies().address;
  });
  const [userBirthday, setUserBirthday] = useState<string | null>(() => {
    return cachedUser?.birthday ?? getPersonalProfileCookies().birthday;
  });
  const [userPicture, setUserPicture] = useState<string | null>(() => {
    return cachedUser?.picture_url || (typeof window !== 'undefined' ? localStorage.getItem('user_picture') : null);
  });
  const [isMember, setIsMember] = useState<boolean>(() => isActiveMember(cachedUser));
  const [executiveRole, setExecutiveRole] = useState<string | null>(() => cachedUser?.executive_role || null);
  const [hasBijoyaRegistration, setHasBijoyaRegistration] = useState(false);
  const [hasChaduibhatiRegistration, setHasChaduibhatiRegistration] = useState(false);
  // True while an active member still has to accept the Member Agreement (set by /me)
  const [agreementRequired, setAgreementRequired] = useState(false);

  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const refreshUser = useCallback(() => setRefreshTrigger(t => t + 1), []);

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    setIsLoggedIn(!!token);

    if (token) {
      apiFetch('/me')
        .then(res => {
          if (res.ok) return res.json();
          throw new Error('Failed to fetch user');
        })
        .then(data => {
          if (data.full_name) setUserName(data.full_name);
          if (data.email) setUserEmail(data.email);
          if (data.phone) setUserPhone(data.phone);
          if (data.address) setUserAddress(data.address);
          if (data.birthday) setUserBirthday(data.birthday);

          // Save personal profile data & full user info to cookies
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
            membership: data.membership ?? null,
            executive_role: data.executive_role,
          });

          if (data.picture_url) {
            setUserPicture(data.picture_url);
            localStorage.setItem('user_picture', data.picture_url);
          }
          setIsMember(isActiveMember(data));
          setExecutiveRole(data.executive_role || null);
          setHasBijoyaRegistration(!!data.bijoya_registration_status);
          setHasChaduibhatiRegistration(!!data.chaduibhati_registration_status);
          setAgreementRequired(Boolean(data.agreement_required));
        })
        .catch(() => {
          // Silently ignore — user will see the stale UI on re-login
        });
    } else {
      setUserName(null);
      setUserEmail(null);
      setUserPhone(null);
      setUserAddress(null);
      setUserBirthday(null);
      clearPersonalProfileCookies();
      clearUserInfoCookie();
      setUserPicture(null);
      localStorage.removeItem('user_picture');
      setIsMember(false);
      setExecutiveRole(null);
      setHasBijoyaRegistration(false);
      setHasChaduibhatiRegistration(false);
      setAgreementRequired(false);
    }
  }, [refreshTrigger]);

  const handleLogout = useCallback(() => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user_picture');
    clearPersonalProfileCookies();
    clearUserInfoCookie();
    setIsLoggedIn(false);
    setUserName(null);
    setUserEmail(null);
    setUserPhone(null);
    setUserAddress(null);
    setUserBirthday(null);
    setUserPicture(null);
    setIsMember(false);
    setExecutiveRole(null);
    setHasBijoyaRegistration(false);
    setAgreementRequired(false);
  }, []);

  useEffect(() => {
    const handleAuthExpired = () => handleLogout();
    window.addEventListener('auth-expired', handleAuthExpired);
    return () => {
      window.removeEventListener('auth-expired', handleAuthExpired);
    };
  }, [handleLogout]);

  return {
    isLoggedIn,
    userName,
    userEmail,
    userPhone,
    userAddress,
    userBirthday,
    userPicture,
    isMember,
    executiveRole,
    hasBijoyaRegistration,
    hasChaduibhatiRegistration,
    agreementRequired,
    refreshUser,
    handleLogout
  };
}
