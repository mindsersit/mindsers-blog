import { readingPosition } from './reading.js'
import { setupRelated } from './related.js'

// Use Ghost's existing anchors, including IDs that already contain percent escapes.
const article = document.querySelector('.mds-article')
const tutorial = article?.dataset.layout === 'tutorial'
const french = article?.lang === 'fr'
const contents = document.querySelector('.mds-article .contents')
const headings = document.querySelectorAll('.mds-article .mds-content > h2[id]')
if (contents && headings.length >= (tutorial ? 1 : 3)) {
  const list = contents.querySelector('ol')
  for (const heading of headings) {
    const link = document.createElement('a')
    link.href = '#' + encodeURIComponent(heading.id)
    link.textContent = heading.textContent
    const item = document.createElement('li')
    item.append(link)
    list.append(item)
  }
  contents.hidden = false
  contents.open = tutorial && headings.length <= 6
}

for (const image of document.querySelectorAll('.kg-gallery-image img')) {
  const { width, height } = image
  const w = Number(image.getAttribute('width')) || image.naturalWidth || width
  const h = Number(image.getAttribute('height')) || image.naturalHeight || height
  if (w && h) image.closest('.kg-gallery-image').style.flex = (w / h) + ' 1 0%'
}

for (const video of document.querySelectorAll('.kg-embed-card iframe[src*="youtube"]')) {
  video.closest('.kg-embed-card').classList.add('kg-embed-video')
}

const progress = article?.querySelector('.reading-progress')
if (progress) {
  const prose = article.querySelector('.mds-content')
  let pending = false
  function measure() {
    pending = false
    const { fraction } = readingPosition(prose)
    progress.hidden = fraction <= 0 || fraction >= 1
    if (!progress.hidden) progress.style.transform = 'scaleX(' + fraction + ')'
  }
  function scheduleMeasure() {
    if (pending) return
    pending = true
    requestAnimationFrame(measure)
  }
  window.addEventListener('scroll', scheduleMeasure, { passive: true })
  window.addEventListener('resize', scheduleMeasure)
  new ResizeObserver(scheduleMeasure).observe(article)
  measure()
}

if (tutorial) {
  const resources = article.querySelector('.tutorial-resources')
  const links = article.querySelectorAll('.mds-content > :is(p, ul, ol, blockquote) a[href]')
  const seen = new Set()
  for (const link of links) {
    if (!['https:', 'http:'].includes(link.protocol) || seen.has(link.href)) continue
    if (link.origin === location.origin && link.pathname === location.pathname) continue
    const label = link.textContent.trim()
    if (!label) continue
    const item = document.createElement('li')
    const reference = document.createElement('a')
    reference.href = link.href
    reference.textContent = label
    reference.rel = link.rel
    item.append(reference, ' · ' + link.hostname)
    resources.querySelector('ul').append(item)
    seen.add(link.href)
  }
  resources.hidden = !seen.size
}

if (article) setupRelated(article)

const comments = document.querySelector('.mds-comments-container')
if (comments) {
  // Ghost's auto mode reads its wrapper's text color when the wrapper style changes.
  const root = document.documentElement
  const syncPalette = () => { comments.style.colorScheme = getComputedStyle(root).colorScheme }
  syncPalette()
  new MutationObserver(syncPalette).observe(root, { attributes: true, attributeFilter: ['data-reading'] })
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncPalette)
}

for (const code of document.querySelectorAll('.mds-article .mds-content pre > code')) {
  const pre = code.parentElement
  const wrapper = document.createElement('div')
  wrapper.className = 'code-sample'
  const copy = document.createElement('button')
  copy.type = 'button'
  copy.setAttribute('aria-live', 'polite')
  const label = french ? 'Copier le code' : 'Copy code'
  copy.textContent = label
  let reset
  copy.addEventListener('click', async () => {
    clearTimeout(reset)
    try {
      await navigator.clipboard.writeText(code.textContent)
      copy.textContent = french ? 'Copié !' : 'Copied!'
    } catch {
      const range = document.createRange()
      range.selectNodeContents(code)
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      copy.textContent = french ? 'Code sélectionné, copie-le' : 'Code selected, copy manually'
    }
    reset = setTimeout(() => { copy.textContent = label }, 3000)
  })
  pre.before(wrapper)
  wrapper.append(copy, pre)
}

// Keep ordinary posts light. Code stays readable if this optional module fails.
const blocks = document.querySelectorAll('pre > code[class*="language-"]')
if (blocks.length) {
  import('./highlighter.js')
    .then(({ highlight }) => blocks.forEach(highlight))
    .catch(error => console.warn('Syntax highlighting unavailable', error))
}
