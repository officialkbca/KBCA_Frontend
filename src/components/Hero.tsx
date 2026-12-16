import './Hero.css';
export default function Hero({
  onOpenMembershipRegistration,
  isLoggedIn,
  isMember
}: {
  onOpenMembershipRegistration?: () => void,
  isLoggedIn?: boolean,
  isMember?: boolean
}) {

  return (
    <section className="hero" id="hero">
      <div className="hero-bg"></div>

      <p className="hero-tagline-pre">Kondapur · Hyderabad · Est. 2026</p>
      <div className="hero-bengali">কোন্ডাপুর বাঙালি সাংস্কৃতিক সংঘ</div>
      <div className="hero-english">Kondapur Bengali Cultural Association</div>
      <h1 className="hero-title">
        Where <em>Culture</em>
        <br />
        Finds Its Home
      </h1>
      <p className="hero-subtitle">
        A gathering of Bengali hearts in the heart of Hyderabad — celebrating
        language, art, music, and the living legacy of our ancestors.
      </p>
      <div className="hero-ctas">
        <a
          href="https://chat.whatsapp.com/GoCY7dJU8Hj0s5yU4alYel"
          className="btn-primary"
          target="_blank"
          rel="noopener noreferrer"
        >
          Join on WhatsApp
        </a>
        <button className="btn-ghost" onClick={onOpenMembershipRegistration}>
          {isLoggedIn && isMember ? 'User Profile' : 'Become a Member'}
        </button>
      </div>
    </section>
  );
}
