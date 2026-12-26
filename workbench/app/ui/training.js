// The parts "Training" and "Progress" of the study library. Their places in the page are ready; what stands in them is built next.
import { el } from './kit.js'

export function createTraining() {
  return { node: el('p', { class: 'empty' }, 'Questions to practise with will stand here. This part is still being built.') }
}

export function createProgress() {
  return { node: el('p', { class: 'empty' }, 'What you have learned from training and reviews will stand here. This part is still being built.') }
}
