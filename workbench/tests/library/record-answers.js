'use strict'
// Makes answers-5.41.json anew: the same questions, answered by the solver and the strategy of the inputs folder. Needed when the solver tells more or something else than before.
//   EMW_INPUTS=<folder> node tests/library/record-answers.js
const fs = require('node:fs'), path = require('node:path'), { Real } = require('./study-helpers.js'), FILE = path.join(__dirname, 'answers-5.41.json')

;(async () => {
  const solver = new Real(), out = []
  for (const { wire } of JSON.parse(fs.readFileSync(FILE, 'utf8'))) out.push({ wire, reply: await solver.ask({ args: ['--live541'], wire }) })
  fs.writeFileSync(FILE, '[' + out.map((x) => JSON.stringify(x)).join(',\n') + ']\n'); console.log(out.length + ' answers of build ' + out[0].reply.build)
})()
