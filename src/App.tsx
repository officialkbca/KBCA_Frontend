import { lazy, Suspense, useState, useEffect, useCallback } from 'react';
import Navigation from './components/Navigation';
import Hero from './components/Hero';
import About from './components/About';
import Events from './components/Events';
import Team from './components/Team';
import CollectiveLeadership from './components/CollectiveLeadership';
import JoinCTA from './components/JoinCTA';
import Footer from './components/Footer';
import LoginModal from './components/LoginModal';
import UserProfileModal from './components/UserProfileModal';
import DonateModal from './components/DonateModal';

import Dashboard from './components/Dashboard';
import BillsDashboard from './components/BillsDashboard';
import Donate from './components/Donate';
import { BijoyaSammilani } from './components/BijoyaSammilani';
import { BijoyaRegistrationModal } from './components/BijoyaRegistrationModal';
import { Chaduibhati } from './components/Chaduibhati';
import { ChaduibhatiRegistrationModal } from './components/ChaduibhatiRegistrationModal';
import TodoBoard from './components/TodoBoard';
import CookieBanner from './components/CookieBanner';
import { useCurrentUser } from './hooks/useCurrentUser';
import { HAATE_KHORI_PATHS, prefetchHaateKhori } from './utils/haateKhori';

// Loaded on demand: the page brings its own styles, fonts and policy text.
const Membership = lazy(() => import('./components/Membership'));
const MembershipPolicy = lazy(() => import('./components/Membership').then((m) => ({ default: m.MembershipPolicy })));
const HaateKhori = lazy(() => import('./components/HaateKhori'));
if (HAATE_KHORI_PATHS.includes(window.location.pathname)) prefetchHaateKhori();
const MemberAgreement = lazy(() => import('./components/MemberAgreement'));

interface AppProps {
  googleClientId?: string;
}

const isBijoyaReturnUrl = (): boolean => {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const cashfreeReturn = params.get('cashfree_return') === '1';
  const cashfreeFlow = params.get('cashfree_flow') || '';
  const orderId = params.get('order_id') || '';
  const path = window.location.pathname.toLowerCase();
  const onBijoyaPage = path === '/bijoya' || path === '/bijoya/' || path === '/bijoya-sammilani' || path === '/bijoya-sammilani/';
  return cashfreeReturn && (cashfreeFlow === 'bijoya' || orderId.startsWith('bijoya_')) && !onBijoyaPage;
};

const isChaduibhatiReturnUrl = (): boolean => {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const cashfreeReturn = params.get('cashfree_return') === '1';
  const cashfreeFlow = params.get('cashfree_flow') || '';
  const orderId = params.get('order_id') || '';
  const path = window.location.pathname.toLowerCase();
  const onChaduibhatiPage = path === '/chaduibhati' || path === '/chaduibhati/';
  return cashfreeReturn && (cashfreeFlow === 'chaduibhati' || orderId.startsWith('chaduibhati_')) && !onChaduibhatiPage;
};

function App({ googleClientId }: AppProps = {}) {
  const {
    isLoggedIn,
    userName,
    userEmail,
    userPhone,
    userPicture,
    isMember,
    executiveRole,
    agreementRequired,
    refreshUser,
    handleLogout
  } = useCurrentUser();

  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showDonateModal, setShowDonateModal] = useState(false);
  const [showBijoyaModal, setShowBijoyaModal] = useState<boolean>(isBijoyaReturnUrl);
  const [showChaduibhatiModal, setShowChaduibhatiModal] = useState<boolean>(isChaduibhatiReturnUrl);

  // Password-reset token extracted from the URL (?token=...)
  const [resetToken, setResetToken] = useState('');

  // On mount: detect reset-password route or token query param and open the reset modal
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    const cashfreeReturn = params.get('cashfree_return') === '1';
    const cashfreeFlow = params.get('cashfree_flow');
    const isResetPath = window.location.pathname.endsWith('/reset-password');

    if (token || isResetPath) {
      if (token) {
        setResetToken(token);
      }
      setShowLoginModal(true);
    }

    if (cashfreeReturn && cashfreeFlow === 'donate_modal') {
      setShowDonateModal(true);
    }

    if (isBijoyaReturnUrl()) {
      setShowBijoyaModal(true);
    }

    if (isChaduibhatiReturnUrl()) {
      setShowChaduibhatiModal(true);
    }

    if (token) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [showLoginModal, showBijoyaModal, showChaduibhatiModal, refreshUser]);

  const onLogout = () => {
    handleLogout();
    setShowProfileModal(false);
    setShowLoginModal(false);
    setResetToken('');
  };

  const handleCloseLoginModal = () => {
    setShowLoginModal(false);
    setResetToken('');
  };

  /**
   * Members see their profile; everyone else goes to the membership page.
   */
  const handleOpenMembership = useCallback(() => {
    if (isLoggedIn && isMember) {
      setShowProfileModal(true);
    } else {
      window.location.href = '/membership';
    }
  }, [isLoggedIn, isMember]);

  const currentPath = window.location.pathname.toLowerCase();
  const isDashboardPage = currentPath === '/dashboard';
  const isBillsPage = currentPath === '/bills';
  const isTodoPage = currentPath === '/todo';
  const isMembershipPage = currentPath === '/membership' || currentPath === '/membership/';
  const isPolicyPage = currentPath === '/membership/policy' || currentPath === '/membership/policy/';
  const isDonatePage = currentPath === '/donate' || currentPath === '/donate/success';
  const isBijoyaPage = currentPath === '/bijoya' || currentPath === '/bijoya/' || currentPath === '/bijoya-sammilani' || currentPath === '/bijoya-sammilani/';
  const isChaduibhatiPage = currentPath === '/chaduibhati' || currentPath === '/chaduibhati/';
  const isHaateKhoriPage = HAATE_KHORI_PATHS.includes(currentPath);

  // Bijoya, Chaduibhati and Donate can't be opened from the Haat-e-Khori page, and each fetches
  // prices and the payment tools when it mounts, so leave them off there to keep it quick.
  const renderModals = () => (
    <>
      {!isHaateKhoriPage && (<>
      <BijoyaRegistrationModal
        isOpen={showBijoyaModal}
        onClose={() => setShowBijoyaModal(false)}
        isLoggedIn={isLoggedIn}
        isMember={isMember}
        onOpenMembership={handleOpenMembership}
        onOpenLogin={() => setShowLoginModal(true)}
      />
      <ChaduibhatiRegistrationModal
        isOpen={showChaduibhatiModal}
        onClose={() => setShowChaduibhatiModal(false)}
        isLoggedIn={isLoggedIn}
        isMember={isMember}
        onOpenMembership={handleOpenMembership}
        onOpenLogin={() => setShowLoginModal(true)}
      />
      </>)}
      <LoginModal
        isOpen={showLoginModal}
        onClose={handleCloseLoginModal}
        resetToken={resetToken}
        googleClientId={googleClientId}
      />
      <UserProfileModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        onLogout={onLogout}
        onOpenMembershipRegistration={handleOpenMembership}
        userPicture={userPicture}
      />
      {!isHaateKhoriPage && (
        <DonateModal
          isOpen={showDonateModal}
          onClose={() => setShowDonateModal(false)}
        />
      )}
      <CookieBanner />
      {/* Every active member accepts the Member Agreement once. Not on the policy page, which they may want to read in full. */}
      {isLoggedIn && agreementRequired && !isPolicyPage && (
        <Suspense fallback={null}>
          <MemberAgreement userName={userName} onAccepted={refreshUser} onLogout={onLogout} />
        </Suspense>
      )}
    </>
  );

  if (isDashboardPage) {
    return <Dashboard />;
  }

  if (isBillsPage) {
    return (
      <>
        <BillsDashboard />
        {renderModals()}
      </>
    );
  }

  if (isTodoPage) {
    return (
      <div className={`app-wrapper ${showLoginModal || showProfileModal ? 'member-panel-open' : ''}`}>
        <div className="app-main">
          <TodoBoard
            isLoggedIn={isLoggedIn}
            executiveRole={executiveRole}
            onOpenLogin={() => setShowLoginModal(true)}
            onOpenProfile={() => setShowProfileModal(true)}
          />
        </div>
        {renderModals()}
      </div>
    );
  }

  if (isDonatePage) {
    return (
      <div className={`app-wrapper ${showLoginModal || showProfileModal ? 'member-panel-open' : ''}`}>
        <div className="app-main">
          <Donate />
        </div>
        {renderModals()}
      </div>
    );
  }

  if (isBijoyaPage) {
    return (
      <div className={`app-wrapper ${showLoginModal || showProfileModal ? 'member-panel-open' : ''}`}>
        <div className="app-main">
          <BijoyaSammilani
            isLoggedIn={isLoggedIn}
            isMember={isMember}
            onOpenMembership={handleOpenMembership}
            onOpenLogin={() => setShowLoginModal(true)}
          />
        </div>
        {renderModals()}
      </div>
    );
  }

  if (isChaduibhatiPage) {
    return (
      <div className={`app-wrapper ${showLoginModal || showProfileModal ? 'member-panel-open' : ''}`}>
        <div className="app-main">
          <Chaduibhati
            isLoggedIn={isLoggedIn}
            isMember={isMember}
            onOpenMembership={handleOpenMembership}
            onOpenLogin={() => setShowLoginModal(true)}
          />
        </div>
        {renderModals()}
      </div>
    );
  }

  if (isPolicyPage) {
    return <Suspense fallback={null}><MembershipPolicy /></Suspense>;
  }

  if (isHaateKhoriPage) {
    return (
      <div className={`app-wrapper ${showLoginModal || showProfileModal ? 'member-panel-open' : ''}`}>
        <div className="app-main">
          <Suspense fallback={<div style={{ minHeight: '100vh' }} />}>
            <HaateKhori userName={userName} userEmail={userEmail} userPhone={userPhone} />
          </Suspense>
        </div>
        {renderModals()}
      </div>
    );
  }

  if (isMembershipPage) {
    return (
      <div className={`app-wrapper ${showLoginModal || showProfileModal ? 'member-panel-open' : ''}`}>
        <div className="app-main">
          <Suspense fallback={<div style={{ minHeight: '100vh' }} />}>
            <Membership
              isLoggedIn={isLoggedIn}
              userName={userName}
              userEmail={userEmail}
              userPhone={userPhone}
              onOpenLogin={() => setShowLoginModal(true)}
              onOpenProfile={() => setShowProfileModal(true)}
              onMembershipChanged={refreshUser}
            />
          </Suspense>
        </div>
        {renderModals()}
      </div>
    );
  }

  return (
    <div className={`app-wrapper ${showLoginModal || showProfileModal || showDonateModal ? 'member-panel-open' : ''}`}>
      <Navigation
        isLoggedIn={isLoggedIn}
        userName={userName}
        userPicture={userPicture}
        onOpenMembership={() => setShowLoginModal(true)}
        onOpenProfile={() => setShowProfileModal(true)}
      />

      <div className="app-main">
        <Hero
          isLoggedIn={isLoggedIn}
          isMember={isMember}
          onOpenMembershipRegistration={handleOpenMembership}
        />
        <About />
        <Events />
        <Team />
        <CollectiveLeadership />
        <JoinCTA
          isLoggedIn={isLoggedIn}
          isMember={isMember}
          onBecomeMember={handleOpenMembership}
        />
        <Footer isLoggedIn={isLoggedIn} onOpenMembership={() => setShowLoginModal(true)} onOpenProfile={() => setShowProfileModal(true)} />
      </div>

      {renderModals()}
    </div>
  );
}

export default App;
