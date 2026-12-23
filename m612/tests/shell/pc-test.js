'use strict'
// Runs "Test this PC" for real, through the service, with one dashboard open, and prints the report. No other program
// should be busy meanwhile.   node pc-test.js [quick|long] [folder for the report]
const fs = require('node:fs'), path = require('node:path')
const { WINE, programFolder, Service } = require('./helpers.js')
const [length = 'quick', out] = process.argv.slice(2)

;(async () => {
  const s = await Service.start({ app: programFolder() }), stream = await s.stream()
  await s.good('/api/check/run', { length })
  await stream.when('started', (v) => v.check.state === 'running')
  let said = ''
  for (;;) {
    const { check } = await stream.when('next', (v) => v.check.text !== said, 60000), text = check.text.replace(/, .* left\.$/, '.')
    if (text !== said.replace(/, .* left\.$/, '.')) console.log((100 * check.progress).toFixed(0).padStart(3) + ' %  ' + text)
    said = check.text
    if (check.state !== 'running') break
  }
  const report = (await s.get('/api/check/report')).json
  console.log('\n' + (WINE ? 'Windows files under Wine' : 'Linux') + '\n\n' + report.readable.join('\n'))
  if (out) { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, stream.last.check.result.file), JSON.stringify(report, null, 2) + '\n') }
  s.send({ op: 'quit' }); const { code } = await s.ended
  console.log('\nThe service ended with code ' + code)
  process.exitCode = report.ok && code === 0 ? 0 : 1
})()
