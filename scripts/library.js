import { readLibrary, writeLibrary, readingPosition } from './reading.js'

const root = document.querySelector('.reading-tools[data-reader], .library[data-reader]')
if (root?.dataset.reader) {
  const key = 'mds:reading:v1:' + root.dataset.reader
  const alert = root.querySelector('[role="alert"]')
  const render = root.dataset.post ? articleTools(root, update) : dashboard(root, update)

  function update(change) {
    // Read again before each write so saving in one tab preserves other tabs' changes.
    let library
    try {
      library = readLibrary(key)
      if (change && change(library) !== false) writeLibrary(key, library)
      alert.hidden = true
      root.removeAttribute('data-unavailable')
    } catch {
      root.toggleAttribute('data-unavailable', !library)
      alert.hidden = false
      root.hidden = false
      return false
    }
    render(library)
    root.hidden = false
    return true
  }

  window.addEventListener('storage', event => {
    if (!event.key || event.key === key) update()
  })
  window.addEventListener('pageshow', event => {
    if (event.persisted) update()
  })
  update()
}

function readingLinks(french) {
  const links = [...document.querySelectorAll('.mds-readmore a[data-reading-id], .next-chapter[data-reading-id]')]
  const entries = links.map(link => {
    const status = document.createElement('span')
    status.className = 'reading-status'
    const action = link.querySelector('.text-link span')
    const label = action?.textContent
    const href = link.getAttribute('href')
    const row = link.querySelector('.related-action') || link
    row.append(status)
    return { link, href, status, action, label }
  })

  return items => {
    for (const { link, href, status, action, label } of entries) {
      const item = items.find(entry => entry.id === link.dataset.readingId)
      const progress = link.hasAttribute('data-readable') && item?.progress
      const resume = progress ? (french ? 'Reprendre à ' + progress + ' %' : 'Resume at ' + progress + '%') : ''
      const saved = item?.saved ? (french ? 'Enregistré' : 'Saved') : ''
      status.textContent = [saved, !action && resume].filter(Boolean).join(' · ')
      if (action) action.textContent = resume || label
      link.setAttribute('href', href + (progress ? '#mds-resume' : ''))
    }
  }
}

function articleTools(tools, update) {
  const { post: id, url: path } = tools.dataset
  const article = tools.closest('article')
  const title = article.querySelector('h1').textContent.trim()
  const prose = article.querySelector('.mds-content')
  const bookmark = tools.querySelector('.bookmark')
  const resume = tools.querySelector('.resume')
  const french = article.lang === 'fr'
  const updateLinks = readingLinks(french)
  let remember, position, timer
  let finished = false

  function edit(library) {
    let item = library.items.find(item => item.id === id)
    if (!item) {
      item = { id, saved: 0, progress: 0, updated: 0 }
      library.items.push(item)
    }
    return Object.assign(item, { title, path })
  }

  bookmark.addEventListener('click', () => update(library => {
    const item = edit(library)
    item.saved = item.saved ? 0 : Date.now()
  }))

  function flush() {
    if (!timer) return
    clearTimeout(timer)
    timer = null
    const { distance, fraction } = readingPosition(prose)
    if (distance < 300 || fraction < .05 || !remember || finished) return
    const percent = Math.round(fraction * 100)
    finished = percent >= 99
    if (finished ? !position : percent <= position) return
    update(library => {
      if (!library.remember) return false
      const item = edit(library)
      item.progress = finished ? 0 : Math.max(percent, item.progress)
      item.updated = Date.now()
    })
  }

  async function jump() {
    // The feature image above the text can move its start on a slow connection.
    const cover = article.querySelector('.mds-feature-image')
    const initialY = window.scrollY
    await Promise.all([document.fonts.ready, cover?.decode().catch(() => {})])
    if (!position || Math.abs(window.scrollY - initialY) > 5) return
    const { distance, top } = readingPosition(prose)
    if (distance <= 0) return
    prose.tabIndex = -1
    prose.focus({ preventScroll: true })
    window.scrollTo({ top: window.scrollY + top + distance * position / 100, behavior: 'instant' })
  }

  // Locked previews can be bookmarked but never count as a completed article.
  if (resume) {
    resume.addEventListener('click', jump)
    window.addEventListener('scroll', () => {
      if (!remember || finished) return
      clearTimeout(timer)
      timer = setTimeout(flush, 350)
    }, { passive: true })
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flush()
    })
  }

  let first = true
  return library => {
    updateLinks(library.items)
    const item = library.items.find(item => item.id === id)
    bookmark.setAttribute('aria-pressed', String(Boolean(item?.saved)))
    if (!resume) return
    remember = library.remember
    position = item?.progress || 0
    // Keep the header height stable while reading. Offer resume on the next visit.
    if (first || !position) resume.hidden = !position
    resume.querySelector('span').textContent = position + (french ? ' %' : '%')
    if (first && location.hash === '#mds-resume' && position) {
      history.replaceState(history.state, '', location.pathname + location.search)
      jump()
    }
    first = false
  }
}

function dashboard(section, update) {
  const filters = section.querySelector('.reading-filters')
  const list = section.querySelector('ul')
  const more = section.querySelector('.library-more')
  const previewSize = 3
  const template = section.querySelector('template')
  const remember = section.querySelector('input')
  const french = document.documentElement.lang.startsWith('fr')
  let filter = 'progress'
  let expanded = false

  for (const button of filters.children) {
    button.addEventListener('click', () => {
      filter = button.dataset.filter
      expanded = false
      update()
    })
  }
  more.addEventListener('click', () => {
    expanded = !expanded
    update()
    if (expanded) list.children[previewSize]?.querySelector('a').focus()
  })
  remember.addEventListener('change', () => {
    if (!update(library => { library.remember = remember.checked })) remember.checked = !remember.checked
  })

  function row(item, index) {
    const entry = template.content.firstElementChild.cloneNode(true)
    const link = entry.querySelector('a')
    link.href = item.path + (item.progress ? '#mds-resume' : '')
    entry.querySelector('.entry-title').textContent = item.title
    const meter = entry.querySelector('.entry-progress')
    meter.hidden = !item.progress
    if (item.progress) {
      meter.querySelector('progress').value = item.progress
      meter.querySelector('span').textContent = item.progress + (french ? ' %' : '%')
    }
    const remove = entry.querySelector('button')
    remove.title = remove.dataset[filter]
    remove.setAttribute('aria-label', remove.title + ' · ' + item.title)
    remove.addEventListener('click', () => {
      const previousFilter = filter
      if (update(library => {
        const current = library.items.find(entry => entry.id === item.id)
        if (current) current[filter] = 0
      })) {
        const next = previousFilter === filter ? list.children[index] || list.lastElementChild : null
        const target = next?.querySelector('button') || filters.querySelector('[aria-pressed=true]:enabled') || remember
        target.focus()
      }
    })
    return entry
  }

  return ({ items, remember: enabled }) => {
    remember.checked = enabled
    filters.hidden = !items.length
    section.querySelector('.library-empty').hidden = Boolean(items.length)
    if (items.length && !items.some(item => item[filter])) {
      filter = filter === 'progress' ? 'saved' : 'progress'
      expanded = false
    }
    for (const button of filters.children) {
      const field = button.dataset.filter
      const count = items.filter(item => item[field]).length
      button.disabled = !count
      button.setAttribute('aria-pressed', String(filter === field))
      button.querySelector('span').textContent = count
    }
    const sortBy = filter === 'saved' ? 'saved' : 'updated'
    const entries = items.filter(item => item[filter]).sort((a, b) => b[sortBy] - a[sortBy])
    more.hidden = entries.length <= previewSize
    if (more.hidden) expanded = false
    more.setAttribute('aria-expanded', String(expanded))
    more.textContent = expanded ? more.dataset.collapse : more.dataset.expand
    list.replaceChildren(...(expanded ? entries : entries.slice(0, previewSize)).map(row))
  }
}
