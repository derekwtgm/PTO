'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.2 (one-table memory slope): what a multi-table gameplay run keeps of its evidence.
 *
 * keepEvidenceFrames(entry)  the frames of an unconfirmed input's evidence record are encoded as PNG when the record is made - lossless, the
 *                            same pixels the evidence files always held (about 8 KB instead of width x height x 4 bytes: 1.5 MB at
 *                            800 x 500, 2.4 MB at 1000 x 625) - and the raw frames are let go. Until now every record the run collected
 *                            (up to 40) kept its two raw frames to the end of the run (a table keeps the frames of its latest four records;
 *                            the run kept the records of every table it retired). Windows CI run 47751370319, one-table cash: the array
 *                            buffers that survive a full collection rose by 3.05 MB at each of the five unconfirmed inputs (to 39 MB).
 *                            A frame that cannot be encoded keeps its raw copy (evidence first). Nothing else in a run reads the frames.
 * evidencePng(entry, k)      the PNG bytes of frame k ('before' / 'after') for the evidence files written at the end of the run: the bytes
 *                            made when the record was taken, or - for a record without them - encoded now (as before).
 * DIAG_KEEP                  events the diagnostics recorder of a multi-table run keeps in memory (was 50 000; see below).
 */
const path = require('path');
const IC = require(path.join(__dirname, '..', 'src', 'image-codec.js')), FP = require(path.join(__dirname, '..', 'src', 'frame-pool.js'));

function keepEvidenceFrames(entry) {
  const im = entry && entry.rec && entry.rec.images; if (!im) return entry;
  const png = {}; let all = true;
  for (const k of ['before', 'after']) { if (!im[k]) continue; try { png[k] = Buffer.from(IC.encodePng(im[k])); } catch (e) { all = false; } }
  // 0.37.0 M6.3: the record's references to its frames are dropped with them (a pooled raw frame returns to the frame pool)
  entry.png = png; if (all) { FP.unref(im.before); FP.unref(im.after); entry.rec.images = null; }
  return entry;
}
function evidencePng(entry, k) {
  const png = entry && entry.png && entry.png[k]; if (png) return png;
  const img = entry && entry.rec && entry.rec.images && entry.rec.images[k]; return img ? Buffer.from(IC.encodePng(img)) : null;
}
/**
 * The diagnostics recorder of a multi-table run kept up to 50 000 events - about 6.5 a second, roughly 520 bytes each, so a 10- or
 * 20-minute run kept every event it recorded (3 900 / 7 800 events; 2 to 4 MB, growing for the whole run), while the only reader of the
 * events is the failure dump, which writes the LAST 1 500 (lifecycle-acceptance diagnosticsDump). 2 000 keeps every event that dump writes;
 * the counts, failure totals and repeat episodes are kept separately and are unchanged.
 */
const DIAG_KEEP = 2000;

module.exports = { keepEvidenceFrames, evidencePng, DIAG_KEEP };
