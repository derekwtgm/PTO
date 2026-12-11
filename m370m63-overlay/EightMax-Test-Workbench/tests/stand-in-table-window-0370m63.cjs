'use strict';
// 0.37.0 Milestone 6.3: a STAND-IN for the simulator's table window (desktop/testtable/EightMaxTestTable.exe), so a test can run the real
// simulator fixture (tools/test-table-035.cjs) on any system without opening a window. It speaks the window's line protocol on stdin / stdout:
// 'ready' with its client box when it starts, 'shown' for every frame, 'moved' / 'resize' / 'minimized' and an 'applied' trace for move,
// minimize, restore and activate, 'describe', and 'closed' when the fixture closes it. It shows nothing and takes no input: no window, no
// screen, no mouse, no keyboard. tests/fixture-buffers-0370m63.test.cjs gives it to the fixture as --exe (a .cjs window program is started
// with the fixture's own Node).
//   node tests/stand-in-table-window-0370m63.cjs --table 1 --x 8 --y 8 --width 800   (the arguments the fixture passes to the window)
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d; };
const table = Number(arg('table', '1')), t0 = Date.now(); let x = Number(arg('x', '0')), y = Number(arg('y', '0')), w = Number(arg('width', '800')), h = Math.round(w / 1.6);
const send = (o, then) => { try { process.stdout.write(JSON.stringify({ ...o, t: Date.now() - t0 }) + '\n', then); } catch (e) { if (then) then(); } };
const client = () => ({ x, y, w, h });
const applied = (m, cmd, minimized) => send({ type: 'trace', what: 'applied', seq: m.seq, cmd, minimized });
send({ type: 'ready', hwnd: '0x' + ((process.pid % 65536) * 256 + table).toString(16).toUpperCase(), pid: process.pid, client: client(), dpi: 96, controls: {} });
let buf = '', minimized = false;
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => { buf += d; let k; while ((k = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, k); buf = buf.slice(k + 1); handle(line); } });
process.stdin.on('end', () => process.exit(0));
function handle(line) {
  // a frame line carries the whole picture (PNG, base64); only its header is read
  const f = /^\{"type":"frame","rev":(\d+),"w":(\d+),"h":(\d+)/.exec(line.slice(0, 120));
  if (f) { if (!minimized) send({ type: 'shown', rev: Number(f[1]), w: Number(f[2]), h: Number(f[3]) }); return; }
  let m; try { m = JSON.parse(line); } catch (e) { return; }
  switch (m.type) {
    case 'close': send({ type: 'closed' }, () => process.exit(0)); return;
    case 'move': minimized = false; x = Number(m.x); y = Number(m.y); if (m.w) { w = Number(m.w); h = Math.round(w / 1.6); } send({ type: 'moved', x, y }); send({ type: 'resize', w, h }); applied(m, 'move', false); return;
    case 'minimize': minimized = true; send({ type: 'minimized' }); applied(m, 'minimize', true); return;
    case 'restore': minimized = false; applied(m, 'restore', false); return;
    case 'activate': minimized = false; applied(m, 'activate', false); return;
    case 'describe': send({ type: 'describe', client: client(), controls: {}, wager: '' }); return;
    default: return;
  }
}
