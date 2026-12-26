'use strict'
// Writes into a store until somebody ends it by force (store.test.js). Tells before each step what it is going to do, and after it that it is on the disk.
//   node writer.js <folder> <seed>
const path = require('node:path'), { LIBRARY, Luck } = require('./helpers.js'), { Store } = require(path.join(LIBRARY, 'store.js'))
const [, , dir, seed] = process.argv, luck = new Luck(Number(seed)), tell = (x) => new Promise((r) => process.stdout.write(JSON.stringify(x) + '\n', r))

;(async () => {
  const store = new Store({ dir, name: 'hands', saveMs: 1 })
  await tell({ start: store.count, problem: store.problem })
  for (let n = 1; ; n++) {
    const steps = [], ids = store.list().map((e) => e.id)
    for (let i = 1 + luck.below(12); i > 0; i--) {
      const what = luck.below(10), id = ids.length ? luck.of(ids) : null, text = 'x'.repeat(luck.below(n % 3 ? 3000 : 4e6))
      if (what < 5 || !id) steps.push({ id: store.put({ n, seed, text }), n }); else if (what < 9) { if (store.change(id, { n, text })) steps.push({ id, n }) } else if (store.remove([id])) steps.push({ id, n: 0 })
    }
    await tell({ will: steps, big: n % 3 === 0 }); await store.flush()
    if (store.problem && !/cut off|damaged/.test(store.problem)) throw new Error(store.problem)
    await tell({ done: n })
  }
})()
