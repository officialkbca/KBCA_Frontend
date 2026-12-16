import useScrollReveal from '../hooks/useScrollReveal';
import './Team.css';

// Import member photos
import img01Ayan from '../assets/01_ayan.jpg';
import img02Tanaya from '../assets/02_tanaya.jpg';
import img03Subhadip from '../assets/03_subhadip.jpg';
import img04Subhajit from '../assets/04_subhajit.jpg';
import img05Shashank from '../assets/05_shashank.jpg';
import img06Anirban from '../assets/06_anirban.jpg';
import img07Shankar from '../assets/07_shankar_parida.png';
import img08Sourabh from '../assets/08_sourabh.jpg';
import img09Biswajit from '../assets/09_biswajit.jpg';
import img10Shouvik from '../assets/10_shouvik.png';

interface Director {
  name: string;
  photo: string;
}

const BOARD_TERM = '2026–2029';

// Flat board: no individual designations. Keep in alphabetical order by first name.
const DIRECTORS: Director[] = [
  { name: 'Anirban Goswami',         photo: img06Anirban  },
  { name: 'Ayan Deb Barman',         photo: img01Ayan     },
  { name: 'Biswajit Ghosh',          photo: img09Biswajit },
  { name: 'J Shankar Parida',        photo: img07Shankar  },
  { name: 'Shashank Mitra',          photo: img05Shashank },
  { name: 'Shouvik S Mazumdar',      photo: img10Shouvik  },
  { name: 'Sourabh Maity',           photo: img08Sourabh  },
  { name: 'Subhadip Bhattacharyya',  photo: img03Subhadip },
  { name: 'Subhajit Ghosh',          photo: img04Subhajit },
  { name: 'Tanaya Bhattacharyya',    photo: img02Tanaya   },
];

export default function Team() {
  const { refs, isVisible } = useScrollReveal(2);

  return (
    <section className="meet-team" id="team">
      <div className="container">

        {/* ── Header ── */}
        <div className={`reveal ${isVisible[0] ? 'visible' : ''}`} ref={refs[0]}>
          <div className="section-label">পরিচয় · Committee</div>
          <h2>Meet the Founders</h2>
          <p className="team-sub">
            The Founding Executive Committee — The passionate individuals who
            envisioned KBCA, brought it to life, and continue to lead through
            dedication, commitment, and collective effort, keeping the Bengali
            spirit alive while building a stronger, more united community.
          </p>
        </div>

        {/* ── Board of Directors ── */}
        <div
          className={`reveal reveal-delay-1 ${isVisible[1] ? 'visible' : ''}`}
          ref={refs[1]}
        >
          <h3 className="board-label">
            <span>Board of Directors of the Executive Committee · {BOARD_TERM}</span>
          </h3>
          <div className="board-grid">
            {DIRECTORS.map((director) => (
              <div key={director.name} className="leader-card">
                <div className="leader-avatar">
                  <img src={director.photo} alt={director.name} className="leader-avatar__img" />
                </div>
                <h4 className="leader-name">{director.name}</h4>
              </div>
            ))}
          </div>
        </div>

      </div>
    </section>
  );
}
