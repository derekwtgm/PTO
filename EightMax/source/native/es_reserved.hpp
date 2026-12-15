#pragma once
// 5.36: reserved tables. The growable strategy tables of the multiway engine (MW::vals, delta, rows, hkeys, hrow,
// touched) were std::pmr::vector in 5.35. Growing a vector allocates the new block while the old one is still live,
// so the arena (ScratchBudget, es_memory.hpp) had to hold old + new capacity at once: training stopped at about a
// third of its memory limit while the table itself was far smaller than the limit (first-integration tree, 2048 MiB:
// stopped at 731,132 deals with a 1157 MiB table).
//
// ReservedTable<T> keeps the same contiguous element layout (T[] at data(), size() elements) but, when its memory
// resource is a ScratchBudget with a finite limit, it reserves address space once (Linux: mmap PROT_NONE with
// MAP_NORESERVE; Windows: VirtualAlloc MEM_RESERVE) and commits pages at the end of the range when it grows
// (mprotect PROT_READ|PROT_WRITE; VirtualAlloc MEM_COMMIT). Growth never copies and never needs old + new memory.
// Values are never changed by the container: every element is written by the caller exactly as with the vector,
// so serialization and every numeric result are identical.
//
// Charging rule (the no-regression guarantee): a reserved table never charges the ScratchBudget more than the bytes
// the 5.35 vector would hold after the same calls (capacity() * sizeof(T); 5.35 charged that plus 64 bytes of
// allocator allowance, and old + new during a reallocation). A growth first tries a geometric step (committed + 1/8,
// at least one 64 KiB granule), capped at that vector size, then exactly the elements needed. The charge covers every
// element the table can use (usable elements = charged bytes / sizeof(T)); the pages are committed page-rounded, so
// the committed bytes exceed the charge by less than one page per table. Hence, with the same calls and the same
// other arena allocations, the arena never holds more than 5.35's at the same point, and every training 5.35 completes
// also completes, with the same state.
//
// Fallback (5.35 behaviour): when the resource is not a ScratchBudget, the limit is unbounded, the reservation fails,
// or EIGHTMAX_RESERVED_TABLES=0 is set, the table allocates from the resource like std::pmr::vector (same growth
// policy as libstdc++: push_back/resize grow to size + max(size, added); reserve and assign allocate exactly), so
// it charges old + new during a reallocation exactly as 5.35 did. A table that would outgrow its reservation (only
// possible when the arena limit is raised after the reservation, above RESERVE_MAX, or with the test mode
// EIGHTMAX_RESERVED_TABLES=small) moves to the fallback (relocation: one copy, as a 5.35 reallocation).
// capacity() reports the 5.35 vector capacity and changes only when the growth succeeded (strong guarantee).
#include <algorithm>
#include <atomic>
#include <cstddef>
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <memory_resource>
#include <new>
#include <type_traits>
#include <utility>
#ifdef _WIN32
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#else
#include <sys/mman.h>
#include <unistd.h>
#endif
#include "es_memory.hpp"

namespace emres {
constexpr size_t RESERVE_MAX = 65536ULL << 20;   // memoryMiBMax of the API (64 GiB): the largest range one table reserves
constexpr size_t GRANULE = 64u << 10;            // reservation and commit step (the Windows allocation granularity)
inline size_t pageBytes() {
  static const size_t p = [] {
#ifdef _WIN32
    SYSTEM_INFO si; GetSystemInfo(&si); return si.dwPageSize ? (size_t)si.dwPageSize : (size_t)4096;
#else
    const long v = sysconf(_SC_PAGESIZE); return v > 0 ? (size_t)v : (size_t)4096;
#endif
  }();
  return p;
}
inline size_t roundUp(size_t x, size_t to) { return x % to ? x + (to - x % to) : x; }
// EIGHTMAX_RESERVED_TABLES=0 selects the 5.35 vector behaviour (comparisons and tests); =fail simulates a failed
// reservation (the fallback path); =small (tests only) reserves just the first growth, so later growth relocates
// to the fallback; anything else (or unset) reserves.
inline int mode() {
  static const int m = [] { const char *v = std::getenv("EIGHTMAX_RESERVED_TABLES"); if (!v || !*v) return 1; if (!std::strcmp(v, "0")) return 0; if (!std::strcmp(v, "fail")) return 2; if (!std::strcmp(v, "small")) return 3; return 1; }();
  return m;
}
// Process-wide diagnostics (reported by mw_info and mwcli --capabilities; never part of a result).
struct Stats { std::atomic<size_t> reservedBytes{0}, committedBytes{0}, committedPeak{0}, reservations{0}, fallbacks{0}, relocations{0}, rollbacks{0}; };
inline Stats &stats() { static Stats s; return s; }
inline void *reserve(size_t bytes) {
  if (mode() == 2) return nullptr;
#ifdef _WIN32
  return VirtualAlloc(nullptr, bytes, MEM_RESERVE, PAGE_NOACCESS);
#else
  void *p = mmap(nullptr, bytes, PROT_NONE, MAP_PRIVATE | MAP_ANONYMOUS | MAP_NORESERVE, -1, 0);
  return p == MAP_FAILED ? nullptr : p;
#endif
}
inline bool commit(void *p, size_t bytes) {
#ifdef _WIN32
  return VirtualAlloc(p, bytes, MEM_COMMIT, PAGE_READWRITE) == p;
#else
  return mprotect(p, bytes, PROT_READ | PROT_WRITE) == 0;
#endif
}
// Returns committed pages to the reservation (rollback of a growth that is undone).
inline void decommit(void *p, size_t bytes) {
#ifdef _WIN32
  VirtualFree(p, bytes, MEM_DECOMMIT);
#else
  mprotect(p, bytes, PROT_NONE); madvise(p, bytes, MADV_DONTNEED);
#endif
}
inline void release(void *p, size_t bytes) {
  if (!p) return;
#ifdef _WIN32
  (void)bytes; VirtualFree(p, 0, MEM_RELEASE);
#else
  munmap(p, bytes);
#endif
}
} // namespace emres

template <class T> class ReservedTable {
  static_assert(std::is_trivially_copyable_v<T> && std::is_trivially_destructible_v<T>, "reserved tables hold plain records");
  std::pmr::memory_resource *res_;
  ScratchBudget *budget_;          // res_ when it is a ScratchBudget (charge-only accounting), else null
  T *p_ = nullptr;
  size_t n_ = 0, cap_ = 0;         // elements in use; elements usable (charged in reserved mode, allocated in heap mode)
  size_t vcap_ = 0;                // the capacity a std::pmr::vector would have after the same calls (capacity())
  size_t reserved_ = 0;            // bytes of reserved address space (0: none)
  size_t committed_ = 0;           // bytes committed (reserved mode; page multiple)
  size_t charged_ = 0;             // bytes charged to budget_ (reserved mode): <= vcap_ * sizeof(T), <= committed_
  bool heap_ = false;              // p_ came from res_->allocate (the 5.35 behaviour)
  void dropReservation() noexcept {
    emres::release(p_, reserved_);
    if (budget_) budget_->refund(charged_);
    emres::stats().reservedBytes.fetch_sub(reserved_); emres::stats().committedBytes.fetch_sub(committed_);
    reserved_ = committed_ = charged_ = 0;
  }
  void freeAll() noexcept {
    if (reserved_) dropReservation();
    else if (heap_ && p_) res_->deallocate(p_, cap_ * sizeof(T), alignof(T));
    p_ = nullptr; n_ = cap_ = vcap_ = reserved_ = committed_ = charged_ = 0; heap_ = false;
  }
  void noteCommitted(size_t add) {
    auto &s = emres::stats(); const size_t now = s.committedBytes.fetch_add(add) + add;
    size_t hi = s.committedPeak.load(); while (hi < now && !s.committedPeak.compare_exchange_weak(hi, now)) {}
  }
  bool tryReserve(size_t needBytes) {
    if (!budget_ || emres::mode() == 0 || budget_->limitBytes() == SIZE_MAX) return false;
    size_t want = emres::mode() == 3 ? std::max(needBytes, emres::GRANULE) : std::max(std::min(budget_->limitBytes(), emres::RESERVE_MAX), needBytes);
    if (want > SIZE_MAX - emres::GRANULE) return false;
    want = emres::roundUp(want, emres::GRANULE);
    void *q = emres::reserve(want);
    if (!q) { emres::stats().fallbacks.fetch_add(1); return false; }
    p_ = static_cast<T *>(q); reserved_ = want; committed_ = charged_ = 0; cap_ = 0;
    emres::stats().reservations.fetch_add(1); emres::stats().reservedBytes.fetch_add(want);
    return true;
  }
  // Makes the table usable for at least needBytes (reserved mode) and charges at most vecBytes (the 5.35 vector's
  // bytes after this call; >= needBytes). Strong guarantee: throws std::bad_alloc with nothing changed.
  void commitTo(size_t needBytes, size_t vecBytes) {
    const size_t pg = emres::pageBytes();
    const size_t step = std::min(reserved_, emres::roundUp(std::max(needBytes, committed_ + std::max(committed_ / 8, emres::GRANULE)), emres::GRANULE));
    const size_t first = std::max(needBytes, std::min(step, vecBytes));
    const size_t targets[2] = {first, needBytes};
    for (int i = 0; i < 2; i++) {
      const size_t target = targets[i];
      if (i == 1 && target == first) break;
      const size_t end = std::min(reserved_, emres::roundUp(target, pg));
      if (!budget_->tryCharge(target - charged_)) continue;
      if (end > committed_ && !emres::commit(reinterpret_cast<char *>(p_) + committed_, end - committed_)) { budget_->refund(target - charged_); continue; }
      if (end > committed_) { noteCommitted(end - committed_); committed_ = end; }
      charged_ = target; cap_ = charged_ / sizeof(T);
      return;
    }
    throw std::bad_alloc();
  }
  // 5.35 growth (std::pmr::vector): allocate the new block, copy, free the old one. Strong guarantee.
  void heapTo(size_t newCap, bool keep) {
    T *q = static_cast<T *>(res_->allocate(newCap * sizeof(T), alignof(T)));
    if (keep && n_) std::memcpy(static_cast<void *>(q), static_cast<const void *>(p_), n_ * sizeof(T));
    if (reserved_) { dropReservation(); emres::stats().relocations.fetch_add(1); }   // leaving a reservation that is too small
    else if (heap_ && p_) res_->deallocate(p_, cap_ * sizeof(T), alignof(T));
    p_ = q; cap_ = newCap; heap_ = true;
  }
  // The capacity libstdc++'s vector reports after a call that needs `need` elements: exact for reserve and assign,
  // size + max(size, added) for push_back and resize. Reported by capacity() (tableCapacityBytes of the training line,
  // the same number as 5.35's in both modes); the pages actually committed are committedBytes().
  size_t vectorCapacity(size_t need, int policy) const {
    if (need <= vcap_) return vcap_;
    size_t c = need;
    if (policy == 1) { const size_t added = need - n_; c = n_ + std::max(n_, added); if (c < need || c > max_size()) c = need; }
    return c;
  }
  // policy 0: exact (reserve, assign); 1: geometric (push_back, resize) as libstdc++ does. vcap_ changes only on success.
  void growTo(size_t need, int policy, bool keep) {
    const size_t v = vectorCapacity(need, policy);
    if (need <= cap_) { vcap_ = v; return; }
    if (need > max_size()) throw std::bad_alloc();
    const size_t needBytes = need * sizeof(T);
    if (!heap_ && (reserved_ || (!p_ && tryReserve(needBytes))) && needBytes <= reserved_) { commitTo(needBytes, v * sizeof(T)); vcap_ = v; return; }
    size_t newCap = need;
    if (policy == 1) { const size_t added = need - n_; newCap = n_ + std::max(n_, added); if (newCap < need || newCap > max_size()) newCap = need; }
    heapTo(newCap, keep); vcap_ = v;
  }
public:
  using value_type = T; using size_type = size_t; using reference = T &; using const_reference = const T &;
  using iterator = T *; using const_iterator = const T *; using pointer = T *; using const_pointer = const T *;
  explicit ReservedTable(std::pmr::memory_resource *r = std::pmr::get_default_resource()) : res_(r), budget_(dynamic_cast<ScratchBudget *>(r)) {}
  ReservedTable(const ReservedTable &) = delete;
  ReservedTable &operator=(const ReservedTable &) = delete;
  ~ReservedTable() { freeAll(); }
  std::pmr::memory_resource *resource() const noexcept { return res_; }
  size_t size() const noexcept { return n_; }
  bool empty() const noexcept { return n_ == 0; }
  size_t capacity() const noexcept { return vcap_; }   // as std::pmr::vector (5.35); usable elements: cap_
  static constexpr size_t max_size() noexcept { return (SIZE_MAX / 2) / sizeof(T); }
  T *data() noexcept { return p_; }
  const T *data() const noexcept { return p_; }
  T *begin() noexcept { return p_; }
  T *end() noexcept { return p_ + n_; }
  const T *begin() const noexcept { return p_; }
  const T *end() const noexcept { return p_ + n_; }
  T &operator[](size_t i) noexcept { return p_[i]; }
  const T &operator[](size_t i) const noexcept { return p_[i]; }
  T &back() noexcept { return p_[n_ - 1]; }
  const T &back() const noexcept { return p_[n_ - 1]; }
  // Committed pages are kept on shrink and clear (5.35 kept vector capacity the same way).
  void clear() noexcept { n_ = 0; }
  void reserve(size_t c) { growTo(c, 0, true); }
  void resize(size_t c) { resize(c, T()); }
  void resize(size_t c, const T &v) {
    if (c > n_) { const T x = v; growTo(c, 1, true); std::fill(p_ + n_, p_ + c, x); }
    n_ = c;
  }
  void assign(size_t c, const T &v) { const T x = v; growTo(c, 0, false); std::fill_n(p_, c, x); n_ = c; }
  void push_back(const T &v) { const T x = v; if (n_ == cap_) growTo(n_ + 1, 1, true); else if (n_ == vcap_) vcap_ = vectorCapacity(n_ + 1, 1); p_[n_++] = x; }
  void swap(ReservedTable &o) noexcept {
    std::swap(res_, o.res_); std::swap(budget_, o.budget_); std::swap(p_, o.p_); std::swap(n_, o.n_); std::swap(cap_, o.cap_); std::swap(vcap_, o.vcap_);
    std::swap(reserved_, o.reserved_); std::swap(committed_, o.committed_); std::swap(charged_, o.charged_); std::swap(heap_, o.heap_);
  }
  // In-place growth support (MW::grow): true when the table holds (or now made) a reservation that can hold c elements,
  // so growing to c commits pages in place and never relocates; false for the 5.35 vector behaviour (fallback,
  // unlimited budget, failed reservation) and for a reservation too small for c (then MW::grow copies as 5.35 did).
  bool reservedFor(size_t c) {
    if (!reserved_ && (heap_ || p_ || !tryReserve(0))) return false;
    return c <= reserved_ / sizeof(T);
  }
  // Undo of a growth (MW::grow secures two tables; when the second fails the first is rolled back): the reported
  // capacity and, while the table is still in the same reservation, the charge and the committed pages.
  struct Mark { const T *p; size_t cap, vcap, charged, committed, reserved; bool heap; };
  Mark mark() const noexcept { return {p_, cap_, vcap_, charged_, committed_, reserved_, heap_}; }
  void rollback(const Mark &k) noexcept {
    if (reserved_ && !heap_ && k.reserved == reserved_ && k.p == p_ && k.committed <= committed_ && k.charged <= charged_ && k.cap >= n_) {
      if (committed_ > k.committed) { emres::decommit(reinterpret_cast<char *>(p_) + k.committed, committed_ - k.committed); emres::stats().committedBytes.fetch_sub(committed_ - k.committed); committed_ = k.committed; }
      if (budget_) budget_->refund(charged_ - k.charged);
      charged_ = k.charged; cap_ = k.cap; emres::stats().rollbacks.fetch_add(1);
    }
    if (k.vcap >= n_) vcap_ = k.vcap;
  }
  // Diagnostics.
  bool reservedMode() const noexcept { return reserved_ != 0; }
  bool heapMode() const noexcept { return heap_; }
  size_t reservedBytes() const noexcept { return reserved_; }
  size_t committedBytes() const noexcept { return reserved_ ? committed_ : heap_ ? cap_ * sizeof(T) : 0; }
  size_t chargedBytes() const noexcept { return reserved_ ? charged_ : heap_ ? cap_ * sizeof(T) : 0; }
};
