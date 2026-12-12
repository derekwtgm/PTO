const { chromium } = require('playwright'), path = require('path'), url = require('url');
(async () => {
  const PAGE = process.argv[2], FILE = process.argv[3];
  const b = await chromium.launch(), p = await (await b.newContext()).newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(url.pathToFileURL(path.join(PAGE, 'START.html')).href); await p.click('#sa-nav');
  await p.setInputFiles('#sa-hands-file', FILE); await p.waitForTimeout(3000);
  const n = await p.evaluate(() => { const f = document.getElementById('sa-hands-file').files; return f.length ? f[0].name + ' ' + f[0].size : 'no file'; });
  console.log('input:', n, '| status:', await p.textContent('#sa-status'), '| errors:', errs.slice(0, 3));
  await b.close();
})();
