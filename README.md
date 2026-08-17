![Repo header image](https://repository-images.githubusercontent.com/189204408/ea286180-8cf2-11e9-9c88-ad7a2517c8f8)

# @mindsers/blog

"Mindsers Blog" is a blog for nathanaelcherrier.dev. This part of the site is based on [Ghost][ghost-blog].

This repo host the ghost theme that powers mindsers.blog.
**Be aware that some parts of the theme are hardcoded for the needs of "Mindsers Blog". This theme is NOT production ready.**

All the repositories part of the MindsersIT project:

-   [@mindsers/website](https://github.com/mindsers/personal-website)
-   [@mindsers/blog](https://github.com/mindsers/mindsers-blog)

## Getting started

-   Download this repo into `/content/theme` on the Ghost installation.
-   In the Ghost GUI (`SETTINGS > Design`), activate the `@mindsersit/blog` theme
-   Check if the version number is the right one

## Development

```bash
pnpm install
pnpm start   # gulp watch + livereload on styles/, scripts/ and *.hbs
pnpm test    # gscan, then the member blocks test
pnpm build   # production build + dist/mindsers-blog.zip
```

`pnpm test` runs two things. `gscan` checks Ghost compatibility, and
`test/content-cta.test.js` compiles the member partials with simulated Ghost
helpers and walks every combination of content state and reader state. That
second test exists because the end of post conversion block crosses four
locked content shapes with three reader states in two languages: a mistake in
the nested `{{#unless}}` blocks produces a block that still renders, with the
wrong message, and only shows up if you sign in with three different accounts.

## What this theme expects from the Ghost admin

The theme reads a few things it cannot create by itself.

-   **A page with the `soutenir` slug.** It activates `page-soutenir.hbs`. Every
    member block links to `/soutenir/`, so without that page they all 404.
-   **Tiers.** The pricing grid on `/soutenir/` is built entirely from
    `SETTINGS > Tiers`. No name, price or benefit is hardcoded in the theme, so
    the grid is empty until the tiers exist.
-   **`routes.yaml` and `redirects.yaml`.** They are versioned here but Ghost
    does not read them from the theme: upload them in `SETTINGS > Labs`.
    `routes.yaml` defines the `/bonus/` channel, `redirects.yaml` points the old
    pricing and membership URLs to `/soutenir/`.
-   **Theme settings.** `courses_url`, `services_url` and `booking_url` ship with
    the current URLs as defaults and can be changed in `SETTINGS > Design`
    without redeploying the theme. `services_url` must keep its trailing slash:
    sub paths are built from it with the `concat` helper.

## Partner entries

Partner logos appear in the footer and on `/soutenir/`. Both blocks disappear
entirely when no partner exists, so nothing needs to be toggled.

A partner entry is a **post** tagged with the internal tag `#partner`. It is a
post and not a page because Ghost's `{{#get}}` helper can only query `posts`,
`tags`, `authors`, `tiers` and `newsletters` — never pages.

-   **Title** — the partner name, used as the image alt text and as a fallback
    when there is no logo
-   **Feature image** — the logo
-   **Canonical URL** — the partner link, opened in a new tab

Being a post rather than a page has consequences. Three safeguards are
mandatory when publishing a partner entry.

1.  **Publish without sending an email.** Use `Publish` and never
    `Publish & email`, and check that the post's newsletter is set to none. A
    partner entry landing in members' inboxes would break the promise that the
    emails carry no advertising.
2.  **Do not add a language tag.** A partner entry must carry neither `#lang-fr`
    nor `#lang-en`. The language collections filter on those tags and the home
    channel filter in `routes.yaml` already excludes `hash-partner`, so with no
    language tag the entry stays out of every list and every RSS feed.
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

[ghost-blog]: https://ghost.org?lmref=739
