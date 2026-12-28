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
    assert.match(html, member ? /href="\/membership\/">Mon espace/ : /portal\/signup\/free/)
  }
  const html = render('home', { custom: { global_cta_url: '/cours/', global_cta_text: 'Les cours' } })
  assert.match(html, /href="\/cours\/">Les cours/)
  const blank = render('home', { custom: { global_cta_url: '/cours/', global_cta_text: '' } })
  assert.match(blank, /href="\/cours\/">En savoir plus/)
})

test('only paid accounts see the premium welcome message', () => {
  for (const name of ['welcome', 'welcome-premium']) {
    assert.match(render(name), /href="\/membership\/">Se connecter/)
  }
  const free = render('welcome-premium', { member: { paid: false } })
  assert.doesNotMatch(free, /Ton accès est actif/)
  assert.match(free, /support\/#plans/)
  assert.match(render('welcome-premium', { member: { paid: true } }), /Ton accès est actif/)
})

test('existing members see the right subscription options', () => {
  const free = render('page-support', { member: { paid: false } })
  assert.match(free, /portal\/signup\/coffee\/monthly/)
  assert.doesNotMatch(free, /portal\/signup\/free/)
  const paid = render('page-support', { member: { paid: true } })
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
      assert.equal(destination('/' + lang + '/' + old + '/'), '/support/')
    }
    assert.equal(destination('/' + lang + '/old-post/'), '/' + lang + '/post/old-post/')
    assert.equal(destination('/' + lang + '/posts/rss/'), undefined)
    assert.equal(destination('/' + lang + '/posts/page/2/'), undefined)
  }
})

test('retired hubs redirect to pages that still exist', () => {
  const { 301: rules } = yaml.parse(fs.readFileSync('redirects.yaml', 'utf8'))
  const routes = yaml.parse(fs.readFileSync('routes.yaml', 'utf8'))
  const emails = Object.entries(rules).find(([pattern]) => new RegExp(pattern).test('/emails/'))
  assert.ok(emails && routes.collections[emails[1]])
  assert.equal(rules['/topic/tech/'], '/topic/coding/')
  assert.equal(rules['/fr/readings/'], '/readings/')
  assert.equal(rules['/soutenir/'], '/support/')
})

test('author pages list restricted posts with their access label', () => {
  const posts = ['public', 'members', 'paid', 'tiers'].map(visibility => ({
    ...sample, title: 'Post ' + visibility, visibility, access: visibility === 'public',
  }))
  const html = render('author', { posts, context: 'author' })
  for (const { title } of posts) assert.ok(html.includes(title), title)
  assert.match(html, /Réservé aux membres/)
})

test('error pages and empty topics follow the publication language', () => {
  for (const [locale, back, missing, failed, empty] of [
    ['fr', 'Retour au blog', 'Page introuvable', 'Une erreur est survenue', 'Aucun article'],
    ['en', 'Back to the blog', 'Page not found', 'Something went wrong', 'No articles yet'],
  ]) {
    const site = { locale }
    for (const [name, message] of [['error-404', missing], ['error', failed]]) {
      const html = render(name, { site })
      assert.ok(html.includes(back) && html.includes(message), name + ' ' + locale)
    }
    assert.ok(render('tag', { site, posts: [], context: 'tag' }).includes(empty))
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
  for (const name of ['page', 'page-support', 'post']) {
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

test('the footer follows the page language across articles, tagged pages and archives', () => {
  for (const language of ['fr', 'en']) {
    const english = language === 'en'
    const post = { ...sample, tags: ['#lang-' + language] }
    const site = { locale: english ? 'fr' : 'en', recommendations_enabled: true }
    for (const [name, context] of [['post', 'post'], ['custom-essay', 'post'], ['page', 'page'],
      ['index', language + 'posts'], ['index', language + 'issues'], ['index', language + 'reviews']]) {
      const html = render(name, { post, site, context })
      const footer = html.split('</main>')[1].split('</footer>')[0]
      assert.match(footer, new RegExp('class="mds-foot" lang="' + language + '"'))
      assert.deepEqual([...footer.matchAll(/<h2>(.*?)<\/h2>/g)].map(m => m[1]), english
        ? ['Explore', 'Work with me', 'Community', 'About']
        : ['Explorer', 'Travailler avec moi', 'Communauté', 'À propos'])
      for (const resource of ['readings/', 'uses/']) {
        assert.ok(footer.includes('href="' + (english ? '/en/' : '/') + resource + '"'))
      }
      for (const path of ['', 'mentor/', 'developer/', 'influencer/']) {
        assert.ok(footer.includes('href="https://nathanaelcherrier.dev/' + language + '/' + path + '"'))
      }
      for (const lang of ['fr', 'en']) {
        assert.ok(footer.includes('href="/' + lang + '/posts/"'))
        assert.ok(footer.includes('href="/' + lang + '/posts/rss/"'))
      }
      assert.match(footer, english ? /Recommended blogs/ : /Blogs recommandés/)
      assert.match(footer, english ? /Community guidelines/ : /Charte de la communauté \(EN\)/)
    }
  }
})

test('the footer uses the regional locale for untagged pages and accepts either service URL format', () => {
  const collection = [{ ...sample, tags: ['#partner'] }]
  for (const locale of ['en-GB', 'fr-CA']) {
    const language = locale.slice(0, 2)
    for (const services_url of ['https://example.org', 'https://example.org/']) {
      const html = render('page', {
        post: { ...sample, tags: [] }, collection, site: { locale }, custom: { services_url },
      })
      const footer = html.split('</main>')[1].split('</footer>')[0]
      assert.ok(footer.includes('href="https://example.org/' + language + '/mentor/"'))
      assert.match(footer, language === 'en' ? /<h2>Partners<\/h2>/ : /<h2>Partenaires<\/h2>/)
    }
  }
})

test('Ghost social profiles override footer defaults, which can also be disabled', () => {
  const accounts = [{ type: 'x', name: 'X', href: 'https://x.com/example' },
    { type: 'linkedin', name: 'LinkedIn', href: 'https://linkedin.com/in/publication/' }]
  const html = render('home', { site: { accounts, linkedin: 'publication' } })
  const social = html.split('<div class="foot-social">')[1].split('</div>')[0]
  assert.deepEqual([...social.matchAll(/href="([^"]+)"/g)].map(m => m[1]),
    ['https://github.com/mindsers/', accounts[1].href, accounts[0].href])
  const blank = render('home', { custom: { github_url: '', linkedin_url: '' } })
  assert.doesNotMatch(blank, /github\.com|linkedin\.com|href=""/)
  assert.match(render('home'), /href="https:\/\/linkedin.com\/in\/mindsers\/"/)
})

test('membership controls reflect disabled, invitation-only and free-only settings', () => {
  for (const members_enabled of [false, true]) {
    const site = { allow_self_signup: false, paid_members_enabled: false, donations_enabled: false, members_enabled }
    for (const name of ['home', 'post', 'page-support', 'welcome', 'welcome-premium']) {
      const html = render(name, { site })
      assert.doesNotMatch(html, /portal\/(signup|support)|href="#plans"|plan-period/)
      assert.equal(html.includes('href="/membership/"'), members_enabled)
    }
  }
  const free = render('page-support', { site: { paid_members_enabled: false } })
  assert.match(free, /portal\/signup\/free/)
  assert.doesNotMatch(free, /portal\/signup\/coffee|plan-period/)
})

test('reading controls require a Ghost member and respect access across post templates', () => {
  const member = { uuid: 'local-reader', paid: false }
  for (const name of ['account', 'post', 'custom-essay', 'custom-tutorial', 'custom-series', 'custom-coffee-review']) {
    for (const options of [{}, { member: {} }, { member, site: { members_enabled: false } }]) {
      assert.doesNotMatch(render(name, options), /data-reader|js\/library\.js/)
    }
    const html = render(name, { member })
    assert.match(html, /data-reader="local-reader"/)
    assert.match(html, /js\/library\.js/)
    if (name !== 'account') {
      assert.match(html, /class="resume"/)
      const locked = render(name, { member, post: { ...sample, access: false, visibility: 'paid' } })
      assert.match(locked, /class="bookmark"/)
      assert.doesNotMatch(locked, /class="resume"/)
    }
  }
})

test('one member route serves sign-in, invitation-only access and disabled memberships', () => {
  const { routes } = yaml.parse(fs.readFileSync('routes.yaml', 'utf8'))
  assert.equal(routes['/membership/'], 'account')
  assert.equal(routes['/membership/welcome/'], 'welcome')
  assert.equal(routes['/membership/welcome-premium/'], 'welcome-premium')
  const visit = site => render('account', { site, context: 'membership' })
  const guest = visit({})
  assert.match(guest, /name="robots" content="noindex, nofollow"/)
  assert.match(guest, /data-members-form="signin" data-members-otc="true"/)
  assert.match(guest, /type="email" data-members-email autocomplete="email"/)
  assert.match(guest, /href="#\/portal\/signup\/free">Créer un compte gratuit/)
  assert.doesNotMatch(guest, /data-members-signout|member-greeting|portal\/account/)
  const invite = visit({ allow_self_signup: false, locale: 'en' })
  assert.match(invite, /data-members-form="signin"/)
  assert.match(invite, /Send me a sign-in link/)
  assert.doesNotMatch(invite, /portal\/signup/)
  const closed = visit({ allow_self_signup: false, members_enabled: false })
  assert.match(closed, /indisponible/)
  assert.doesNotMatch(closed, /data-members-form|portal\/(signup|signin|account)/)
})

test('free calls to action skip plan selection and locked posts retain in-place sign-in', () => {
  for (const language of ['fr', 'en']) {
    const post = { ...sample, tags: ['#lang-' + language] }
    for (const options of [{ post }, { post: { ...post, access: false, visibility: 'members' } }]) {
      const html = render('post', options)
      assert.doesNotMatch(html, /#\/portal\/signup['"]/)
      assert.match(html.split('<main id="main">')[1].split('</main>')[0], /#\/portal\/signup\/free/)
      if (!options.post.access) assert.match(html, /#\/portal\/signin/)
    }
  }
  assert.match(render('home'), /class="signin-link" href="\/membership\/"/)
})

test('free members see localized articles and native account controls without the bonus section', () => {
  const member = { firstname: '<Léa>', email: 'lea@example.test', paid: false }
  const posts = [story('fr', '#lang-fr'), story('en', '#lang-en'),
    { ...story('bonus', '#lang-fr', '#additional-content'), access: false },
    ...['partner', 'email', 'coffeeshop-review', 'newsletter-issue'].map(t => story(t, '#lang-fr', internalTag(t)))]
  const html = render('account', { member, posts, context: 'membership' })
  assert.match(html, /Bonjour <em>&lt;Léa&gt;<\/em>/)
  assert.match(html, /Compte gratuit/)
  assert.match(html, /href="\/support\/#plans"/)
  assert.match(html, /href="#\/portal\/account\/newsletters"/)
  assert.match(html, /href="#\/portal\/account\/profile"/)
  assert.match(html, /data-members-signout/)
  assert.doesNotMatch(html, /portal\/signup|data-members-form|Prochain paiement/)
  const main = html.split('</main>')[0]
  assert.doesNotMatch(main, /Les bonus|href="\/bonus\/"|locked-bonus/)
  assert.deepEqual([...main.matchAll(/href="\/story\/([^/]+)/g)].map(m => m[1]), ['fr'])
  const en = render('account', { member, posts, site: { locale: 'en', paid_members_enabled: false } })
  assert.match(en, /Latest articles/)
  assert.match(en, /href="\/story\/en\//)
  assert.doesNotMatch(en, /href="\/story\/fr\/|\/support\/#plans|locked-bonus/)
})

test('only paid subscribers see dashboard bonuses when available in their language', () => {
  const posts = [story('fr', '#lang-fr'), story('bonus', '#lang-fr', '#additional-content')]
  const dashboard = (member, locale = 'fr') => render('account', {
    member: { uuid: 'reader', ...member }, posts, site: { locale },
  }).split('</main>')[0]
  const paid = dashboard({ paid: true })
  assert.match(paid, /Les bonus/)
  assert.match(paid, /href="\/bonus\/"/)
  assert.match(paid, /href="\/story\/bonus\/"/)
  for (const member of [{ paid: false }, { paid: true, status: 'comped' }]) {
    const main = dashboard(member)
    assert.match(main, /Mes lectures/)
    assert.match(main, /href="\/story\/fr\/"/)
    assert.doesNotMatch(main, /Les bonus|href="\/bonus\/"|href="\/story\/bonus\/"/)
  }
  assert.doesNotMatch(dashboard({ paid: true }, 'en'), /Bonus posts|href="\/bonus\/"/)
})

test('member billing uses Ghost’s next payment and suppresses canceled or uncertain amounts', () => {
  const subscription = { tier: { name: 'Un café' }, status: 'active', current_period_end: '2027-01-19',
    next_payment: { amount: 350, original_amount: 500, currency: 'EUR' } }
  const dashboard = (changes, status = 'paid') => render('account', { member: {
    paid: true, status, subscriptions: [{ ...subscription, ...changes }, { status: 'canceled', tier: { name: 'Ancien' } }],
  } })
  const active = dashboard({})
  assert.match(active, /Un café/)
  assert.match(active, /Prochain paiement[\s\S]+3,50[\s\S]+19 janvier 2027/)
  assert.doesNotMatch(active, /Ancien|5,00|\/support\/#plans|portal\/signup/)
  assert.match(dashboard({ status: 'trialing' }), /Essai en cours/)
  const ending = dashboard({ cancel_at_period_end: true })
  assert.match(ending, /Accès jusqu’au/)
  assert.doesNotMatch(ending, /Prochain paiement|3,50/)
  for (const status of ['past_due', 'unpaid']) {
    assert.match(dashboard({ status }), /Vérifie ton moyen de paiement/)
    assert.doesNotMatch(dashboard({ status }), /Prochain paiement/)
  }
  assert.doesNotMatch(dashboard({ next_payment: null }), /Prochain paiement/)
  assert.match(dashboard({}, 'comped'), /Accès offert/)
  assert.doesNotMatch(dashboard({}, 'comped'), /Prochain paiement/)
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
  return { ...sample, id, slug: String(id), url: '/story/' + id + '/', tags }
}

test('article indexes follow the collection filters through every Ghost batch', () => {
  const { collections } = yaml.parse(fs.readFileSync('routes.yaml', 'utf8'))
  for (const [lang, other] of [['fr', 'en'], ['en', 'fr']]) {
    const tag = '#lang-' + lang
    const eligible = Array.from({ length: 205 }, (_, i) => story(i, tag, coding, { slug: 'coffee', name: 'coffee' }))
    const collection = [
      ...eligible, story('both', tag, '#lang-' + other),
      ...['newsletter-issue', 'coffeeshop-review', 'email'].map(slug => story(slug, tag, internalTag(slug))),
    ]
    const queries = []
    const html = render('index', {
      collection, posts: eligible.slice(0, 10), context: lang + 'posts',
      onGet: (type, options) => { if (type === 'posts' && options.page) queries.push(options) },
      currentPath: '/' + lang + '/posts/', pagination: { total: 205, page: 1, pages: 21, next: 2 },
    })
    const [page, rest] = html.split('<template id="archive-index">')
    const index = rest.split('</template>')[0]
    assert.equal((page.match(/class="archive-entry"/g) || []).length, 10)
    assert.match(page, new RegExp('href="/' + lang + '/posts/page/2/" rel="next"'))
    assert.deepEqual([...index.matchAll(/href="(\/story\/[^"]+)"/g)].map(m => m[1]), eligible.map(p => p.url))
    assert.equal((index.match(/data-topic="coffee"/g) || []).length, eligible.length)
    assert.doesNotMatch(index, /data-topic="hash-/)
    assert.match(index, lang === 'fr' ? />Café<\/span>/ : />Coffee<\/span>/)
    const filter = collections['/' + lang + '/posts/'].filter
    assert.deepEqual(queries.map(q => q.page), [1, 2, 3])
    assert.ok(queries.every(q => q.filter === filter && Number(q.limit) === 100))
  }
})

test('unrelated archives retain the standard cards and load no article filters', () => {
  for (const context of ['frreviews', 'enreviews', 'frissues', 'enissues', 'bonus']) {
    const html = render('index', { context })
    assert.match(html, /class="mds-card /)
    assert.doesNotMatch(html, /archive-index|archive-filters|assets\/(?:js|css)\/archive\./)
  }
})

test('homepage separates the picks, featured articles and recent French publications', () => {
  const posts = [
    story('english', '#lang-en'), story('both', '#lang-fr', '#lang-en'),
    ...['email', 'newsletter-issue', 'partner', 'coffeeshop-review'].map(tag => story(tag, '#lang-fr', internalTag(tag))),
    { ...story('hidden', '#lang-fr', internalTag('partner')), featured: true },
    ...['one', 'two', 'three', 'four', 'five', 'six', 'seven'].map(slug => story(slug, '#lang-fr', coding)),
    { ...story('featured', '#lang-fr', coding), featured: true },
    { ...story('second', '#lang-en'), featured: true },
  ]
  const home = homepage_picks => render('home', {
    posts, custom: { homepage_picks }, site: { portal_signup_checkbox_required: true },
  }).split('<dialog')[0]
  const paths = html => [...html.matchAll(/href="\/story\/([^/]+)/g)].map(m => m[1])
  const html = home('two,four,seven')
  assert.deepEqual(paths(html), ['two', 'four', 'seven', 'featured', 'second', 'one', 'three', 'five'])
  assert.deepEqual([...html.matchAll(/<h2 class="section-title"[^>]*>([^<]+)/g)].map(m => m[1]), [
    'Pour commencer', 'Le prochain article par mail', 'Articles mis en avant', 'Autres parutions', 'Les mots des lecteurs',
  ])
  assert.equal(html.match(/class="testimonial"/g).length, 4)
  assert.match(html, /300\+ lecteurs/)
  assert.match(html, /href="#\/portal\/signup\/free"/)
  assert.doesNotMatch(html, /Derniers articles|À la une/)
  for (const empty of ['', 'unpublished']) {
    assert.deepEqual(paths(home(empty)), ['one', 'two', 'three', 'featured', 'second', 'four', 'five', 'six'])
  }
  assert.deepEqual(paths(home('featured,three')), ['three', 'featured', 'second', 'one', 'two', 'four'])
})

test('the coffee picker only includes public French articles and handles empty archives', () => {
  const posts = [
    story('public', '#lang-fr'), story('english', '#lang-en'),
    { ...story('private', '#lang-fr'), visibility: 'members' },
    story('issue', '#lang-fr', internalTag('newsletter-issue')),
    story('partner', '#lang-fr', internalTag('partner')),
    story('review', '#lang-fr', internalTag('coffeeshop-review')),
  ]
  const html = render('home', { posts })
  assert.deepEqual([...html.matchAll(/data-url="([^"]+)"/g)].map(m => m[1]), ['/story/public/'])
  assert.doesNotMatch(html, /Autres parutions|Articles mis en avant/)
  const empty = render('home', { posts: [] })
  assert.match(empty, /Aucun article pour le moment/)
  assert.doesNotMatch(empty, /<dialog|class="story"|Autres parutions|Articles mis en avant/)
  assert.match(empty, /Les mots des lecteurs/)
})

test('starter copy respects a custom excerpt and the original tag color', () => {
  const [lead, career, coffee] = require('../package.json').config.custom.homepage_picks.default.split(',')
  const posts = [
    story('recent', '#lang-fr', coding),
    story(lead, '#lang-fr', { slug: 'javascript', name: 'JavaScript', accent_color: '#327AA0' }),
    story(career, '#lang-fr', { slug: 'business', name: 'business' }),
    story(coffee, '#lang-fr', { slug: 'coffee', name: 'coffee' }),
  ]
  const starter = render('home', { posts }).split('id="articles"')[1].split('</section>')[0]
  assert.match(starter, /Construis ton propre injecteur/)
  assert.match(starter, /--accent: #327AA0">Code &amp; tech/)
  assert.match(starter, /Business &amp; carrière/)
  assert.match(starter, /Café/)
  assert.doesNotMatch(starter, /\/story\/recent\//)
  posts[1].custom_excerpt = 'Mon nouveau résumé'
  const edited = render('home', { posts })
  assert.match(edited, /Mon nouveau résumé/)
  assert.doesNotMatch(edited, /Construis ton propre injecteur/)
})

test('homepage rows retain access, sponsor and discussion information', () => {
  const posts = [
    { ...story('locked', '#lang-fr'), access: false, visibility: 'members' },
    story('sponsored', '#lang-fr', '#sponsored-post'),
    story('open', '#lang-fr'),
    { ...story('bonus', '#lang-fr', '#additional-content'), access: false },
  ]
  const html = render('home', { posts, site: { comments_enabled: true } })
  assert.match(html, /Réservé aux membres/)
  assert.match(html, /Sponsorisé/)
  assert.match(html, /data-ghost-comment-count="open"/)
  assert.doesNotMatch(html, /data-ghost-comment-count="(locked|bonus)"/)
  assert.match(html, /Autres parutions[\s\S]+locked-bonus/)
})

test('article endings keep Ghost access, signup and discussion settings independent', () => {
  const post = { ...sample, comments: true }
  const guest = render('post', { post, context: 'post' })
  assert.match(guest, /class="mds-comments"[\s\S]*?data-ghost-comments[\s\S]*?class="mds-readmore[\s\S]*?class="post-newsletter/)
  assert.match(guest, /class="mds-share"[\s\S]*?href="#\/share"/)
  assert.match(guest, /class="text-link archive-link" href="\/fr\/posts\/"/)
  assert.match(guest, /class="foot-brand"/)
  assert.match(guest, /href="#site-top">Retour en haut/)
  assert.doesNotMatch(guest, /mds-auto-content/)
  for (const options of [{ member: { uuid: 'first' } }, { site: { allow_self_signup: false } },
    { post: { ...post, access: false, visibility: 'paid' } }]) {
    assert.doesNotMatch(render('post', { post, ...options }), /class="post-newsletter/)
  }
  const disabled = render('post', { post: { ...sample, comments: false }, site: { members_enabled: false, allow_self_signup: false } })
  assert.doesNotMatch(disabled, /mds-comments|href="#\/share"/)
  assert.match(disabled, /aria-label="LinkedIn"/)
  assert.match(render('home', { context: 'home' }), /class="foot-brand"/)
})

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

test('additional suggestions use bounded public topics and the same language and collection filters', () => {
  const tags = ['swift', 'ios', 'xcode', 'mac'].map(slug => ({ name: slug, slug }))
  const post = story('current', internalTag('private'), '#lang-fr', coding, ...tags)
  const posts = [
    post, ...['a', 'b', 'c'].map(id => story(id, '#lang-fr', coding)),
    story('secondary', '#lang-fr', tags[0], internalTag('private')),
    story('other', '#lang-en', tags[0]), story('both', '#lang-en', '#lang-fr', tags[1]),
    ...['email', 'newsletter-issue', 'partner'].map(tag => story(tag, '#lang-fr', tags[2], internalTag(tag))),
  ]
  const queries = []
  const html = render('post', { post, posts, onGet(type, { filter }) {
    if (filter?.startsWith('id:-current')) queries.push(filter.split('+').pop())
  } })
  const [visible, extra] = html.split('<aside class="mds-readmore')[1].split('</aside>')[0].split('<template>')
  assert.deepEqual(queries, ['tag:coding', 'tag:swift', 'tag:ios', 'tag:xcode'])
  assert.equal((visible.match(/mds-card-link/g) || []).length, 3)
  assert.doesNotMatch(visible, /secondary/)
  assert.deepEqual([...extra.matchAll(/data-reading-id="([^"]+)"/g)].map(m => m[1]), ['secondary'])
  assert.doesNotMatch(extra, /hash-|#private/)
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
    assert.doesNotMatch(render('post', { post: fr, posts: options }), /class="translation"|<link [^>]*hreflang="en"/)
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

test('public access alone never marks a bonus as unlocked', () => {
  for (const lang of ['fr', 'en']) {
    const post = story('with-bonus', '#lang-' + lang, '#additional-content')
    const cards = (member, access = true) => render('index', {
      context: 'bonus', member, posts: [{ ...post, access }],
    }).split('</main>')[0]
    for (const member of [null, { paid: false }, { paid: true, status: 'comped' }]) {
      assert.match(cards(member), /class="premium-label">Bonus<\/span>/)
      assert.doesNotMatch(cards(member), /locked-bonus|Bonus (unlocked|débloqué)/)
    }
    assert.match(cards({ paid: true }), lang === 'en' ? /Bonus unlocked/ : /Bonus débloqué/)
    assert.match(cards({ paid: true }, false), /locked-bonus/)
  }
})

test('card badges and discussion counts reflect individual access and comments settings', () => {
  const posts = [{ ...sample, visibility: 'paid', tags: ['#lang-fr', '#additional-content'] },
    { ...sample, visibility: 'members', tags: ['#lang-en'] },
    { ...sample, id: 'secret', access: false, visibility: 'tiers' }]
  const html = render('index', { posts, member: { paid: true }, context: 'bonus', site: { comments_enabled: true } })
  assert.match(html, /Bonus débloqué/)
  assert.match(html, /Included in your plan/)
  assert.match(html, /Réservé aux soutiens/)
  assert.match(html, /data-ghost-comment-count-plural="commentaires"/)
  assert.match(html, /data-ghost-comment-count-plural="comments"/)
  assert.doesNotMatch(html, /data-ghost-comment-count="secret"/)
  assert.doesNotMatch(render('index', { posts, context: 'bonus' }), /data-ghost-comment-count/)
})

test('support page links to published French examples, puts plans before editorial copy and lists partners once', () => {
  const post = { ...sample, custom_excerpt: 'Le blog reste gratuit', html: '<p>Merci aux lecteurs</p>' }
  const slug = 'entreprise-liberee-choisir-salaire'
  const collection = [
    { ...sample, slug, url: '/example/', tags: ['#lang-fr', '#additional-content'] },
    { ...sample, slug: 'comprendre-fonctions-recursives', url: '/other/', tags: ['#lang-fr'] },
    { ...sample, url: '/partner/', tags: ['#partner'] },
  ]
  const page = render('page-support', { post, collection })
  assert.ok(page.indexOf('Le blog reste gratuit') < page.indexOf('href="/example/"'))
  assert.ok(page.indexOf('href="/example/"') < page.indexOf('id="plans"'))
  assert.ok(page.indexOf('id="plans"') < page.indexOf('Merci aux lecteurs'))
  assert.match(page, /Simulateur de salaire/)
  assert.doesNotMatch(page, /href="\/other\/"/)
  assert.equal(page.match(/href="\/partner\/"/g).length, 1)
  assert.doesNotMatch(render('page-support'), /class="support-bonuses/)
  assert.doesNotMatch(render('page-support', { collection, site: { paid_members_enabled: false } }), /class="support-bonuses/)
})

test('the support page marks only the configured personal tier and falls back for other paid tiers', () => {
  const tiers = ['Solo', 'Agence', 'Autre'].map((name, i) => ({
    id: 'tier' + i, name, currency: 'EUR', monthly_price: 500, yearly_price: 5000,
  }))
  const html = render('page-support', { tiers, custom: { supporter_tier: 'Solo', partner_tier: 'Agence' } })
  assert.equal(html.match(/plan-container highlighted/g).length, 1)
  assert.match(html, /data-portal="signup\/tier0\/monthly">\s*Offrir un café/)
  assert.match(html, /data-portal="signup\/tier1\/yearly">\s*Devenir partenaire/)
  assert.match(html, /data-portal="signup\/tier2\/yearly">\s*Soutenir le blog/)
})

test('the support page marks the active plan and ignores cancelled subscriptions', () => {
  const member = { paid: true, subscriptions: [
    { status: 'active', tier: { id: 'coffee', name: 'Un café' } },
    { status: 'canceled', tier: { id: 'old', name: 'Previous plan' } },
  ] }
  const html = render('page-support', { member })
  assert.match(html, /Formule actuelle · Un café/)
  assert.match(html, /<h3>Un café<\/h3>\s*<strong class="current-plan-label">Formule actuelle<\/strong>/)
  assert.doesNotMatch(html, /Previous plan|portal\/signup/)
  assert.match(render('page-support', { member: { paid: false } }), /Formule actuelle/)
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
  const hidden = render('page-support', { site: { donations_enabled: false } })
  assert.doesNotMatch(hidden, /portal\/support/)
  assert.match(hidden, /portal\/signup\/coffee/)
  const donations = render('page-support', { site: { paid_members_enabled: false, donations_enabled: true } })
  assert.match(donations, /portal\/support/)
  assert.doesNotMatch(donations, /portal\/signup\/coffee/)
})
