# Mindsers Blog

The Ghost 6.81+ theme for [mindsers.blog](https://mindsers.blog/). French and English
articles, coffee shop reviews and newsletter issues share a layout. Ghost handles
content access, memberships, payments, search and comments.

## Ghost Admin controls

The theme targets Ghost 6.81 or later for [native sharing](https://docs.ghost.org/themes/share),
[social accounts](https://docs.ghost.org/themes/helpers/data/social_accounts) and
[contrast text colors](https://docs.ghost.org/themes/helpers/utility/contrast_text_color).
Use Ghost’s [theme settings](https://docs.ghost.org/themes/custom-settings) to change
the design without editing templates.

| Control | Where it appears |
| --- | --- |
| [Publication accent](https://docs.ghost.org/themes/helpers/data/site) | Primary actions, newsletter, focus outlines, active links and fallback logo. Link colors adapt to light and dark backgrounds. The illustration retains its original colors. |
| Heading and body fonts | Headings use the heading font. Prose and controls use the body font. Local fonts fill in when either is unset. |
| Homepage headline and intro | A blank headline keeps the styled title. A blank intro uses the publication description. |
| Homepage picks | Enter up to three comma-separated French post slugs for **Pour commencer**. Clear the field to let the newest eligible posts fill the section. |
| Use publication cover | Replaces the desk illustration when enabled and a cover exists. |
| [Navigation](https://docs.ghost.org/themes/helpers/data/navigation) | The Articles menu includes primary links. Paid readers see secondary links when configured. The core bilingual routes and service links stay in the theme. |
| [Tags](https://docs.ghost.org/themes/contexts/tag) | Each tag can have a cover, description and accent. The first public tag supplies the article label. |
| [Page visibility](https://docs.ghost.org/themes/helpers/data/page) | The editor’s title and feature-image switch applies to pages and the support template. Page and post covers include alt text and captions. |
| Membership and recommendations | Closed signups switch the home newsletter prompt to RSS. Paid plans and one-time donations follow their separate Ghost settings. Enabled recommendations open in Portal from the footer. |
| Member space | `/membership/` shows sign-in for visitors and the reading dashboard for members. The page uses the publication language. |
| Newsletters | The homepage uses the [Ghost signup form](https://docs.ghost.org/themes/members) for visitors, with available member newsletters and their default selections. Portal handles signup whenever terms, required consent or missing newsletter data prevent inline signup. |
| Publication language | The header, cookie banner and member space use `locales/fr.json` or `locales/en.json`. Articles and archives follow their language tag or route. Pages use `#lang-fr` or `#lang-en` when present and otherwise use the publication language. |
| Footer links | Labels, books, setup and service links follow the page language. Both article archives and RSS feeds are available in either language. Set `services_url` to the base URL without a language suffix. |
| Comments | When comments are enabled, readers see nonzero discussion counts on cards they can access. |
| Social profiles | The footer shows GitHub and LinkedIn first, then other publication profiles. Ghost’s LinkedIn profile takes precedence over `linkedin_url`. Clear `github_url` or `linkedin_url` to hide the corresponding default. Author pages use individual profiles. |

## Editorial templates

Select a template in the Ghost editor. Existing posts keep their current layout
until you select a different one. No route changes are needed.

| Template | How to use it |
| --- | --- |
| Tutorial | Write section headings as H2s. The outline opens for one to six sections. Links in paragraphs, quotes and lists become a deduplicated resource list. |
| Coffee review | Use a custom excerpt for a short verdict and the feature image or Gallery card for photos. Add optional internal tags such as `#place: Lyon`, `#wifi: Rapide`, `#power: Quelques prises` and `#noise: Calme`. Use a single colon per tag. Keep the existing review and language tags for routing. |
| Essay | Larger type in one column, with fewer interruptions. The contents panel, opening thank-you and newsletter box are omitted. Ghost still controls access. |
| Series | Give each chapter the same internal tag such as `#series-typescript` with slug `hash-series-typescript`. Use one series tag per chapter. The chapter list displays up to 100 published posts in the same language, oldest first. It appears from the second published chapter onward. |
| Landing | Select on a page. Use full-width cards and turn off **Show title and feature image** for an edge-to-edge opening. The header keeps the brand and the footer keeps legal links and cookie controls. |

### Translations and related posts

Give the two editions of a story one shared internal tag, for example
`#pair-recursion` with slug `hash-pair-recursion`. Keep `#lang-fr` on the French
edition and `#lang-en` on the English edition. A unique published match in the
other language adds a link under the byline and an alternate link in the page
head. No matching edition or multiple matches in that language means no link.

The article footer suggests up to three posts in the same language. It excludes
the current post, email content, newsletter issues and partners. Ghost renders
matches for the first public tag and fills empty places with recent articles.

Put the most useful subjects among the first four public tags. For each of the
next three tags, Ghost supplies up to three more candidates. The browser ranks
unique posts by the number of specific topics in common, then by all shared
topics and publication date. The broad sections `coding`, `business`, `coffee`
and `finance` count only in the second comparison.

On the Series template, the next chapter has a separate link above the footer
and is excluded from the three suggestions. Members see their saved articles
and can resume accessible ones from the position stored in this browser.
Without JavaScript the original Ghost suggestions and chapter list still work.

## Development

Use Node.js 22.22.3 or newer in the 22.x line and the pnpm version pinned in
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
keep their original markup. Articles with at least three top-level `h2` elements
with IDs get a collapsible contents list. The links use the original Ghost IDs.
Long articles have a reading progress indicator. Each code block includes a
copy button and a manual selection fallback. Keep the article partial flush
left in the templates so Handlebars preserves whitespace in code samples.

Cards, article and page covers, tag images and optional publication covers use
[Ghost image sizes and formats](https://docs.ghost.org/themes/assets) with AVIF,
WebP and the original format as a fallback.

Archive entries use the first public tag, so language and access tags can come
first. Keep display names for special slugs in `partials/tag-name.hbs`. The
archive also works without a cover image.

### Article archives

The French and English article archives group posts by publication year.
The topic picker searches every public tag, including secondary tags. Reading
times use the same three ranges as the coffee picker, plus a longer option
when the archive has articles over 15 minutes.

Filters and the current results page are shareable, for example
`/fr/posts/?topic=coding&time=5&year=2016&p=2`. Switching languages keeps
the filters available in the destination archive. **Reset** clears the filters.
Without JavaScript, the regular Ghost page, dates and pagination still work.

`partials/article-archive.hbs` mirrors the two article collection filters in
`routes.yaml`. Keep them in sync if you change the routes. The archive index
uses [Ghost's get helper](https://docs.ghost.org/themes/helpers/functional/get)
in batches of 100. Ghost computes reading times on the server. The index sends
no post bodies to the browser. The controls only appear when the index count
matches Ghost's total for the collection.

### Homepage

**Pour commencer** shows the selected posts newest first. The first gets the
large image and a short introduction. Set its custom excerpt in Ghost to change
the introduction. If none of the slugs match, the theme uses the latest three
eligible articles. **Articles mis en avant** uses up to two posts marked
**Featured** in Ghost. **Autres parutions** lists three recent French articles
outside both groups. The homepage uses the existing routes.

The coffee cup and `/#pause` open the reading picker. It uses Ghost reading
times for the 30 latest public French articles. Espresso covers up to 5 minutes,
Allongé covers 6–10 and Café filtre covers 11–15. Empty choices are disabled.
The button stays hidden when no article fits or JavaScript is unavailable.
Only the selected suggestion loads its thumbnail.

Set both `global_cta_url` and `global_cta_text` for the secondary
homepage link. Enable `show_menu_cta` to also include it in the Articles menu.
The menu promotion defaults to off. A blank URL points the homepage action
to the author’s introduction and hides the menu action.

### Member space and Portal

The [template route](https://docs.ghost.org/themes/routing) `/membership/: account`
belongs under `routes:` in Ghost's `routes.yaml`. Upload the route file separately
when installing this theme. The old welcome URLs still work. No new page is needed
in the Ghost editor.

The [Ghost sign-in form](https://docs.ghost.org/themes/members) sends a magic
link and requests a one-time code. Portal handles code entry. Returning to the
same page after sign-in opens the dashboard. Sign-in links on locked articles
still open Portal in place so the reader can resume the article.

The dashboard lists recent articles for every member. Only members with
`@member.status` set to `paid` see the separate bonus section. Cards tagged
`#additional-content` show a lock if Ghost denies access to the article.
Accessible articles show **Bonus unlocked** for paid subscribers and **Bonus**
for everyone else. Ghost supplies subscription status and
the next payment after discounts. Portal handles profile changes, newsletter
languages, billing and cancellations. Free signup links open the free plan
directly. The plan buttons on `/support/` retain the selected billing period.

Signed-in readers can bookmark articles and resume unfinished reads from
**My reading** in the dashboard. The list uses browser local storage, scoped
to the Ghost member UUID. It stays on that browser after sign-out and is
removed when site data is cleared. It never syncs to Ghost or another device.
Only article IDs, titles, paths, dates, percentages and the local progress
preference are saved. The theme never stores article bodies or access rights.

Progress starts automatically after 5% of a long, accessible article and keeps
the furthest point reached in the 20 most recent unfinished reads. Readers can
pause recording in the dashboard and remove individual positions or bookmarks.
Finishing a read clears its position and keeps its bookmark. Opening an ordinary
link preserves the requested anchor. Only a resume link jumps to the saved
percentage, which can move slightly as the page layout changes.

Open **Aa** in an article header to adjust text size, line spacing and column
width. The color setting applies across the blog. **Auto** follows the device
appearance. Members can open the same controls from **My space**.

Display preferences use a separate browser storage key for guests and each
signed-in member. They also work for the current page if storage is blocked.
**Reset** restores the publication layout and automatic colors while keeping
bookmarks and saved reading positions.

Keep Portal enabled. To remove its floating launcher, turn off **Show Portal
button** under **Settings → Membership → Signup portal → Customize**. The
[theme links still open Portal](https://ghost.org/help/customize-portal/).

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
routing configuration. After syncing the YAML files, verify both visitor and
member views at `/membership/`, check that `/bonus/` lists bonus articles
and that `/soutenir/`, `/fr/pricing/` and `/en/pricing/` redirect to
`/support/`.

## What this theme expects from the Ghost admin

The theme reads a few things it cannot create by itself.

-   **A page with the `support` slug.** The excerpt introduces the offer. A cover
    replaces the coffee illustration. The page body follows the plans. Keep the
    supporter thanks in the first paragraph and use Ghost toggle cards for the FAQ.
    `partials/support-bonuses.hbs` links to the three featured examples while they
    remain published with both French and bonus tags.
-   **Tiers.** Ghost supplies the names, prices, benefits and checkout links.
    If the tier names change, update `supporter_tier` and `partner_tier` in
    Design to match them. These settings control the highlighted card and button
    labels. The billing selector works without JavaScript. The script calculates
    savings from each tier's prices and shows a shared discount only when all
    paid plans offer the same number of whole months.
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

Partner logos appear once in the shared footer, including on `/support/`.
The block disappears when no partner exists.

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
