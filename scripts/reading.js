// Use the same start and end points for the scroll bar and the saved position.
export function readingPosition(prose) {
  const { top, height } = prose.getBoundingClientRect()
  const distance = height - window.innerHeight
  return { top, distance, fraction: distance > 0 ? -top / distance : 0 }
}

function validArticle(item) {
  if (!item || typeof item.id !== 'string' || !item.id || typeof item.title !== 'string' || !item.title) return false
  if (typeof item.path !== 'string' || !item.path.startsWith('/')) return false
  try {
    const url = new URL(item.path, location.origin)
    return url.origin === location.origin && url.pathname === item.path
  } catch {
    return false
  }
}

export function readLibrary(key) {
  const raw = localStorage.getItem(key)
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    // A damaged record should not prevent the next bookmark.
  }
  const items = Array.isArray(data?.items) ? data.items.filter(validArticle) : []
  for (const item of items) {
    if (!Number.isSafeInteger(item.saved) || item.saved < 0) item.saved = 0
    if (!Number.isInteger(item.progress) || item.progress < 1 || item.progress > 99) item.progress = 0
    if (!Number.isSafeInteger(item.updated)) item.updated = 0
  }
  return { remember: data?.remember !== false, items: items.filter(item => item.saved || item.progress) }
}

export function writeLibrary(key, library) {
  // Keep the 20 most recent positions. Bookmarks stay until the reader removes them.
  let positions = 0
  library.items.sort((a, b) => b.updated - a.updated)
  library.items = library.items.filter(item => {
    if (item.progress && ++positions > 20) item.progress = 0
    return item.saved || item.progress
  })
  localStorage.setItem(key, JSON.stringify(library))
}
