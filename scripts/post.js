for (const image of document.querySelectorAll('.kg-gallery-image img')) {
  const { width, height } = image
  const w = Number(image.getAttribute('width')) || image.naturalWidth || width
  const h = Number(image.getAttribute('height')) || image.naturalHeight || height
  if (w && h) image.closest('.kg-gallery-image').style.flex = (w / h) + ' 1 0%'
}

for (const video of document.querySelectorAll('.kg-embed-card iframe[src*="youtube"]')) {
  video.closest('.kg-embed-card').classList.add('kg-embed-video')
}

// Keep ordinary posts light. Code stays readable if this optional module fails.
const blocks = document.querySelectorAll('pre > code[class*="language-"]')
if (blocks.length) {
  import('./highlighter.js')
    .then(({ highlight }) => blocks.forEach(highlight))
    .catch(error => console.warn('Syntax highlighting unavailable', error))
}
