/* EightMax Test Workbench 0.37.0 Milestone 6.3: FRAME POOL - captured frames in reusable memory.
 *
 * Why (Milestone 6.2 report, sections 4.5-4.8): a one-table 10-minute run failed the harness's memory slope in 3 of 10 runs of each final
 * run. One of the three parts of that slope was the captured frames in flight: every capture arrived as PNG -> base64 -> JSON, was
 * decoded into five or six large buffers (about 3 MB per 800 x 500 frame) and was then left to the garbage collector, so the external
 * memory a 5-second sample caught swung between about 27 and 58 MB. With the raw frame route (raw-capture.js) a frame arrives as pixels
 * and is read straight into memory taken from this pool; when nobody holds the frame any more its memory goes back to the pool and the
 * next capture of the same size reuses it. The memory in flight is then the frames that are really held, not the garbage between two
 * collections.
 *
 * Ownership. acquire() returns an image {width, height, data: Uint8ClampedArray} holding ONE reference (the caller's). Whoever keeps the
 * image beyond the step that captured it takes its own reference (ref, or swap for a field that replaces an older image) and drops it
 * later (unref). When the count reaches zero the buffer is DETACHED (ArrayBuffer.prototype.transfer moves its memory to a new
 * ArrayBuffer for the free list): every view of the old one - the image's data and any subarray made from it - becomes empty, so a
 * reference that was kept without ref() reads nothing at all (loudly: recognition refuses an empty frame) and can never read the pixels
 * of a later frame. A runtime without transfer() never reuses a buffer (the pool then only counts). Images that did not come from a pool
 * (PNG decoding, tests) are plain objects: ref/unref/swap ignore them.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WorkbenchFramePool = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const POOLED = typeof Symbol === 'function' ? Symbol.for('eightmax.frame-pool.record') : '__eightmaxFramePool';
  const CAN_DETACH = typeof ArrayBuffer !== 'undefined' && typeof ArrayBuffer.prototype.transfer === 'function';
  const MB = 1048576;
  class FramePool {
    /** o: maxFreePerSize (free buffers kept per byte size, default 8), maxFreeBytes (all free buffers together, default 96 MB), name. */
    constructor(o = {}) {
      this.o = { maxFreePerSize: 8, maxFreeBytes: 96 * MB, name: 'frames', ...o };
      this.free = new Map();
      this.st = { acquired: 0, allocated: 0, allocatedMB: 0, reused: 0, released: 0, recycled: 0, droppedOnRelease: 0, outstanding: 0, peakOutstanding: 0, outstandingBytes: 0, peakOutstandingMB: 0, freeBuffers: 0, freeBytes: 0, extraUnref: 0, detachFailures: 0 };
    }
    /** A new image whose pixels the caller writes; the caller holds its one reference. */
    acquire(width, height) {
      if (!(Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0 && width * height <= 64 * MB)) throw new Error('frame size out of range: ' + width + 'x' + height);
      const bytes = width * height * 4, list = this.free.get(bytes); let ab = null;
      if (list && list.length) { ab = list.pop(); this.st.reused++; this.st.freeBuffers--; this.st.freeBytes -= bytes; if (!list.length) this.free.delete(bytes); }
      else { ab = new ArrayBuffer(bytes); this.st.allocated++; this.st.allocatedMB = +(this.st.allocatedMB + bytes / MB).toFixed(2); }
      const img = { width, height, data: new Uint8ClampedArray(ab) };
      Object.defineProperty(img, POOLED, { value: { pool: this, refs: 1, bytes }, enumerable: false, configurable: false, writable: false });
      this.st.acquired++; this.st.outstanding++; this.st.outstandingBytes += bytes;
      if (this.st.outstanding > this.st.peakOutstanding) this.st.peakOutstanding = this.st.outstanding;
      const mb = +(this.st.outstandingBytes / MB).toFixed(2); if (mb > this.st.peakOutstandingMB) this.st.peakOutstandingMB = mb;
      return img;
    }
    _recycle(img, rec) {
      this.st.outstanding--; this.st.outstandingBytes -= rec.bytes; this.st.released++;
      let moved = null;
      if (CAN_DETACH) { try { moved = img.data.buffer.transfer(); } catch (e) { this.st.detachFailures++; moved = null; } }
      if (!moved || moved.byteLength !== rec.bytes) { this.st.droppedOnRelease++; return; }
      const list = this.free.get(rec.bytes) || [];
      if (list.length < this.o.maxFreePerSize && this.st.freeBytes + rec.bytes <= this.o.maxFreeBytes) { list.push(moved); this.free.set(rec.bytes, list); this.st.freeBuffers++; this.st.freeBytes += rec.bytes; this.st.recycled++; }
      else this.st.droppedOnRelease++;
    }
    /** Drops every free buffer (they are garbage collected); held frames are not affected. */
    trim() { const n = this.st.freeBuffers; this.free.clear(); this.st.freeBuffers = 0; this.st.freeBytes = 0; return n; }
    /** Counters (measurement): frames in flight now and at most, allocations, reuse. */
    stats() { return { name: this.o.name, canDetach: CAN_DETACH, ...this.st, outstandingMB: +(this.st.outstandingBytes / MB).toFixed(2), freeMB: +(this.st.freeBytes / MB).toFixed(2) }; }
  }
  const recordOf = (img) => (img && typeof img === 'object' ? img[POOLED] || null : null);
  /** One more reference to a pooled image (no effect on other images). Returns the image. */
  function ref(img) { const r = recordOf(img); if (r && r.refs > 0) r.refs++; return img; }
  /** Drops one reference; the last one returns the memory to its pool and detaches the image. True when a reference was dropped. */
  function unref(img) {
    const r = recordOf(img); if (!r) return false;
    if (r.refs <= 0) { r.pool.st.extraUnref++; return false; }
    r.refs--; if (r.refs === 0) r.pool._recycle(img, r); return true;
  }
  /** For a field that replaces the image it held: takes a reference to the new one, then drops the old one. Returns the new image. */
  function swap(oldImg, newImg) { if (oldImg === newImg) return newImg; ref(newImg); unref(oldImg); return newImg; }
  /** True when the image still has its pixels (a released pooled image has none). */
  function live(img) { return !!(img && img.data && img.width > 0 && img.height > 0 && img.data.length === img.width * img.height * 4); }
  function pooled(img) { return !!recordOf(img); }
  function refsOf(img) { const r = recordOf(img); return r ? r.refs : null; }
  /** A plain copy that no pool owns (evidence that outlives the frame). */
  function copy(img) { if (!live(img)) throw new Error('frame released or invalid'); return { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) }; }
  /** The process-wide pool of captured frames (frames of one size are interchangeable). */
  const shared = new FramePool({ name: 'captured frames' });
  return { FramePool, ref, unref, swap, live, pooled, refsOf, copy, shared, CAN_DETACH };
});
