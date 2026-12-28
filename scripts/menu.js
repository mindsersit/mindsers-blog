import './preferences.js'

const menu = document.getElementById('menu')
const toggle = document.querySelector('.menu-toggle')
const topics = menu.querySelector('.topics')
const mobile = window.matchMedia('(max-width: 960px)')

function setMenu(open) {
  toggle.setAttribute('aria-expanded', String(open))
  menu.hidden = mobile.matches && !open
  if (!open) topics.open = false
}

toggle.hidden = false
setMenu(false)
toggle.addEventListener('click', () => {
  setMenu(menu.hidden)
  if (!menu.hidden) topics.querySelector('summary').focus()
})
mobile.addEventListener('change', () => setMenu(false))
document.addEventListener('click', event => {
  if (toggle.contains(event.target)) return
  if (!topics.contains(event.target)) topics.open = false
  if (!menu.contains(event.target) || event.target.closest('a')) setMenu(false)
})
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return
  if (topics.open) {
    topics.open = false
    topics.querySelector('summary').focus()
  } else if (mobile.matches && !menu.hidden) {
    setMenu(false)
    toggle.focus()
  }
})
document.addEventListener('focusin', event => {
  if (!topics.contains(event.target)) topics.open = false
  if (!menu.contains(event.target) && event.target !== toggle) setMenu(false)
})

const banner = document.querySelector('.cookie-consent')
if (banner) {
  const settings = document.querySelector('.cookie-settings')
  const key = 'cookie-consent'
  let choice
  try {
    choice = sessionStorage.getItem(key)
  } catch {
    // Storage can be disabled. Keep the choice in memory for this page.
  }

  function enableScripts() {
    for (const placeholder of document.querySelectorAll('script[cookie-consent][type="text/plain"]')) {
      const script = document.createElement('script')
      script.async = false
      for (const { name, value } of placeholder.attributes) {
        if (name !== 'type' && name !== 'cookie-consent') script.setAttribute(name, value)
      }
      script.textContent = placeholder.textContent
      placeholder.replaceWith(script)
    }
  }

  function choose(value) {
    const revoke = choice === 'allow-all' && value === 'deny-all'
    choice = value
    try {
      sessionStorage.setItem(key, value)
    } catch {
      // The next page will ask again.
    }
    banner.hidden = true
    if (value === 'allow-all') enableScripts()
    if (revoke) location.reload()
  }

  settings.addEventListener('click', () => {
    banner.hidden = false
    banner.querySelector('.deny-all').focus()
  })
  banner.querySelector('.allow-all').addEventListener('click', () => choose('allow-all'))
  banner.querySelector('.deny-all').addEventListener('click', () => choose('deny-all'))
  if (choice === 'allow-all') enableScripts()
  else if (choice !== 'deny-all') banner.hidden = false
}

// Keep submission and email verification with Ghost, including the selected newsletters.
const choices = [...document.querySelectorAll('.newsletter-form input[type="checkbox"][data-members-newsletter]')]
if (choices.length) {
  function checkSelection() {
    choices[0].setCustomValidity(choices.some(input => input.checked) ? '' : 'Choisis au moins une newsletter.')
  }
  choices.forEach(input => input.addEventListener('change', checkSelection))
  checkSelection()
}
