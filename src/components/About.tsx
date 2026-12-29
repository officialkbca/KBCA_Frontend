import { useState } from 'react';
import useScrollReveal from '../hooks/useScrollReveal';
import './About.css';

type Part = { text: string; line?: boolean };

// "line" marks the Bengali lines and the turning points, shown in gold italics.
const STORY: Part[] = [
  { text: 'In the sprawling tech corridors of Kondapur, a small flame of Bengal refused to go out. Kondapur Bengali Cultural Association was born from the longing of families who carried within them the fragrance of Durga Puja pandals, the melody of Rabindra Sangeet, and the magic of adda over chai.' },
  { text: 'We believe that culture is not something you leave behind when you move cities. It is something you carry forward, celebrate, and share with the next generation.' },
  { text: 'Back in April 2026, five or six families sat together in a living room with a very Bengali thought: why don’t we have something of our own here? Our own Pujo, our own adda, our own para.' },
  { text: 'Gharwa Pujo korbo. Nijer parar Pujo. Amader ekta Pujo hobe.', line: true },
  { text: 'Nothing grand, nothing ambitious. Just a little piece of Bengal in the place we now call home.' },
  { text: 'As word spread, we found how many others were looking for exactly the same thing: probashi Bengalis who missed the conch shell at dusk, Rabindra Sangeet on a Sunday morning, and the warmth of the para they had left behind.' },
  { text: 'Then came our first Durga Puja, and with it thousands of people. Volunteers stood for hours in the heat, took charge of things we had never thought of, and did it without being asked and without expecting anything in return. Bijoya, Chaduibhati and many evenings of music and adda followed.' },
  { text: 'Somewhere along the way, we realised this no longer belonged to the few families who started it. No one was doing us a favour. They had found what they had been missing: their own para, their own people, their own little Bengal.' },
  { text: 'It was no longer Amar. It had become Amader.', line: true },
  { text: 'Our only hope is that we hold on to this spirit, and that KBCA keeps growing, not just in numbers, but in warmth, belonging and togetherness. Because culture is not only about the festivals we celebrate. It is about finding our home in each other.' },
  { text: 'Amar theke Amader.', line: true },
];

// Shown before "Read the full story": the welcome and how it began.
const OPENING = 4;

export default function About() {
  const { refs, isVisible } = useScrollReveal(1);
  const [open, setOpen] = useState(false);
  const shown = open ? STORY : STORY.slice(0, OPENING);

  return (
    <section className="about" id="about">
      <div className="container">
        <div className="about-grid">
          <div
            className={`about-text reveal ${
              isVisible[0] ? 'visible' : ''
            }`}
            ref={refs[0]}
          >
            <div className="section-label">আমাদের কথা · Our Story</div>
            <h2>
              Born of <em>Nostalgia,</em>
              <br />
              Built on Belonging
            </h2>
            <div className="divider-motif">
              <div className="divider-motif-inner">✦</div>
            </div>
            <div id="our-story-text">
              {shown.map((part) => (
                <p key={part.text} className={part.line ? 'story-line' : undefined}>{part.text}</p>
              ))}
              {open && (
                <p className="story-signoff">
                  With love and gratitude,
                  <br />
                  <strong>Founders of KBCA</strong>
                </p>
              )}
            </div>
            <div style={{ marginTop: '36px', display: 'flex', gap: '24px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-ghost"
                style={{ fontSize: '0.78rem', padding: '11px 28px' }}
                aria-expanded={open}
                aria-controls="our-story-text"
                onClick={() => setOpen((o) => !o)}
              >
                {open ? 'Show less' : 'Read the full story'}
              </button>
              <a href="#team" className="btn-ghost" style={{ fontSize: '0.78rem', padding: '11px 28px' }}>
                Meet the Founders
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
