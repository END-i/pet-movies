import { RECENT_RELEASE_DAYS } from './config';
import { normalizeAgeFilter } from './ageRating';
import { parsePositiveInteger } from './pagination';
import type { CatalogItem } from './types';
import { SORTS } from './discover';

// Catalog filters, presets and their URL form; the page component only holds the state.

export type Category = '' | 'all' | 'movie' | 'cartoon' | 'tv' | 'cartoonTv';

export interface DiscoverPayload {
  page: number;
  totalPages: number;
  totalResults: number;
  results: CatalogItem[];
}

export type ReleasePeriod = 'all' | '7' | '30' | '90' | '120' | 'custom';
export type FilterPreset = '' | 'adult' | 'family' | 'child12' | 'new' | 'documentary';

export const releasePeriodOptions: ReleasePeriod[] = ['all', '7', '30', '90', '120', 'custom'];
export const filterPresetOptions: FilterPreset[] = [
  '',
  'adult',
  'family',
  'child12',
  'new',
  'documentary'
];

export const categoryOptions: Array<{ value: Exclude<Category, ''>; uk: string; en: string }> = [
  { value: 'all', uk: 'Усе', en: 'All' },
  { value: 'movie', uk: 'Фільми', en: 'Movies' },
  { value: 'cartoon', uk: 'Мультфільми', en: 'Cartoons' },
  { value: 'tv', uk: 'Серіали', en: 'TV series' },
  { value: 'cartoonTv', uk: 'Мультсеріали', en: 'Animated series' }
];

export const presetOptions: Array<{ value: Exclude<FilterPreset, ''>; uk: string; en: string }> = [
  { value: 'new', uk: 'Новинки', en: 'New releases' },
  { value: 'adult', uk: 'Всі фільми', en: 'All movies' },
  { value: 'documentary', uk: 'Документалки', en: 'Documentaries' },
  { value: 'family', uk: 'Для сім’ї', en: 'Family' },
  { value: 'child12', uk: 'Дитина 12+', en: 'Kids 12+' }
];

export const movieGenres = [
  { id: '', uk: 'Будь-який жанр', en: 'Any genre' },
  { id: '28', uk: 'Бойовик', en: 'Action' },
  { id: '35', uk: 'Комедія', en: 'Comedy' },
  { id: '18', uk: 'Драма', en: 'Drama' },
  { id: '14', uk: 'Фентезі', en: 'Fantasy' },
  { id: '27', uk: 'Жахи', en: 'Horror' },
  { id: '10749', uk: 'Романтика', en: 'Romance' },
  { id: '878', uk: 'Наукова фантастика', en: 'Science fiction' },
  { id: '53', uk: 'Трилер', en: 'Thriller' },
  { id: '10751', uk: 'Сімейний', en: 'Family' },
  { id: '99', uk: 'Документальний', en: 'Documentary' }
];

export const tvGenres = [
  { id: '', uk: 'Будь-який жанр', en: 'Any genre' },
  { id: '10759', uk: 'Бойовик і пригоди', en: 'Action & adventure' },
  { id: '35', uk: 'Комедія', en: 'Comedy' },
  { id: '18', uk: 'Драма', en: 'Drama' },
  { id: '9648', uk: 'Містика', en: 'Mystery' },
  { id: '10765', uk: 'Фантастика і фентезі', en: 'Sci-Fi & fantasy' },
  { id: '10751', uk: 'Сімейний', en: 'Family' },
  { id: '10762', uk: 'Дитячий', en: 'Kids' }
];

// Titles with only a handful of votes are mostly unreleased or obscure; hide them by default.
export const DEFAULT_MIN_VOTES = '50';
export const voteOptions = ['0', '10', '20', '50', '100', '200', '1000', '5000'];

/** A typed vote count: whole digits up to a million; anything else means "any" (''). */
export function cleanVotes(raw: string): string {
  const value = raw.trim();
  if (!/^\d+$/.test(value)) return '';
  return String(Math.min(1_000_000, Number(value)));
}

export const countryOptions = [
  { code: 'UA', uk: 'Україна', en: 'Ukraine' },
  { code: 'US', uk: 'США', en: 'USA' },
  { code: 'GB', uk: 'Велика Британія', en: 'United Kingdom' },
  { code: 'FR', uk: 'Франція', en: 'France' },
  { code: 'DE', uk: 'Німеччина', en: 'Germany' },
  { code: 'IT', uk: 'Італія', en: 'Italy' },
  { code: 'ES', uk: 'Іспанія', en: 'Spain' },
  { code: 'PL', uk: 'Польща', en: 'Poland' },
  { code: 'SE', uk: 'Швеція', en: 'Sweden' },
  { code: 'DK', uk: 'Данія', en: 'Denmark' },
  { code: 'NO', uk: 'Норвегія', en: 'Norway' },
  { code: 'CA', uk: 'Канада', en: 'Canada' },
  { code: 'AU', uk: 'Австралія', en: 'Australia' },
  { code: 'JP', uk: 'Японія', en: 'Japan' },
  { code: 'KR', uk: 'Південна Корея', en: 'South Korea' },
  { code: 'IN', uk: 'Індія', en: 'India' },
  { code: 'TR', uk: 'Туреччина', en: 'Turkey' }
];

export interface CatalogFilters {
  category: Category;
  genre: string;
  minRating: string;
  minVotes: string;
  year: string;
  sortBy: string;
  query: string;
  includeCountry: string;
  ageRating: string;
  releaseDateGte: string;
  releaseDateLte: string;
  releasePeriod: ReleasePeriod;
  limit: string;
  preset: FilterPreset;
  /** TMDB keyword id: a theme from THEMES or a tag opened from a title page. */
  keyword: string;
  /** The tag's name for a keyword that is not in THEMES (TMDB tags are English). */
  keywordName: string;
}

export interface Theme {
  keyword: string;
  uk: string;
  en: string;
}

/** Collections by motif: TMDB keywords (ids checked against /search/keyword). */
export const THEMES: Theme[] = [
  { keyword: '4379', uk: 'Подорожі в часі', en: 'Time travel' },
  { keyword: '10051', uk: 'Пограбування', en: 'Heists' },
  { keyword: '9882', uk: 'Космос', en: 'Space' },
  { keyword: '9715', uk: 'Супергерої', en: 'Superheroes' },
  { keyword: '10349', uk: 'Виживання', en: 'Survival' },
  { keyword: '4458', uk: 'Постапокаліпсис', en: 'Post-apocalypse' },
  { keyword: '310', uk: 'Штучний інтелект', en: 'Artificial intelligence' },
  { keyword: '12377', uk: 'Зомбі', en: 'Zombies' },
  { keyword: '9951', uk: 'Прибульці', en: 'Aliens' },
  { keyword: '12616', uk: 'Динозаври', en: 'Dinosaurs' },
  { keyword: '1956', uk: 'Друга світова', en: 'World War II' },
  { keyword: '9672', uk: 'Реальні історії', en: 'True stories' },
  { keyword: '10391', uk: 'Мафія', en: 'Mafia' },
  { keyword: '7312', uk: 'Подорож дорогою', en: 'Road trips' },
  { keyword: '6075', uk: 'Спорт', en: 'Sports' }
];

/**
 * Collections by mood: several TMDB keywords joined by "|", so a title needs any one of them.
 * Ids checked against /search/keyword (13.12.2026). TMDB's own mood tags ("cheerful", "romantic",
 * "inspirational") are noisy: only those whose top titles fit the mood are used.
 */
export const MOODS: Theme[] = [
  // christmas, santa claus, christmas eve, christmas party, christmas tree, new year
  // ("new year's eve" is left out: it tags Forrest Gump and The Godfather II for one scene).
  { keyword: '207317|1991|260365|1441|5570|252123', uk: 'Новорічні свята', en: 'Holidays' },
  // winter, snow, snowstorm, ski, ice skating
  { keyword: '1442|10794|3373|195732|157168', uk: 'Зимовий настрій', en: 'Winter mood' },
  // lighthearted, joyful, cheerful ("amused" is left out: Resident Evil, Die Hard)
  { keyword: '288816|325832|325782', uk: 'Підняти настрій', en: 'Feel-good' },
  // suspenseful, tense
  { keyword: '314730|316832', uk: 'Напружено', en: 'Suspenseful' },
  // halloween, spooky
  { keyword: '3335|361281', uk: 'Гелловін', en: 'Halloween' },
  // summer, summer vacation, beach
  { keyword: '13088|14714|966', uk: 'Літо', en: 'Summer' },
  // nostalgia
  { keyword: '5609', uk: 'Ностальгія', en: 'Nostalgia' }
];

// One TMDB tag id, several joined by commas (titles with all of them, as TMDB reads commas)
// or, for moods, by "|" (titles with any of them).
export const KEYWORD_PATTERN = /^\d+(?:(?:,\d+){0,4}|(?:\|\d+){1,9})$/;
// Between tag names of a multi-tag search in `keywordName` (TMDB tag names have no "+").
export const KEYWORD_NAME_SEPARATOR = ' + ';

/** The catalog link for titles with all of these TMDB tags (one tag: titles with that tag). */
export function tagsLink(tags: Array<{ id: number; name: string }>): string {
  const params = new URLSearchParams({
    keyword: tags.map((tag) => tag.id).join(','),
    keywordName: tags.map((tag) => tag.name).join(KEYWORD_NAME_SEPARATOR)
  });
  return `/?${params.toString()}`;
}

export function findTheme(keyword: string): Theme | undefined {
  return [...MOODS, ...THEMES].find((theme) => theme.keyword === keyword);
}

export const formatDate = (value: Date) => value.toISOString().slice(0, 10);

/** Date range for a release period ending today; null keeps a custom range as it is. */
export function releaseRange(
  period: ReleasePeriod,
  today = new Date()
): { gte: string; lte: string } | null {
  if (period === 'custom') return null;
  if (period === 'all') return { gte: '', lte: '' };
  const start = new Date(today);
  start.setDate(today.getDate() - Number(period));
  return { gte: formatDate(start), lte: formatDate(today) };
}

/**
 * Popular titles of the last RECENT_RELEASE_DAYS days, no preset: the base a shared link is read onto
 * (a link lists only non-empty values, so it must not inherit the "New releases" preset).
 */
export function linkBaseFilters(today = new Date()): CatalogFilters {
  const start = new Date(today);
  start.setDate(today.getDate() - RECENT_RELEASE_DAYS);
  return {
    category: 'all',
    genre: '',
    minRating: '',
    minVotes: DEFAULT_MIN_VOTES,
    year: '',
    // Popular recent titles make a better first screen than raw newest releases (mostly unrated).
    sortBy: 'popularity.desc',
    query: '',
    includeCountry: '',
    ageRating: '',
    releaseDateGte: formatDate(start),
    releaseDateLte: formatDate(today),
    releasePeriod: '120',
    limit: '20',
    preset: '',
    keyword: '',
    keywordName: ''
  };
}

/** First screen: the "New releases" preset (owner's decision 12.11). */
export function defaultFilters(today = new Date()): CatalogFilters {
  return presetFilters(linkBaseFilters(today), 'new', today);
}

/** "Reset filters": everything cleared, whole catalog. */
export function clearedFilters(today = new Date()): CatalogFilters {
  return {
    ...linkBaseFilters(today),
    releasePeriod: 'all',
    releaseDateGte: '',
    releaseDateLte: ''
  };
}

const PRESETS: Record<Exclude<FilterPreset, ''>, Partial<CatalogFilters>> = {
  adult: {
    category: 'movie',
    genre: '',
    minRating: '5',
    minVotes: '50',
    ageRating: '18',
    limit: '20'
  },
  family: {
    category: 'movie',
    genre: '10751',
    minRating: '6',
    minVotes: '50',
    ageRating: '6',
    limit: '15'
  },
  child12: {
    category: 'cartoon',
    genre: '',
    minRating: '6',
    minVotes: '100',
    ageRating: '12',
    limit: '15'
  },
  new: {
    category: 'all',
    genre: '',
    minRating: '5',
    minVotes: '10',
    ageRating: '',
    sortBy: 'primary_release_date.desc',
    releasePeriod: '120',
    limit: '20'
  },
  documentary: {
    category: 'movie',
    genre: '99',
    minRating: '5',
    minVotes: '20',
    ageRating: '',
    limit: '20'
  }
};

/** Presets browse the whole catalog by popularity; only "New releases" is limited in time. */
export function presetFilters(
  current: CatalogFilters,
  preset: Exclude<FilterPreset, ''>,
  today = new Date()
): CatalogFilters {
  const next: CatalogFilters = {
    ...current,
    query: '',
    year: '',
    includeCountry: '',
    sortBy: 'popularity.desc',
    releasePeriod: 'all',
    keyword: '',
    keywordName: '',
    ...PRESETS[preset],
    preset
  };
  const range = releaseRange(next.releasePeriod, today);
  return range ? { ...next, releaseDateGte: range.gte, releaseDateLte: range.lte } : next;
}

/**
 * A theme (or any TMDB tag): the whole catalog on that motif, most popular first, other filters
 * kept except text search and presets (TMDB search cannot filter by tag). A preset's own filters
 * (genre, age, rating) are not the viewer's choice, so a theme picked over a preset starts from
 * cleared filters: "Family" then "Heists" must show heists, not family heists for 6+.
 */
export function keywordFilters(
  current: CatalogFilters,
  keyword: string,
  keywordName = '',
  today = new Date()
): CatalogFilters {
  const base = current.preset ? clearedFilters(today) : current;
  return {
    ...base,
    category: base.category || 'all',
    query: '',
    preset: '',
    year: '',
    sortBy: 'popularity.desc',
    releasePeriod: 'all',
    releaseDateGte: '',
    releaseDateLte: '',
    keyword,
    keywordName: findTheme(keyword) ? '' : keywordName
  };
}

export function countActiveFilters(
  filters: CatalogFilters,
  hiddenGenreCount: number,
  hideUntranslated = false
): number {
  return [
    filters.genre,
    filters.minRating,
    filters.minVotes !== DEFAULT_MIN_VOTES ? filters.minVotes : '',
    filters.year,
    filters.includeCountry,
    filters.ageRating,
    filters.releasePeriod !== 'all' ? filters.releasePeriod : '',
    hiddenGenreCount ? 'hidden' : '',
    hideUntranslated ? 'untranslated' : ''
  ].filter(Boolean).length;
}

/** Query for `/api/discover.json`. */
export function filtersToParams(
  filters: CatalogFilters,
  page: number,
  extra: { locale: string; hiddenGenres: string[]; requireTranslation?: string }
): URLSearchParams {
  return new URLSearchParams({
    category: filters.category,
    page: String(page),
    sortBy: filters.sortBy,
    query: filters.query.trim(),
    genre: filters.genre,
    minRating: filters.minRating,
    minVotes: filters.minVotes,
    year: filters.year,
    includeCountry: filters.includeCountry.trim().toUpperCase(),
    locale: extra.locale,
    ageRating: filters.ageRating,
    releaseDateGte: filters.releaseDateGte,
    releaseDateLte: filters.releaseDateLte,
    releasePeriod: filters.releasePeriod,
    preset: filters.preset,
    keyword: filters.keyword,
    keywordName: filters.keywordName,
    limit: filters.limit,
    hideGenres: extra.hiddenGenres.join(','),
    requireTranslation: extra.requireTranslation ?? ''
  });
}

/**
 * The page URL for a search: no language, hidden genres or translation filter (device preferences, not part of
 * a shareable search) and no empty values.
 */
export function shareableSearch(params: URLSearchParams): string {
  const shared = new URLSearchParams(params);
  shared.delete('locale');
  shared.delete('hideGenres');
  shared.delete('requireTranslation');
  for (const [key, value] of [...shared.entries()]) {
    if (!value) shared.delete(key);
  }
  return shared.toString();
}

const CATEGORIES: Category[] = ['all', 'movie', 'cartoon', 'tv', 'cartoonTv'];

/** Restores filters from a shared URL; unknown or missing values keep `current`. */
export function filtersFromParams(
  params: URLSearchParams,
  current: CatalogFilters,
  today = new Date()
): { filters: CatalogFilters; page: number } {
  const text = (key: string, fallback: string) => params.get(key) ?? fallback;
  const category = params.get('category') as Category | null;
  // A bare tag link from a title page (`/?keyword=…`) means the whole catalog on that tag.
  const period = (params.get('releasePeriod') ??
    (params.has('keyword') ? 'all' : null)) as ReleasePeriod | null;
  const preset = params.get('preset') as FilterPreset | null;

  const filters: CatalogFilters = {
    ...current,
    category: category && CATEGORIES.includes(category) ? category : current.category,
    genre: text('genre', current.genre),
    minRating: text('minRating', current.minRating),
    minVotes: params.has('minVotes') ? cleanVotes(params.get('minVotes') ?? '') : current.minVotes,
    year: text('year', current.year),
    sortBy: (SORTS as readonly string[]).includes(params.get('sortBy') ?? '')
      ? (params.get('sortBy') as string)
      : current.sortBy,
    query: text('query', current.query),
    includeCountry: text('includeCountry', current.includeCountry).toUpperCase(),
    ageRating: params.has('ageRating')
      ? normalizeAgeFilter(params.get('ageRating'))
      : current.ageRating,
    limit: text('limit', current.limit),
    releasePeriod: period && releasePeriodOptions.includes(period) ? period : current.releasePeriod,
    preset: preset && filterPresetOptions.includes(preset) ? preset : current.preset,
    keyword: KEYWORD_PATTERN.test(params.get('keyword') ?? '')
      ? (params.get('keyword') as string)
      : current.keyword,
    keywordName: text('keywordName', current.keywordName).slice(0, 80)
  };

  if (params.has('releaseDateGte') || params.has('releaseDateLte')) {
    filters.releaseDateGte = text('releaseDateGte', filters.releaseDateGte);
    filters.releaseDateLte = text('releaseDateLte', filters.releaseDateLte);
  } else {
    const range = releaseRange(filters.releasePeriod, today);
    if (range) {
      filters.releaseDateGte = range.gte;
      filters.releaseDateLte = range.lte;
    }
  }

  return { filters, page: parsePositiveInteger(params.get('page'), 1) };
}
