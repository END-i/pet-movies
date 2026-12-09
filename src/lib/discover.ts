import type { CatalogItem, MediaType } from './types';

/** The sorts the catalog offers (TMDB names for movies). */
export const SORTS = [
  'popularity.desc',
  'primary_release_date.desc',
  'primary_release_date.asc',
  'vote_average.desc',
  'vote_count.desc',
  'title.asc',
  'revenue.desc',
  'random'
] as const;

/** TMDB serves no page past this one, whatever `total_pages` says. */
export const TMDB_MAX_PAGE = 500;

/** TMDB has no random order: a random sort reads a random page of the popular list. */
export function isRandomSort(sortBy: string): boolean {
  return sortBy === 'random';
}

/** A page from 1 to the last one TMDB serves. */
export function randomPage(totalPages: number, random: () => number = Math.random): number {
  const last = Math.min(Math.max(1, totalPages), TMDB_MAX_PAGE);
  return Math.min(last, 1 + Math.floor(random() * last));
}

/** Fisher–Yates: every order is equally likely. */
export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

/** TMDB's name of a sort for series: dates and titles are named differently, box office is none. */
export function normalizeSort(sortBy: string, mediaType: MediaType): string {
  if (isRandomSort(sortBy)) return 'popularity.desc';
  if (mediaType === 'movie') return sortBy;
  if (sortBy.startsWith('primary_release_date.')) {
    return sortBy.replace('primary_release_date', 'first_air_date');
  }
  if (sortBy.startsWith('title.')) return sortBy.replace('title', 'name');
  // Series have no box office: the most voted come first instead.
  if (isRevenueSort(sortBy)) return 'vote_count.desc';
  return sortBy;
}

/** Box office exists for movies only. */
export function isRevenueSort(sortBy: string): boolean {
  return sortBy.startsWith('revenue.');
}

/**
 * Which TMDB lists «Усе» reads for a sort. Series have no box office, so a box office
 * list is movies only: mixing in series by votes made the order not about money at all.
 */
export function allCategoryMedia(sortBy: string): MediaType[] {
  return isRevenueSort(sortBy) ? ['movie'] : ['movie', 'tv'];
}

/** Merges movie + TV results into one list ordered like the requested TMDB sort. */
export function mergeCatalogResults(
  items: CatalogItem[],
  sortBy: string,
  random: () => number = Math.random
): CatalogItem[] {
  if (isRandomSort(sortBy)) return shuffle(items, random);
  const sorted = [...items];
  // Box office is not in the list items, but the list is movies only and TMDB already ordered it.
  if (isRevenueSort(sortBy)) return sorted;

  if (sortBy.includes('vote_average')) {
    sorted.sort((left, right) => right.voteAverage - left.voteAverage);
  } else if (sortBy.startsWith('title.')) {
    sorted.sort((left, right) => left.title.localeCompare(right.title));
  } else if (sortBy.includes('popularity') || sortBy.includes('vote_count')) {
    // Popularity is not in the list items: the vote count is the closest order.
    sorted.sort((left, right) => right.voteCount - left.voteCount);
  } else if (sortBy.endsWith('.asc')) {
    sorted.sort((left, right) => left.year.localeCompare(right.year));
  } else {
    sorted.sort((left, right) => right.year.localeCompare(left.year));
  }

  return sorted;
}

export function parseExcludedCountries(raw: string | null): string[] {
  const values = ['RU', ...(raw ?? '').split(',')]
    .map((value) => value.trim().toUpperCase())
    .filter(Boolean);
  return Array.from(new Set(values));
}

export function excludeCountries(items: CatalogItem[], excluded: string[]): CatalogItem[] {
  if (excluded.length === 0) return items;

  // Match ISO codes exactly; substring matching on names would also drop e.g. "Peru" for "RU".
  return items.filter((item) => {
    const codes = (item.countryCodes ?? []).map((code) => code.toUpperCase());
    return !excluded.some((country) => codes.includes(country));
  });
}

export function clampLimit(raw: string | null): number {
  const value = Number(raw ?? '20');
  return Number.isFinite(value) ? Math.min(20, Math.max(1, Math.round(value))) : 20;
}
