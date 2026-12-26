// The part "Charts & explorer" of the study library. Its place in the page is ready; what stands in it is built next.
import { el } from './kit.js'

/** frame: { tell, online, goTo(page), go(part, what), part(name) } from library.js. A part is { node, show?(yes), update?(state), open?(what), close?() }. */
export function createExplorer() {
  return { node: el('p', { class: 'empty' }, 'Strategy charts and the walk through a hand will stand here. This part is still being built.') }
}
