const assert = require('node:assert/strict')
const fs = require('node:fs')
const test = require('node:test')
const yaml = require('yaml')
const { render, sample } = require('./render')

test('a missing custom URL never renders an empty homepage link', () => {
  for (const member of [null, { paid: false }, { paid: true }]) {
    const html = render('home', { member })
    assert.doesNotMatch(html, /href=["']["']/)
    assert.match(html, /href="\/about\/"/)
    assert.match(html, member ? /portal\/account/ : /portal\/signup/)
  }
  const html = render('home', { custom: { global_cta_url: '/cours/', global_cta_text: 'Les cours' } })
  assert.match(html, /href="\/cours\/">Les cours/)
  const blank = render('home', { custom: { global_cta_url: '/cours/', global_cta_text: '' } })
  assert.match(blank, /href="\/cours\/">En savoir plus/)
})

test('only paid accounts see the premium welcome message', () => {
  for (const name of ['welcome', 'welcome-premium']) {
    assert.match(render(name), /#\/portal\/signin/)
  }
  const free = render('welcome-premium', { member: { paid: false } })
  assert.doesNotMatch(free, /Ton accès est actif/)
  assert.match(free, /soutenir\/#formules/)
  assert.match(render('welcome-premium', { member: { paid: true } }), /Ton accès est actif/)
})

test('existing members see the right subscription options', () => {
  const free = render('page-soutenir', { member: { paid: false } })
  assert.match(free, /portal\/signup\/coffee\/monthly/)
  assert.doesNotMatch(free, /portal\/signup\/free/)
  const paid = render('page-soutenir', { member: { paid: true } })
  assert.match(paid, /portal\/account/)
  assert.doesNotMatch(paid, /portal\/signup/)
})

test('specific redirects win over migration patterns', () => {
  const config = yaml.parse(fs.readFileSync('redirects.yaml', 'utf8'))
  // Ghost loads temporary redirects first, then permanent ones in declaration order.
  const rules = [302, 301].flatMap(status => Object.entries(config[status]))
  function destination(url) {
    for (const [pattern, target] of rules) {
      const regex = new RegExp(pattern.endsWith('$') ? pattern : pattern.replace(/\/$/, '') + '/?$')
      if (regex.test(url)) return url.replace(regex, target)
    }
  }
  for (const [source, target] of rules) {
    if (source.startsWith('/')) assert.equal(destination(source), target, source)
  }
  for (const lang of ['en', 'fr']) {
    for (const old of ['membership', 'pricing']) {
      assert.equal(destination('/' + lang + '/' + old + '/'), '/soutenir/')
    }
    assert.equal(destination('/' + lang + '/old-post/'), '/' + lang + '/post/old-post/')
    assert.equal(destination('/' + lang + '/posts/rss/'), undefined)
    assert.equal(destination('/' + lang + '/posts/page/2/'), undefined)
  }
})

test('archive labels use the first public tag and keep mixed languages identifiable', () => {
  const posts = [
    { ...sample, primary_tag: null, tags: ['#lang-fr', { slug: 'business', name: 'business' }] },
    { ...sample, tags: ['#lang-en', { slug: 'coding', name: 'coding-tech' }, { slug: 'javascript', name: 'javascript' }] },
    { ...sample, primary_tag: null, tags: ['#lang-fr'] },
  ]
  const html = render('index', { context: 'bonus', posts })
  assert.deepEqual([...html.matchAll(/class="category">([^<]+)/g)].map(m => m[1]), ['business', 'Code &amp; tech'])
  assert.deepEqual([...html.matchAll(/class="language">([^<]+)/g)].map(m => m[1]), ['FR', 'EN', 'FR'])
  assert.doesNotMatch(html, /#lang-|coding-tech|class="card-image"/)
})

test('article and coffee archives keep the matching translation and feed links', () => {
  for (const language of ['fr', 'en']) {
    for (const type of ['posts', 'reviews', 'issues']) {
      const html = render('index', { context: language + type })
      const links = html.match(/<div class="archive-links">([\s\S]*?)<\/div>/)[1]
      assert.ok(links.includes('href="/' + language + '/' + type + '/rss/"'))
      assert.ok(links.includes('href="/' + (language === 'fr' ? 'en' : 'fr') + '/' + type + '/"'))
    }
  }
})

test('the homepage uses the selected cover, introduction and safely escaped headline', () => {
  const site = { description: 'Site description', cover_image: '/images/cover.png' }
  const custom = { homepage_headline: 'Code & <coffee>', homepage_intro: '', use_publication_cover: true }
  const home = render('home', { site, custom })
  assert.match(home, /<h1>Code &amp; &lt;coffee&gt;<\/h1>/)
  assert.match(home, /<p>Site description<\/p>/)
  assert.match(home, /class="illustration publication-cover" src="\/images\/cover.png"/)
  assert.doesNotMatch(home, /desk\.webp/)
  assert.match(render('home', { site }), /desk\.webp/)
  assert.match(render('home', { custom }), /desk\.webp/)
})

test('post and page covers preserve editorial captions, alt text and page visibility', () => {
  const post = { ...sample, feature_image: '/photo.png', feature_image_alt: 'An example',
    feature_image_caption: 'Photo by <a href="/credit/">Author</a>', html: '<p>Page text</p>' }
  for (const name of ['page', 'page-soutenir', 'post']) {
    const html = render(name, { post })
    assert.match(html, /alt="An example"/)
    assert.match(html, /<figcaption>Photo by <a href="\/credit\/">Author<\/a><\/figcaption>/)
    if (name === 'post') continue
    const hidden = render(name, { post, page: { show_title_and_feature_image: false } })
    assert.doesNotMatch(hidden, /<h1|mds-cover|photo.png/)
    assert.match(hidden, /<p>Page text<\/p>/)
  }
})

test('configured navigation uses the supporter menu for paid readers with a primary fallback', () => {
  const site = { navigation: [{ url: '/primary/', label: 'Primary' }],
    secondary_navigation: [{ url: '/paid/', label: 'Supporter' }] }
  for (const member of [null, { paid: false }, { paid: true }]) {
    const html = render('home', { site, member })
    assert.match(html, member?.paid ? /href="\/paid\/"/ : /href="\/primary\/"/)
    assert.doesNotMatch(html, member?.paid ? /href="\/primary\/"/ : /href="\/paid\/"/)
  }
  assert.match(render('home', { site: { ...site, secondary_navigation: [] }, member: { paid: true } }), /href="\/primary\/"/)
})

test('author profiles, publication profiles, recommendations and sharing use Ghost settings', () => {
  const site = { accounts: [{ name: 'Bluesky', href: 'https://example.org/publication' }], recommendations_enabled: true }
  const author = { name: 'Author', accounts: [{ name: 'LinkedIn', href: 'https://example.org/author' }] }
  const html = render('author', { site, author })
  assert.match(html, /href="https:\/\/example.org\/publication"/)
  assert.match(html, /href="https:\/\/example.org\/author"/)
  assert.match(html, /data-portal="recommendations"/)
  assert.doesNotMatch(render('home'), /portal\/recommendations|class="social-links"/)
  assert.match(render('post'), /href="#\/share"/)
})

test('membership controls reflect disabled, invitation-only and free-only settings', () => {
  for (const members_enabled of [false, true]) {
    const site = { allow_self_signup: false, paid_members_enabled: false, donations_enabled: false, members_enabled }
    for (const name of ['home', 'post', 'page-soutenir', 'welcome', 'welcome-premium']) {
      const html = render(name, { site })
      assert.doesNotMatch(html, /portal\/(signup|support)|href="#formules"|plan-period/)
      assert.equal(html.includes('#/portal/signin'), members_enabled)
    }
  }
  const free = render('page-soutenir', { site: { paid_members_enabled: false } })
  assert.match(free, /portal\/signup\/free/)
  assert.doesNotMatch(free, /portal\/signup\/coffee|plan-period/)
})

test('all topic templates honor the tag image, accent and description', () => {
  const tag = { slug: 'coding', name: 'coding-tech', description: 'Topic intro',
    feature_image: '/cover.jpg', accent_color: '#cc3344' }
  const posts = [{ ...sample, tags: ['#lang-fr', tag] }]
  for (const name of ['tag', 'tag-coding', 'tag-business', 'tag-coffee', 'tag-finance']) {
    const html = render(name, { tag, posts, context: 'tag' })
    assert.match(html, /--tag-accent: #cc3344/)
    assert.match(html, /--accent: #cc3344/)
    assert.match(html, /class="tag-cover" src="\/cover.jpg"/)
    assert.match(html, /Topic intro/)
    if (name === 'tag-coding') assert.match(html, /<h1 class="mds-title">Coding &amp; Tech<\/h1>/)
  }
})

test('the access gate respects closed enrolment without exposing an unavailable signup', () => {
  const post = { ...sample, access: false, visibility: 'members' }
  const site = { allow_self_signup: false, paid_members_enabled: false }
  assert.match(render('post', { post }), /Créer un compte gratuit/)
  const invite = render('post', { post, site })
  assert.doesNotMatch(invite, /portal\/signup/)
  assert.match(invite, /portal\/signin/)
  assert.doesNotMatch(render('post', { post, site: { ...site, members_enabled: false } }), /#\/portal\//)
})

const internalTag = slug => ({ slug: 'hash-' + slug, visibility: 'internal', name: '#' + slug })
const coding = { slug: 'coding', name: 'Code' }
function story(id, ...tags) {
  return { ...sample, id, url: '/story/' + id + '/', tags }
}

test('related reading fills three slots by topic then language, excluding special collections', () => {
  const post = story('current', '#lang-fr', coding)
  const posts = [
    post, story('wrong', '#lang-en', coding), story('both', '#lang-en', '#lang-fr', coding),
    ...['email', 'newsletter-issue', 'partner'].map(tag => story(tag, '#lang-fr', coding, internalTag(tag))),
    story('recent', '#lang-fr'), story('match', '#lang-fr', coding),
    story('older', '#lang-fr'), story('last', '#lang-fr'),
  ]
  const results = items => [...render('post', { post, posts: items })
    .matchAll(/class="mds-card-link" href="\/story\/([^/]+)/g)].map(m => m[1])
  assert.deepEqual(results(posts), ['match', 'recent', 'older'])
  assert.deepEqual(results([...posts, story('second', '#lang-fr', coding)]), ['match', 'second', 'recent'])
  assert.deepEqual(results([1, 2, 3, 4].map(id => story(id, '#lang-fr', coding))), ['1', '2', '3'])
  assert.deepEqual(results(posts.slice(-2)), ['older', 'last'])
  const english = render('post', { post: story('en', '#lang-en'), posts })
  assert.match(english, /Further reading/)
  assert.match(english, /href="\/story\/wrong\//)
  assert.doesNotMatch(english, /href="\/story\/(both|match|current)\//)
})

test('an explicit translation has matching head and reader links, ambiguity suppresses both', () => {
  const pair = internalTag('pair-recursion')
  const fr = story('fr', '#lang-fr', pair)
  const en = story('en', '#lang-en', pair)
  const posts = [fr, en, story('other', '#lang-en', internalTag('pair-other'))]
  for (const [post, other, label] of [[fr, 'en', 'Read in English'], [en, 'fr', 'Lire en français']]) {
    const html = render('post', { post, posts })
    assert.ok(html.includes('hreflang="' + other + '" href="/story/' + other + '/"'))
    assert.ok(html.includes('hreflang="' + other + '" lang="' + other + '">' + label))
    assert.doesNotMatch(html, /hash-pair|#pair-/)
  }
  for (const options of [[fr], [...posts, story('dup', '#lang-en', pair)], [fr, story('both', '#lang-fr', '#lang-en', pair)]]) {
    assert.doesNotMatch(render('post', { post: fr, posts: options }), /class="translation"|hreflang="en"/)
  }
})

test('responsive formats retain an original fallback and avoid transcoding GIF and SVG', () => {
  const post = { ...sample, feature_image: '/cover.png', feature_image_alt: 'Cover' }
  for (const html of [render('post', { post }), render('home', { posts: [post] }), render('page', { post })]) {
    assert.match(html, /<picture[\s\S]+image\/avif[\s\S]+avif 300w[\s\S]+image\/webp[\s\S]+webp 600w[\s\S]+<img [^>]+src="\/cover.png"/)
  }
  for (const ext of ['gif', 'svg']) {
    assert.doesNotMatch(render('post', { post: { ...post, feature_image: '/image.' + ext } }), /<source /)
  }
})

test('newsletter choices follow Ghost defaults and signup requirements stay with Portal', () => {
  const newsletters = [
    { name: 'Français', visibility: 'members', subscribe_on_signup: true },
    { name: 'News & code', visibility: 'members', subscribe_on_signup: false },
    { name: 'VIP', visibility: 'paid' },
  ]
  const html = render('home', { newsletters })
  assert.match(html, /data-members-form="subscribe"/)
  assert.match(html, /value="Français" data-members-newsletter checked/)
  assert.match(html, /value="News &amp; code" data-members-newsletter *>/)
  assert.doesNotMatch(html, /VIP/)
  assert.match(render('home'), /type="hidden" value="Le blog" data-members-newsletter/)
  for (const params of [{ newsletters: [] }, { site: { portal_signup_terms_html: 'Terms' } },
    { site: { portal_signup_checkbox_required: true } }]) {
    const band = render('home', params).split('<section class="newsletter">')[1].split('</section>')[0]
    assert.match(band, /portal\/signup/)
    assert.doesNotMatch(band, /data-members-form/)
  }
  for (const params of [{ member: { paid: true } }, { site: { allow_self_signup: false } }]) {
    assert.doesNotMatch(render('home', params), /data-members-form/)
  }
})

test('tier gates give the required plans, including bonuses for a reader on a different plan', () => {
  for (const language of ['fr', 'en']) {
    for (const bonus of [false, true]) {
      const post = { ...sample, tags: ['#lang-' + language, ...(bonus ? ['#additional-content'] : [])],
        access: false, visibility: 'tiers', tiers: [{ name: 'Un <café>' }, { name: 'Double' }] }
      const html = render('post', { post, member: { paid: true } })
      assert.match(html, language === 'fr' ? /Un &lt;café&gt; ou Double/ : /Un &lt;café&gt; or Double/)
      assert.doesNotMatch(html, /portal\/signup/)
    }
  }
})

test('card badges and discussion counts reflect individual access and comments settings', () => {
  const posts = [{ ...sample, visibility: 'paid', tags: ['#lang-fr', '#additional-content'] },
    { ...sample, visibility: 'members', tags: ['#lang-en'] },
    { ...sample, id: 'secret', access: false, visibility: 'tiers' }]
  const html = render('index', { posts, context: 'bonus', site: { comments_enabled: true } })
  assert.match(html, /Bonus débloqué/)
  assert.match(html, /Included in your plan/)
  assert.match(html, /Réservé aux soutiens/)
  assert.match(html, /data-ghost-comment-count-plural="commentaires"/)
  assert.match(html, /data-ghost-comment-count-plural="comments"/)
  assert.doesNotMatch(html, /data-ghost-comment-count="secret"/)
  assert.doesNotMatch(render('index', { posts, context: 'bonus' }), /data-ghost-comment-count/)
})

test('the support page marks the active plan and ignores cancelled subscriptions', () => {
  const member = { paid: true, subscriptions: [
    { status: 'active', tier: { id: 'coffee', name: 'Un café' } },
    { status: 'canceled', tier: { id: 'old', name: 'Previous plan' } },
  ] }
  const html = render('page-soutenir', { member })
  assert.match(html, /Formule actuelle · Un café/)
  assert.match(html, /<h3>Un café<\/h3>\s*<strong class="current-plan-label">Formule actuelle<\/strong>/)
  assert.doesNotMatch(html, /Previous plan|portal\/signup/)
  assert.match(render('page-soutenir', { member: { paid: false } }), /Formule actuelle/)
})

test('shared labels follow the publication locale and the menu promotion is opt-in', () => {
  const custom = { global_cta_url: '/promo/' }
  const en = render('post', { site: { locale: 'en' }, custom })
  assert.match(en, /aria-label="Main navigation"/)
  assert.match(en, /aria-label="Search"/)
  assert.match(en, /Sommaire/)
  assert.doesNotMatch(en, /menu-cta/)
  assert.match(render('home', { custom: { ...custom, show_menu_cta: true } }), /class="menu-cta" href="\/promo\/"/)
  assert.deepEqual(Object.keys(require('../locales/en.json')), Object.keys(require('../locales/fr.json')))
})

test('series navigation orders the same-language chapters and marks the current one', () => {
  const tag = internalTag('series-start')
  const post = { ...story('now', '#lang-fr', tag), published_at: '2025' }
  const posts = [post, { ...story('first', '#lang-fr', tag), published_at: '2024' },
    story('other', '#lang-en', tag), story('other-series', '#lang-fr', internalTag('series-end'))]
  const html = render('custom-series', { post, posts })
  const chapters = html.match(/<nav class="chapters[\s\S]*?<\/nav>/)[0]
  assert.match(chapters, /Chapitre 2 sur 2/)
  assert.match(chapters, /href="\/story\/first\/"[\s\S]+aria-current="page"/)
  assert.doesNotMatch(chapters, /\/story\/other/)
  assert.doesNotMatch(render('custom-series', { post, posts: [post] }), /class="chapters/)
})

test('donation links are independent of recurring paid subscriptions', () => {
  const hidden = render('page-soutenir', { site: { donations_enabled: false } })
  assert.doesNotMatch(hidden, /portal\/support/)
  assert.match(hidden, /portal\/signup\/coffee/)
  const donations = render('page-soutenir', { site: { paid_members_enabled: false, donations_enabled: true } })
  assert.match(donations, /portal\/support/)
  assert.doesNotMatch(donations, /portal\/signup\/coffee/)
})
