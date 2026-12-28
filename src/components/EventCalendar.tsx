import './EventCalendar.css';

type Status = 'planned' | 'proposed' | 'festival';

interface CalendarEvent {
  id: string;
  start: string; // YYYY-MM-DD
  end?: string; // last day, for events over several days
  title: string;
  bengali: string;
  status: Status;
  note?: string;
  link?: { href: string; label: string; external?: boolean };
}

const YEAR = 2027;

// KBCA annual plan for 2027. Proposed dates may still change.
const EVENTS: CalendarEvent[] = [
  {
    id: 'saraswati-puja',
    start: '2027-02-11',
    title: 'Saraswati Puja',
    bengali: 'সরস্বতী পূজা',
    status: 'planned',
    link: { href: '/donate', label: 'Donate' },
  },
  {
    id: 'aaroh',
    start: '2027-02-12',
    title: 'ĀROH Cultural Concert',
    bengali: 'আরোহ',
    status: 'planned',
    note: '5:30 PM onwards',
    link: { href: 'https://link.district.in/DSTRKT/4l1jhx41', label: 'Tickets', external: true },
  },
  { id: 'poila-boishakh', start: '2027-04-17', title: 'Poila Boishakh Celebration', bengali: 'পয়লা বৈশাখ', status: 'proposed' },
  { id: 'robibaar-feast', start: '2027-06-13', title: 'Robibaar Feast', bengali: 'রবিবার', status: 'proposed' },
  { id: 'pre-pujo-meet', start: '2027-09-12', title: 'Pre-Pujo Meet', bengali: 'প্রাক পুজো বৈঠক', status: 'proposed' },
  { id: 'durga-puja', start: '2027-10-05', end: '2027-10-10', title: 'Durga Puja 2027', bengali: 'দুর্গাপূজা', status: 'festival' },
  { id: 'lokkhi-puja', start: '2027-10-14', title: 'Kojagari Lokkhi Puja', bengali: 'কোজাগরী লক্ষ্মীপূজা', status: 'festival' },
  { id: 'bijoya', start: '2027-11-21', title: 'Bijoya Sammilani', bengali: 'বিজয়া সম্মিলনী', status: 'proposed' },
  { id: 'picnic', start: '2027-12-12', title: 'Annual Picnic', bengali: 'চড়ুইভাতি', status: 'proposed' },
];

const STATUS_LABEL: Record<Status, string> = {
  planned: 'Planned',
  proposed: 'Proposed',
  festival: 'Festival date',
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Dates are calendar days in India; build them at noon UTC so no time zone can shift the day.
const toDate = (iso: string) => new Date(`${iso}T12:00:00Z`);
const lastDay = (e: CalendarEvent) => e.end ?? e.start;
const compact = (iso: string) => iso.replace(/-/g, '');
const dayAfter = (iso: string) => {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

function dayLabel(e: CalendarEvent) {
  const start = toDate(e.start);
  const short = (d: Date) => WEEKDAYS[d.getUTCDay()].slice(0, 3);
  if (!e.end) return { days: String(start.getUTCDate()), weekday: WEEKDAYS[start.getUTCDay()], shortDay: short(start) };
  const end = toDate(e.end);
  return {
    days: `${start.getUTCDate()}–${end.getUTCDate()}`,
    weekday: `${WEEKDAYS[start.getUTCDay()]} – ${WEEKDAYS[end.getUTCDay()]}`,
    shortDay: `${short(start)}–${short(end)}`,
  };
}

function details(e: CalendarEvent) {
  const parts = [`Kondapur Bengali Cultural Association (KBCA). ${STATUS_LABEL[e.status]}.`];
  if (e.status === 'proposed') parts.push('The date may change: see kbcahyd.co.in for updates.');
  if (e.note) parts.push(e.note + '.');
  return parts.join(' ');
}

function googleCalendarUrl(e: CalendarEvent) {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `KBCA: ${e.title}`,
    dates: `${compact(e.start)}/${compact(dayAfter(lastDay(e)))}`,
    details: details(e),
    ctz: 'Asia/Kolkata',
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

function downloadIcs() {
  const escape = (text: string) => text.replace(/[\\;,]/g, (c) => `\\${c}`);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//KBCA//Calendar 2027//EN',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:KBCA 2027',
    ...EVENTS.flatMap((e) => [
      'BEGIN:VEVENT',
      `UID:${e.id}-${YEAR}@kbcahyd.co.in`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(e.start)}`,
      `DTEND;VALUE=DATE:${compact(dayAfter(lastDay(e)))}`,
      `SUMMARY:${escape(`KBCA: ${e.title}`)}`,
      `DESCRIPTION:${escape(details(e))}`,
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ];
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `KBCA-calendar-${YEAR}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function EventCalendar() {
  const today = todayIso();
  const nextId = EVENTS.find((e) => lastDay(e) >= today)?.id;

  return (
    // A div, not a <section>: the site gives every section extra padding.
    <div className="event-calendar" id="event-calendar" role="region" aria-labelledby="event-calendar-title">
      <div className="cal-head">
        <div>
          <div className="section-label">বার্ষিক পরিকল্পনা · Annual Planning</div>
          <h3 id="event-calendar-title">KBCA Calendar {YEAR}</h3>
        </div>
        <button type="button" className="event-action-btn cal-addall" onClick={downloadIcs}>
          <span className="cal-long">Add all to my calendar</span>
          <span className="cal-short" aria-hidden="true">+ Add all</span>
        </button>
      </div>

      <ul className="cal-list">
        {EVENTS.map((e) => {
          const { days, weekday, shortDay } = dayLabel(e);
          const month = MONTHS[toDate(e.start).getUTCMonth()].slice(0, 3);
          return (
            <li key={e.id} className={`cal-row is-${e.status}${lastDay(e) < today ? ' is-past' : ''}`}>
              <div className="cal-date">
                <b>{days}</b>
                <span>{month}<i className="cal-wd">{shortDay}</i></span>
              </div>
              <div className="cal-main">
                <div className="cal-title">
                  {e.title} <span lang="bn">{e.bengali}</span>
                  {e.id === nextId && <em className="cal-next">Next up</em>}
                </div>
                <div className="cal-sub">{weekday}{e.note ? ` · ${e.note}` : ''}</div>
              </div>
              <div className="cal-side">
                <span className={`cal-status is-${e.status}`}>{STATUS_LABEL[e.status]}</span>
                {e.link && (
                  <a className="cal-link" href={e.link.href} {...(e.link.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                    {e.link.label}
                  </a>
                )}
                <a className="cal-gcal" href={googleCalendarUrl(e)} target="_blank" rel="noopener noreferrer" aria-label={`Add ${e.title} to Google Calendar`}>
                  + Calendar
                </a>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="cal-footnote">Proposed dates may change. Festival dates follow the Bengali almanac.</p>
    </div>
  );
}
