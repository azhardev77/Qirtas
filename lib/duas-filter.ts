export const DUA_CATEGORIES = [
  'morning_evening',
  'travel',
  'food',
  'hardship',
  'ramadan',
  'general',
] as const;

export type DuaCategory = (typeof DUA_CATEGORIES)[number];

export const DUA_CATEGORY_LABELS: Record<DuaCategory, string> = {
  morning_evening: 'Morning / Evening',
  travel: 'Travel (Safar)',
  food: 'Food & Meals',
  hardship: 'Hardship & Ease',
  ramadan: 'Ramadan',
  general: 'General',
};

export type DuaEntry = {
  id: string;
  category: DuaCategory;
  title: string;
  arabic: string;
  transliteration: string;
  meaning: string;
  source: string;
  tags: string[];
  verified: boolean;
};

export function filterDuas(
  items: readonly DuaEntry[],
  category: '' | DuaCategory,
  query: string,
): DuaEntry[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (category && item.category !== category) return false;
    if (!q) return true;
    const haystack = [
      item.title,
      item.transliteration,
      item.meaning,
      item.tags.join(' '),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}
