function nextChapter(article) {
  const chapters = article.querySelector('.chapters')
  const current = chapters?.querySelector('[aria-current="page"]')
  const next = current?.closest('li').nextElementSibling?.querySelector('a')
  if (!next) return

  const link = chapters.querySelector('template').content.querySelector('a')
  const list = [...chapters.querySelectorAll('li')]
  link.setAttribute('href', next.getAttribute('href'))
  link.dataset.readingId = next.dataset.chapter
  link.toggleAttribute('data-readable', next.hasAttribute('data-readable'))
  link.querySelector('.chapter-label span').textContent = (list.indexOf(next.closest('li')) + 1) + ' / ' + list.length
  link.querySelector('strong').textContent = next.textContent
  article.querySelector('.mds-footer').before(link)
  return next.dataset.chapter
}

export function setupRelated(article) {
  const next = nextChapter(article)
  const section = document.querySelector('.mds-readmore')
  if (!section) return
  const feed = section.querySelector('.mds-postfeed')
  const extra = section.querySelector('template').content
  const topics = [...extra.querySelectorAll('[data-topic]')]
  const candidates = new Map()

  // Treat broad archive sections as tie-breakers. A shared subject like Swift
  // should outrank a newer post that only belongs to Code & tech.
  const sections = new Set(['coding', 'business', 'coffee', 'finance'])
  for (const card of [...feed.children, ...extra.querySelectorAll('.mds-card')]) {
    const link = card.querySelector('.mds-card-link')
    const id = link.dataset.readingId
    if (id === next || candidates.has(id)) continue

    const tags = link.dataset.topics.split(' ')
    const shared = topics.filter(tag => tags.includes(tag.dataset.topic))
    const specific = shared.filter(tag => !sections.has(tag.dataset.topic))
    const label = specific[0] || shared[0]
    const category = card.querySelector('.category')
    if (label && category && label.dataset.topic !== tags[0]) category.replaceWith(label.cloneNode(true))
    const date = card.querySelector('time').dateTime
    candidates.set(id, { card, specific: specific.length, shared: shared.length, date })
  }

  const ranked = [...candidates.values()].sort((a, b) =>
    b.specific - a.specific || b.shared - a.shared || b.date.localeCompare(a.date))
  feed.replaceChildren(...ranked.slice(0, 3).map(item => item.card))
}
