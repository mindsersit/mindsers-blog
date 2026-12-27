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
  title: 'Un article de test',
  visibility: 'public',
  tags: ['#lang-fr'],
  primary_tag: { name: 'Code' },
  excerpt: 'Un exemple pour vérifier le rendu des articles.',
  url: '/fr/post/test/',
  access: true,
  authors: [{ name: 'Nathanaël', url: '/author/nathanael/' }],
}

const plans = [
  { id: 'free', name: 'Free', benefits: ['Newsletter'] },
  { id: 'coffee', name: 'Un café', monthly_price: 5, yearly_price: 50, benefits: ['Newsletter', 'Bonus'] },
]

function render(name, { member = null, custom = {}, posts = [sample], tiers = plans,
  post = sample, context = '', injection = '' } = {}) {
  const blocks = {}
  const data = {
    site: { title: 'Mindsers Blog', url: '/', locale: 'fr' },
    custom: { ...Object.fromEntries(Object.entries(config.custom).map(([k, v]) => [k, v.default])), ...custom },
    member,
  }
  const helpers = {
    img_url: url => url,
    url() { return this.url },
    tags() { return this.primary_tag?.name || '' },
    asset: file => '/assets/' + file,
    contentFor(key, options) { blocks[key] = options.fn(this) },
    block: key => blocks[key] || '',
    concat: (...args) => args.slice(0, -1).join(''),
    date({ hash }) {
      if (hash.format === 'YYYY') return '2026'
      return hash.format === 'YYYY-MM-DD' ? '2026-02-19' : this.date || '19 févr. 2026'
    },
    reading_time() { return this.duration || '6 min' },
    encode: encodeURIComponent,
    navigation: () => '',
    foreach: templates.helpers.each,
    post(options) { return options.fn(post) },
    has({ hash, fn, inverse }) {
      return (hash.tag ? this.tags?.includes(hash.tag) : this.visibility === hash.visibility) ? fn(this) : inverse(this)
    },
    is(value, options) {
      return value.split(', ').includes(context) ? options.fn(this) : options.inverse(this)
    },
    get(type, options) {
      if (type === 'tiers') return options.fn({ tiers })
      const filter = options.hash.filter
      if (filter === 'tag:hash-partner') return ''
      const items = posts.filter(item => Boolean(item.featured) === filter.startsWith('featured:'))
      return options.fn({ posts: items.slice(0, Number(options.hash.limit)) })
    },
    content() { return new Handlebars.SafeString(this.html || '') },
    price: amount => amount + ' €',
    ghost_foot: () => new Handlebars.SafeString(injection),
  }
  const model = { posts, post, meta_title: 'Mindsers Blog', total_members: '300+' }
  const body = templates.compile(read(name + '.hbs'))(model, { data, helpers })
  return templates.compile(read('default.hbs'))({ ...model, body }, { data, helpers })
}

module.exports = { render, sample }
