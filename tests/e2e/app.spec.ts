import { expect, test, type Page } from '@playwright/test';
import { gotoHydrated, mockApi, movieDetails } from './fixtures';

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test('home shows catalog results on a phone without horizontal scroll', async ({ page }) => {
  await mockApi(page);
  await gotoHydrated(page, '/');

  await expect(page.getByRole('heading', { name: 'Що подивитися?' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Матриця', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Темрява', exact: true })).toBeVisible();
  await expect(page.getByTitle('Немає перекладу: українська').first()).toHaveText(/UA/);
  await expect(page.getByText('Онлайн', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/^Анонс · 10 січ/).first()).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test('pages expose PWA manifest and iOS metadata', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');

  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    'href',
    '/manifest.webmanifest'
  );
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
    'href',
    '/icons/apple-touch-icon.png'
  );
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    'content',
    /viewport-fit=cover/
  );
});

test('search by title sends the query and updates the URL', async ({ page }) => {
  const { discoverRequests } = await mockApi(page);
  await gotoHydrated(page, '/');

  const search = page.getByRole('combobox', { name: 'Пошук фільмів, серіалів і людей' });
  await search.fill('matrix');
  await search.press('Enter');

  await expect(page.getByRole('link', { name: 'Темрява' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Матриця' })).toBeVisible();
  expect(discoverRequests.at(-1)?.searchParams.get('query')).toBe('matrix');
  await expect(page).toHaveURL(/query=matrix/);
});

test('the × in the search box clears the text and the search results', async ({ page }) => {
  const { discoverRequests } = await mockApi(page);
  await gotoHydrated(page, '/');

  const search = page.getByRole('combobox', { name: 'Пошук фільмів, серіалів і людей' });
  const clear = page.getByRole('button', { name: 'Очистити пошук' });
  await expect(clear).toHaveCount(0);
  await search.fill('matrix');
  await search.press('Enter');
  await expect(page).toHaveURL(/query=matrix/);

  await clear.click();
  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();
  await expect(clear).toHaveCount(0);
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('query')).toBe('');
  await expect(page).not.toHaveURL(/query=/);
});

test('a theme chip shows the catalog on that motif', async ({ page }) => {
  const { discoverRequests } = await mockApi(page);
  await gotoHydrated(page, '/');

  const themes = page.getByRole('group', { name: 'Теми' });
  await themes.getByRole('button', { name: 'Подорожі в часі' }).click();
  await expect(themes.getByRole('button', { name: 'Подорожі в часі' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('keyword')).toBe('4379');
  await expect(page).toHaveURL(/keyword=4379/);

  await themes.getByRole('button', { name: 'Подорожі в часі' }).click();
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('keyword')).toBe('');
});

test('a mood chip shows titles with any of its tags', async ({ page }) => {
  const { discoverRequests } = await mockApi(page);
  await gotoHydrated(page, '/');

  const moods = page.getByRole('group', { name: 'Настрій' });
  await moods.getByRole('button', { name: 'Зимовий настрій' }).click();
  await expect(moods.getByRole('button', { name: 'Зимовий настрій' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect
    .poll(() => discoverRequests.at(-1)?.searchParams.get('keyword'))
    .toBe('1442|10794|3373|195732|157168');

  // The link keeps the mood: a reload shows the same chip pressed.
  await expect(page).toHaveURL(/keyword=1442%7C10794/);
  await page.reload();
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await expect(moods.getByRole('button', { name: 'Зимовий настрій' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expectNoHorizontalScroll(page);
});

test('a theme after a preset shows the theme, not the preset filters; the sheet names it', async ({
  page
}) => {
  const { discoverRequests } = await mockApi(page);
  await gotoHydrated(page, '/');

  await page
    .getByRole('group', { name: 'Добірки' })
    .getByRole('button', { name: 'Для сім’ї' })
    .click();
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('genre')).toBe('10751');
  // Швидко, одразу після добірки.
  const themes = page.getByRole('group', { name: 'Теми' });
  await themes.getByRole('button', { name: 'Пограбування' }).click();

  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('keyword')).toBe('10051');
  const params = discoverRequests.at(-1)!.searchParams;
  expect(params.get('genre')).toBe('');
  expect(params.get('ageRating')).toBe('');
  expect(params.get('minRating')).toBe('');
  expect(params.get('preset')).toBe('');
  await expect(page.getByRole('button', { name: 'Фільтри' })).not.toContainText(/\d/);

  await page.getByRole('button', { name: 'Фільтри' }).click();
  const sheet = page.getByRole('dialog', { name: 'Фільтри' });
  const theme = sheet.getByRole('button', { name: 'Прибрати тему «Пограбування»' });
  await expect(theme).toBeVisible();
  await theme.click();
  await expect(theme).toBeHidden();
  await sheet.getByRole('button', { name: 'Показати' }).click();
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('keyword')).toBe('');
});

test('"Reset" in the filters also clears hidden genres; the year shows a placeholder', async ({
  page
}) => {
  const { discoverRequests } = await mockApi(page);
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('pet-hidden-genres', 'horror');
      sessionStorage.setItem('seeded', '1');
    }
  });
  await gotoHydrated(page, '/');

  await page.getByRole('button', { name: 'Фільтри' }).click();
  const sheet = page.getByRole('dialog', { name: 'Фільтри' });
  await expect(sheet.getByLabel('Рік')).toHaveAttribute('placeholder', 'Будь-який');
  await expect(sheet.getByRole('button', { name: 'Жахи' })).toHaveAttribute('aria-pressed', 'true');
  await sheet.getByRole('button', { name: 'Скинути' }).click();

  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('hideGenres')).toBe('');
  await page.getByRole('button', { name: 'Фільтри' }).click();
  await expect(sheet.getByRole('button', { name: 'Жахи' })).toHaveAttribute(
    'aria-pressed',
    'false'
  );
  await page.reload();
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('hideGenres')).toBe('');
});

test('category chips switch the category', async ({ page }) => {
  const { discoverRequests } = await mockApi(page);
  await gotoHydrated(page, '/');

  const seriesChip = page.getByRole('button', { name: 'Серіали', exact: true });
  await seriesChip.click();
  await expect(seriesChip).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('category')).toBe('tv');

  // Animated series are a category of their own, as cartoons are for movies.
  const animatedChip = page.getByRole('button', { name: 'Мультсеріали' });
  await animatedChip.click();
  await expect(animatedChip).toHaveAttribute('aria-pressed', 'true');
  await expect(seriesChip).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('category')).toBe('cartoonTv');
});

test('filters open in a sheet and apply with an active-filter badge', async ({ page }) => {
  const { discoverRequests } = await mockApi(page);
  await gotoHydrated(page, '/');

  await page.getByRole('button', { name: 'Фільтри' }).click();
  const sheet = page.getByRole('dialog', { name: 'Фільтри' });
  await expect(sheet).toBeVisible();

  await sheet.getByLabel('Рейтинг від').fill('7');
  const age = sheet.getByLabel('Вік глядача');
  await expect(age.locator('option')).toHaveText(['Будь-який', '0+', '6+', '12+', '16+', '18+']);
  await age.selectOption('12+');
  await sheet.getByRole('button', { name: 'Показати' }).click();

  await expect(sheet).toBeHidden();
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('minRating')).toBe('7');
  expect(discoverRequests.at(-1)?.searchParams.get('ageRating')).toBe('12');
  await expect(page.getByRole('button', { name: 'Фільтри' })).toContainText(/\d/);
});

test('on a phone, scrolling down loads the next pages into the same list', async ({ page }) => {
  const { discoverRequests } = await mockApi(page, { totalPages: 3 });
  await gotoHydrated(page, '/');
  await expect(page.getByRole('navigation', { name: 'Сторінки результатів' })).toHaveCount(0);

  // Two cards do not fill the screen, so the next pages load as the end comes into view.
  await page.mouse.wheel(0, 4000);
  await expect(page.getByRole('link', { name: 'Матриця 2' })).toBeVisible();
  await page.mouse.wheel(0, 4000);
  await expect(page.getByRole('link', { name: 'Матриця 3' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Матриця', exact: true })).toBeVisible();
  expect(discoverRequests.map((url) => url.searchParams.get('page'))).toEqual(['1', '2', '3']);
  // Last page: nothing more to load.
  await expect(page.getByRole('button', { name: 'Показати ще' })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
});

test('on a wide screen, pagination moves to the next page', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  const { discoverRequests } = await mockApi(page, { totalPages: 3 });
  await gotoHydrated(page, '/');

  await page.getByRole('button', { name: 'Наступна сторінка' }).click();
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('page')).toBe('2');
  await expect(page.getByRole('link', { name: 'Матриця 2' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Матриця', exact: true })).toHaveCount(0);
});

test('a new search starts at page 1; unsubmitted text does not change the list being paged', async ({
  page
}) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  const { discoverRequests } = await mockApi(page, { totalPages: 3 });
  await gotoHydrated(page, '/');
  const pages = page.getByRole('navigation', { name: 'Сторінки результатів' });
  await pages.getByRole('button', { name: '3', exact: true }).click();
  await expect(pages.getByRole('button', { name: '3', exact: true })).toHaveAttribute(
    'aria-current',
    'page'
  );

  // Text typed but not searched yet: «Назад» pages the list on screen, without the new text.
  const search = page.getByRole('combobox', { name: 'Пошук фільмів, серіалів і людей' });
  await search.fill('dark');
  await page.getByRole('button', { name: 'Попередня сторінка' }).click();
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('page')).toBe('2');
  expect(discoverRequests.at(-1)?.searchParams.get('query') ?? '').toBe('');

  await search.press('Enter');
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('query')).toBe('dark');
  expect(discoverRequests.at(-1)?.searchParams.get('page')).toBe('1');
  await expect(page).toHaveURL(/[?&]page=1&/);
});

test('on a phone, scrolling after typing loads more of the list on screen', async ({ page }) => {
  const { discoverRequests } = await mockApi(page, { totalPages: 10 });
  await gotoHydrated(page, '/');
  // Short pages do not fill the screen: the first few load on their own.
  await expect(page.getByRole('link', { name: 'Матриця 2' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  const before = discoverRequests.length;

  await page.getByRole('combobox', { name: 'Пошук фільмів, серіалів і людей' }).fill('dark');
  await page.mouse.wheel(0, 8000);
  await expect.poll(() => discoverRequests.length).toBeGreaterThan(before);
  const after = discoverRequests.slice(before);
  expect(after.map((url) => url.searchParams.get('query') ?? '')).not.toContain('dark');
  expect(Number(after[0].searchParams.get('page'))).toBe(before + 1);
});

test('random sort: no page numbers, «Перемішати ще» asks for a new set', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  const { discoverRequests } = await mockApi(page, { totalPages: 3 });
  await gotoHydrated(page, '/');

  await page.getByRole('button', { name: 'Фільтри' }).click();
  const sheet = page.getByRole('dialog', { name: 'Фільтри' });
  await sheet.getByLabel('Сортування').selectOption({ label: 'Випадково' });
  await sheet.getByRole('button', { name: 'Показати' }).click();
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('sortBy')).toBe('random');
  await expect(page.getByRole('navigation', { name: 'Сторінки результатів' })).toHaveCount(0);

  const count = discoverRequests.length;
  await page.getByRole('button', { name: 'Перемішати ще' }).click();
  await expect.poll(() => discoverRequests.length).toBe(count + 1);
  expect(discoverRequests.at(-1)?.searchParams.get('sortBy')).toBe('random');
  expect(discoverRequests.at(-1)?.searchParams.get('page')).toBe('1');
});

test('on a phone, a random list has «Перемішати ще» above the results', async ({ page }) => {
  const { discoverRequests } = await mockApi(page, { totalPages: 3 });
  await gotoHydrated(page, '/?sortBy=random');
  await expect.poll(() => discoverRequests.at(0)?.searchParams.get('sortBy')).toBe('random');
  const shuffleButton = page.getByRole('button', { name: 'Перемішати ще' });
  await expect(shuffleButton).toBeVisible();
  await page.waitForLoadState('networkidle');
  const count = discoverRequests.length;
  await shuffleButton.click();
  await expect.poll(() => discoverRequests.length).toBeGreaterThan(count);
  expect(discoverRequests[count].searchParams.get('page')).toBe('1');
});

test('heart toggles a title in favorites and favorites page lists it', async ({ page }) => {
  await mockApi(page);
  await gotoHydrated(page, '/');

  const heart = page.getByRole('button', { name: 'Додати «Матриця» в улюблені' });
  await heart.click();
  await expect(
    page.getByRole('button', { name: 'Прибрати «Матриця» з улюблених' })
  ).toHaveAttribute('aria-pressed', 'true');

  await page
    .getByRole('navigation', { name: 'Основна навігація' })
    .getByRole('link', { name: 'Улюблені' })
    .click();
  await expect(page).toHaveURL(/\/favorites/);
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await expect(page.getByRole('link', { name: 'Матриця' })).toBeVisible();

  await page.getByRole('button', { name: 'Видалити «Матриця»' }).click();
  await expect(page.getByText(/Улюблених ще немає/)).toBeVisible();
});

test('favorites: categories are created with + and deleted with the trash icon', async ({
  page
}) => {
  await mockApi(page);
  await gotoHydrated(page, '/favorites');

  const create = page.getByRole('button', { name: 'Створити категорію' });
  await expect(create).toBeDisabled();
  await page.getByRole('textbox', { name: 'Нова категорія' }).fill('На вихідні');
  await create.click();
  const chips = page.getByRole('group', { name: 'Категорії' });
  await expect(chips.getByRole('button', { name: /На вихідні/ })).toHaveAttribute(
    'aria-pressed',
    'true'
  );

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Видалити категорію «На вихідні»' }).click();
  await expect(chips.getByRole('button', { name: /На вихідні/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Видалити категорію/ })).toHaveCount(0);
});

test('box office in «Усе» says it lists movies only', async ({ page }) => {
  const { discoverRequests } = await mockApi(page);
  await gotoHydrated(page, '/');

  await page.getByRole('button', { name: 'Фільтри' }).click();
  const sheet = page.getByRole('dialog', { name: 'Фільтри' });
  await sheet.getByLabel('Категорія').selectOption({ label: 'Усе' });
  await sheet.getByLabel('Сортування').selectOption('revenue.desc');
  await expect(
    sheet.getByText('У «Усе» за касою — лише фільми: у серіалів її немає')
  ).toBeVisible();

  await sheet.getByLabel('Категорія').selectOption({ label: 'Серіали' });
  await expect(
    sheet.getByText('У серіалів немає каси: вони йдуть за кількістю голосів')
  ).toBeVisible();

  await sheet.getByLabel('Категорія').selectOption({ label: 'Фільми' });
  await expect(sheet.getByText(/за касою|немає каси/)).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Показати' }).click();
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('sortBy')).toBe('revenue.desc');
});

test('titles without the chosen translation can be hidden; the choice is remembered', async ({
  page
}) => {
  const { discoverRequests } = await mockApi(page);
  await gotoHydrated(page, '/');
  expect(discoverRequests.at(-1)?.searchParams.get('requireTranslation')).toBe('');

  await page.getByRole('button', { name: 'Фільтри' }).click();
  const sheet = page.getByRole('dialog', { name: 'Фільтри' });
  await sheet.getByLabel('Позначати, якщо немає перекладу').selectOption('pl');
  await sheet.getByLabel('Ховати назви без цього перекладу').check();
  await sheet.getByRole('button', { name: 'Показати' }).click();
  await expect
    .poll(() => discoverRequests.at(-1)?.searchParams.get('requireTranslation'))
    .toBe('pl');
  expect(page.url()).not.toContain('requireTranslation');

  const beforeReload = discoverRequests.length;
  await page.reload();
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await expect.poll(() => discoverRequests.length).toBeGreaterThan(beforeReload);
  expect(discoverRequests.at(-1)?.searchParams.get('requireTranslation')).toBe('pl');

  // «Скинути» clears it with the rest of the sheet.
  await page.getByRole('button', { name: 'Фільтри' }).click();
  await expect(sheet.getByLabel('Ховати назви без цього перекладу')).toBeChecked();
  await sheet.getByRole('button', { name: 'Скинути' }).click();
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('requireTranslation')).toBe('');
});

test('hidden genres are remembered and sent with every search', async ({ page }) => {
  const { discoverRequests } = await mockApi(page);
  await gotoHydrated(page, '/');
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('minVotes')).toBe('10'); // перший екран — «Новинки»

  await page.getByRole('button', { name: 'Фільтри' }).click();
  const sheet = page.getByRole('dialog', { name: 'Фільтри' });
  await sheet.getByRole('button', { name: 'Жахи' }).click();
  await sheet.getByRole('button', { name: 'Мелодрами' }).click();
  await expect(sheet.getByLabel('Країна')).toHaveValue('');
  await sheet.getByLabel('Країна').selectOption({ label: 'Україна' });
  await sheet.getByRole('button', { name: 'Показати' }).click();

  await expect
    .poll(() => discoverRequests.at(-1)?.searchParams.get('hideGenres'))
    .toBe('horror,romance');
  expect(discoverRequests.at(-1)?.searchParams.get('includeCountry')).toBe('UA');
  expect(page.url()).not.toContain('hideGenres');

  await page.reload();
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await expect
    .poll(() => discoverRequests.at(-1)?.searchParams.get('hideGenres'))
    .toBe('horror,romance');
});

test('details page shows info, saves to a new category and links to the actor', async ({
  page
}) => {
  await mockApi(page);
  await gotoHydrated(page, '/details/movie/603');

  await expect(page.getByRole('heading', { name: 'Матриця', level: 1 })).toBeVisible();
  await expect(page.getByText('The Matrix')).toBeVisible();
  await expect(page.getByText('16+', { exact: true })).toBeVisible();
  await expect(page.getByText(/^У кіно · онлайн з 1 груд/)).toBeVisible();
  await expect(page.getByText('2 год 16 хв')).toBeVisible();
  await expect(page.getByText('«Ласкаво просимо в реальний світ.»')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Лана Вачовскі' })).toHaveAttribute(
    'href',
    '/person/9339'
  );
  await expect(page.getByRole('heading', { name: 'Де подивитися в Україні' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Netflix' })).toBeVisible();
  await expectNoHorizontalScroll(page);

  await page.getByText('Категорії улюблених').click();
  await page.getByRole('textbox', { name: 'Нова категорія' }).fill('Класика');
  await page.getByRole('button', { name: 'Створити категорію й додати' }).click();
  await expect(page.getByRole('button', { name: '✓ Класика' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );

  const stored = await page.evaluate(() => localStorage.getItem('movie-finder-favorites-v1'));
  expect(JSON.parse(stored ?? '{}')['Класика'][0].id).toBe(603);

  const heart = page.getByRole('button', { name: 'Прибрати з улюблених' });
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  await heart.click();
  await expect(page.getByRole('button', { name: 'Додати в улюблені' })).toHaveAttribute(
    'aria-pressed',
    'false'
  );
  await page.getByRole('button', { name: 'Додати в улюблені' }).click();
  await expect(page.getByRole('button', { name: '✓ Загальне' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );

  await page.getByRole('link', { name: /Кіану Рівз/ }).click();
  await expect(page).toHaveURL(/\/person\/6384/);
  await expect(page.getByRole('heading', { name: 'Кіану Рівз' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Матриця/ })).toBeVisible();

  const credits = page.locator('.credit strong');
  // One tile per title in "All", with every role on it.
  await expect(credits.filter({ hasText: 'Матриця' })).toHaveCount(1);
  await expect(page.getByText('Нео · Продюсер')).toBeVisible();
  await page.getByRole('combobox', { name: 'Сортування' }).selectOption({ label: 'Новіші' });
  await expect(credits).toHaveText(['Джон Вік', 'Людина Ци', 'Матриця']);

  await page
    .getByRole('group', { name: 'Роль' })
    .getByRole('button', { name: /Режисура/ })
    .click();
  await expect(credits).toHaveText(['Людина Ци']);
  await expect(page.getByText('Режисер', { exact: true })).toBeVisible();

  await expect(page.getByRole('button', { name: 'Назад' })).toBeVisible();
});

test('language and theme switches persist across reloads', async ({ page }) => {
  await mockApi(page);
  await gotoHydrated(page, '/');

  const language = page.getByRole('combobox', { name: 'Мова' });
  await expect(language.locator('option')).toHaveText([
    'Українська',
    'English',
    'Български',
    'Deutsch',
    'Español',
    'Français'
  ]);
  await language.selectOption('en');
  await expect(page.getByRole('heading', { name: 'What to watch?' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Основна навігація' });
  await expect(nav.getByRole('link', { name: 'Favorites' })).toBeVisible();
  await expect(nav.getByText('Улюблені')).toBeHidden();

  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'What to watch?' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Search' })).toBeVisible();
});

test('API error shows a retry button', async ({ page }) => {
  await page.route('**/api/discover.json*', (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: '{"error":"TMDB недоступний"}'
    })
  );
  await gotoHydrated(page, '/');

  await expect(page.getByText('TMDB недоступний')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Спробувати знову' })).toBeVisible();
});

test('every page shows the TMDB attribution required by its terms', async ({ page }) => {
  await mockApi(page);
  for (const url of ['/', '/favorites', '/details/movie/603']) {
    await gotoHydrated(page, url);
    await expect(
      page.getByText('This product uses the TMDB API but is not endorsed or certified by TMDB.')
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'TMDB' })).toHaveAttribute(
      'href',
      'https://www.themoviedb.org/'
    );
  }
});

test('first screen is the "New releases" preset; a shared link does not inherit it', async ({
  page
}) => {
  const { discoverRequests } = await mockApi(page);
  await gotoHydrated(page, '/');
  const presets = page.getByRole('group', { name: 'Добірки' });
  await expect(presets.getByRole('button', { name: 'Новинки' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('preset')).toBe('new');
  expect(discoverRequests.at(-1)?.searchParams.get('sortBy')).toBe('primary_release_date.desc');
  expect(discoverRequests.at(-1)?.searchParams.get('releasePeriod')).toBe('120');

  await gotoHydrated(page, '/?genre=35');
  await expect(presets.getByRole('button', { name: 'Новинки' })).toHaveAttribute(
    'aria-pressed',
    'false'
  );
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('genre')).toBe('35');
  expect(discoverRequests.at(-1)?.searchParams.get('preset')).toBe('');
  expect(discoverRequests.at(-1)?.searchParams.get('sortBy')).toBe('popularity.desc');
});

test('presets search the whole catalog, only "New releases" is recent', async ({ page }) => {
  const { discoverRequests } = await mockApi(page);
  await gotoHydrated(page, '/');
  const presets = page.getByRole('group', { name: 'Добірки' });

  await presets.getByRole('button', { name: 'Для сім’ї' }).click();
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('genre')).toBe('10751');
  expect(discoverRequests.at(-1)?.searchParams.get('releaseDateGte')).toBe('');
  expect(discoverRequests.at(-1)?.searchParams.get('sortBy')).toBe('popularity.desc');

  await presets.getByRole('button', { name: 'Новинки' }).click();
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('releasePeriod')).toBe('120');
  expect(discoverRequests.at(-1)?.searchParams.get('releaseDateGte')).not.toBe('');
});

test('details page with a trailer and many actors fits the screen width', async ({ page }) => {
  await mockApi(page);
  const actors = Array.from({ length: 12 }, (_, index) => ({
    id: 100 + index,
    name: `Актор з дуже довгим іменем ${index + 1}`,
    character: `Роль номер ${index + 1}`,
    photo: null
  }));
  await page.route('**/api/details/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ ...movieDetails, actors, trailerKey: 'abc123' })
    })
  );
  await page.route('https://i.ytimg.com/**', (route) => route.abort());
  await gotoHydrated(page, '/details/movie/603');

  await expect(page.getByRole('button', { name: 'Відтворити трейлер' })).toBeVisible();
  await expectNoHorizontalScroll(page);
  const widths = await page.evaluate(() =>
    [...document.querySelectorAll('main .page, .video-wrap, .overview')].map(
      (element) => element.getBoundingClientRect().right
    )
  );
  const viewport = page.viewportSize()!.width;
  for (const right of widths) expect(right).toBeLessThanOrEqual(viewport);
});

test('text search also finds people and links to their page', async ({ page }) => {
  await mockApi(page);
  await gotoHydrated(page, '/');
  await expect(page.getByRole('heading', { name: 'Люди' })).toHaveCount(0);

  await page.getByRole('combobox', { name: 'Пошук фільмів, серіалів і людей' }).fill('Кіану');
  await page.getByRole('combobox', { name: 'Пошук фільмів, серіалів і людей' }).press('Enter');

  const people = page.getByRole('region', { name: 'Люди' });
  await expect(people.getByRole('link', { name: /Кіану Рівз/ })).toBeVisible();
  await expect(people.getByText('Акторство · Матриця')).toBeVisible();
  await expectNoHorizontalScroll(page);

  await people.getByRole('link', { name: /Кіану Рівз/ }).click();
  await expect(page).toHaveURL(/\/person\/6384/);
});

test('details page shows recommended and same-topic titles', async ({ page }) => {
  await mockApi(page);
  await gotoHydrated(page, '/details/movie/603');

  const recommended = page.getByRole('region', { name: 'Рекомендуємо' });
  await expect(
    recommended.getByRole('link', { name: /Матриця: Перезавантаження/ })
  ).toHaveAttribute('href', '/details/movie/604');
  // Only "not at home yet" titles get a badge in these rows.
  await expect(recommended.getByText(/^Анонс/)).toHaveCount(1);
  await expect(recommended.getByText('Онлайн')).toHaveCount(0);

  const series = page.getByRole('region', { name: 'Серія фільмів: Матриця' });
  await expect(series.getByRole('link', { name: /Матриця: Перезавантаження/ })).toBeVisible();
  await expect(series.locator('[aria-current="page"]')).toContainText('Матриця');

  const topic = page.getByRole('region', { name: 'Схожі за темою' });
  await expect(topic.locator('.topic-keywords')).toHaveText('антиутопія · simulated reality');
  await expect(topic.getByRole('link', { name: /Тринадцятий поверх/ })).toBeVisible();
  await expectNoHorizontalScroll(page);

  // A topic tag opens the catalog on that tag.
  const { discoverRequests } = await mockApi(page);
  await topic.getByRole('link', { name: 'simulated reality', exact: true }).click();
  await expect(page).toHaveURL(/keyword=4366/);
  await expect(
    page.getByRole('group', { name: 'Теми' }).getByRole('button', { name: /simulated reality/ })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('keyword')).toBe('4366');
});

test('rows that go past the screen have arrows; "all tags" opens titles with all of them', async ({
  page
}) => {
  await mockApi(page);
  await gotoHydrated(page, '/details/movie/603');

  const recommended = page.getByRole('region', { name: 'Рекомендуємо' });
  const back = recommended.getByRole('button', { name: 'Прокрутити назад' });
  const forward = recommended.getByRole('button', { name: 'Прокрутити далі' });
  await expect(forward).toBeVisible();
  await expect(back).toHaveCount(0);
  const row = recommended.locator('.h-scroll');
  await forward.click();
  await expect.poll(() => row.evaluate((node) => node.scrollLeft)).toBeGreaterThan(100);
  await expect(back).toBeVisible();
  // В кінці ряду стрілки «далі» немає.
  await row.evaluate((node) => node.scrollTo({ left: node.scrollWidth }));
  await expect(forward).toHaveCount(0);

  // A short row has no arrows.
  const topic = page.getByRole('region', { name: 'Схожі за темою' });
  await expect(topic.getByRole('button', { name: /Прокрутити/ })).toHaveCount(0);

  const { discoverRequests } = await mockApi(page);
  await topic
    .getByRole('link', { name: 'Усі фільми з тегами: антиутопія + simulated reality' })
    .click();
  await expect(page).toHaveURL(/keyword=4565%2C4366/);
  await expect.poll(() => discoverRequests.at(-1)?.searchParams.get('keyword')).toBe('4565,4366');
  await expect(
    page
      .getByRole('group', { name: 'Теми' })
      .getByRole('button', { name: /антиутопія \+ simulated reality/ })
  ).toHaveAttribute('aria-pressed', 'true');
});

test('similar titles are requested with the hidden genres', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript(() => localStorage.setItem('pet-hidden-genres', 'horror'));
  const request = page.waitForRequest('**/api/similar/**');
  await gotoHydrated(page, '/details/movie/603');
  expect(new URL((await request).url()).searchParams.get('hideGenres')).toBe('horror');
});

test('the translation badge follows the chosen language', async ({ page }) => {
  await mockApi(page, { totalPages: 1 });
  await gotoHydrated(page, '/');
  await expect(page.getByTitle('Немає перекладу: українська')).toHaveCount(1);

  await page.getByRole('button', { name: 'Фільтри' }).click();
  const sheet = page.getByRole('dialog', { name: 'Фільтри' });
  await sheet.getByLabel('Позначати, якщо немає перекладу').selectOption('pl');
  await sheet.getByRole('button', { name: 'Показати' }).click();

  // Dark has Polish, The Matrix does not.
  await expect(page.getByTitle('Немає перекладу: польська')).toHaveCount(1);
  await expect(page.getByTitle('Немає перекладу: українська')).toHaveCount(0);

  await page.reload();
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await expect(page.getByTitle('Немає перекладу: польська')).toHaveCount(1);
});

test('search suggests titles and people while typing', async ({ page }) => {
  const { discoverRequests } = await mockApi(page);
  await gotoHydrated(page, '/');
  const input = page.getByRole('combobox', { name: 'Пошук фільмів, серіалів і людей' });

  await input.fill('ма');
  await page.waitForTimeout(400);
  await expect(page.getByRole('listbox', { name: 'Підказки' })).toHaveCount(0);

  const requestsBefore = discoverRequests.length;
  await input.fill('матриця');
  const list = page.getByRole('listbox', { name: 'Підказки' });
  await expect(list.getByRole('option')).toHaveCount(2);
  await expect(list.getByRole('option', { name: /Кіану Рівз/ })).toContainText('Людина · Матриця');
  // Typing alone does not run the full search.
  expect(discoverRequests.length).toBe(requestsBefore);

  await input.press('ArrowDown');
  await expect(input).toHaveAttribute('aria-activedescendant', 'search-suggest-0');
  await input.press('Escape');
  await expect(list).toHaveCount(0);

  await input.fill('матрица');
  await input.fill('матриця');
  await list.getByRole('option', { name: /Кіану Рівз/ }).click();
  await expect(page).toHaveURL(/\/person\/6384$/);
});

test('German interface: catalog, badges, plurals and the nav', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript(() => localStorage.setItem('pet-locale-mode', 'de'));
  await gotoHydrated(page, '/');

  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.getByRole('heading', { name: 'Was schauen?' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Sprache' })).toHaveValue('de');
  await expect(page.getByText('Streaming', { exact: true }).first()).toBeVisible();
  await expect(page.getByTitle('Keine Übersetzung: Ukrainisch').first()).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Основна навігація' });
  await expect(nav.getByRole('link', { name: 'Favoriten' })).toBeVisible();
  await expect(nav.getByText('Favorites')).toBeHidden();

  // The API is asked for German titles and descriptions.
  const request = page.waitForRequest('**/api/details/**');
  await gotoHydrated(page, '/details/movie/603');
  expect(new URL((await request).url()).searchParams.get('locale')).toBe('de');
  await expect(page.getByRole('heading', { name: 'Besetzung' })).toBeVisible();
  await expect(page.getByText('2 Std. 16 Min.')).toBeVisible();
});

test('favorites can be exported to a file and imported back', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript(() => {
    if (!localStorage.getItem('seeded')) {
      localStorage.setItem('seeded', '1');
      localStorage.setItem(
        'movie-finder-favorites-v1',
        JSON.stringify({
          Класика: [{ id: 603, mediaType: 'movie', title: 'Матриця', poster: null, year: '1999' }]
        })
      );
    }
  });
  await gotoHydrated(page, '/favorites');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Експортувати' }).click();
  const file = await (await download).path();
  expect((await download).suggestedFilename()).toMatch(
    /^pet-movies-favorites-\d{4}-\d{2}-\d{2}\.json$/
  );

  await page.evaluate(() => localStorage.setItem('movie-finder-favorites-v1', '{}'));
  await page.reload();
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await expect(page.getByRole('link', { name: 'Матриця' })).toHaveCount(0);

  await page.getByLabel('Файл з улюбленими').setInputFiles(file);
  await expect(page.getByRole('status')).toHaveText('Додано: 1');
  await expect(page.getByRole('link', { name: 'Матриця' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Класика/ })).toBeVisible();

  await page.getByLabel('Файл з улюбленими').setInputFiles({
    name: 'other.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"cards": []}')
  });
  await expect(page.getByRole('alert')).toContainText('Це не файл з улюбленими');
});

test('favorites: mark watched, hide watched, sort, move and rename', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript(() => {
    if (localStorage.getItem('seeded')) return;
    localStorage.setItem('seeded', '1');
    localStorage.setItem(
      'movie-finder-favorites-v1',
      JSON.stringify({
        Класика: [
          { id: 603, mediaType: 'movie', title: 'Матриця', poster: null, year: '1999' },
          { id: 70523, mediaType: 'tv', title: 'Dark', poster: null, year: '2017' }
        ],
        Пізніше: []
      })
    );
  });
  await gotoHydrated(page, '/favorites');
  const titles = page.locator('.fav-item h2');

  await page.getByRole('button', { name: 'Переглянуто: «Матриця»' }).click();
  await expect(page.getByRole('button', { name: 'Переглянуто: «Матриця»' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await page.getByRole('button', { name: 'Сховати переглянуті' }).click();
  await expect(titles).toHaveText(['Dark']);
  await page.getByRole('button', { name: 'Сховати переглянуті' }).click();

  await page.getByRole('combobox', { name: 'Сортування' }).selectOption('year');
  await expect(titles).toHaveText(['Dark', 'Матриця']);

  await page.getByRole('button', { name: /^Класика/ }).click();
  await page.getByRole('combobox', { name: 'Перемістити «Dark»' }).selectOption('Пізніше');
  await expect(titles).toHaveText(['Матриця']);

  page.once('dialog', (dialog) => dialog.accept('Улюблена класика'));
  await page.getByRole('button', { name: 'Перейменувати категорію «Класика»' }).click();
  await expect(page.getByRole('button', { name: /^Улюблена класика/ })).toHaveAttribute(
    'aria-pressed',
    'true'
  );

  await page.reload();
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await expect(page.getByRole('button', { name: /^Пізніше/ })).toContainText('1');
  await expect(page.getByRole('button', { name: 'Переглянуто: «Матриця»' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
});

test('favorites: swiping a title left removes it, a short swipe does not', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript(() => {
    if (localStorage.getItem('seeded')) return;
    localStorage.setItem('seeded', '1');
    localStorage.setItem(
      'movie-finder-favorites-v1',
      JSON.stringify({
        Загальне: [
          { id: 603, mediaType: 'movie', title: 'Матриця', poster: null, year: '1999' },
          { id: 70523, mediaType: 'tv', title: 'Dark', poster: null, year: '2017' }
        ]
      })
    );
  });
  await gotoHydrated(page, '/favorites');
  const item = page.locator('.fav-item').filter({ hasText: 'Матриця' });
  const box = (await item.boundingBox())!;
  const y = box.y + box.height / 2;

  async function swipe(distance: number) {
    const base = { pointerId: 7, pointerType: 'touch', bubbles: true, clientY: y };
    await item.dispatchEvent('pointerdown', { ...base, clientX: box.x + box.width - 20 });
    for (let step = 1; step <= 5; step += 1) {
      await item.dispatchEvent('pointermove', {
        ...base,
        clientX: box.x + box.width - 20 - (distance * step) / 5
      });
    }
    await item.dispatchEvent('pointerup', { ...base, clientX: box.x + box.width - 20 - distance });
  }

  await swipe(box.width * 0.2);
  await page.waitForTimeout(300);
  await expect(page.locator('.fav-item h2')).toHaveText(['Матриця', 'Dark']);

  await swipe(box.width * 0.6);
  await expect(page.locator('.fav-item h2')).toHaveText(['Dark']);
});
