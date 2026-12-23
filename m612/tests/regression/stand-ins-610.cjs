// Only for m610/browser.cjs of the 6.10 preview, on a computer without Windows: Chromium takes the place of Microsoft
// Edge, and Wine starts mwcli.exe. The test, the 6.10 program and its page stay unchanged.
'use strict'
const Module = require('node:module'), child = require('node:child_process')
const load = Module._load, execFile = child.execFile
Module._load = function (name, parent, ...rest) {
  if (name !== 'playwright-core' || !/m610\/browser\.cjs$/.test(parent?.filename)) return load.call(this, name, parent, ...rest)
  const { chromium } = load.call(this, 'playwright', parent, ...rest)
  return { chromium: { launch: ({ channel, ...options }) => chromium.launch(options) } }
}
child.execFile = (file, args, ...rest) => file.endsWith('.exe') ? execFile(process.env.STAND_IN_WINE, [file, ...args], ...rest) : execFile(file, args, ...rest)
