const path = require('node:path')
const { test, expect } = require('@playwright/test')
const { render, sample } = require('./render')

// Render the real templates, scripts and compiled CSS. No data leaves the browser.
async function open(page, template, options = {}) {
  const html = render(template, options)
  await page.route('https://theme.test/**', route => {
    const { pathname } = new URL(route.request().url())
    if (pathname.startsWith('/assets/')) {
      return route.fulfill({ path: path.join(__dirname, '..', pathname) })
    }
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
  })
  await page.goto('https://theme.test' + (options.currentPath || '/'))
  await page.evaluate(() => document.fonts.ready)
}

test('mobile navigation opens, closes, handles Escape and survives a resize', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, 'home')
  const menu = page.locator('#menu')
  const toggle = page.getByRole('button', { name: 'Menu' })
  await expect(menu).toBeHidden()
  await toggle.click()
  await expect(menu).toBeVisible()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(menu.locator('summary')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(menu.getByText('Tous les articles')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu.getByText('Tous les articles')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(toggle).toBeFocused()
  await expect(menu).toBeHidden()
  await toggle.click()
  await toggle.click()
  await expect(menu).toBeHidden()
  await page.setViewportSize({ width: 1280, height: 820 })
  await expect(menu).toBeVisible()
  await expect(toggle).toBeHidden()
})

test('optional scripts require acceptance, run once per page and stop on revocation', async ({ page }) => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await open(page, 'home', {
    custom: { cookie_consent: true },
    injection: '<script type="text/plain" cookie-consent>window.runs = (window.runs || 0) + 1</script>',
  })
  const banner = page.locator('.cookie-consent')
  const settings = page.locator('.cookie-settings')
  const scriptRuns = () => page.evaluate(() => window.runs || 0)
  await expect(banner).toBeVisible()
  expect(await scriptRuns()).toBe(0)
  await banner.getByText('Refuser').click()
  await page.reload()
  await expect(banner).toBeHidden()
  expect(await scriptRuns()).toBe(0)
  await settings.click()
  await banner.getByText('Accepter').click()
  await settings.click()
  await banner.getByText('Accepter').click()
  expect(await scriptRuns()).toBe(1)
  await page.reload()
  expect(await scriptRuns()).toBe(1)
  await settings.click()
  await Promise.all([page.waitForEvent('load'), banner.getByText('Refuser').click()])
  expect(await scriptRuns()).toBe(0)
  expect(errors).toEqual([])
})

test('billing choices are idempotent and update the displayed prices and Portal links together', async ({ page }) => {
  await open(page, 'page-support')
  const tier = page.locator('.plan-container.highlighted')
  await expect(tier.locator('header')).toContainText('5 €')
  await expect(tier.getByRole('link')).toHaveAttribute('href', '#/portal/signup/coffee/monthly')
  const monthly = page.getByRole('radio', { name: 'Mensuel' })
  const yearly = page.getByRole('radio', { name: /Annuel/ })
  await expect(yearly).toHaveAccessibleName('Annuel 2 mois offerts')
  await page.getByText('Mensuel', { exact: true }).click()
  await expect(monthly).toBeChecked()
  await monthly.focus()
  await page.keyboard.press('ArrowRight')
  await page.locator('.mds-plan-switch label').filter({ hasText: 'Annuel' }).click()
  await expect(yearly).toBeChecked()
  await expect(tier.locator('header .monthly-plan-data')).toBeHidden()
  await expect(tier.locator('.plan-saving')).toHaveText('10 € d’économie')
  await expect(tier.locator('.plan-saving')).toBeVisible()
  await expect(tier.getByRole('link')).toHaveAccessibleName(/Offrir un café.*50\s*€ par an/)
  await expect(tier.getByRole('link')).toHaveAttribute('href', '#/portal/signup/coffee/yearly')
  await page.getByText('Mensuel', { exact: true }).click()
  await expect(tier.locator('.plan-saving')).toBeHidden()
  await expect(tier.getByRole('link')).toHaveAttribute('href', '#/portal/signup/coffee/monthly')
})

test('different annual discounts only show the per-tier savings', async ({ page }) => {
  const tiers = [
    { id: 'a', name: 'Un café', currency: 'eur', monthly_price: 550, yearly_price: 5500 },
    { id: 'b', name: 'Partenaire', currency: 'eur', monthly_price: 4900, yearly_price: 58800 },
  ]
  await open(page, 'page-support', { tiers })
  await expect(page.getByRole('radio', { name: 'Annuel', exact: true })).toHaveCount(1)
  await page.locator('.mds-plan-switch label').filter({ hasText: 'Annuel' }).click()
  await expect(page.locator('.plan-saving:visible')).toHaveText('11 € d’économie')
  await expect(page.getByRole('link', { name: /Devenir partenaire/ })).toHaveAttribute('data-portal', 'signup/b/yearly')
})

test('support FAQ follows the native Ghost state and keeps closed links out of the tab order', async ({ page }) => {
  const html = '<div class="kg-toggle-card" data-kg-toggle-state="close">' +
    '<h4 class="kg-toggle-heading-text">Une question ?</h4>' +
    '<button class="kg-toggle-card-icon" aria-label="Expand toggle to read content"></button>' +
    '<div class="kg-toggle-content"><a href="mailto:hello@example.org">Écris-moi</a></div></div>' +
    '<a href="/next/">Lien suivant</a>'
  await open(page, 'page-support', { post: { ...sample, html } })
  const button = page.getByRole('button', { name: 'Une question ?' })
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await button.focus()
  await page.keyboard.press('Tab')
  await expect(page.getByText('Lien suivant')).toBeFocused()
  await page.locator('.kg-toggle-card').evaluate(el => { el.dataset.kgToggleState = 'open' })
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await button.focus()
  await page.keyboard.press('Tab')
  await expect(page.getByText('Écris-moi')).toBeFocused()
})

test('a language without a grammar does not interrupt later code blocks', async ({ page }) => {
  const html = '<pre><code class="language-not-supported">raw</code></pre>' +
    '<pre><code class="example language-ts">const foo: boolean = true</code></pre>'
  await open(page, 'post', { post: { ...sample, html } })
  await expect(page.locator('.language-not-supported')).toHaveText('raw')
  await expect(page.locator('.language-ts .hljs-keyword')).toHaveText('const')
})

test('a long article links to the original Ghost headings, including encoded IDs', async ({ page }) => {
  const html = '<h2 id="d%C3%A9but">Début</h2><p>Texte</p>' +
    '<h2 id="exemple">Un <em>exemple</em></h2><h2 id="fin">Fin</h2>' +
    '<aside><h2 id="other">Aside</h2></aside>'
  await open(page, 'post', { post: { ...sample, html } })
  await page.locator('.contents summary').click()
  const links = page.locator('.contents a')
  await expect(links).toHaveText(['Début', 'Un exemple', 'Fin'])
  await links.first().click()
  await expect(page.locator('h2:target')).toHaveText('Début')
})

test('short articles skip the contents list', async ({ page }) => {
  await open(page, 'post', { post: { ...sample, html: '<h2 id="one">Only heading</h2>' } })
  await expect(page.locator('.contents')).toBeHidden()
})

test('navigation fits above the mobile breakpoint and the home links fit a phone', async ({ page }) => {
  await open(page, 'home', { custom: { global_cta_text: 'Découvre mes formations !', global_cta_url: '/cours/' } })
  await page.setViewportSize({ width: 961, height: 840 })
  for (const selector of ['.mds-head .brand', '#menu a[href="/about/"]']) {
    const box = await page.locator(selector).boundingBox()
    expect(box.height).toBeLessThan(40)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  const actions = page.locator('.hero-actions a')
  const primary = await actions.first().boundingBox()
  const secondary = await actions.last().boundingBox()
  expect(secondary.y).toBeLessThan(primary.y + primary.height)
})

test('the coffee picker suggests articles in each time range and loads only the chosen thumbnail', async ({ page }) => {
  const posts = [5, 1, 6, 10, 11, 15, 16].map(minutes => ({
    ...sample, id: String(minutes), title: 'Article ' + minutes, duration: minutes + ' min',
    url: '/fr/post/' + minutes + '/', feature_image: '/assets/images/desk.webp?story=' + minutes,
  }))
  const thumbnails = []
  page.on('request', request => {
    const url = new URL(request.url())
    if (url.searchParams.has('story')) thumbnails.push(url.searchParams.get('story'))
  })
  await open(page, 'home', { posts })
  const trigger = page.getByRole('button', { name: 'Une pause café ?' })
  const dialog = page.getByRole('dialog')
  const link = dialog.getByRole('link')
  const another = dialog.getByRole('button', { name: 'Un autre' })
  expect(thumbnails).not.toContain('15')
  await trigger.focus()
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('button', { name: /Espresso/ })).toBeFocused()
  for (const [label, first, second] of [['Espresso', 5, 1], ['Allongé', 6, 10], ['Café filtre', 11, 15]]) {
    const choice = dialog.getByRole('button', { name: new RegExp(label) })
    await choice.click()
    await expect(choice).toHaveAttribute('aria-pressed', 'true')
    await expect(link).toHaveAttribute('href', '/fr/post/' + first + '/')
    await another.click()
    await expect(dialog.locator('h3')).toHaveText('Article ' + second)
    await expect(link).toHaveAttribute('href', '/fr/post/' + second + '/')
    await expect.poll(() => dialog.locator('img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0)
    await another.click()
    await expect(link).toHaveAttribute('href', '/fr/post/' + first + '/')
  }
  expect(thumbnails).toContain('15')
  expect(thumbnails).not.toContain('16')
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await page.setViewportSize({ width: 320, height: 740 })
  await page.getByRole('button', { name: 'Pause café' }).click()
  await expect(dialog).toBeVisible()
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await dialog.getByRole('button', { name: 'Fermer' }).click()
  await expect(dialog).toBeHidden()
})

test('the picker skips empty time ranges and disappears when no article fits', async ({ page }) => {
  await open(page, 'home')
  await page.goto('https://theme.test/#pause')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: /Allongé/ })).toBeFocused()
  await expect(dialog.getByRole('button', { name: /Espresso/ })).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Un autre' })).toBeHidden()
  await expect(dialog.locator('img')).toHaveCount(0)
  await page.mouse.click(10, 10)
  await expect(dialog).toBeHidden()
  await open(page, 'home', { posts: [{ ...sample, duration: '25 min' }] })
  await expect(page.locator('.coffee-trigger')).toBeHidden()
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })
  test('the archive retains real post links, dates and Ghost pagination', async ({ page }) => {
    await open(page, 'index', {
      context: 'frposts', currentPath: '/fr/posts/', pagination: { total: 11, page: 1, pages: 2, next: 2 },
    })
    await expect(page.locator('.archive-filters')).toBeHidden()
    await expect(page.locator('.archive-page time')).toHaveText('19 févr. 2026')
    await expect(page.locator('.archive-entry a')).toHaveAttribute('href', sample.url)
    await expect(page.locator('.archive-page [rel=next]')).toHaveAttribute('href', '/fr/posts/page/2/')
  })
  test('articles remain readable without inert preferences controls', async ({ page }) => {
    await open(page, 'post', { post: { ...sample, html: '<p>Lecture</p>' } })
    await expect(page.locator('.mds-content')).toContainText('Lecture')
    await expect(page.locator('.preferences-button')).toBeHidden()
    await expect(page.locator('.preferences')).toBeHidden()
  })
  test('the homepage still links to articles and hides the coffee trigger', async ({ page }) => {
    await open(page, 'home')
    await expect(page.locator('.coffee-trigger')).toBeHidden()
    await page.getByRole('link', { name: 'Lire les articles' }).click()
    await expect(page.locator('#articles')).toBeInViewport()
    await expect(page.locator('.story a')).toHaveAttribute('href', sample.url)
  })
})

test('the support shortcut reaches aligned plans with different amounts of copy', async ({ page }) => {
  const tiers = [
    { id: 'free', name: 'Free', description: 'Un compte', benefits: ['Newsletter'] },
    { id: 'personal', name: 'Un café', currency: 'EUR', monthly_price: 500, yearly_price: 5000, benefits: ['Bonus', 'Newsletter'] },
    { id: 'pro', name: 'Partenaire', currency: 'EUR', monthly_price: 4900, yearly_price: 49000,
      description: 'Une offre pour les entreprises qui souhaitent soutenir le blog',
      benefits: ['Newsletter', 'Bonus', 'Un lien vers ton site', 'Une mention sur le blog'] },
  ]
  await open(page, 'page-support', { tiers, post: { ...sample, html: '<p>FAQ</p>'.repeat(30) } })
  await page.getByRole('link', { name: 'Voir les formules' }).click()
  await expect(page.locator('#plans')).toBeInViewport()
  for (const selector of ['.plan-body', '.plan-price a:visible']) {
    const tops = await page.locator(selector).evaluateAll(items => items.map(e => e.offsetTop))
    expect(tops).toHaveLength(3)
    expect(new Set(tops).size).toBe(1)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('link', { name: 'Voir les formules' }).click()
  await expect(page.getByRole('link', { name: /Offrir un café/ })).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.plan-container.highlighted')).toHaveCount(1)
  await page.locator('.mds-plan-switch label').filter({ hasText: 'Annuel' }).click()
  await expect(page.locator('.plan-saving:visible')).toHaveText(['10 € d’économie', '98 € d’économie'])
})

for (const name of ['home', 'index', 'post', 'page-support']) {
  test(name + ' fits narrow and wide screens', async ({ page }) => {
    const post = { ...sample, title: 'Écrire son propre injecteur de dépendances en TypeScript' }
    const illustrated = { ...post, feature_image: '/assets/images/desk.webp' }
    await open(page, name, { post: illustrated, posts: [illustrated, post, illustrated], context: 'frposts' })
    for (const width of [320, 390, 768, 961, 1440]) {
      await page.setViewportSize({ width, height: 840 })
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    }
  })
}

test('Ghost accent controls both the actions and readable links in light and dark themes', async ({ page }) => {
  await open(page, 'home', { site: { accent_color: '#2779B0' } })
  await expect(page.locator('.hero .primary')).toHaveCSS('background-color', 'rgb(39, 121, 176)')
  await expect(page.locator('.newsletter')).toHaveCSS('background-color', 'rgb(39, 121, 176)')
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    const contrasts = await page.evaluate(() => {
      // Canvas resolves computed color-mix and relative OKLCH colors to sRGB.
      const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
      const luminance = value => {
        ctx.fillStyle = value
        ctx.fillRect(0, 0, 1, 1)
        const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data, n => n / 255)
          .map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
      const action = getComputedStyle(document.querySelector('.hero .primary'))
      const link = getComputedStyle(document.querySelector('.section-head .text-link'))
      const paper = luminance(getComputedStyle(document.body).backgroundColor)
      return ['#2779B0', '#0b1528', '#ffee00', '#fdfdfd', '#a10445', '#00ff00'].map(color => {
        document.documentElement.style.setProperty('--ghost-accent-color', color)
        return { color, link: ratio(paper, luminance(link.color)),
          button: ratio(luminance(action.color), luminance(action.backgroundColor)) }
      })
    })
    for (const { color, link, button } of contrasts) {
      expect(link, colorScheme + ' link ' + color).toBeGreaterThanOrEqual(4.5)
      expect(button, colorScheme + ' button ' + color).toBeGreaterThanOrEqual(4.5)
    }
  }
})

test('custom Ghost fonts distinguish heading and body styles', async ({ page }) => {
  await open(page, 'post', { post: { ...sample, html: '<h2>Section</h2><p>Body</p>' } })
  await page.addStyleTag({ content: ':root { --gh-font-heading: Georgia; --gh-font-body: Verdana }' })
  for (const selector of ['.mds-article h1', '.mds-content > h2']) {
    await expect(page.locator(selector)).toHaveCSS('font-family', /^Georgia/)
  }
  await expect(page.locator('.mds-content > p').first()).toHaveCSS('font-family', /^Verdana/)
})

test('a title-free page can start and end with adjoining full-width cards', async ({ page }) => {
  const block = '<figure class="kg-card kg-width-full"><div style="height:300px"></div></figure>'
  await open(page, 'page', { page: { show_title_and_feature_image: false }, post: { ...sample, html: block + block } })
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 600 })
    const header = await page.locator('.mds-head').boundingBox()
    const first = await page.locator('figure').first().boundingBox()
    const second = await page.locator('figure').last().boundingBox()
    const footer = await page.locator('.mds-foot').boundingBox()
    expect(first.width).toBe(width)
    expect(first.y).toBeCloseTo(header.height)
    expect(second.y).toBeCloseTo(first.y + first.height)
    expect(footer.y).toBeCloseTo(second.y + second.height)
  }
})

test('archive filters reach older batches, match secondary topics and preserve navigation history', async ({ page }) => {
  const collection = Array.from({ length: 113 }, (_, i) => ({
    ...sample, id: String(i), title: 'Article ' + i, url: '/fr/post/' + i + '/',
    published_at: (i < 100 ? '2026' : '2012') + '-02-19', duration: i < 100 ? '5 min' : '10 min',
    tags: [...sample.tags, ...(i < 100 ? [] : [{ name: 'coffee', slug: 'coffee' }])],
    feature_image: i === 112 ? '/assets/images/desk.webp?story=112' : null,
  }))
  const thumbnails = []
  page.on('request', request => {
    if (request.url().includes('story=112')) thumbnails.push(request.url())
  })
  await open(page, 'index', {
    context: 'frposts', posts: collection.slice(10, 20), collection, currentPath: '/fr/posts/page/2/',
    pagination: { total: 113, pages: 12, page: 2, prev: 1, next: 3 },
  })
  const archive = page.locator('.article-archive')
  const count = archive.getByRole('status')
  await expect(count).toHaveText('113 articles')
  await expect(archive.locator('.archive-page h2.archive-title').first()).toHaveText('Article 10')
  await archive.locator('summary').click()
  await archive.getByRole('searchbox').fill('cafe')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(count).toHaveText('13 articles')
  await expect(page).toHaveURL('https://theme.test/fr/posts/?topic=coffee')
  const visible = archive.locator('.archive-results')
  await expect(visible.locator('.archive-entry')).toHaveCount(10)
  await expect(visible.locator('section > h2')).toHaveText('2012')
  await expect(visible.locator('.archive-title').first()).toHaveText('Article 100')
  await archive.locator('[name=time]').selectOption('10')
  await archive.locator('[name=year]').selectOption('2012')
  await expect(page.locator('.archive-links a[lang]')).toHaveAttribute('href', /\/en\/posts\/\?topic=coffee&time=10&year=2012$/)
  expect(thumbnails).toEqual([])
  await visible.locator('[rel=next]').click()
  await expect(visible.locator('.archive-entry')).toHaveCount(3)
  await expect(visible.locator('.archive-title').last()).toHaveText('Article 112')
  await expect(page).toHaveURL(/&p=2$/)
  await page.reload()
  await expect(visible.locator('.archive-title').first()).toHaveText('Article 110')
  await expect.poll(() => thumbnails.length).toBeGreaterThan(0)
  await page.goBack()
  await expect(visible.locator('.archive-title').first()).toHaveText('Article 100')
  await archive.locator('[name=time]').selectOption('5')
  await expect(visible.locator('.no-post')).toBeVisible()
  await expect(visible.locator('nav')).toBeHidden()
  await archive.locator('.archive-reset').click()
  await expect(archive.locator('.archive-page')).toBeVisible()
  await expect(page).toHaveURL('https://theme.test/fr/posts/')
})

test('English filters respect each coffee break boundary and preserve access labels', async ({ page }) => {
  const posts = [1, 5, 6, 10, 11, 15, 16].map(minutes => ({
    ...sample, id: String(minutes), duration: minutes + ' min', title: 'Read ' + minutes,
    url: '/en/post/' + minutes + '/', access: false, visibility: 'paid',
    tags: ['#lang-en', { name: 'A very long subject '.repeat(5), slug: 'long' }, '#additional-content'],
  }))
  await page.setViewportSize({ width: 320, height: 640 })
  await open(page, 'index', { context: 'enposts', posts, currentPath: '/en/posts/?topic=long&time=10&year=unknown' })
  const archive = page.locator('.article-archive')
  const results = archive.locator('.archive-results')
  await expect(archive.getByRole('status')).toHaveText('2 articles')
  await expect(archive.locator('[name=year]')).toHaveValue('')
  await expect(page).toHaveURL('https://theme.test/en/posts/?topic=long&time=10')
  await archive.locator('summary').click()
  await archive.getByRole('searchbox').fill('absent')
  await expect(archive.getByText('No topics found.')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(archive.locator('summary')).toBeFocused()
  for (const [time, titles] of [['5', [1, 5]], ['10', [6, 10]], ['15', [11, 15]], ['long', [16]]]) {
    await archive.getByRole('combobox', { name: 'Reading time' }).selectOption(time)
    await expect(results.locator('.archive-title')).toHaveText(titles.map(i => 'Read ' + i))
    await expect(results.locator('.locked-bonus')).toHaveCount(titles.length)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  }
  await expect(archive.getByRole('status')).toHaveText('1 article')
})

test('switching languages keeps shared filters and drops unavailable years', async ({ page }) => {
  const posts = [{ ...sample, published_at: '2025-02-19', date: '19 févr. 2025', duration: '5 min' }]
  const english = {
    ...sample, tags: ['#lang-en', { name: 'Code', slug: 'coding' }], url: '/en/post/test/',
    published_at: '2022-01-03', date: '3 Jan 2022', duration: '4 min',
  }
  await open(page, 'index', {
    context: 'frposts', currentPath: '/fr/posts/?year=2025&time=5&topic=coding', posts,
  })
  await page.route('https://theme.test/en/posts/**', route => route.fulfill({
    contentType: 'text/html; charset=utf-8', body: render('index', { context: 'enposts', posts: [english] }),
  }))
  await page.locator('.archive-links a[lang=en]').click()
  await expect(page).toHaveURL('https://theme.test/en/posts/?topic=coding&time=5')
  await expect(page.locator('.archive-results .archive-entry a')).toHaveAttribute('href', english.url)
  await expect(page.locator('.archive-results section > h2')).toHaveText('2022')
  await expect(page.locator('.archive-links a[lang=fr]')).toHaveAttribute('href', /\/fr\/posts\/\?topic=coding&time=5$/)
})

test('missing index batches keep native pagination and an empty collection keeps its message', async ({ page }) => {
  await open(page, 'index', {
    context: 'frposts', currentPath: '/fr/posts/', pagination: { total: 102, page: 1, pages: 11, next: 2 },
  })
  await expect(page.locator('.archive-filters')).toBeHidden()
  await expect(page.locator('.archive-page [rel=next]')).toBeVisible()
  await expect(page.locator('.archive-page .archive-title')).toBeVisible()
  await open(page, 'index', { context: 'enposts', posts: [] })
  await expect(page.getByText('No articles yet.')).toBeVisible()
  await expect(page.locator('.archive-filters')).toBeHidden()
})

test('the active archive and Ghost menu links are visible on desktop and phones', async ({ page }) => {
  await open(page, 'index', { currentPath: '/fr/posts/page/2/', context: 'frposts',
    site: { navigation: [{ url: '/readings/', label: 'My Favourite Books' }, { url: '/uses/', label: 'My Setup' }] } })
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 })
    if (width === 390) await page.locator('.menu-toggle').click()
    await page.locator('.topics summary').click()
    await expect(page.locator('.topic-links .nav-current')).toHaveText('Tous les articles')
    await expect(page.locator('.topic-links a')).toHaveText([
      'Tous les articles', 'Code & tech', 'Business & carrière', 'Café', 'Finance',
      'My Favourite Books', 'My Setup', 'Tests de coffee shops',
    ])
    await expect(page.locator('.topic-resources a[href="/fr/reviews/"]')).toBeVisible()
    await expect(page.locator('.mds-foot a[href="/en/posts/"]')).toBeVisible()
    await expect(page.locator('.mds-foot a[href="/bonus/"]')).toBeVisible()
    await page.keyboard.press('Escape')
  }
})

test('long custom settings and tag-specific colors work on small screens', async ({ page }) => {
  const post = { ...sample, tags: ['#lang-fr', { name: 'Development', slug: 'development', accent_color: '#A10445' }] }
  await page.setViewportSize({ width: 320, height: 740 })
  await open(page, 'home', {
    site: { accent_color: '#2779B0', cover_image: '/assets/images/desk.webp' },
    custom: { homepage_headline: 'À propos du développement, du café et des finances',
      homepage_intro: 'Des conseils pour les développeurs et les développeuses', use_publication_cover: true },
    posts: [post],
  })
  await expect(page.locator('.publication-cover')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  const category = page.locator('.category').first()
  await expect(category).toHaveText('Development')
  expect(await category.evaluate(el => getComputedStyle(el).getPropertyValue('--accent').trim())).toBe('#A10445')
})

test('the desk illustration follows the publication accent', async ({ page }) => {
  // Average a small patch, given as fractions of the drawing.
  async function patch(x, y) {
    const box = await page.locator('.desk-art').boundingBox()
    const png = await page.screenshot({
      clip: { x: box.x + box.width * x - 4, y: box.y + box.height * y - 4, width: 8, height: 8 },
    })
    return page.evaluate(async data => {
      const image = new Image()
      image.src = 'data:image/png;base64,' + data
      await image.decode()
      const context = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d')
      context.drawImage(image, 0, 0, 1, 1)
      return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3)
    }, png.toString('base64'))
  }
  const near = (color, target) => color.every((value, i) => Math.abs(value - target[i]) < 16)
  await page.setViewportSize({ width: 1280, height: 820 })
  for (const [template, options] of [['home', {}], ['account', { member: null }]]) {
    for (const [accent, rgb] of [['#2779B0', [39, 121, 176]], ['#D64628', [214, 70, 40]]]) {
      await open(page, template, { ...options, site: { accent_color: accent } })
      await page.locator('.desk-art img').evaluate(image => image.decode())
      for (const [x, y] of [[.4, .28], [.81, .62]]) {
        const color = await patch(x, y)
        expect(near(color, rgb), template + ' ' + accent + ' ' + color).toBe(true)
      }
      const palmRest = await patch(.44, .725)
      expect(near(palmRest, [252, 239, 216]), template + ' ' + palmRest).toBe(true)
    }
  }
})

test('tutorials offer a short outline, safe deduplicated resources and keyboard code copying', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied = text } } })
  })
  const html = '<h2 id="start">Début</h2><p><a href="#start">Début</a><a href="mailto:test@example.org">Mail</a>' +
    '<a href="https://example.org/doc">Doc <em>JS</em></a><a href="https://example.org/doc">Encore</a></p>' +
    '<figure class="kg-card kg-code-card"><pre><code class="language-js">const a = 1 &lt; 2\n</code></pre></figure>'
  await open(page, 'custom-tutorial', { post: { ...sample, html } })
  await expect(page.locator('.contents a')).toBeVisible()
  await expect(page.locator('.tutorial-resources a')).toHaveText(['Doc JS'])
  await expect(page.locator('.tutorial-resources a')).toHaveAttribute('href', 'https://example.org/doc')
  const copy = page.getByRole('button', { name: 'Copier le code' })
  await copy.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.code-sample button')).toHaveText('Copié !')
  expect(await page.evaluate(() => window.copied)).toBe('const a = 1 < 2\n')
})

test('when clipboard access fails the reader can copy the selected source manually', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  const post = { ...sample, tags: ['#lang-en'], html: '<pre><code>one &amp; two</code></pre>' }
  await open(page, 'post', { post })
  await page.getByRole('button', { name: 'Copy code' }).click()
  await expect(page.locator('.code-sample button')).toHaveText('Code selected, copy manually')
  expect(await page.evaluate(() => window.getSelection().toString())).toBe('one & two')
})

const reader = { uuid: 'first', firstname: 'Camille', paid: false }
const essay = { ...sample, html: '<p>La suite</p>'.repeat(100) }
const halfway = page => page.locator('.mds-content').evaluate(el => el.scrollIntoView({ block: 'center' }))
const libraryForReader = page => page.evaluate(() => JSON.parse(localStorage.getItem('mds:reading:v1:first'))?.items)

test('reading preferences persist for guests and reset to the publication and device defaults', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await open(page, 'post', { post: essay })
  const trigger = page.getByRole('button', { name: 'Réglages de lecture' })
  const panel = page.getByRole('dialog', { name: 'Réglages de lecture' })
  const typography = () => page.locator('.mds-content').evaluate(el => {
    const style = getComputedStyle(el)
    return { size: parseFloat(style.fontSize), spacing: parseFloat(style.lineHeight), width: el.clientWidth }
  })
  const initial = await typography()
  await trigger.focus()
  await page.keyboard.press('Enter')
  await expect(panel).toBeVisible()
  await panel.getByRole('radio', { name: 'Auto' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(panel.getByRole('radio', { name: 'Clair' })).toBeChecked()
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  await panel.getByRole('radio', { name: 'Très grande' }).check()
  await panel.getByRole('radio', { name: 'Aéré' }).check()
  await panel.getByRole('radio', { name: 'Étroite' }).check()
  const adjusted = await typography()
  expect(adjusted.size / initial.size).toBeCloseTo(1.3, 2)
  expect(adjusted.spacing / adjusted.size).toBeCloseTo(2, 2)
  expect(adjusted.width).toBeLessThan(initial.width)
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await open(page, 'home')
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  await open(page, 'post', { post: essay })
  expect(await typography()).toEqual(adjusted)
  await trigger.click()
  await expect(panel.getByRole('radio', { name: 'Très grande' })).toBeChecked()
  await panel.getByRole('button', { name: 'Réinitialiser' }).click()
  await panel.getByRole('button', { name: 'Terminé' }).click()
  await expect(panel).toBeHidden()
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  expect(await typography()).toEqual(initial)
  expect(await page.evaluate(() => localStorage.getItem(document.documentElement.dataset.preferencesKey))).toBeNull()
})

test('member preferences apply to essays, stay isolated and keep bookmarks intact', async ({ page }) => {
  const options = { member: reader, site: { locale: 'en' }, post: { ...essay, tags: ['#lang-en'] } }
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  const trigger = page.getByRole('button', { name: 'Reading preferences' })
  const dialog = page.getByRole('dialog')
  await open(page, 'custom-essay', options)
  await page.locator('.bookmark').click()
  const before = await libraryForReader(page)
  await open(page, 'account', options)
  await trigger.click()
  await dialog.getByRole('radio', { name: 'Dark' }).check()
  await dialog.getByRole('radio', { name: 'Tight' }).check()
  await dialog.getByRole('radio', { name: 'Wide' }).check()
  await dialog.getByRole('button', { name: 'Done' }).click()
  await open(page, 'custom-essay', options)
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
  await expect(page.locator('.mds-content')).toHaveCSS('width', '860px')
  const spacing = await page.locator('.mds-content').evaluate(el => {
    const style = getComputedStyle(el)
    return parseFloat(style.lineHeight) / parseFloat(style.fontSize)
  })
  expect(spacing).toBeCloseTo(1.5)
  for (const member of [null, { uuid: 'second' }]) {
    await open(page, 'post', { ...options, member })
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
    await expect(page.locator('.mds-content')).toHaveCSS('width', '730px')
  }
  await open(page, 'post', options)
  await trigger.click()
  await expect(dialog.getByRole('radio', { name: 'Dark' })).toBeChecked()
  await dialog.getByRole('button', { name: 'Reset' }).click()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(page.locator('.bookmark')).toHaveAttribute('aria-pressed', 'true')
  expect(await libraryForReader(page)).toEqual(before)
})

test('phone settings keep the controls together and allow page-only changes without storage', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await open(page, 'post', { post: essay, member: reader })
  await halfway(page)
  await expect.poll(async () => (await libraryForReader(page))?.[0]?.progress).toBe(50)
  await open(page, 'post', { post: essay, member: reader })
  const tops = await page.locator('.article-actions button:visible').evaluateAll(buttons => buttons.map(b => b.offsetTop))
  expect(tops).toHaveLength(3)
  expect(new Set(tops).size).toBe(1)
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get() { throw new DOMException('Storage blocked', 'SecurityError') },
  }))
  await open(page, 'post', { post: essay })
  await page.locator('.preferences-button').click()
  const dialog = page.locator('.preferences')
  for (const value of ['extra-large', 'loose', 'wide']) await dialog.locator('[value=' + value + ']').check()
  await expect(dialog.getByRole('status')).toContainText('Stockage indisponible')
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await dialog.getByRole('button', { name: 'Terminé' }).click()
  await expect(page.locator('.mds-content')).toHaveCSS('width', '288px')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('resume after a type size change in Mon espace and keep the bookmark after finishing', async ({ page }) => {
  const options = { member: reader, post: essay }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, 'custom-essay', options)
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await expect(page.locator('.bookmark')).toHaveAttribute('aria-pressed', 'true')
  const proseHeight = await page.locator('.mds-content').evaluate(el => el.clientHeight)
  await halfway(page)
  await expect.poll(async () => (await libraryForReader(page))[0].progress).toBe(50)

  await open(page, 'account', options)
  const library = page.locator('.library')
  await page.locator('.preferences-button').click()
  await page.getByRole('radio', { name: 'Très grande' }).check()
  await page.getByRole('button', { name: 'Terminé' }).click()
  await expect(library.locator('progress')).toHaveAttribute('value', '50')
  await library.getByRole('button', { name: /Enregistrés 1/ }).click()
  const link = library.getByRole('link', { name: /Reprendre à 50/ })
  await expect(link).toHaveAttribute('href', essay.url + '#mds-resume')
  await page.route('https://theme.test' + essay.url, route => route.fulfill({
    contentType: 'text/html; charset=utf-8', body: render('custom-essay', options),
  }))
  await link.click()
  await expect(page.locator('.mds-content')).toBeFocused()
  expect(await page.locator('.mds-content').evaluate(el => el.clientHeight)).toBeGreaterThan(proseHeight)
  await expect(page).toHaveURL('https://theme.test' + essay.url)
  const progress = page.locator('.reading-progress')
  await expect(progress).toBeVisible()
  expect((await progress.boundingBox()).width / page.viewportSize().width).toBeCloseTo(.5, 1)
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await expect.poll(async () => (await libraryForReader(page))[0].progress).toBe(0)
  await open(page, 'account', options)
  await expect(library.locator('a')).toHaveAttribute('href', essay.url)
  await library.getByRole('button', { name: /Retirer des articles/ }).click()
  await expect(library.getByRole('checkbox')).toBeFocused()
  await expect(library.locator('.library-empty')).toBeVisible()
  expect(await libraryForReader(page)).toEqual([])
})

test('progress can be forgotten or paused independently of a bookmark', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
  await page.setViewportSize({ width: 320, height: 640 })
  const options = { member: reader, post: { ...essay, title: 'Une très longue lecture '.repeat(5) } }
  await open(page, 'post', options)
  await halfway(page)
  await expect(page.locator('.reading-progress')).toBeVisible()
  // Navigating away before the debounce expires must flush the current position.
  await open(page, 'post', options)
  await expect(page.locator('.resume')).toContainText('Reprendre à 50')
  await expect(page.locator('.reading-progress')).toBeHidden()
  await page.locator('.bookmark').click()
  await page.locator('.resume').click()
  await expect(page.locator('.reading-progress')).toBeVisible()
  await open(page, 'account', options)
  const library = page.locator('.library')
  await expect(library.locator('li')).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await library.getByRole('button', { name: /Effacer la progression/ }).click()
  await library.getByRole('checkbox').uncheck()
  await open(page, 'post', options)
  await expect(page.locator('.bookmark')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.resume')).toBeHidden()
  await halfway(page)
  await expect(page.locator('.reading-progress')).toBeVisible()
  await open(page, 'account', options)
  await expect(library.getByRole('checkbox')).not.toBeChecked()
  await expect(library.locator('[data-filter=progress]')).toBeDisabled()
  await expect(library.locator('a')).toHaveAttribute('href', essay.url)
})

test('reading lists are isolated by member, work in English and ignore unsafe links', async ({ page }) => {
  const post = { ...sample, tags: ['#lang-en'], title: '<em>Code</em> & coffee' }
  const options = { member: reader, post, site: { locale: 'en' } }
  await open(page, 'post', options)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await open(page, 'account', { member: { uuid: 'second' } })
  await expect(page.locator('.library-empty')).toBeVisible()
  await open(page, 'account')
  await expect(page.locator('.library')).toHaveCount(0)
  await page.evaluate(() => {
    const key = 'mds:reading:v1:first'
    const library = JSON.parse(localStorage.getItem(key))
    for (const path of ['javascript:alert(1)', '//external.test', '/?token=123', '/#bad']) {
      library.items.push({ id: path, title: 'Unsafe', saved: 1, path })
    }
    localStorage.setItem(key, JSON.stringify(library))
  })
  await open(page, 'account', options)
  await expect(page.locator('.library h2')).toHaveText('My reading')
  await expect(page.locator('.library a')).toHaveCount(1)
  await expect(page.locator('.entry-title')).toHaveText(post.title)
  await expect(page.locator('.entry-title em')).toHaveCount(0)
  await open(page, 'post', options)
  await page.getByRole('button', { name: 'Saved', exact: true }).click()
  expect(await libraryForReader(page)).toEqual([])
})

test('ordinary anchor links win over saved progress and changes sync between tabs', async ({ page, context }) => {
  const options = { member: reader, post: { ...essay, html: '<h2 id="start">Le début</h2>' + essay.html } }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, 'post', options)
  await halfway(page)
  await expect.poll(async () => (await libraryForReader(page))?.[0]?.progress).toBe(50)
  await page.goto('https://theme.test' + essay.url + '#start')
  await expect(page.locator('#start')).toBeInViewport()
  await expect(page.locator('.resume')).toContainText('50')

  const account = await context.newPage()
  await open(account, 'account', options)
  const saved = account.locator('[data-filter=saved]')
  await expect(saved).toBeDisabled()
  await page.locator('.bookmark').click()
  await expect(saved).toBeEnabled()
  await saved.click()
  await account.getByRole('button', { name: /Retirer des articles/ }).click()
  await expect(page.locator('.bookmark')).toHaveAttribute('aria-pressed', 'false')
  await expect(account.locator('[data-filter=progress]')).toBeFocused()
})

test('long lists expand on demand and expiring a position keeps its bookmark', async ({ page }) => {
  const options = { member: reader }
  await open(page, 'account', options)
  await page.evaluate(() => {
    const items = Array.from({ length: 20 }, (_, i) => ({
      id: 'item-' + i, title: 'Post ' + i, path: '/posts/' + i + '/', saved: i + 1, updated: i + 1, progress: 10,
    }))
    localStorage.setItem('mds:reading:v1:first', JSON.stringify({ items }))
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, 'post', { ...options, post: essay })
  await halfway(page)
  await expect.poll(async () => (await libraryForReader(page)).length).toBe(21)
  await open(page, 'account', options)
  const library = page.locator('.library')
  await expect(library.locator('[data-filter=progress]')).toHaveText('En cours 20')
  await expect(library.locator('li')).toHaveCount(3)
  await library.getByRole('button', { name: /Enregistrés 20/ }).click()
  await library.getByRole('button', { name: 'Tout afficher' }).click()
  await expect(library.locator('a').nth(3)).toBeFocused()
  await expect(library.locator('li')).toHaveCount(20)
  await expect(library.locator('a').last()).toHaveAttribute('href', '/posts/0/')
  await library.getByRole('button', { name: 'Afficher moins' }).click()
  await expect(library.locator('li')).toHaveCount(3)
})

test('corrupt data and failed writes do not report a successful save', async ({ page }) => {
  await open(page, 'post', { member: reader })
  await page.evaluate(() => localStorage.setItem('mds:reading:v1:first', '{broken'))
  await page.reload()
  const bookmark = page.locator('.bookmark')
  await bookmark.click()
  await expect(bookmark).toHaveAttribute('aria-pressed', 'true')
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError') }
  })
  await bookmark.click()
  await expect(bookmark).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.reading-tools [role=alert]')).toBeVisible()
})

test('blocked browser storage leaves the article and member settings usable', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get() { throw new DOMException('Storage blocked', 'SecurityError') },
  }))
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await open(page, 'post', { member: reader, post: essay })
  await expect(page.locator('.reading-tools [role=alert]')).toBeVisible()
  await expect(page.locator('.bookmark')).toBeHidden()
  await halfway(page)
  await expect(page.locator('.reading-progress')).toBeVisible()
  await open(page, 'account', { member: reader })
  await expect(page.locator('.library [role=alert]')).toBeVisible()
  await expect(page.locator('.member-settings')).toBeVisible()
  expect(errors).toEqual([])
})

test('reading progress tracks long essays and disappears after the prose', async ({ page }) => {
  const post = { ...sample, html: '<h2 id="article">Le début</h2>' + '<p>La suite</p>'.repeat(65) }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, 'custom-essay', { post })
  await expect(page.locator('.contents, .member-cta, .thanks-cta')).toHaveCount(0)
  const bar = page.locator('.reading-progress')
  await expect(bar).toBeHidden()
  await page.locator('.mds-content').evaluate(el => el.scrollIntoView({ block: 'center' }))
  await expect(bar).toBeVisible()
  const box = await bar.boundingBox()
  expect(box.width / page.viewportSize().width).toBeCloseTo(.5, 1)
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await expect(bar).toBeHidden()
})

test('the newsletter validates a choice and reflects native Ghost form states', async ({ page }) => {
  const newsletters = [{ visibility: 'members', name: 'Français', subscribe_on_signup: true },
    { visibility: 'members', name: 'English' }]
  await page.setViewportSize({ width: 320, height: 780 })
  await open(page, 'home', { newsletters })
  const form = page.locator('.newsletter-form')
  await form.getByRole('textbox').fill('reader@example.org')
  await form.getByLabel('Français').uncheck()
  expect(await form.evaluate(el => el.checkValidity())).toBe(false)
  await form.getByLabel('English').check()
  expect(await form.evaluate(el => el.checkValidity())).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await form.evaluate(el => el.classList.add('loading'))
  await expect(form.locator('.sending')).toBeVisible()
  await form.evaluate(el => {
    el.classList.replace('loading', 'error')
    el.querySelector('[data-members-error]').textContent = 'Délai dépassé'
  })
  await expect(form.getByRole('alert')).toContainText('Délai dépassé')
  await expect(form.getByRole('link')).toHaveAttribute('href', '#/portal/signup/free')
  await form.evaluate(el => el.classList.replace('error', 'success'))
  await expect(form.locator('.sent')).toBeVisible()
  await expect(form.getByRole('button')).toHaveCount(0)
})

test('sign-in validates email and responds to Ghost loading, error and success states', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await open(page, 'account', { context: 'membership' })
  const form = page.locator('form[data-members-form="signin"]')
  const email = form.getByLabel('Ton adresse e-mail')
  await email.fill('invalid')
  expect(await form.evaluate(el => el.checkValidity())).toBe(false)
  await email.fill('camille@example.test')
  expect(await form.evaluate(el => el.checkValidity())).toBe(true)
  await form.evaluate(el => el.classList.add('loading'))
  await expect(form.getByRole('status')).toContainText('Envoi en cours')
  await expect(form.locator('.sending')).toBeVisible()
  await form.evaluate(el => {
    el.classList.replace('loading', 'error')
    el.querySelector('[data-members-error]').textContent = 'Réessaie plus tard'
  })
  await expect(form.getByRole('alert')).toContainText('Réessaie plus tard')
  await expect(form.getByRole('link')).toHaveAttribute('href', '#/portal/signin')
  await form.evaluate(el => el.classList.replace('error', 'success'))
  await expect(email).toBeHidden()
  await expect(form.locator('.sent')).toBeVisible()
  await expect(form.getByRole('link')).toHaveAttribute('href', '/membership/')
  await expect(page.locator('.join')).toBeHidden()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('the header always provides a path to the member space', async ({ page }) => {
  await open(page, 'home')
  for (const width of [1440, 1200, 1081, 961, 390]) {
    await page.setViewportSize({ width, height: 844 })
    if (width <= 960) await page.locator('.menu-toggle').click()
    const signIn = page.locator('.mds-head').getByRole('link', { name: 'Se connecter' })
    await expect(signIn).toBeVisible()
    await expect(signIn).toHaveAttribute('href', '/membership/')
    await expect(page.locator('.head-actions .button')).toHaveAttribute('href', '#/portal/signup/free')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
})

test('the dashboard handles long names, missing images, plan details and sign-out errors', async ({ page }) => {
  const member = { firstname: 'Alexandra-Marie', email: 'alexandra-marie-with-a-long-address@example.test', paid: true,
    subscriptions: [{ tier: { name: 'Un café' }, status: 'active', next_payment: { amount: 500, currency: 'EUR' } }] }
  const posts = [{ ...sample, feature_image: '/assets/images/desk.webp' }, { ...sample, id: 'other' }]
  await open(page, 'account', { context: 'membership', member, posts })
  await expect(page.locator('.head-actions .button')).toHaveAttribute('href', '#/portal/account')
  await expect(page.locator('.member-plan')).toContainText('Un café')
  await expect(page.locator('.member-plan a')).toHaveAttribute('href', '#/portal/account')
  for (const width of [320, 390, 801, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    const left = await page.locator('.member-reading h3').evaluateAll(titles => titles.map(title => title.getBoundingClientRect().left))
    expect(left).toHaveLength(2)
    expect(left[0]).toBeCloseTo(left[1])
  }
  await page.getByRole('button', { name: 'Se déconnecter' }).evaluate(el => el.classList.add('error'))
  await expect(page.locator('.member-signout [role="alert"]')).toBeVisible()
})

test('coffee review details, photos and recommendations fit a phone', async ({ page }) => {
  const info = ['#place: Lyon', '#wifi: Rapide', '#power: Au fond', '#noise: Calme']
    .map(name => ({ name, visibility: 'internal' }))
  const post = { ...sample, tags: [...sample.tags, ...info], feature_image: '/assets/images/desk.webp' }
  const posts = [1, 2, 3].map(id => ({ ...post, id }))
  await page.setViewportSize({ width: 320, height: 780 })
  await open(page, 'custom-coffee-review', { post, posts })
  await expect(page.locator('.coffee-details dd')).toHaveText(['Lyon', 'Rapide', 'Au fond', 'Calme'])
  await expect(page.locator('.mds-readmore .mds-card')).toHaveCount(3)
  expect(await page.locator('.mds-feature-image').evaluate(img => img.currentSrc)).toContain('format=avif')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('the bilingual footer fits phones and desktops with the full set of links', async ({ page }) => {
  const site = { recommendations_enabled: true, accounts: [
    { type: 'x', href: 'https://x.com/example', name: 'X' },
    { type: 'facebook', href: 'https://facebook.com/example', name: 'Facebook' },
  ] }
  for (const lang of ['fr', 'en']) {
    const member = lang === 'en' ? reader : null
    await open(page, 'post', { site, member, context: 'post', post: { ...sample, tags: ['#lang-' + lang] } })
    const footer = page.locator('.mds-foot')
    await expect(footer.locator('.foot-social a')).toHaveText(['GitHub', 'LinkedIn', 'X', 'Facebook'])
    await expect(footer.locator('a[href="/membership/"]')).toHaveText(member ? 'My space' : 'Se connecter')
    await expect(footer.locator('a[href="#/portal/support"]')).toBeVisible()
    await expect(footer.locator('a[data-portal="recommendations"]')).toBeVisible()
    await expect(footer.locator('a[type="application/rss+xml"]')).toHaveCount(2)
    for (const width of [320, 390, 760, 761, 1024, 1190, 1191, 1366]) {
      await page.setViewportSize({ width, height: 844 })
      expect(await footer.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      const positions = await footer.locator('h2').evaluateAll(headings => headings.map(h => h.offsetLeft))
      expect(new Set(positions).size).toBe(width <= 760 ? 2 : 4)
    }
  }
})

test('landing pages keep the brand, legal links and cookie settings without competing menus', async ({ page }) => {
  const post = { ...sample, html: '<div class="kg-card kg-width-full">Hero</div>' }
  await open(page, 'custom-landing', { post, page: { show_title_and_feature_image: false }, custom: { cookie_consent: true } })
  await page.getByText('Refuser').click()
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 820 })
    await expect(page.locator('#menu, .mds-head .head-actions, .menu-toggle').filter({ visible: true })).toHaveCount(0)
    await expect(page.locator('.mds-head .brand')).toBeVisible()
    await expect(page.locator('.foot-brand')).toBeHidden()
    await expect(page.locator('.mds-foot a[href="/fr/posts/"]')).toBeHidden()
    await expect(page.locator('.mds-foot a[href="/community-guidelines/"]')).toBeVisible()
    await expect(page.locator('.mds-landing h1')).toHaveCount(0)
    await expect(page.locator('.cookie-settings')).toBeVisible()
    await expect(page.locator('a[href="/legal-notices/"]')).toBeVisible()
    expect((await page.locator('.kg-width-full').boundingBox()).width).toBe(width)
  }
})

test('discussion and further reading sit side by side or stack, with the newsletter after both', async ({ page }) => {
  const post = { ...sample, comments: true, tags: ['#lang-en', { name: 'JavaScript', slug: 'javascript' }] }
  const posts = ['one', 'two', 'three'].map(id => ({
    ...post, id, url: '/' + id + '/', title: 'What I learned from building my first dependency injector in TypeScript',
    feature_image: id === 'two' ? null : '/assets/images/desk.webp',
  }))
  await open(page, 'post', { context: 'post', post, posts, site: { comments_enabled: true } })
  await expect(page.locator('.mds-comments a')).toHaveText('Community guidelines')
  await expect(page.locator('.mds-comments script[data-ghost-comments]')).toHaveAttribute('data-locale', 'en')
  await expect(page.locator('.archive-link')).toHaveAttribute('href', '/en/posts/')
  await expect(page.locator('.mds-foot')).toHaveAttribute('lang', 'en')
  for (const width of [1366, 1101, 961, 960, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    // The menu's media query listener changes the header height at 960px.
    await expect(page.locator('#menu')).toBeVisible({ visible: width > 960 })
    const discussion = await page.locator('.mds-comments').boundingBox()
    const related = await page.locator('.mds-readmore').boundingBox()
    if (width > 960) {
      expect(discussion.y).toBeCloseTo(related.y)
      expect(related.x).toBeGreaterThan(discussion.x + discussion.width)
    } else {
      expect(related.y).toBeGreaterThanOrEqual(discussion.y + discussion.height)
    }
    expect((await page.locator('.post-newsletter').boundingBox()).y).toBeGreaterThan(related.y + related.height)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  await page.locator('.mds-foot [href="#site-top"]').click()
  await expect(page.locator('.mds-head')).toBeInViewport()
})

test('the Ghost comments wrapper tracks the device and manual reader colors', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await open(page, 'post', { post: { ...sample, comments: true }, context: 'post' })
  const comments = page.locator('.mds-comments-container')
  await comments.evaluate(el => el.append(document.createElement('iframe')))
  await expect(comments).toHaveCSS('color-scheme', 'dark')
  await expect(comments.locator('iframe')).toHaveCSS('color-scheme', 'normal')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(comments).toHaveCSS('color-scheme', 'light')
  await page.locator('.preferences-button').click()
  await page.locator('.preferences [value=dark]').check()
  await expect(comments).toHaveCSS('color-scheme', 'dark')
  await page.locator('.preferences-reset').click()
  await expect(comments).toHaveCSS('color-scheme', 'light')
})

test('shared subjects outrank broad categories and each related card appears once', async ({ page }) => {
  const swift = { name: 'Swift', slug: 'swift', accent_color: '#bf360c' }
  const ios = { name: 'iOS', slug: 'ios' }
  const post = { ...sample, tags: [...sample.tags, swift, ios] }
  const other = (id, day, ...tags) => ({
    ...sample, id, url: '/' + id + '/', tags: ['#lang-fr', ...tags], published_at: '2026-03-0' + day,
    title: 'Une introduction à Swift et au développement sur iOS', feature_image: '/assets/images/desk.webp',
  })
  const coding = sample.tags[1]
  const posts = [post, ...[9, 8, 7].map(day => other('recent' + day, day, coding)),
    other('ios', 5, ios), other('swift', 4, swift), other('both', 1, coding, swift, ios)]
  await open(page, 'post', { post, posts })
  const cards = page.locator('.mds-readmore .mds-card-link')
  await expect(cards).toHaveCount(3)
  expect(await cards.evaluateAll(links => links.map(a => a.pathname))).toEqual(['/both/', '/ios/', '/swift/'])
  await expect(cards.first().locator('.category')).toHaveText('Swift')
  await expect(cards.first().locator('.category')).toHaveAttribute('style', /#bf360c/)
  for (const width of [320, 390, 840, 841, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await cards.evaluateAll(links => links.every(link => {
      const bounds = selector => link.querySelector(selector).getBoundingClientRect()
      return link.scrollWidth <= link.clientWidth && bounds('.card-meta').bottom <= bounds('h3').top + 1
    }))).toBe(true)
    if (width <= 840) {
      expect((await cards.first().locator('h3').boundingBox()).width).toBeGreaterThan(width / 2)
    }
  }
})

test('mixed covers keep a consistent desktop row and available thumbnails on phones', async ({ page }) => {
  const posts = ['one', 'two', 'three'].map(id => ({
    ...sample, id, url: '/' + id + '/', feature_image: id === 'two' ? null : '/assets/images/desk.webp',
  }))
  await page.setViewportSize({ width: 1280, height: 800 })
  await open(page, 'post', { posts })
  const feed = page.locator('.mds-readmore')
  await expect(feed.locator('img:visible')).toHaveCount(0)
  const tops = await feed.locator('.card-meta').evaluateAll(rows => rows.map(row => row.getBoundingClientRect().top))
  expect(new Set(tops).size).toBe(1)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(feed.locator('img:visible')).toHaveCount(2)
})

test('recommendations use the current member’s bookmarks and resume only accessible articles', async ({ page }) => {
  const posts = ['saved', 'started', 'locked'].map(id => ({
    ...sample, id, url: '/' + id + '/', access: id !== 'locked', visibility: id === 'locked' ? 'paid' : 'public',
  }))
  const items = posts.map(({ id }) => ({ id, title: 'Old title', path: '/old-url/', saved: 1, progress: id === 'saved' ? 0 : 42 }))
  await page.addInitScript(items => localStorage.setItem('mds:reading:v1:first', JSON.stringify({ items })), items)
  await open(page, 'post', { member: reader, posts })
  const links = page.locator('.mds-readmore .mds-card-link')
  await expect(links.locator('.reading-status')).toHaveText(['Enregistré', 'Enregistré', 'Enregistré'])
  await expect(links.nth(1)).toContainText('Reprendre à 42 %')
  await expect(links.nth(1)).toHaveAttribute('href', '/started/#mds-resume')
  await expect(links.last()).toContainText('Réservé aux soutiens')
  await expect(links.last()).toHaveAttribute('href', '/locked/')
  await expect(links.last()).not.toContainText('Reprendre')
  await page.evaluate(() => {
    localStorage.clear()
    window.dispatchEvent(new StorageEvent('storage'))
  })
  await expect(links.locator('.reading-status')).toHaveText(['', '', ''])
  await expect(links.nth(1)).toHaveAttribute('href', '/started/')
  await expect(links.nth(1)).toContainText('Lire l’article')
  for (const member of [null, { uuid: 'second' }]) {
    await open(page, 'post', { member, posts })
    await expect(links.nth(1)).toHaveAttribute('href', '/started/')
    await expect(links.nth(1)).not.toContainText('Enregistré')
  }
})

test('series chapters expand with the keyboard and lead to the next chapter', async ({ page }) => {
  const tag = { name: '#series-web', slug: 'hash-series-web', visibility: 'internal' }
  const post = { ...sample, tags: ['#lang-en', tag], published_at: '2025' }
  const next = { ...post, id: 'next', url: '/next/', title: 'The web', published_at: '2026' }
  await open(page, 'custom-series', { post, posts: [next, post] })
  await page.locator('.chapters summary').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.chapters [aria-current=page]')).toBeVisible()
  await expect(page.locator('.chapters summary')).toContainText('Chapter 1 of 2')
  await expect(page.locator('.next-chapter')).toHaveAttribute('href', '/next/')
  await expect(page.locator('.next-chapter')).toContainText('Next chapter 2 / 2')
  await expect(page.locator('.mds-readmore')).toBeHidden()
  await open(page, 'custom-series', { post: next, posts: [next, post] })
  await expect(page.locator('.next-chapter')).toHaveCount(0)
})

test('a series promotes the next chapter once and backfills its place in further reading', async ({ page }) => {
  const tag = { name: '#series-web', slug: 'hash-series-web', visibility: 'internal' }
  const post = { ...sample, tags: [...sample.tags, tag], published_at: '2025' }
  const next = { ...post, id: 'next', url: '/next/', title: 'Les balises <script> & <style>', published_at: '2026' }
  const posts = [next, post, ...['a', 'b', 'c'].map(id => ({ ...sample, id, url: '/' + id + '/' }))]
  await page.addInitScript(() => localStorage.setItem('mds:reading:v1:first', JSON.stringify({
    items: [{ id: 'next', title: 'Next', path: '/next/', saved: 1, progress: 55 }],
  })))
  await page.setViewportSize({ width: 320, height: 700 })
  await open(page, 'custom-series', { post, posts, member: reader })
  const chapter = page.locator('.next-chapter')
  await expect(chapter).toHaveAttribute('rel', 'next')
  await expect(chapter).toHaveAttribute('href', '/next/#mds-resume')
  await expect(chapter.locator('strong')).toHaveText(next.title)
  await expect(chapter).toContainText('Chapitre suivant 2 / 2')
  await expect(chapter).toContainText('Enregistré · Reprendre à 55 %')
  await expect(page.locator('.mds-readmore .mds-card-link')).toHaveCount(3)
  await expect(page.locator('.mds-readmore a[href^="/next/"]')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('the current plan is grouped with its title and stays clear of the price', async ({ page }) => {
  const member = { paid: true, subscriptions: [{ tier: { id: 'coffee', name: 'Un café' }, status: 'active' }] }
  await open(page, 'page-support', { member })
  const tier = page.locator('.plan-container.highlighted')
  await expect(tier.locator('a[href*="signup"]')).toHaveCount(0)
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 820 })
    // Measure both boxes in the same frame while the grid changes at the breakpoint.
    const [badge, price] = await tier.evaluate(plan => [
      plan.querySelector('.current-plan-label').getBoundingClientRect().bottom,
      plan.querySelector('.monthly-plan-data').getBoundingClientRect().top,
    ])
    expect(badge).toBeLessThan(price)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
})
