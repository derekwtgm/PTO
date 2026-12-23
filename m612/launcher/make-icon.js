#!/usr/bin/env node
// Draws launcher/icon.ico from app/ui/icon.svg: node launcher/make-icon.js
// Only needed after the drawing changed. Uses the Chromium of Playwright, so the icon looks as it does in the dashboard.
'use strict'
const fs = require('node:fs'), path = require('node:path')
const { chromium } = require('playwright')

const SVG = path.join(__dirname, '../app/ui/icon.svg'), ICO = path.join(__dirname, 'icon.ico')
const SIZES = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]
const PNG_FROM = 96     // smaller sizes are stored as plain bitmaps, which every Windows function can read

/** One image as a 32-bit bitmap the way icons want it: bottom row first, BGRA, then an empty 1-bit mask. */
function bitmap(size, rgba) {
  const head = Buffer.alloc(40), pixels = Buffer.alloc(size * size * 4), mask = Buffer.alloc(Math.ceil(size / 32) * 4 * size)
  head.writeUInt32LE(40, 0); head.writeInt32LE(size, 4); head.writeInt32LE(size * 2, 8)
  head.writeUInt16LE(1, 12); head.writeUInt16LE(32, 14); head.writeUInt32LE(pixels.length + mask.length, 20)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const from = (y * size + x) * 4, to = ((size - 1 - y) * size + x) * 4
    pixels[to] = rgba[from + 2]; pixels[to + 1] = rgba[from + 1]; pixels[to + 2] = rgba[from]; pixels[to + 3] = rgba[from + 3]
  }
  return Buffer.concat([head, pixels, mask])
}

async function main() {
  const url = 'data:image/svg+xml;base64,' + fs.readFileSync(SVG).toString('base64')
  const browser = await chromium.launch(), page = await browser.newPage()
  const images = []
  for (const size of SIZES) {
    const { rgba, png } = await page.evaluate(async ({ url, size }) => {
      const image = new Image(); image.src = url; await image.decode()
      const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size }), context = canvas.getContext('2d')
      context.drawImage(image, 0, 0, size, size)
      return { rgba: Array.from(context.getImageData(0, 0, size, size).data), png: canvas.toDataURL('image/png').split(',')[1] }
    }, { url, size })
    images.push({ size, data: size >= PNG_FROM ? Buffer.from(png, 'base64') : bitmap(size, rgba) })
  }
  await browser.close()

  const head = Buffer.alloc(6 + 16 * images.length)
  head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4)
  let offset = head.length
  images.forEach(({ size, data }, i) => {
    const at = 6 + 16 * i
    head[at] = head[at + 1] = size % 256        // 0 means 256
    head.writeUInt16LE(1, at + 4); head.writeUInt16LE(32, at + 6)
    head.writeUInt32LE(data.length, at + 8); head.writeUInt32LE(offset, at + 12)
    offset += data.length
  })
  fs.writeFileSync(ICO, Buffer.concat([head, ...images.map((i) => i.data)]))
  console.log(path.basename(ICO) + ': ' + SIZES.join(', ') + ' pixels, ' + offset + ' bytes')
}

main().catch((error) => { console.error(error); process.exit(1) })
