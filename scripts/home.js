const dialog = document.getElementById('breaktime')
if (dialog?.showModal) {
  const trigger = document.querySelector('.coffee-trigger')
  const shuffle = dialog.querySelector('.shuffle')
  const choices = [...dialog.querySelectorAll('.choices button')]
  const stories = document.getElementById('coffee-stories').content.children
  const queues = choices.map(() => [])

  // Assign each article to the shortest break that fits, using Ghost's reading time.
  for (const story of stories) {
    const minutes = parseInt(story.querySelector('.duration').textContent, 10)
    const index = choices.findIndex(button => minutes > 0 && minutes <= Number(button.value))
    if (index !== -1) queues[index].push(story)
  }

  let selected = queues.findIndex(queue => queue.length)
  function suggest(index) {
    selected = index
    choices.forEach((button, i) => button.setAttribute('aria-pressed', i === index))
    const [story] = queues[index]
    dialog.querySelector('.suggestion').replaceChildren(story.cloneNode(true))
    dialog.querySelector('a').href = story.dataset.url
    shuffle.hidden = queues[index].length < 2
  }

  function openPicker() {
    if (dialog.open) return
    suggest(selected)
    dialog.showModal()
    choices[selected].focus({ preventScroll: true })
  }

  if (selected !== -1) {
    trigger.hidden = false
    trigger.addEventListener('click', openPicker)
    choices.forEach((button, index) => {
      button.disabled = !queues[index].length
      button.addEventListener('click', () => suggest(index))
    })
    shuffle.addEventListener('click', () => {
      const queue = queues[selected]
      queue.push(queue.shift())
      suggest(selected)
    })
    dialog.querySelector('.close').addEventListener('click', () => dialog.close())
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close()
    })

    function openFromHash() {
      if (location.hash === '#pause') openPicker()
    }
    window.addEventListener('hashchange', openFromHash)
    openFromHash()
  }
}
