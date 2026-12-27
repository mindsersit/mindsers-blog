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
  await page.goto('https://theme.test/')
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

test('the pricing switch updates the visible price and Portal link together', async ({ page }) => {
  await open(page, 'page-soutenir')
  const tier = page.locator('.plan-container.highlighted')
  await expect(tier.locator('header')).toContainText('5 €')
  await expect(tier.getByRole('link')).toHaveAttribute('href', '#/portal/signup/coffee/monthly')
  await page.locator('#plan-period').focus()
  await page.keyboard.press('Space')
  await expect(tier.locator('header .monthly-plan-data')).toBeHidden()
  await expect(tier.locator('header .yearly-plan-data')).toBeVisible()
  await expect(tier.getByRole('link')).toHaveAttribute('href', '#/portal/signup/coffee/yearly')
})

test('a language without a grammar does not interrupt later code blocks', async ({ page }) => {
  const html = '<pre><code class="language-not-supported">raw</code></pre>' +
    '<pre><code class="example language-ts">const foo: boolean = true</code></pre>'
  await open(page, 'post', { post: { ...sample, html } })
  await expect(page.locator('.language-not-supported')).toHaveText('raw')
  await expect(page.locator('.language-ts .hljs-keyword')).toHaveText('const')
})

for (const name of ['home', 'index', 'post', 'page-soutenir']) {
  test(name + ' fits narrow and wide screens', async ({ page }) => {
    const post = { ...sample, title: 'Écrire son propre injecteur de dépendances en TypeScript' }
    await open(page, name, { post, posts: [post, post, post], context: 'frposts' })
    for (const width of [320, 390, 768, 961, 1440]) {
      await page.setViewportSize({ width, height: 840 })
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    }
  })
}
