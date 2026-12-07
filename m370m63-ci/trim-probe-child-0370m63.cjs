'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.3 - working-set trim probe, child process (CI diagnosis only; never part of the package).
 * One behaviour per process, chosen by argv[2]; every child holds its memory for --seconds and exits by itself:
 *   idle     allocate 48 MB, write every page once, then do nothing but a 1 s timer
 *   touch    allocate 48 MB, write one byte of every 4 KB page every 2 s (the whole allocation stays recently used)
 *   churn    keep 24 MB, and allocate and drop a 1.6 MB buffer 5 times a second (the size and rate of one table's captured frames)
 *   heap     keep about 40 MB of small JS objects, and allocate 2 MB of short-lived objects a second (a V8 heap without large buffers)
 * Every 10 s the child prints one JSON line: its own process.memoryUsage() (rss is the working set on Windows). */
const kind = process.argv[2] || 'idle', seconds = Number(process.argv[3] || 900), MB = 1048576, t0 = Date.now();
let keep = null, sink = 0;
if (kind === 'idle' || kind === 'touch') { keep = Buffer.alloc(48 * MB); for (let i = 0; i < keep.length; i += 4096) keep[i] = 1; }
if (kind === 'churn') { keep = Buffer.alloc(24 * MB); for (let i = 0; i < keep.length; i += 4096) keep[i] = 1; }
if (kind === 'heap') { keep = []; for (let i = 0; i < 400000; i++) keep.push({ a: i, b: 'x' + i, c: [i, i + 1] }); }
if (kind === 'touch') setInterval(() => { for (let i = 0; i < keep.length; i += 4096) keep[i] = (keep[i] + 1) & 255; }, 2000);
if (kind === 'churn') setInterval(() => { const b = Buffer.allocUnsafeSlow(1600000); b.fill(7); sink += b[12345]; }, 200);
if (kind === 'heap') setInterval(() => { let a = []; for (let i = 0; i < 20000; i++) a.push({ i, s: 'y' + i }); sink += a.length; a = null; }, 1000);
setInterval(() => { const m = process.memoryUsage(); process.stdout.write(JSON.stringify({ kind, pid: process.pid, t: Date.now() - t0, rssMB: +(m.rss / MB).toFixed(1), heapMB: +(m.heapUsed / MB).toFixed(1), externalMB: +(m.external / MB).toFixed(1) }) + '\n'); }, 10000);
setTimeout(() => process.exit(0), seconds * 1000);
