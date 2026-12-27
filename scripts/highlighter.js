import hljs from 'highlight.js/lib/common'
import swift from 'highlight.js/lib/languages/swift'

hljs.registerLanguage('swift', swift)

export function highlight(block) {
  const language = [...block.classList].find(name => name.startsWith('language-'))?.slice(9)
  if (language && hljs.getLanguage(language)) hljs.highlightElement(block)
}
