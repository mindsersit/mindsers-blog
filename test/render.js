// Local Ghost data and helpers for exercising complete templates without a running CMS.
const fs = require('node:fs')
const path = require('node:path')
const Handlebars = require('handlebars')
const { config } = require('../package.json')

const root = path.join(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const templates = Handlebars.create()
for (const name of fs.readdirSync(path.join(root, 'partials'), { recursive: true })) {
  if (name.endsWith('.hbs')) templates.registerPartial(name.slice(0, -4), read('partials/' + name))
}

const sample = {
  id: 'current',
  title: 'Un article de test',
  visibility: 'public',
  tags: ['#lang-fr', { slug: 'coding', name: 'coding-tech', url: '/topic/coding/' }],
  primary_tag: { name: 'Code' },
  excerpt: 'Un exemple pour vérifier le rendu des articles.',
  url: '/fr/post/test/',
  access: true,
  authors: [{ name: 'Nathanaël', url: '/author/nathanael/' }],
}

const plans = [
  { id: 'free', name: 'Free', benefits: ['Newsletter'] },
  { id: 'coffee', name: 'Un café', monthly_price: 500, yearly_price: 5000, currency: 'EUR', benefits: ['Newsletter', 'Bonus'] },
]

function render(name, { member = null, custom = {}, posts = [sample], tiers = plans,
  collection = posts, pagination = { total: collection.length }, onGet,
  newsletters = [{ name: 'Le blog', visibility: 'members', subscribe_on_signup: true }],
  post = sample, context = '', injection = '', site = {}, page = {}, currentPath = '/', author = {}, tag = {} } = {}) {
  const blocks = {}
  const data = {
    config,
    site: {
      title: 'Mindsers Blog', url: 'https://theme.test', locale: 'fr',
      allow_self_signup: true, members_enabled: true, paid_members_enabled: true, donations_enabled: true, ...site,
    },
    page: { show_title_and_feature_image: true, ...page },
    custom: { ...Object.fromEntries(Object.entries(config.custom).map(([k, v]) => [k, v.default])), ...custom },
    member: member && { status: member.paid ? 'paid' : 'free', ...member },
  }
  const translations = data.site.locale.startsWith('fr') ? require('../locales/fr.json') : require('../locales/en.json')
  const tagSlugs = item => (item.tags || []).map(tag => {
    if (tag.slug) return tag.slug
    return (tag.name || tag).replace('#lang-', '#').replace('#', 'hash-')
  })
  const helpers = {
    t: key => translations[key] || key,
    split(value, options) { return options.fn(value.split(options.hash.separator).filter(Boolean)) },
    tiers({ hash }) {
      const names = this.tiers?.map(tier => tier.name) || []
      return names.length > 1 ? names.slice(0, -1).join(', ') + hash.lastSeparator + names.at(-1) : names[0] || ''
    },
    comment_count({ hash }) {
      return new Handlebars.SafeString('<script data-ghost-comment-count="' + this.id +
        '" data-ghost-comment-count-plural="' + hash.plural + '"></script>')
    },
    comments() {
      return new Handlebars.SafeString('<div id="ghost-comments-root"></div>' +
        '<script type="application/json" data-ghost-comments data-locale="fr"></script>')
    },
    img_url(url, { hash }) { return hash.format ? url + '?format=' + hash.format : url },
    url() { return this.url },
    asset: file => '/assets/' + file,
    contentFor(key, options) { blocks[key] = options.fn(this) },
    block: key => blocks[key] || '',
    concat: (...args) => args.slice(0, -1).join(''),
    date(...args) {
      const { hash } = args.pop()
      if (!args.length && this.published_at && hash.format === 'YYYY-MM-DD') return this.published_at.slice(0, 10)
      if (args.length) {
        const date = new Date(args[0])
        if (hash.format === 'YYYY-MM-DD') return date.toISOString().slice(0, 10)
        return date.toLocaleDateString(data.site.locale, { dateStyle: 'long', timeZone: 'UTC' })
      }
      if (hash.format === 'YYYY') return '2026'
      return hash.format === 'YYYY-MM-DD' ? '2026-02-19' : this.date || '19 févr. 2026'
    },
    reading_time() { return this.duration || '6 min' },
    excerpt({ hash }) {
      const text = this.custom_excerpt || this.excerpt || ''
      return hash.words ? text.split(/\s+/).slice(0, hash.words).join(' ') : text
    },
    total_members: () => '300+',
    encode: encodeURIComponent,
    // Simulate Ghost's injected style and helper output independently.
    ghost_head() {
      const color = data.site.accent_color
      return color ? new Handlebars.SafeString('<style>:root{--ghost-accent-color:' + color + '}</style>') : ''
    },
    contrast_text_color() { return data.site.contrast || '#FFFFFF' },
    link_class({ hash }) { return currentPath.startsWith(hash.for) ? 'nav-current' : '' },
    pagination() {
      if (!pagination.pages) return ''
      return new Handlebars.SafeString(templates.compile('{{> "pagination"}}')(pagination, { data, helpers }))
    },
    page_url(page) {
      return currentPath.replace(/page\/\d+\/$/, '') + (page > 1 ? 'page/' + page + '/' : '')
    },
    navigation({ hash }) {
      const links = hash.type === 'secondary' ? data.site.secondary_navigation : data.site.navigation
      if (!links?.length) return ''
      const items = links.map(link => '<li><a href="' + link.url + '">' + link.label + '</a></li>')
      return new Handlebars.SafeString('<ul class="nav">' + items.join('') + '</ul>')
    },
    author(options) { return options.fn(author) },
    social_accounts(source, options) {
      return templates.helpers.each.call(this, source.accounts || [], options)
    },
    foreach(items, options) {
      const visible = (items || []).filter(item => {
        const internal = typeof item === 'string' ? item.startsWith('#') : item.visibility === 'internal'
        // Like Ghost, "public" also drops posts reserved for members or paid tiers.
        if (options.hash.visibility === 'public') return !internal && (!item.visibility || item.visibility === 'public')
        if (options.hash.visibility === 'internal') return internal
        return true
      }).slice((options.hash.from || 1) - 1, options.hash.to).slice(0, options.hash.limit)
      const fn = options.fn
      return templates.helpers.each.call(this, visible, { ...options, fn(item, frame) {
        frame.data.number = frame.data.index + 1
        return fn(item, frame)
      } })
    },
    match(value, ...args) {
      const options = args.pop()
      let matches = args.length === 0 ? Boolean(value) : value === args[0]
      if (args.length === 2) {
        const [operator, other] = args
        switch (operator) {
          case '>': matches = value > other; break
          case '<': matches = value < other; break
          case '!=': matches = value !== other; break
          case '~^': matches = value?.startsWith(other); break
          case '~$': matches = value?.endsWith(other); break
          case '~': matches = value?.includes(other); break
          default: throw new Error('Unsupported match operator ' + operator)
        }
      }
      return matches ? options.fn(this) : options.inverse(this)
    },
    post(options) { return options.fn(post) },
    has({ hash, fn, inverse }) {
      return (hash.tag ? this.tags?.some(tag => (tag.name || tag) === hash.tag) : this.visibility === hash.visibility) ? fn(this) : inverse(this)
    },
    is(value, options) {
      return value.split(', ').includes(context) ? options.fn(this) : options.inverse(this)
    },
    get(type, options) {
      onGet?.(type, options.hash)
      if (type === 'tiers') return options.fn({ tiers })
      const { order, limit = 15 } = options.hash
      if (type === 'newsletters') {
        return options.fn({ newsletters: newsletters.filter(item => item.visibility === 'members') })
      }
      const filter = options.hash.filter
        .replace('{{@custom.homepage_picks}}', () => data.custom.homepage_picks)
        .replace('{{posts[*].id}}', () => this.posts.map(post => post.id).join(','))
      const items = collection.filter(item => filter.split('+').every(term => {
        if (term === 'featured:true') return item.featured
        if (term === 'featured:false') return !item.featured
        if (term === 'visibility:public') return item.visibility === 'public'
        if (term.startsWith('slug:[')) return term.slice(6, -1).split(',').includes(item.slug)
        if (term.startsWith('id:-[')) return !term.slice(5, -1).split(',').includes(String(item.id))
        if (term.startsWith('id:-')) return item.id !== term.slice(4)
        if (term.startsWith('tag:-')) {
          const excluded = term.slice(5).replace(/[\[\]]/g, '').split(',')
          return !tagSlugs(item).some(slug => excluded.includes(slug))
        }
        if (term.startsWith('tag:')) return tagSlugs(item).includes(term.slice(4))
        throw new Error('Unexpected filter ' + term)
      }))
      if (order === 'published_at asc') items.sort((a, b) => a.published_at.localeCompare(b.published_at))
      const page = Number(options.hash.page || 1)
      const end = page * Number(limit)
      return options.fn({
        posts: items.slice(end - Number(limit), end),
        pagination: { total: items.length, next: end < items.length ? page + 1 : null },
      })
    },
    content() {
      if (this.access === false) {
        const cta = templates.compile('{{> "content-cta"}}')(this, { data, helpers })
        return new Handlebars.SafeString(cta)
      }
      return new Handlebars.SafeString(this.html || '')
    },
    price(value, { hash }) {
      const { amount, currency } = typeof value === 'object' ? value : { amount: value, currency: hash.currency }
      if (!currency) return amount / 100
      const minimumFractionDigits = typeof value === 'object' ? undefined : 0
      return new Intl.NumberFormat(data.site.locale, { style: 'currency', currency, minimumFractionDigits })
        .format(amount / 100)
    },
    ghost_foot: () => new Handlebars.SafeString(injection),
  }
  const model = { posts, post, tag, pagination, meta_title: 'Mindsers Blog' }
  const body = templates.compile(read(name + '.hbs'))(model, { data, helpers })
  return templates.compile(read('default.hbs'))({ ...model, body }, { data, helpers })
}

module.exports = { render, sample }
