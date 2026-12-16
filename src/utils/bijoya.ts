export const BIJOYA_REGISTRATION_CLOSED = true;
export const BIJOYA_MEMBER_RATE = 650;
export const BIJOYA_NON_MEMBER_RATE = 750;
export const BIJOYA_MAX_PERSONS = 20;

// Shown until the backend pricing endpoint responds (the backend is the source of truth).
export const BIJOYA_EVENT_FALLBACK = {
  date: '22nd November 2026',
  time: '5:00 PM onwards',
  venue: 'CCRT',
} as const;

export const BIJOYA_TIER_LABELS: Record<string, string> = {
  founding: 'Founding Member',
  lifetime: 'Lifetime Member',
  yearly: 'Yearly (Family) Member',
  yearly_individual: 'Yearly (Individual) Member',
  none: 'Non-member',
};

export type BijoyaCurryKey = 'mutton_curry' | 'chicken_kosha' | 'chhanar_dalna';

export interface BijoyaMainCurryCounts {
  mutton_curry: number;
  chicken_kosha: number;
  chhanar_dalna: number;
}

export const EMPTY_BIJOYA_CURRIES: BijoyaMainCurryCounts = {
  mutton_curry: 0,
  chicken_kosha: 0,
  chhanar_dalna: 0,
};

export const BIJOYA_MAIN_CURRIES: readonly { key: BijoyaCurryKey; label: string; tag?: string }[] = [
  { key: 'mutton_curry', label: 'Mutton Curry with Aloo' },
  { key: 'chicken_kosha', label: 'Chicken Kosha' },
  { key: 'chhanar_dalna', label: 'Chhanar Dalna', tag: 'Veg' },
] as const;

export const BIJOYA_DINNER_MENU: readonly {
  course: string;
  items: readonly string[];
  choiceNote?: string;
  choices?: readonly string[];
}[] = [
  {
    course: 'Welcome Snacks',
    items: [
      'Fish Finger – 2 Pieces',
      'Vegetable Cutlet – 1 Piece',
      'Assorted Cold Drinks – 3 Varieties',
    ],
  },
  {
    course: 'Main Course',
    items: [
      'Plain Basmati Rice',
      'Jhuri Aloo Bhaja',
      'Vegetable Moong Dal',
    ],
    choiceNote: 'Choice of Main Course (1 per attendee):',
    choices: [
      'Mutton Curry with Aloo',
      'Chicken Kosha',
      'Chhanar Dalna',
    ],
  },
  {
    course: 'Chutney & Dessert',
    items: [
      'Pineapple Chutney',
      'Gur er Roshogolla',
    ],
  },
  {
    course: 'After Dinner',
    items: ['Mouth Freshener'],
  },
] as const;

export const sumBijoyaCurries = (counts: BijoyaMainCurryCounts): number =>
  counts.mutton_curry + counts.chicken_kosha + counts.chhanar_dalna;

export const formatBijoyaCurrySummary = (counts?: Partial<BijoyaMainCurryCounts> | null): string => {
  if (!counts) return '';
  return BIJOYA_MAIN_CURRIES
    .map(({ key, label }) => {
      const n = Number(counts[key] || 0);
      return n > 0 ? `${n} × ${label}` : '';
    })
    .filter(Boolean)
    .join(', ');
};

/** Mirrors the backend: first `slotsRemaining` persons pay the member rate, the rest the standard rate. */
export const computeBijoyaAmount = (
  persons: number,
  slotsRemaining: number,
  memberRate: number = BIJOYA_MEMBER_RATE,
  nonMemberRate: number = BIJOYA_NON_MEMBER_RATE,
) => {
  const discounted = Math.max(0, Math.min(persons, slotsRemaining));
  const standard = Math.max(0, persons - discounted);
  return {
    discounted,
    standard,
    total: discounted * memberRate + standard * nonMemberRate,
  };
};

