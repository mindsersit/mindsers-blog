const archive = document.querySelector('.article-archive')
if (archive) {
  const page = archive.querySelector('.archive-page .archive-list')
  const rows = [...page.querySelectorAll('.archive-entry')]
  if (rows.length) groupYears(page, rows)

  // Keep the native Ghost page and pagination if a query failed or the route changed.
  const index = archive.querySelector('#archive-index')?.content
  const entries = [...(index?.querySelectorAll('.archive-entry') || [])]
  if (entries.length && entries.length === Number(archive.dataset.total) && Number(archive.dataset.limit) > 0) {
    setupArchive(archive, entries)
  }
}

function yearOf(row) {
  return row.querySelector('time').dateTime.slice(0, 4)
}

function groupYears(list, rows) {
  const groups = document.createDocumentFragment()
  let year, column
  for (const row of rows) {
    const current = yearOf(row)
    if (year !== current) {
      year = current
      const group = document.createElement('section')
      const heading = document.createElement('h2')
      heading.textContent = year
      column = document.createElement('div')
      group.append(heading, column)
      groups.append(group)
    }
    row.querySelector('.archive-title').setAttribute('aria-level', '3')
    const date = row.querySelector('time')
    date.textContent = date.textContent.replace(/,?\s+\d{4}$/, '')
    column.append(row)
  }
  list.replaceChildren(groups)
}

function duration(minutes) {
  if (!(minutes > 0)) return ''
  if (minutes <= 5) return '5'
  if (minutes <= 10) return '10'
  if (minutes <= 15) return '15'
  return 'long'
}

function setupArchive(root, entries) {
  const filters = root.querySelector('.archive-filters')
  const original = root.querySelector('.archive-page')
  const results = root.querySelector('.archive-results')
  const count = filters.querySelector('.archive-count')
  const reset = filters.querySelector('.archive-reset')
  const year = filters.querySelector('[name=year]')
  const time = filters.querySelector('[name=time]')
  const topics = new Map()
  const records = entries.map(row => {
    const slugs = []
    for (const tag of row.querySelectorAll('[data-topic]')) {
      const slug = tag.dataset.topic
      if (!slug) continue
      if (!topics.has(slug)) topics.set(slug, { name: tag.textContent.trim(), count: 0 })
      topics.get(slug).count++
      slugs.push(slug)
      if (tag.hidden) tag.remove()
    }
    const minutes = parseInt(row.querySelector('.duration').textContent, 10)
    return { row, slugs, year: yearOf(row), time: duration(minutes) }
  })
  for (const value of new Set(records.map(post => post.year))) year.add(new Option(value, value))
  for (const option of [...time.options]) {
    if (option.value && !records.some(post => post.time === option.value)) option.remove()
  }

  const limit = Number(root.dataset.limit)
  const pager = results.querySelector('nav')
  const previous = pager.querySelector('[rel=prev]')
  const next = pager.querySelector('[rel=next]')
  const language = document.querySelector('.archive-links a[lang]')
  const originalPath = location.pathname
  const archivePath = originalPath.replace(/page\/\d+\/$/, '')
  const picker = filters.querySelector('.archive-topics')
  const setTopic = setupTopics(picker, topics, root.lang, slug => change('topic', slug))

  function render() {
    const url = new URL(location.href)
    const params = url.searchParams
    const topic = topics.has(params.get('topic')) ? params.get('topic') : ''
    setTopic(topic)
    for (const select of [year, time]) {
      select.value = params.get(select.name) || ''
      if (select.selectedIndex < 0) select.selectedIndex = 0
      select.closest('label').classList.toggle('active', Boolean(select.value))
    }
    const filtered = Boolean(topic || year.value || time.value)
    const matches = records.filter(record =>
      (!topic || record.slugs.includes(topic)) &&
      (!year.value || record.year === year.value) &&
      (!time.value || record.time === time.value))
    const total = matches.length
    const singular = total === 1 || (root.lang === 'fr' && total === 0)
    count.textContent = total + (singular ? ' article' : ' articles')
    reset.hidden = !filtered
    original.hidden = filtered
    results.hidden = !filtered
    const alternate = new URL(language.href)
    alternate.search = ''
    // The other language may not have this topic, year or reading time.
    for (const [name, value] of [['topic', topic], ['time', time.value], ['year', year.value]]) {
      if (value) alternate.searchParams.set(name, value)
      else params.delete(name)
    }
    language.href = alternate.href
    const pages = Math.ceil(total / limit)
    const requested = Number(params.get('p'))
    const current = Number.isInteger(requested) && requested > 0 && requested <= pages ? requested : 1
    if (!filtered || current === 1) params.delete('p')
    if (url.href !== location.href) history.replaceState(history.state, '', url)
    if (!filtered) return

    const slice = matches.slice((current - 1) * limit, current * limit)
    groupYears(results.querySelector('.archive-list'), slice.map(post => post.row.cloneNode(true)))
    results.querySelector('.no-post').hidden = total > 0
    pager.hidden = pages < 2
    pager.querySelector('span').textContent = current + ' / ' + pages
    for (const [link, number] of [[previous, current - 1], [next, current + 1]]) {
      link.hidden = number < 1 || number > pages
      if (link.hidden) {
        link.removeAttribute('href')
        continue
      }
      const target = new URL(url)
      if (number === 1) target.searchParams.delete('p')
      else target.searchParams.set('p', number)
      link.href = target.href
    }
  }

  function change(name, value) {
    const url = new URL(location.href)
    url.pathname = archivePath
    url.searchParams.delete('p')
    if (!name) {
      for (const field of ['topic', 'time', 'year']) url.searchParams.delete(field)
    } else if (value) url.searchParams.set(name, value)
    else url.searchParams.delete(name)
    // Clearing from a numbered Ghost page must fetch the first page's real rows.
    if (!['topic', 'time', 'year'].some(field => url.searchParams.has(field)) && originalPath !== archivePath) {
      location.assign(url)
      return
    }
    if (url.href !== location.href) history.pushState(null, '', url)
    render()
  }

  for (const select of [year, time]) select.addEventListener('change', () => change(select.name, select.value))
  reset.addEventListener('click', () => {
    change()
    picker.querySelector('summary').focus()
  })
  pager.addEventListener('click', event => {
    const link = event.target.closest('a')
    if (!link || event.button || event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return
    event.preventDefault()
    history.pushState(null, '', link.href)
    render()
    count.focus({ preventScroll: true })
    filters.scrollIntoView({ block: 'start' })
  })
  window.addEventListener('popstate', render)
  render()
  filters.hidden = false
}

function setupTopics(picker, topics, language, choose) {
  const trigger = picker.querySelector('summary')
  const label = trigger.querySelector('span')
  const all = label.textContent
  const search = picker.querySelector('input')
  const list = picker.querySelector('.topic-options')
  const empty = picker.querySelector('p')
  const pinned = new Set(['coding', 'business', 'coffee', 'finance'])
  const labels = new Map([
    ['business', language === 'fr' ? 'Business & carrière' : 'Business & careers'],
    ['lastweeksfinds', language === 'fr' ? 'Trouvailles de la semaine' : 'Last week’s finds'],
    ['ios', 'iOS'], ['nodejs', 'Node.js'], ['php', 'PHP'], ['html', 'HTML'], ['es6', 'ES6'],
  ])
  const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const sorted = [...topics].sort(([a, x], [b, y]) =>
    Number(pinned.has(b)) - Number(pinned.has(a)) || y.count - x.count || x.name.localeCompare(y.name, language))
  for (const [slug, topic] of sorted) {
    const button = document.createElement('button')
    button.type = 'button'
    button.value = slug
    const name = topic.name || slug
    topic.label = labels.get(slug) || (name === name.toLowerCase() ? name.charAt(0).toUpperCase() + name.slice(1) : name)
    button.textContent = topic.label
    button.dataset.search = normalize(topic.label + ' ' + name + ' ' + slug)
    const total = document.createElement('span')
    total.textContent = topic.count
    button.append(total)
    list.append(button)
  }
  const buttons = [...list.children]

  function find() {
    const query = normalize(search.value.trim())
    // Keep a single tab stop in the list. Arrow keys move between visible topics.
    for (const button of buttons) {
      button.hidden = Boolean(query && !button.dataset.search?.includes(query))
      button.tabIndex = -1
    }
    const first = buttons.find(button => !button.hidden)
    if (first) first.tabIndex = 0
    empty.hidden = Boolean(first)
    list.scrollTop = 0
  }

  function close() {
    picker.open = false
    trigger.focus()
  }
  search.addEventListener('input', find)
  // Reset before opening. The asynchronous toggle event can follow the first keystroke.
  trigger.addEventListener('click', () => {
    if (picker.open) return
    search.value = ''
    find()
  })
  picker.addEventListener('toggle', () => {
    if (picker.open && !list.contains(document.activeElement)) search.focus({ preventScroll: true })
  })
  list.addEventListener('click', event => {
    const button = event.target.closest('button')
    if (!button) return
    choose(button.value)
    close()
  })
  picker.addEventListener('keydown', event => {
    if (!picker.open) return
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const visible = [search, ...buttons.filter(button => !button.hidden)]
      const index = visible.indexOf(event.target) + (event.key === 'ArrowDown' ? 1 : -1)
      visible[(index + visible.length) % visible.length].focus()
    } else if (event.key === 'Enter' && event.target === search && search.value.trim()) {
      buttons.find(button => !button.hidden)?.click()
    }
  })
  for (const type of ['click', 'focusin']) {
    document.addEventListener(type, event => {
      if (picker.open && !picker.contains(event.target)) picker.open = false
    })
  }
  picker.hidden = !topics.size
  return slug => {
    label.textContent = topics.get(slug)?.label || all
    trigger.classList.toggle('active', Boolean(slug))
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.value === slug))
  }
}
