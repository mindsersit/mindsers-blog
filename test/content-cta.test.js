/*
 * Vérifie la logique des blocs membres, que l'œil ne peut pas couvrir.
 *
 * Le bloc de conversion de fin d'article croise sept formes de contenu fermé
 * avec trois états de lecteur, soit vingt-et-une combinaisons, en deux
 * langues.
 * Une erreur de niveau dans les {{#unless}} imbriqués donne un bloc qui
 * s'affiche mais avec le mauvais message, ce qui ne se voit pas sans se
 * connecter successivement avec trois comptes différents.
 *
 * Les badges des cartes d'article sont vérifiés ici aussi : ils décrivent
 * le même modèle d'accès et doivent rester cohérents avec le mur.
 *
 * Les helpers de Ghost employés par ces partials sont simulés ici. La
 * simulation reste volontairement minimale : elle ne reproduit que le
 * comportement dont les partials dépendent.
 */
const Handlebars = require('handlebars')
const fs = require('fs')
const path = require('path')

const PARTIALS = path.join(__dirname, '..', 'partials')

for (const name of ['icons/arrow', 'category', 'tag-name', 'published', 'card-details']) {
  Handlebars.registerPartial(name, fs.readFileSync(path.join(PARTIALS, name + '.hbs'), 'utf8'))
}
Handlebars.registerHelper('foreach', Handlebars.helpers.each)
Handlebars.registerHelper('is', (context, options) => options.inverse(this))

/* Simulation de {{#has}} : ne gère que visibility= et tag=, seuls usages ici. */
Handlebars.registerHelper('has', function (options) {
  const { visibility, tag } = options.hash
  const post = options.data.root.post
  let matches = true

  if (visibility) matches = matches && post.visibility === visibility
  if (tag) matches = matches && post.tags.includes(tag)

  return matches ? options.fn(this) : options.inverse(this)
})

/*
 * Les états d'article réellement utilisés sur le blog. Un article public
 * n'est jamais muré, il n'a donc pas d'état ici. Un article à bonus est
 * toujours réservé aux payants, seul son bonus étant fermé.
 *
 * freeAccountUnlocks dit si un compte gratuit débloque réellement ce contenu.
 * Quand il ne débloque rien, proposer l'inscription gratuite envoie le lecteur
 * sur le même mur une fois inscrit : le bloc ne doit alors jamais l'offrir.
 */
const CONTENT_STATES = [
  { label: 'réservé aux membres', visibility: 'members', tags: [], freeAccountUnlocks: true },
  { label: 'numéro réservé aux membres', visibility: 'members', tags: ['#issue'], freeAccountUnlocks: true },
  { label: 'avec un bonus', visibility: 'paid', tags: ['#additional-content'], freeAccountUnlocks: false },
  { label: 'réservé aux payants', visibility: 'paid', tags: [], freeAccountUnlocks: false },
  { label: 'numéro réservé aux payants', visibility: 'paid', tags: ['#issue'], freeAccountUnlocks: false },
  { label: 'réservé à un tier', visibility: 'tiers', tags: [], freeAccountUnlocks: false },
  { label: 'numéro réservé à un tier', visibility: 'tiers', tags: ['#issue'], freeAccountUnlocks: false },
]

const READER_STATES = [
  { label: 'visiteur', member: null },
  { label: 'membre gratuit', member: { paid: false } },
  { label: 'membre payant', member: { paid: true } },
]

const failures = []

function check(condition, message) {
  if (!condition) failures.push(message)
}

function render(file, post, member) {
  const source = fs.readFileSync(file, 'utf8')
  return Handlebars.compile(source)(
    { post },
    { data: { root: { post }, member } }
  )
}

function titleOf(html) {
  const match = html.match(/<h2>([\s\S]*?)<\/h2>/)
  return match ? match[1].replace(/\s+/g, ' ').trim() : null
}

function linksOf(html) {
  return [...html.matchAll(/href='([^']+)'/g)].map((m) => m[1])
}

/*
 * --- Commentaires Handlebars ---
 *
 * La forme courte {{! ... }} se ferme au PREMIER }} rencontré. Un commentaire
 * qui cite du markup, par exemple « rendu par {{content}} », se termine donc
 * au milieu et le reste de la phrase part dans le HTML rendu. La syntaxe reste
 * valide, gscan ne voit rien, et le texte s'affiche en production.
 * Tout commentaire citant du markup doit utiliser la forme longue {{!-- --}}.
 */
const TEMPLATES = [
  ...fs.readdirSync(path.join(__dirname, '..')).filter((f) => f.endsWith('.hbs'))
    .map((f) => path.join(__dirname, '..', f)),
  ...walk(PARTIALS),
]

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return walk(full)
    return entry.name.endsWith('.hbs') ? [full] : []
  })
}

for (const file of TEMPLATES) {
  const source = fs.readFileSync(file, 'utf8')
  const short = /\{\{!(?!--)([\s\S]*?)\}\}/g
  let match

  while ((match = short.exec(source)) !== null) {
    /* {{!< layout}} est la déclaration de layout de Ghost, pas un commentaire. */
    if (match[1].startsWith('<')) continue

    check(
      !match[1].includes('{{'),
      `${path.relative(path.join(__dirname, '..'), file)} : commentaire court ` +
        `citant du markup, il fuite dans le HTML — utiliser {{!-- --}}`
    )
  }
}

/* --- Bloc de conversion de fin d'article --- */
for (const lang of ['french', 'english']) {
  const file = path.join(PARTIALS, lang, 'content-cta.hbs')
  console.log(`\n${lang}/content-cta.hbs`)

  for (const content of CONTENT_STATES) {
    for (const reader of READER_STATES) {
      const where = `${lang} · ${content.label} · ${reader.label}`
      const html = render(file, content, reader.member)
      const title = titleOf(html)
      const links = linksOf(html)

      check(title, `${where} : aucun titre, le cas n'est pas couvert`)
      check(links.length > 0, `${where} : aucun appel à l'action`)

      /* Rien ne doit s'afficher hors du bloc : texte de commentaire qui fuite,
       * balise mal fermée. Le rendu commence et finit sur le div du bloc. */
      check(
        html.trim().startsWith('<div class=') && html.trim().endsWith('</div>'),
        `${where} : du contenu s'affiche hors du bloc`
      )
      check(
        !/courses\.mindsers\.blog/.test(html),
        `${where} : lien résiduel vers courses.mindsers.blog`
      )

      /* Un lecteur déjà connecté ne doit jamais se voir proposer de créer un compte. */
      if (reader.member) {
        check(
          !links.some((l) => l.includes('/portal/signup')),
          `${where} : propose une inscription à un membre déjà connecté`
        )
      }

      if (!reader.member) {
        if (content.freeAccountUnlocks) {
          /* Le compte gratuit débloque : il doit être proposé. */
          check(
            links.some((l) => l === '#/portal/signup/free'),
            `${where} : n'offre pas la création de compte gratuit alors ` +
              `qu'un compte gratuit débloque ce contenu`
          )
        } else {
          /* Le compte gratuit ne débloque rien : ne pas l'offrir, et
           * renvoyer vers le soutien. */
          check(
            !links.some((l) => l.includes('/portal/signup')),
            `${where} : propose un compte gratuit alors qu'il ne débloque rien`
          )
          check(
            links.includes('/soutenir/'),
            `${where} : ne renvoie pas vers /soutenir/`
          )
        }

        /* Un visiteur qui soutient déjà doit pouvoir se connecter. */
        check(
          links.some((l) => l.includes('/portal/signin')),
          `${where} : n'offre pas la connexion à un visiteur`
        )
      }

      console.log(`  ${(content.label + ' / ' + reader.label).padEnd(36)} ${title}`)
      console.log(`  ${''.padEnd(36)} ${links.join('  ')}`)
    }
  }
}

/* --- Encart de haut d'article --- */
for (const lang of ['french', 'english']) {
  const file = path.join(PARTIALS, lang, 'thanks-cta.hbs')
  console.log(`\n${lang}/thanks-cta.hbs`)

  for (const post of [
    { label: 'sponsorisé', visibility: 'public', tags: ['#sponsored-post'] },
    { label: 'normal', visibility: 'public', tags: [] },
  ]) {
    const html = render(file, post, null)
    const links = linksOf(html)
    const where = `${lang} · ${post.label}`

    check(
      !/courses\.mindsers\.blog/.test(html),
      `${where} : lien résiduel vers courses.mindsers.blog`
    )

    if (post.label === 'normal') {
      check(
        links.includes('/soutenir/'),
        `${where} : ne renvoie pas vers /soutenir/`
      )
    } else {
      check(
        links.some((l) => l.startsWith('mailto:')),
        `${where} : ne propose pas de contact pour sponsoriser`
      )
    }

    console.log(`  ${post.label.padEnd(36)} ${links.join('  ')}`)
  }
}

/* --- Badges des cartes d'article --- */
const CARD_STATES = [
  { label: 'public', visibility: 'public', tags: [], expected: [] },
  { label: 'avec un bonus', visibility: 'paid', tags: ['#additional-content'], expected: ['Bonus'] },
  { label: 'réservé aux membres', visibility: 'members', tags: [], expected: ['Réservé aux membres'] },
  { label: 'réservé aux payants', visibility: 'paid', tags: [], expected: ['Réservé aux soutiens du blog'] },
  { label: 'réservé à un tier', visibility: 'tiers', tags: [], expected: ['Réservé aux soutiens du blog'] },
]

const ALL_BADGES = ['Bonus', 'Réservé aux membres', 'Réservé aux soutiens du blog']

console.log('\ncard.hbs')

for (const state of CARD_STATES) {
  const post = { ...state, url: '/x/', title: 'x', excerpt: 'x' }
  const html = render(path.join(PARTIALS, 'card.hbs'), post, null)
  const shown = ALL_BADGES.filter((b) => html.includes(`>${b}<`))

  check(
    JSON.stringify(shown) === JSON.stringify(state.expected),
    `card · ${state.label} : badges ${JSON.stringify(shown)} au lieu de ` +
      `${JSON.stringify(state.expected)}`
  )

  console.log(`  ${state.label.padEnd(36)} ${shown.join(' + ') || '(aucun)'}`)
}

for (const [visibility, label] of [['members', 'Members only'], ['paid', 'Supporters only']]) {
  const html = render(path.join(PARTIALS, 'card.hbs'), { visibility, tags: ['#lang-en'] }, null)
  check(html.includes('>' + label + '<'), 'card · English · missing badge ' + label)
}

console.log('')

if (failures.length > 0) {
  console.error(`✗ ${failures.length} problème(s) :\n`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}

console.log('✓ Blocs membres : toutes les combinaisons sont couvertes')
