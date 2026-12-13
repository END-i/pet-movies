import type { APIRoute } from 'astro';
import { makeImageUrl, tmdbRequest, TMDB_DEBUG } from '../../lib/tmdb';
import { createTtlCache } from '../../lib/cache';
import type { CatalogItem, MediaType } from '../../lib/types';
import {
  allCategoryMedia,
  clampLimit,
  excludeCountries,
  isRandomSort,
  mergeCatalogResults,
  normalizeSort,
  parseExcludedCountries,
  randomPage,
  TMDB_MAX_PAGE
} from '../../lib/discover';
import { countryName, tmdbLanguage } from '../../lib/i18n';
import { lacksTranslation, parseTranslationLanguage } from '../../lib/translations';
import {
  ageAboveFilter,
  certificationsFromTmdb,
  pickAgeRating,
  germanCertificationForFilter
} from '../../lib/ageRating';
import { hiddenGenreIds, isGenreAllowed, parseHiddenGenres } from '../../lib/genres';
import {
  isoDate,
  movieRelease,
  summarizeReleaseDates,
  tvRelease,
  type ReleaseDates
} from '../../lib/releaseStatus';
import { summarizeSeries, type SeriesInfo } from '../../lib/series';
import { translatedLanguages } from '../../lib/translations';
import { KEYWORD_PATTERN } from '../../lib/catalog';
import type { TmdbDiscoverResponse, TmdbEntityDetails } from '../../lib/tmdb-types';

/** The part of `/{type}/{id}` the catalog needs; kept small so thousands fit in memory. */
interface Enrichment {
  title?: string;
  overview?: string;
  countryNames: string[];
  countryCodes: string[];
  actors: string[];
  genres: string[];
  hasUkrainianTranslation: boolean;
  translations: string[];
  releaseDates: ReleaseDates;
  series: SeriesInfo | null;
  ageRating: string;
}

// Each catalog page needs details for up to 20 titles; they change rarely, so keep them half a day.
const enrichmentCache = createTtlCache<Enrichment>({
  maxEntries: 5000,
  ttlMs: 12 * 60 * 60 * 1000
});

async function loadEnrichment(
  mediaType: MediaType,
  id: number,
  language: string
): Promise<Enrichment> {
  return enrichmentCache.getOrLoad(`${mediaType}:${id}:${language}`, async () => {
    const details = await tmdbRequest<TmdbEntityDetails>(
      `/${mediaType}/${id}`,
      {
        append_to_response:
          mediaType === 'movie'
            ? 'credits,translations,release_dates'
            : 'credits,translations,content_ratings',
        language
      },
      { ttlMs: 0 }
    );
    const ukTranslation = (details.translations?.translations ?? []).find(
      (translation) => translation.iso_639_1 === 'uk'
    );

    return {
      title: details.title ?? details.name,
      overview: details.overview,
      countryNames:
        details.production_countries?.map((country) =>
          country.iso_3166_1
            ? countryName(country.iso_3166_1, language, country.name)
            : country.name
        ) ?? [],
      countryCodes: Array.from(
        new Set([
          ...(details.production_countries ?? [])
            .map((country) => country.iso_3166_1)
            .filter((code): code is string => Boolean(code)),
          ...(details.origin_country ?? [])
        ])
      ),
      actors: (details.credits?.cast ?? []).slice(0, 3).map((actor) => actor.name),
      genres: (details.genres ?? []).map((genreItem) => genreItem.name),
      hasUkrainianTranslation: Boolean(
        ukTranslation?.data?.title || ukTranslation?.data?.name || ukTranslation?.data?.overview
      ),
      translations: translatedLanguages(details.translations?.translations),
      releaseDates: summarizeReleaseDates(details.release_dates),
      series: mediaType === 'tv' ? summarizeSeries(details) : null,
      ageRating: pickAgeRating(certificationsFromTmdb(mediaType, details), Boolean(details.adult))
    };
  });
}

const CATEGORY_TO_CONFIG: Record<string, { mediaType: MediaType; forceAnimation: boolean }> = {
  movie: { mediaType: 'movie', forceAnimation: false },
  cartoon: { mediaType: 'movie', forceAnimation: true },
  tv: { mediaType: 'tv', forceAnimation: false },
  cartoonTv: { mediaType: 'tv', forceAnimation: true }
};

async function loadByConfig(args: {
  categoryConfig: { mediaType: MediaType; forceAnimation: boolean };
  page: number;
  query: string;
  sortBy: string;
  year: string;
  minRating: string;
  minVotes: string;
  genre: string;
  keyword: string;
  ageRating: string;
  releaseDateGte: string;
  releaseDateLte: string;
  includeCountry: string;
  hiddenGenres: string[];
  language: string;
}): Promise<{ page: number; totalPages: number; totalResults: number; results: CatalogItem[] }> {
  const {
    categoryConfig,
    page,
    query,
    sortBy,
    year,
    minRating,
    minVotes,
    genre,
    keyword,
    ageRating,
    releaseDateGte,
    releaseDateLte,
    includeCountry,
    hiddenGenres,
    language
  } = args;
  const hiddenIds = hiddenGenreIds(hiddenGenres, categoryConfig.mediaType);

  const withGenres = [categoryConfig.forceAnimation ? '16' : undefined, genre]
    .filter(Boolean)
    .join(',');

  const discoverParams: Record<string, string | number | undefined> = {
    page,
    sort_by: normalizeSort(sortBy, categoryConfig.mediaType),
    'vote_average.gte': minRating,
    'vote_count.gte': minVotes,
    with_genres: withGenres || undefined,
    with_keywords: keyword || undefined,
    with_origin_country: includeCountry || undefined,
    language
  };

  if (query) {
    discoverParams.query = query;
  }

  // German FSK ratings: the same 0/6/12/16/18 steps as the filter, used for movies and series
  // alike, and the country the age label falls back to most often (UA ratings are rare).
  const certification = germanCertificationForFilter(ageRating);
  discoverParams.certification_country = certification ? 'DE' : undefined;
  discoverParams['certification.lte'] = certification;

  if (categoryConfig.mediaType === 'movie') {
    discoverParams.primary_release_year = year || undefined;
    discoverParams['primary_release_date.gte'] = releaseDateGte || undefined;
    discoverParams['primary_release_date.lte'] = releaseDateLte || undefined;
    discoverParams.without_genres =
      [categoryConfig.forceAnimation ? undefined : 16, ...hiddenIds].filter(Boolean).join(',') ||
      undefined;
  } else {
    // Like movies: animated series have their own category.
    discoverParams.without_genres =
      [categoryConfig.forceAnimation ? undefined : 16, ...hiddenIds].filter(Boolean).join(',') ||
      undefined;
    discoverParams.first_air_date_year = year || undefined;
    discoverParams['first_air_date.gte'] = releaseDateGte || undefined;
    discoverParams['first_air_date.lte'] = releaseDateLte || undefined;
  }

  const endpoint = query
    ? `/search/${categoryConfig.mediaType}`
    : `/discover/${categoryConfig.mediaType}`;
  // Random: page 1 (cached) tells how many pages the filters give, then a random one is read.
  // The client keeps its own page count: each next page is one more random pick.
  const randomPick = isRandomSort(sortBy) && !query;
  let discovered = await tmdbRequest<TmdbDiscoverResponse>(
    endpoint,
    randomPick ? { ...discoverParams, page: 1 } : discoverParams
  );
  if (randomPick) {
    const picked = randomPage(discovered.total_pages);
    if (picked !== 1) {
      discovered = await tmdbRequest<TmdbDiscoverResponse>(endpoint, {
        ...discoverParams,
        page: picked
      });
    }
  }

  // `/search` ignores `without_genres`, so hidden genres are also filtered here.
  const today = isoDate(new Date());
  const releaseOf = (item: TmdbDiscoverResponse['results'][number], dates: ReleaseDates) =>
    categoryConfig.mediaType === 'movie'
      ? movieRelease(dates, item.release_date, today)
      : tvRelease(item.first_air_date, today);

  const visible = discovered.results.filter((item) => isGenreAllowed(item.genre_ids, hiddenIds));

  const enrichedItems = await Promise.all(
    visible.map(async (item) => {
      try {
        const details = await loadEnrichment(categoryConfig.mediaType, item.id, language);
        const localizedTitle = details.title ?? item.title ?? item.name;
        const localizedOverview = details.overview ?? item.overview;
        const originalTitle =
          item.original_title ?? item.original_name ?? localizedTitle ?? 'Без назви';

        return {
          id: item.id,
          mediaType: categoryConfig.mediaType,
          title: localizedTitle ?? originalTitle,
          originalTitle,
          hasUkrainianTranslation: details.hasUkrainianTranslation,
          translations: details.translations,
          year: (item.release_date ?? item.first_air_date ?? '').slice(0, 4),
          poster: makeImageUrl(item.poster_path),
          countries: details.countryNames.length
            ? details.countryNames
            : details.countryCodes.map((code) => countryName(code, language)),
          countryCodes: details.countryCodes,
          actors: details.actors,
          genres: details.genres,
          release: releaseOf(item, details.releaseDates ?? {}),
          series: details.series ?? null,
          ageRating: details.ageRating,
          overview: localizedOverview || '',
          voteAverage: item.vote_average,
          voteCount: item.vote_count
        } as CatalogItem;
      } catch {
        const originalTitle =
          item.original_title ?? item.original_name ?? item.title ?? item.name ?? 'Без назви';
        return {
          id: item.id,
          mediaType: categoryConfig.mediaType,
          title: item.title ?? item.name ?? originalTitle,
          originalTitle,
          hasUkrainianTranslation: false,
          year: (item.release_date ?? item.first_air_date ?? '').slice(0, 4),
          poster: makeImageUrl(item.poster_path),
          countries: [],
          actors: [],
          genres: [],
          release: releaseOf(item, {}),
          overview: item.overview || '',
          voteAverage: item.vote_average,
          voteCount: item.vote_count
        } as CatalogItem;
      }
    })
  );

  return {
    page: randomPick ? page : discovered.page,
    totalPages: randomPick
      ? Math.min(discovered.total_pages, TMDB_MAX_PAGE)
      : discovered.total_pages,
    totalResults: discovered.total_results,
    results: enrichedItems
  };
}

export const GET: APIRoute = async ({ url }) => {
  try {
    const category = url.searchParams.get('category') ?? '';
    const categoryConfig = CATEGORY_TO_CONFIG[category];
    const locale = (url.searchParams.get('locale') ?? 'uk').trim();
    const language = tmdbLanguage(locale);

    if (!categoryConfig && category !== 'all') {
      return new Response(
        JSON.stringify({ page: 1, totalPages: 0, totalResults: 0, results: [] as CatalogItem[] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
    const query = (url.searchParams.get('query') ?? '').trim();
    const sortBy = url.searchParams.get('sortBy') ?? 'popularity.desc';
    const year = (url.searchParams.get('year') ?? '').trim();
    const minRating = (url.searchParams.get('minRating') ?? '').trim();
    const minVotes = (url.searchParams.get('minVotes') ?? '').trim();
    const genre = (url.searchParams.get('genre') ?? '').trim();
    const rawKeyword = (url.searchParams.get('keyword') ?? '').trim();
    const keyword = KEYWORD_PATTERN.test(rawKeyword) ? rawKeyword : '';
    const ageRating = (url.searchParams.get('ageRating') ?? '').trim();
    const releaseDateGte = (url.searchParams.get('releaseDateGte') ?? '').trim();
    const releaseDateLte = (url.searchParams.get('releaseDateLte') ?? '').trim();
    const limit = clampLimit(url.searchParams.get('limit'));
    const includeCountry = (url.searchParams.get('includeCountry') ?? '').trim().toUpperCase();
    const excludedCountries = parseExcludedCountries(url.searchParams.get('excludedCountries'));
    const hiddenGenres = parseHiddenGenres(url.searchParams.get('hideGenres'));
    const rawTranslation = url.searchParams.get('requireTranslation');
    const requireTranslation = rawTranslation ? parseTranslationLanguage(rawTranslation) : '';

    const shared = {
      page,
      query,
      sortBy,
      year,
      minRating,
      minVotes,
      keyword,
      ageRating,
      releaseDateGte,
      releaseDateLte,
      includeCountry,
      hiddenGenres,
      language
    };
    // «Усе» has no genre picker: genre ids differ between movies and series.
    const loaded =
      category === 'all'
        ? await Promise.all(
            allCategoryMedia(sortBy).map((mediaType) =>
              loadByConfig({ ...shared, categoryConfig: CATEGORY_TO_CONFIG[mediaType], genre: '' })
            )
          )
        : [await loadByConfig({ ...shared, categoryConfig, genre })];

    const mergedResults = mergeCatalogResults(
      loaded.flatMap((payload) => payload.results),
      sortBy
    );

    // Like countries, translations are known only per title: a page may come out shorter.
    const filtered = excludeCountries(mergedResults, excludedCountries).filter(
      (item) =>
        (!requireTranslation || !lacksTranslation(item, requireTranslation)) &&
        !ageAboveFilter(item.ageRating, ageRating)
    );
    const limitedResults = filtered
      .slice(0, limit)
      .map(({ countryCodes: _codes, ageRating: _age, ...item }) => item);

    const backendPayload = {
      page,
      totalPages: Math.max(...loaded.map((payload) => payload.totalPages), 1),
      totalResults: loaded.reduce((acc, payload) => acc + payload.totalResults, 0),
      results: limitedResults
    };

    if (TMDB_DEBUG) {
      console.log('[API][discover][response]', backendPayload);
    }

    return new Response(JSON.stringify(backendPayload), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        // A random list must differ on every request, so it is never cached.
        'Cache-Control': isRandomSort(sortBy) ? 'no-store' : 'public, max-age=60'
      }
    });
  } catch (error) {
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : 'Помилка пошуку TMDB'
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }
};
