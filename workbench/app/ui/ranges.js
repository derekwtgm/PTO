// The part "Ranges" of the study library. Its place in the page is ready; what stands in it is built next.
import { el } from './kit.js'

export function createRanges() {
  return { node: el('p', { class: 'empty' }, 'Your own ranges of starting hands will stand here. This part is still being built.') }
}
