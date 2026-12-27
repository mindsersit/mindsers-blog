const assert = require('node:assert/strict')
const fs = require('node:fs')
const test = require('node:test')
const yaml = require('yaml')
const { render } = require('./render')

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
