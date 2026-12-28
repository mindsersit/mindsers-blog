const root = document.documentElement
const key = root.dataset.preferencesKey
const dialog = document.getElementById('reading-preferences')
const trigger = document.querySelector('.preferences-button')

function syncControls() {
  const values = (root.dataset.reading || '').split(' ')
  dialog.querySelector('form').reset()
  for (const input of dialog.querySelectorAll('input[type="radio"]')) {
    if (values.includes(input.value)) input.checked = true
  }
}

function restore() {
  try {
    const saved = localStorage.getItem(key)
    if (saved) root.dataset.reading = saved
    else delete root.dataset.reading
    if (dialog?.open) syncControls()
  } catch {
    // When storage is unavailable, keep any adjustments made on this page.
  }
}

if (key) {
  // Keep the palette in sync on pages without the preferences dialog, too.
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) restore()
  })
  window.addEventListener('pageshow', event => {
    if (event.persisted) restore()
  })
}

if (trigger && dialog?.showModal) {
  const form = dialog.querySelector('form')
  const choices = [...form.querySelectorAll('input[type="radio"]')]
  const [notice, warning] = form.querySelectorAll('.preferences-info span')

  function save() {
    // Only store overrides. Resetting returns to the publication and OS defaults.
    const options = choices.filter(input => input.checked && !input.defaultChecked)
    const value = options.map(input => input.value).join(' ')
    if (value) root.dataset.reading = value
    else delete root.dataset.reading
    try {
      if (value) localStorage.setItem(key, value)
      else localStorage.removeItem(key)
      notice.hidden = false
      warning.hidden = true
    } catch {
      notice.hidden = true
      warning.hidden = false
    }
  }

  trigger.hidden = false
  trigger.addEventListener('click', () => {
    syncControls()
    dialog.showModal()
  })
  form.addEventListener('change', save)
  form.querySelector('.preferences-reset').addEventListener('click', () => {
    form.reset()
    save()
  })
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close()
  })
}
