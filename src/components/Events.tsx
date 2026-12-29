import useScrollReveal from '../hooks/useScrollReveal';
import locationPinIcon from '../assets/location-pin.svg';
import aarohLandscape from '../assets/aaroh-landscape.jpg';
import aarohPortrait from '../assets/aaroh-portrait.jpg';
import EventCalendar from './EventCalendar';
import './Events.css';

const AAROH_TICKETS_URL = 'https://link.district.in/DSTRKT/4l1jhx41';

const AAROH_LINEUP = [
  {
    art: 'Sitar',
    artist: 'Shri Subhranil Sarkar, Kolkata',
    with: ['Tabla: Shri Harijit Singh Thakur, Hyderabad'],
  },
  {
    art: 'Vocal',
    artist: 'Smt Hemangi Bhagat Nene, Hyderabad',
    with: [
      'Tabla: Shri Harijit Singh Thakur, Hyderabad',
      'Harmonium: Shri Rahul Deshpande, Hyderabad',
    ],
  },
  {
    art: 'Kathak Nritya',
    artist: 'Smt Vibha Dubey, Hyderabad',
    with: [
      'Tabla: Shri Vivek Mishra, Mumbai',
      'Vocal and harmonium: Shri Pushkraj Bhagwat, Mumbai',
    ],
  },
];

// Finished events, newest first. Move a card here once its date has passed.
const PAST_EVENTS = [
  {
    date: '13 December 2026',
    title: 'Chaduibhati',
    bengali: 'চড়ুইভাতি',
    desc: 'A winter picnic with outdoor fun, games, heartfelt adda and festive food at Samrat Farms.',
  },
  {
    date: '22 November 2026',
    title: 'Punascha',
    bengali: 'পুনশ্চ',
    desc: 'A post-Puja evening of Subho Bijoya greetings, cultural performances, adda and a festive dinner at CCRT.',
  },
  {
    date: '16–21 October 2026',
    title: 'Durga Puja Mahotsav 2026',
    bengali: 'দুর্গাপূজা ২০২৬',
    desc: 'Days of devotion, art and community in the heart of Kondapur.',
  },
  {
    date: '11 October 2026',
    title: 'Adhibas',
    bengali: 'অধিবাস',
    desc: 'A grand community lunch with authentic Kolkata-style Biryani, welcoming the festive season.',
  },
  {
    date: '26 September 2026',
    title: 'Jolojog',
    bengali: 'জলযোগ',
    desc: 'A morning of Bengali breakfast and community.',
  },
  {
    date: '6 September 2026',
    title: 'Robibaar',
    bengali: 'রবিবার',
    desc: 'A Sunday meetup with authentic Bengali food.',
  },
  {
    date: '26 July 2026',
    title: 'Shubho Mahurat',
    bengali: 'শুভ মহরৎ',
    desc: 'The auspicious beginning of our journey.',
  },
];

export default function Events() {
  const { refs, isVisible } = useScrollReveal(4);

  return (
    <section className="events" id="events">
      <div className="container">
        <div
          className={`events-header reveal ${isVisible[0] ? 'visible' : ''}`}
          ref={refs[0]}
        >
          <div>
            <div className="section-label">আসন্ন অনুষ্ঠান · Upcoming</div>
            <h2>Events & Celebrations</h2>
          </div>
          <a
            href="#event-calendar"
            className="btn-ghost"
            style={{ fontSize: '0.78rem', padding: '11px 28px' }}
            onClick={(event) => {
              event.preventDefault();
              document
                .getElementById('event-calendar')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          >
            View Events Calendar
          </a>
        </div>
        <div className="events-grid">
          <div
            className={`event-card reveal ${isVisible[1] ? 'visible' : ''}`}
            ref={refs[1]}
          >
            <div className="event-card-header">
              <div className="event-date-block">
                <span className="event-month">February 2027</span>
                <div className="event-day">11–12</div>
              </div>
              <a href="/donate" className="event-action-btn">
                Donate & Contribute
              </a>
            </div>
            <div className="event-bengali-title">
              সরস্বতী বন্দনা · Saraswati Vandana
            </div>
            <h3 className="event-title">KBCA Saraswati Puja 2027</h3>
            <p className="event-desc">
              Celebrate the divine spirit of knowledge, wisdom, music and
              learning with the KBCA family. Join us for two days of devotion,
              cultural traditions, and togetherness as we seek Maa Saraswati's
              blessings.
            </p>
            <div className="event-days-grid">
              <div className="event-day-box">
                <div className="event-day-label">Puja & Devotion</div>
                <div className="event-day-desc">
                  Offer prayers to Maa Saraswati and celebrate the spirit of
                  learning, art and knowledge.
                </div>
              </div>
              <div className="event-day-box">
                <div className="event-day-label">Haat-e-Khori</div>
                <div className="event-day-desc">
                  A special first-writing ceremony for little ones, marking
                  their beautiful first steps into the world of letters and
                  learning.
                </div>
                <a href="/haate-khori" className="event-day-link">
                  Book a seat · ₹351 per child →
                </a>
              </div>
              <div className="event-day-box">
                <div className="event-day-label">Bhog & Prasad</div>
                <div className="event-day-desc">
                  Come together with family and friends to enjoy Maa Saraswati's
                  blessings through bhog and prasad.
                </div>
              </div>
              <div className="event-day-box">
                <div className="event-day-label">
                  Be a Part of the Celebration
                </div>
                <div className="event-day-desc">
                  Join hands with KBCA to make this celebration memorable. Every
                  contribution, big or small, helps bring our community together
                  and keep our traditions alive.
                </div>
              </div>
            </div>
            <p className="event-closing">
              Let's come together, celebrate our heritage, and seek Maa
              Saraswati's blessings!
            </p>
            <div className="event-meta">
              <span>
                <img
                  src={locationPinIcon}
                  alt=""
                  style={{ width: '16px', height: '16px' }}
                />
                Venue: Rangbhoomi Hyderabad
              </span>
            </div>
          </div>
          <div
            className={`event-card reveal ${isVisible[2] ? 'visible' : ''}`}
            ref={refs[2]}
          >
            <div className="event-card-header">
              <div className="event-date-block">
                <span className="event-month">February 2027</span>
                <div className="event-day">12</div>
              </div>
              <a
                href={AAROH_TICKETS_URL}
                className="event-action-btn"
                target="_blank"
                rel="noopener noreferrer"
              >
                Book Tickets
              </a>
            </div>
            <picture className="event-poster">
              <source media="(max-width: 600px)" srcSet={aarohPortrait} width={864} height={1152} />
              <img
                src={aarohLandscape}
                width={1344}
                height={756}
                loading="lazy"
                decoding="async"
                alt="ĀROH, the annual Indian classical concert by KBCA: vocal by Smt Hemangi Bhagat Nene, sitar by Shri Subhranil Sarkar and Kathak by Smt Vibha Dubey. Friday 12 February 2027, 5:30 PM onwards, Rangbhoomi Spaces & Events."
              />
            </picture>
            <div className="event-bengali-title">
              আরোহ · The Annual Indian Classical Concert
            </div>
            <h3 className="event-title">
              ĀROH – An Evening of Indian Classical Music
            </h3>
            <p className="event-desc">
              In celebration of the timeless spirit of knowledge, music and
              artistic expression, ĀROH is an evening dedicated to the rich
              heritage of Indian classical music and dance. Experience an
              exquisite confluence of classical vocals, sitar, tabla, harmonium
              and classical dance, brought to life by accomplished artists in
              an intimate setting. ĀROH celebrates the ascending journey of
              artistic expression, bringing together connoisseurs, enthusiasts
              and newer generations to experience the beauty of India's
              classical traditions.
            </p>
            <div className="event-days-grid event-lineup">
              {AAROH_LINEUP.map((item) => (
                <div className="event-day-box" key={item.art}>
                  <div className="event-day-label">{item.art}</div>
                  <div className="event-lineup-artist">{item.artist}</div>
                  <ul className="event-day-desc">
                    {item.with.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <a
              href={AAROH_TICKETS_URL}
              className="event-tickets-link"
              target="_blank"
              rel="noopener noreferrer"
            >
              Tickets available on District →
            </a>
            <div className="event-meta">
              <span>Fri, 12 Feb · 5:30 PM onwards</span>
              <span>
                <img
                  src={locationPinIcon}
                  alt=""
                  style={{ width: '16px', height: '16px' }}
                />
                Venue: Rangbhoomi Spaces & Events
              </span>
            </div>
          </div>
        </div>

        <EventCalendar />

        <details
          className={`past-events reveal ${isVisible[3] ? 'visible' : ''}`}
          ref={refs[3]}
        >
          <summary>
            <span className="past-events-title">Past Events</span>
            <span className="past-events-count">
              {PAST_EVENTS.length} events
            </span>
          </summary>
          <ul>
            {PAST_EVENTS.map((event) => (
              <li key={event.title}>
                <div className="past-event-date">{event.date}</div>
                <div>
                  <h3>
                    {event.title} <span lang="bn">{event.bengali}</span>
                  </h3>
                  <p>{event.desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </section>
  );
}
