/*
 * Vérifie la logique des blocs membres, que l'œil ne peut pas couvrir.
 *
 * Le bloc de conversion de fin d'article croise quatre formes de contenu
 * fermé avec trois états de lecteur, soit douze combinaisons, en deux
 * langues. Une erreur de niveau dans les {{#unless}} imbriqués donne un
 * bloc qui s'affiche mais avec le mauvais message, ce qui ne se voit pas
 * sans se connecter successivement avec trois comptes différents.
 *
 * Les helpers de Ghost employés par ces partials sont simulés ici. La
 * simulation reste volontairement minimale : elle ne reproduit que le
 * comportement dont les partials dépendent.
 */
const Handlebars = require('handlebars')
const fs = require('fs')
const path = require('path')

const PARTIALS = path.join(__dirname, '..', 'partials')

/* Simulation de {{#has}} : ne gère que visibility= et tag=, seuls usages ici. */
Handlebars.registerHelper('has', function (options) {
  const { visibility, tag } = options.hash
  const post = options.data.root.post
  let matches = true

  if (visibility) matches = matches && post.visibility === visibility
  if (tag) matches = matches && post.tags.includes(tag)

  return matches ? options.fn(this) : options.inverse(this)
})

const CONTENT_STATES = [
  { label: 'article public tronqué', visibility: 'public', tags: [] },
  { label: 'bonus de fin', visibility: 'members', tags: ['#additional-content'] },
  { label: 'article fermé', visibility: 'paid', tags: [] },
  { label: 'numéro fermé', visibility: 'paid', tags: ['#issue'] },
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

      /* Un visiteur doit toujours pouvoir créer un compte gratuit. */
      if (!reader.member) {
        check(
          links.some((l) => l.includes('/portal/signup')),
          `${where} : n'offre pas la création de compte gratuit`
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

console.log('')

if (failures.length > 0) {
  console.error(`✗ ${failures.length} problème(s) :\n`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}

console.log('✓ Blocs membres : toutes les combinaisons sont couvertes')
