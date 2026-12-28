import { useEffect, useRef } from 'react';
import logo from '../assets/kbca_white_logo_320.png';
import { MembershipCard, formatDate } from '../utils/membership';
import './MembershipCards.css';

const roleOf = (card: MembershipCard, primaryName: string): string => {
  if (!card.relation) return 'Primary member';
  return card.relation === 'Other' ? `Registered with ${primaryName}` : `${card.relation} of ${primaryName}`;
};

function Card({ card, primaryName }: { card: MembershipCard; primaryName: string }) {
  return (
    <li className={`mcard ${card.style}`}>
      <div className="mcard-top">
        <img src={logo} alt="" width={52} height={52} />
        <p className="mcard-org">Kondapur Bengali Cultural Association<small>Registration No. 569/2026</small></p>
      </div>
      <p className="mcard-tier">{card.label}</p>
      <div className="mcard-who">
        <p className="mcard-name">{card.name}</p>
        <p className="mcard-role">{roleOf(card, primaryName)}</p>
      </div>
      <dl className="mcard-foot">
        <div><dt>Member ID</dt><dd>{card.card_no}</dd></div>
        <div><dt>{card.valid_until ? 'Valid until' : 'Validity'}</dt><dd>{card.valid_until ? formatDate(card.valid_until) : 'For life'}</dd></div>
      </dl>
    </li>
  );
}

/** A digital card for every registered person on the membership. */
export default function MembershipCards({ cards }: { cards: MembershipCard[] }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.location.hash === '#cards') ref.current?.scrollIntoView();
  }, []);

  return (
    <div id="cards" className="cards" ref={ref}>
      <div className="label">{cards.length === 1 ? 'Your digital membership card' : `Digital membership cards (${cards.length})`}</div>
      <p className="mnote">
        {cards.length === 1 ? 'Show this card when you claim a member benefit.' : 'Everyone registered has their own card. Show it when claiming a member benefit.'}
      </p>
      <ul className="mcards">{cards.map((card) => <Card key={card.card_no} card={card} primaryName={cards[0].name} />)}</ul>
    </div>
  );
}
