import type { TierId } from '../utils/membership';

// Wording for the membership page. Prices are not here: they come from the back end.

export interface TierText {
  id: TierId;
  name: string;
  alt: string;
  ribbon: string;
  highlights: string[];
  /** The same points, shortened to one line each for the phone tiles */
  shortHighlights: string[];
  intro?: string;
  perks: [group: string, items: string[]][];
}

export const TIERS: TierText[] = [
  {
    id: 'bronze', name: 'Bronze', alt: 'Belong', ribbon: 'Essential',
    highlights: [
      'Official KBCA membership and digital membership card',
      '₹100 annual participation voucher',
      'Community updates and announcements',
    ],
    shortHighlights: [
      'KBCA membership and digital card',
      '₹100 annual participation voucher',
      'Community updates and announcements',
    ],
    perks: [
      ['Durga Puja', [
        'Bhog(Prasad) on all five days',
      ]],
      ['Lakshmi and Saraswati Puja', [
        'Bhog(Prasad)',
      ]],
      ['Social and cultural events', [
        '₹100 annual participation voucher',
      ]],
      ['Merchandise and year-round', [
        'Digital membership card',
        'Members-only programmes',
        'Enhanced community engagement opportunities',
        'Partner benefits',
      ]],
    ],
  },
  {
    id: 'silver', name: 'Silver', alt: 'Participate', ribbon: 'Advantage',
    highlights: [
      '10% off Poila Boishakh, Bijoya and Annual Picnic',
      'Priority access to Pushpanjali, Bhog and Maa-er-Baran',
      'Exclusive member programmes and partner benefits',
    ],
    shortHighlights: [
      '10% off Poila Boishakh, Bijoya and Picnic',
      'Priority Pushpanjali, Bhog and Maa-er-Baran',
      'Member programmes and partner benefits',
    ],
    perks: [
      ['Durga Puja', [
        'Bhog(Prasad) on all five days',
        'Priority Pushpanjali slots 1 / 2',
        'Priority Maa er Baran slots 1 / 2',
        'Priority Anandamela stall booking',
      ]],
      ['Lakshmi and Saraswati Puja', [
        'Bhog(Prasad)',
        'Priority Haat-e Khori registration',
      ]],
      ['Social and cultural events', [
        '10% off Poila Boishakh, Bijoya and Picnic',
        'Cultural Evening priority ticket booking',
      ]],
      ['Merchandise and year-round', [
        'Digital membership card',
        'Members-only programmes',
        'Priority workshop registration and partner benefits',
      ]],
    ],
  },
  {
    id: 'gold', name: 'Gold', alt: 'Celebrate', ribbon: 'Premium',
    highlights: [
      '50% off Poila Boishakh, Bijoya and Annual Picnic',
      'All Silver access and priority privileges',
      'Exclusive Puja privileges and reserved cultural seating',
      'Complimentary parking pass and welcome kit',
    ],
    shortHighlights: [
      '50% off Poila Boishakh, Bijoya and Picnic',
      'All Silver access and priority privileges',
      'Puja privileges and reserved cultural seating',
      'Free parking pass and welcome kit',
    ],
    intro: 'Everything in Silver Participate, plus:',
    perks: [
      ['Durga Puja', [
        'Priority Pushpanjali slots 1 / 2',
        'Ashtami Dala Puja reservation for 1 member (puja items self-sponsored)',
        'Parking pass included',
        'Packaged takeaway Bhog',
        'Reserved cultural programme seating',
        'Preferential Anandamela stall charges, where offered',
      ]],
      ['Lakshmi and Saraswati Puja', [
        'Packaged takeaway Bhog',
      ]],
      ['Social and cultural events', [
        '50% off Poila Boishakh, Bijoya and Picnic',
        'Reserved seating at Poila Boishakh and the Cultural Evening',
        'Artist interactions, exclusive receptions and VIP seating',
        'KBCA Event Volunteering and Seva opportunity for up to 2 members as per availability',
      ]],
      ['Merchandise and year-round', [
        'Welcome merchandise kit included',
        'Priority registration for selected programmes',
        'Special recognition on selected KBCA platforms',
      ]],
    ],
  },
];

type Cell = boolean | string;

/** Benefits matrix: [benefit, Bronze, Silver, Gold]. */
export const MATRIX: { group: string; rows: [label: string, bronze: Cell, silver: Cell, gold: Cell][] }[] = [
  {
    group: 'Membership',
    rows: [
      ['Validity', '1 year', '1 year', '1 year'],
    ],
  },
  {
    group: 'Durga Puja',
    rows: [
      ['Bhog(Prasad) on all five days', true, true, true],
      ['Priority Pushpanjali slots 1 / 2', false, true, true],
      ['Priority Maa er Baran slots 1 / 2', false, true, true],
      ['Priority Anandamela stall booking', false, true, true],
      ['Preferential Anandamela stall charges', false, false, 'Where offered'],
      ['Parking pass (one per membership)', 'Paid', 'Paid', 'Included'],
      ['Packaged Bhog (takeaway)¹', false, false, 'Available'],
      ['Ashtami Dala Puja reservation, puja items self-sponsored²', false, false, '1 member'],
      ['Reserved cultural programme seating', false, false, true],
    ],
  },
  {
    group: 'Lakshmi Puja',
    rows: [
      ['Bhog(Prasad)', true, true, true],
      ['Packaged Bhog (takeaway)¹', false, false, 'Available'],
    ],
  },
  {
    group: 'Saraswati Puja',
    rows: [
      ['Bhog(Prasad)', true, true, true],
      ['Packaged Bhog (takeaway)¹', false, false, 'Available'],
      ['Priority Haat-e Khori registration', false, true, true],
    ],
  },
  {
    group: 'Social and cultural events',
    rows: [
      ['Annual participation voucher (one per membership)', '₹100', false, false],
      ['Poila Boishakh participation fee discount', false, '10%', '50%'],
      ['Poila Boishakh reserved seating, where applicable', false, false, true],
      ['Bijoya participation fee discount', false, '10%', '50%'],
      ['Picnic participation fee discount', false, '10%', '50%'],
      ['Cultural Evening priority ticket booking', false, true, true],
      ['Cultural Evening reserved seating', false, false, true],
      ['Cultural Evening ticket discount', false, false, 'To be decided'],
      ['Artist interactions and exclusive receptions, where offered', false, false, true],
      ['VIP seating at selected events', false, false, true],
      ['Event volunteering and Seva, as per availability', false, false, 'Up to 2 members'],
    ],
  },
  {
    group: 'Merchandise and year-round benefits',
    rows: [
      ['Welcome merchandise (one kit per membership)', 'At cost', 'At cost', 'Included'],
      ['Optional commemorative merchandise offers', 'Where offered', 'Where offered', 'Where offered'],
      ['Digital membership card', true, true, true],
      ['Members-only programmes, events and content', true, true, true],
      ['Enhanced community engagement opportunities', true, true, true],
      ['Priority workshop registration and preferential fees³', false, true, true],
      ['Priority registration for selected programmes', false, false, true],
      ['Special recognition on selected KBCA platforms', false, false, true],
      ['Partner benefits⁴', true, true, true],
    ],
  },
];

export const MATRIX_NOTES = [
  '¹ Per registered person; takeaway charges and rules to be approved.',
  '² Limited ritual reservations, subject to Puja committee guidelines and capacity. Dala Puja items are self-sponsored.',
  '³ Workshop pricing subject to approval.',
  '⁴ All members receive eligible partner benefits as agreements go live, for example healthcare, diagnostics, education, dining, retail, hospitality and wellness.',
  'Member priority slots for Pushpanjali and Maa er Baran depend on capacity; for non-members they are first-come, first-served. All Gold members receive identical privileges regardless of the number of members, except that Volunteering and Seva is for 1 member on a 1-member membership.',
];

export const RELATIONS = ['Spouse/Partner', 'Child', 'Parent', 'Parent-in-law', 'Brother', 'Sister', 'Relative', 'Friend', 'Other'];
