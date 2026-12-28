// Ghost supplies tier amounts in hundredths of the major currency unit.
const plans = document.querySelectorAll('.plan-container[data-monthly]')
let commonMonths = null
for (const plan of plans) {
  const monthly = Number(plan.dataset.monthly)
  const yearly = Number(plan.dataset.yearly)
  const saved = monthly * 12 - yearly
  const label = plan.querySelector('.plan-saving')
  const months = monthly > 0 && yearly > 0 ? saved / monthly : 0
  if (commonMonths === null) commonMonths = months
  if (months !== commonMonths) commonMonths = 0
  if (!label || !(saved > 0 && yearly > 0) || !/^[a-z]{3}$/i.test(plan.dataset.currency)) continue
  const format = new Intl.NumberFormat('fr', {
    style: 'currency', currency: plan.dataset.currency, minimumFractionDigits: 0,
  })
  label.textContent = format.format(saved / 100) + ' d’économie'
  label.hidden = false
}

const offer = document.querySelector('.mds-plan-switch small')
if (offer && Number.isInteger(commonMonths) && commonMonths > 0) {
  offer.textContent = commonMonths + (commonMonths === 1 ? ' mois offert' : ' mois offerts')
  offer.hidden = false
}

// Ghost handles the clicks and animation. Mirror its state for keyboard and screen reader users.
document.querySelectorAll('.support-page .kg-toggle-card').forEach((card, index) => {
  const button = card.querySelector('.kg-toggle-card-icon')
  const question = card.querySelector('.kg-toggle-heading-text')
  const answer = card.querySelector('.kg-toggle-content')
  if (!button || !question || !answer) return
  const id = 'support-faq-' + index
  question.id ||= id + '-question'
  answer.id ||= id + '-answer'
  button.setAttribute('aria-labelledby', question.id)
  button.removeAttribute('aria-label')
  button.setAttribute('aria-controls', answer.id)
  function sync() {
    const open = card.dataset.kgToggleState === 'open'
    button.setAttribute('aria-expanded', String(open))
    answer.inert = !open
  }
  sync()
  new MutationObserver(sync).observe(card, { attributes: true, attributeFilter: ['data-kg-toggle-state'] })
})
