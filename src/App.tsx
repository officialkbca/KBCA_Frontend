import { useState, useEffect, useCallback } from 'react';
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
import MembershipRegistrationModal from './components/MembershipRegistrationModal';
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
    userPicture,
    isMember,
    executiveRole,
    refreshUser,
    handleLogout
  } = useCurrentUser();

  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showMembershipModal, setShowMembershipModal] = useState(false);
  const [isMembershipUpgrade, setIsMembershipUpgrade] = useState(false);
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

    if (cashfreeReturn && cashfreeFlow === 'membership') {
      setShowMembershipModal(true);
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
  }, [showLoginModal, showMembershipModal, showBijoyaModal, showChaduibhatiModal, refreshUser]);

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
   * Opens the correct modal depending on login/membership state:
   * - not logged in → login modal
   * - logged in but not member → membership registration
   * - logged in and member → profile (to view/manage membership)
   */
  const handleOpenMembership = useCallback(() => {
    if (isLoggedIn && isMember) {
      setShowProfileModal(true);
    } else {
      setShowMembershipModal(true);
    }
  }, [isLoggedIn, isMember]);

  const currentPath = window.location.pathname.toLowerCase();
  const isDashboardPage = currentPath === '/dashboard';
  const isBillsPage = currentPath === '/bills';
  const isTodoPage = currentPath === '/todo';
  const isMembershipPage = currentPath === '/membership' || currentPath === '/membership/';
  const isDonatePage = currentPath === '/donate' || currentPath === '/donate/success';
  const isBijoyaPage = currentPath === '/bijoya' || currentPath === '/bijoya/' || currentPath === '/bijoya-sammilani' || currentPath === '/bijoya-sammilani/';
  const isChaduibhatiPage = currentPath === '/chaduibhati' || currentPath === '/chaduibhati/';

  const renderModals = () => (
    <>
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
        onOpenMembershipRegistration={(isUpgrade) => {
          setIsMembershipUpgrade(!!isUpgrade);
          setShowMembershipModal(true);
        }}
        userPicture={userPicture}
      />
      <MembershipRegistrationModal
        isOpen={showMembershipModal}
        onClose={() => {
          setShowMembershipModal(false);
          setIsMembershipUpgrade(false);
        }}
        userEmail={userEmail}
        initialUpgrade={isMembershipUpgrade}
      />
      <DonateModal
        isOpen={showDonateModal}
        onClose={() => setShowDonateModal(false)}
      />
      <CookieBanner />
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

  if (isMembershipPage) {
    return (
      <div className={`app-wrapper ${showLoginModal || showProfileModal ? 'member-panel-open' : ''}`}>
        <div className="app-main" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--ink, #0b0c10)', padding: '40px 20px' }}>
          <div style={{ textAlign: 'center', maxWidth: '520px', width: '100%', padding: '48px 32px', background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(201, 168, 76, 0.2)', borderRadius: '16px', backdropFilter: 'blur(10px)' }}>
            <div style={{ fontSize: '3rem', marginBottom: '20px' }}>🏛️</div>
            <h1 style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", color: 'var(--gold, #c9a84c)', fontSize: '2.2rem', fontWeight: 400, margin: '0 0 16px', letterSpacing: '0.04em' }}>
              KBCA Membership
            </h1>
            <p style={{ color: 'var(--cream, #e8dcc8)', fontSize: '1.05rem', lineHeight: '1.8', margin: '0 0 32px', opacity: 0.85 }}>
              Become a part of the Kondapur Bengali Cultural Association. Enjoy exclusive member privileges, cultural events, community support, and festival celebrations.
            </p>
            <button
              onClick={handleOpenMembership}
              style={{
                display: 'inline-block',
                padding: '14px 38px',
                background: 'linear-gradient(135deg, var(--gold, #c9a84c), #e5c158)',
                color: '#0b0c10',
                border: 'none',
                borderRadius: '8px',
                fontSize: '0.92rem',
                fontWeight: 600,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                cursor: 'pointer',
                transition: 'all 0.3s ease',
                boxShadow: '0 4px 18px rgba(201, 168, 76, 0.3)',
              }}
              onMouseOver={e => {
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.boxShadow = '0 6px 24px rgba(201, 168, 76, 0.45)';
              }}
              onMouseOut={e => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = '0 4px 18px rgba(201, 168, 76, 0.3)';
              }}
            >
              {isLoggedIn && isMember ? 'View Your Membership' : 'Join Membership'}
            </button>
            <div style={{ marginTop: '24px' }}>
              <a
                href="/"
                style={{ color: 'rgba(250, 247, 242, 0.45)', textDecoration: 'none', fontSize: '0.85rem', letterSpacing: '0.05em' }}
                onMouseOver={e => (e.currentTarget.style.color = 'var(--gold, #c9a84c)')}
                onMouseOut={e => (e.currentTarget.style.color = 'rgba(250, 247, 242, 0.45)')}
              >
                ← Return to Home
              </a>
            </div>
          </div>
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
