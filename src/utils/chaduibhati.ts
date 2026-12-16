export const CHADUIBHATI_REGISTRATION_CLOSED = true;
export const CHADUIBHATI_MEMBER_RATE = 1000;
export const CHADUIBHATI_NON_MEMBER_RATE = 1200;
export const CHADUIBHATI_MAX_PERSONS = 20;

export const CHADUIBHATI_VENUE_MAP_URL = 'https://maps.app.goo.gl/Sp9N5jJnBvFnwv4K9';

// Shown until the backend pricing endpoint responds (the backend is the source of truth).
export const CHADUIBHATI_EVENT_FALLBACK = {
  date: '13th December 2026',
  time: '8:00 AM – 6:00 PM',
  venue: 'Samrat Farms',
} as const;

export const CHADUIBHATI_TIER_LABELS: Record<string, string> = {
  founding: 'Founding Member',
  lifetime: 'Lifetime Member',
  yearly: 'Yearly (Family) Member',
  yearly_individual: 'Yearly (Individual) Member',
  none: 'Non-member',
};

export type ChaduibhatiCurryKey = 'mutton_curry' | 'chicken_curry' | 'chanar_dalna';

export interface ChaduibhatiMainCurryCounts {
  mutton_curry: number;
  chicken_curry: number;
  chanar_dalna: number;
}

export const EMPTY_CHADUIBHATI_CURRIES: ChaduibhatiMainCurryCounts = {
  mutton_curry: 0,
  chicken_curry: 0,
  chanar_dalna: 0,
};

export const CHADUIBHATI_MAIN_CURRIES: readonly { key: ChaduibhatiCurryKey; label: string; tag?: string }[] = [
  { key: 'mutton_curry', label: 'Mutton Curry with Aloo' },
  { key: 'chicken_curry', label: 'Chicken Curry' },
  { key: 'chanar_dalna', label: 'Chanar Dalna', tag: 'Veg' },
] as const;

export const CHADUIBHATI_MENU: readonly {
  course: string;
  items: readonly string[];
  choiceNote?: string;
  choices?: readonly string[];
  afterItems?: readonly string[];
}[] = [
  {
    course: '🌅 Breakfast',
    items: [
      'Luchi – 4 pcs',
      'Alur Dum – 3 pcs Aloo',
      'Mishti Bonde',
      'Tea',
    ],
  },
  {
    course: '🍛 Lunch',
    items: [
      'Plain Basmati Rice',
      'Jhuri Alubhaja',
      'Veg Mug Dal',
      'Beguni – 1 pc',
    ],
    choiceNote: 'Choice of Main Course (1 per attendee):',
    choices: [
      'Mutton Curry with Aloo',
      'Chicken Curry',
      'Chanar Dalna',
    ],
    afterItems: [
      'Chutney',
      'Gur Roshogolla',
      'Mouth Freshener',
    ],
  },
  {
    course: '☕ Evening',
    items: [
      'Palak and Onion Pakoda',
      'Tea',
    ],
  },
] as const;

export const sumChaduibhatiCurries = (counts: ChaduibhatiMainCurryCounts): number =>
  counts.mutton_curry + counts.chicken_curry + counts.chanar_dalna;

export const formatChaduibhatiCurrySummary = (counts?: Partial<ChaduibhatiMainCurryCounts> | null): string => {
  if (!counts) return '';
  return CHADUIBHATI_MAIN_CURRIES
    .map(({ key, label }) => {
      const n = Number(counts[key] || 0);
      return n > 0 ? `${n} × ${label}` : '';
    })
    .filter(Boolean)
    .join(', ');
};

/** Mirrors the backend: first `slotsRemaining` persons pay the member rate, the rest the standard rate. */
export const computeChaduibhatiAmount = (
  persons: number,
  slotsRemaining: number,
  memberRate: number = CHADUIBHATI_MEMBER_RATE,
  nonMemberRate: number = CHADUIBHATI_NON_MEMBER_RATE,
) => {
  const discounted = Math.max(0, Math.min(persons, slotsRemaining));
  const standard = Math.max(0, persons - discounted);
  return {
    discounted,
    standard,
    total: discounted * memberRate + standard * nonMemberRate,
  };
};
