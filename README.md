# Mindsers Blog

The Ghost 6 theme for [mindsers.blog](https://mindsers.blog/). French and English
articles, coffee shop reviews and newsletter issues share a layout. Ghost handles
content access, memberships, payments, search and comments.

## Development

Use Node.js 22.17 or newer in the 22.x line and the pnpm version pinned in
`package.json`. The built assets live under `assets/`. Edit the sources under
`styles/` and `scripts/` and commit the regenerated assets with your changes.

```sh
pnpm install --frozen-lockfile
pnpm start      # Gulp watch and LiveReload, with Ghost running separately
pnpm build      # Compile assets once and write dist/mindsers-blog.zip
pnpm test       # Ghost 6 compatibility, Handlebars and redirect tests
pnpm test:ci    # Also validate the built ZIP
pnpm exec playwright install --only-shell chromium
pnpm test:browser
```

For local development, link the repository into a Ghost installation under
`content/themes/mindsers-blog`, restart Ghost and activate the theme in Admin.
For an existing installation, upload the built ZIP under **Design & branding**.
Upload `redirects.yaml` and `routes.yaml` separately in **Settings → Labs**.
Keep specific redirect paths before pattern rules, which can match the same URL.

`test/content-cta.test.js` covers seven restricted content types across three
reader states and two languages. The other tests use simulated Ghost helpers
and local content to exercise the full templates, navigation, consent, pricing
and code blocks. Check actual Portal and checkout flows on a staging Ghost site
before deploying changes to paid memberships.

## Design and assets

The shared layout loads `styles/global.scss` and one stylesheet per template.
Ghost’s heading and body font settings take precedence over self-hosted Newsreader
and DM Sans. Font licenses ship in `assets/fonts/`. The article script loads
Highlight.js locally only for code blocks with a language. Unsupported languages
keep their original markup.

The homepage features the three most recent French posts followed by up to two
featured posts. Set both `global_cta_url` and `global_cta_text` for the secondary
homepage link. Leaving the URL blank links to the author’s introduction.

When `cookie_consent` is enabled, mark optional scripts in Ghost code injection
with `<script type="text/plain" cookie-consent>`. The theme activates these only
after acceptance. The choice lasts for the browser session and can be changed
from the footer. This setting only manages scripts with that markup.

## Publishing

Pull requests and pushes to `develop` run CI. A `v*` tag runs the same checks,
creates a GitHub release using the matching version in `CHANGELOG.md` and
uploads the tested ZIP to Ghost. A manually published release or manual run of
**CD Theme** also builds, tests and uploads the theme. The deployment job needs
`GHOST_ADMIN_API_URL` and `GHOST_ADMIN_API_KEY`. It does not update the site's
routing configuration.

## What this theme expects from the Ghost admin

The theme reads a few things it cannot create by itself.

-   **A page with the `soutenir` slug.** It activates `page-soutenir.hbs`. Every
    member block links to `/soutenir/`, so without that page they all 404.
-   **Tiers.** The pricing grid on `/soutenir/` is built entirely from
    `SETTINGS > Tiers`. No name, price or benefit is hardcoded in the theme, so
    the grid is empty until the tiers exist.
-   **Tag names and slugs.** Handlebars checks names while the routes filter
    on slugs. The French tag is `#lang-fr` with slug `hash-fr` and the English
    tag is `#lang-en` with slug `hash-en`. Use one language per article. The
    newsletter issue tag is `#issue` with slug `hash-newsletter-issue`.
    The bonus tag is `#additional-content` with slug `hash-additional-content`.
-   **Theme settings.** `courses_url`, `services_url` and `booking_url` ship with
    the current URLs as defaults and can be changed in `SETTINGS > Design`
    without redeploying the theme. Keep the trailing slash on `services_url` so the `concat`
    helper can build the service links.

## Partner entries

Partner logos appear in the footer and on `/soutenir/`. Both blocks disappear
entirely when no partner exists, so nothing needs to be toggled.

Publish a **post** with the internal tag `#partner`. Leave it unfeatured.

-   **Title** — the partner name, used as the image alt text and as a fallback
    when there is no logo
-   **Feature image** — the logo
-   **Canonical URL** — the partner link, opened in a new tab

Use these three publishing safeguards to keep partner entries out of newsletters and content feeds.

1.  **Publish without sending an email.** Use `Publish` and never
    `Publish & email`, and check that the post's newsletter is set to none. A
    partner entry landing in members' inboxes would break the promise that the
    emails carry no advertising.
2.  **Do not add a language tag.** A partner entry must carry neither `#lang-fr`
    nor `#lang-en`. The language collections filter on those tags and the home
    channel filter in `routes.yaml` already excludes `hash-partner`, so with no
    language tag the entry stays out of the language collections.
3.  **Add `<meta name="robots" content="noindex">`** in the post's
    `Code injection > Post header`. Ghost's sitemap lists every published post
    regardless of routing, and a partner entry has no real content: without
    this, it gets indexed as a thin page.

## License

MIT License

**Copyright (c) 2019 Nathanaël CHERRIER**

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
