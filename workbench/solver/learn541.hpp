// EightMax 5.41: how the strategy is learned (external-sampling Monte Carlo CFR, later rounds count more). Used by train541.cpp and by the checks.
#pragma once
#include <array>
#include <atomic>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <memory>
#include <mutex>
#include <string>
#include <immintrin.h>
#include <sys/mman.h>
#include <thread>
#include "prizes541.hpp"
namespace em541 {

inline double seconds() { using namespace std::chrono; return duration<double>(steady_clock::now().time_since_epoch()).count(); }
inline int threads() { const char* e = std::getenv("THREADS"); return e ? std::atoi(e) : int(std::thread::hardware_concurrency()); }
template <class F> void parallel(F f) { std::vector<std::thread> v; for (int i = 0; i < threads(); i++) v.emplace_back(f, i); for (auto& t : v) t.join(); }
[[noreturn]] inline void fail(const std::string& s) { std::fprintf(stderr, "%s\n", s.c_str()); std::exit(1); }

/** The stored strengths of all kinds of flops and turns, in memory (the shipped file holds the same four tables). */
struct Tables {
  std::vector<uint16_t> flopRow, turnRow; std::vector<uint8_t> flop, turn;
  Tables() : flopRow(FLOP_SETS, 0xffff), turnRow(TURN_SETS, 0xffff), flop(size_t(FLOPS) * LINE), turn(size_t(TURNS) * LINE) {}
  Strengths view() const { return { flopRow.data(), turnRow.data(), flop.data(), turn.data() }; }
  bool load(const std::string& name) { FILE* f = std::fopen(name.c_str(), "rb"); if (!f) return false; const bool ok = std::fread(flopRow.data(), 2, FLOP_SETS, f) == FLOP_SETS && std::fread(turnRow.data(), 2, TURN_SETS, f) == TURN_SETS && std::fread(flop.data(), 1, flop.size(), f) == flop.size() && std::fread(turn.data(), 1, turn.size(), f) == turn.size(); std::fclose(f); return ok; }
  bool save(const std::string& name) const { FILE* f = std::fopen(name.c_str(), "wb"); if (!f) return false; const bool ok = std::fwrite(flopRow.data(), 2, FLOP_SETS, f) == FLOP_SETS && std::fwrite(turnRow.data(), 2, TURN_SETS, f) == TURN_SETS && std::fwrite(flop.data(), 1, flop.size(), f) == flop.size() && std::fwrite(turn.data(), 1, turn.size(), f) == turn.size(); return std::fclose(f) == 0 && ok; }
};

/** What is learned about one situation: for each group of hands the regrets of the choices, behind them (apart, because they are needed at other times) the sums of the shares.
 *  Only the choices that exist there take room: mask has a bit for each of them, wide is how many they are. */
struct Block {
  float* x = nullptr; int groups = 0, number = -1, wide = 0; uint8_t mask = 0;
  Block() = default;
  Block(float* at, int s) : x(at), groups(groupsIn(s)), number(s), wide(0), mask(choices(s)) { wide = bits(mask); }
  explicit operator bool() const { return x != nullptr; }
  float* regret(int g) const { return x + g * wide; }
  float* used(int g) const { return x + (groups + g) * wide; }
  int place(int a) const { return bits(mask & ((1u << a) - 1)); }                                                     // where a choice stands in a row
  float of(const float* row, int a) const { return mask >> a & 1 ? row[place(a)] : 0; }
};
/** Room is taken only for situations that come up, when they have come up more often than "patience" says. The fuller the memory, the more often that must be; what was hardly ever met is forgotten again (tidy).
 *  Until a situation has room, what was learned about the most similar one is played there. A long run never stops because of a full memory. The file can be continued. */
struct Memory {
  static constexpr int UNIT = 8, LARGEST = 2 * CLASSES * ACTIONS;                                                     // room is given in pieces of 8 numbers
  std::unique_ptr<std::atomic<int32_t>[]> at; float* cell; std::atomic<int64_t> count{0}; int64_t most; std::mutex lock[64]; double minutes = 0, deals = 0, visits = 0, start = .3; int patience = 0;      // at, count: in pieces; at: below 0 = no room yet, -1 - times it came up
  explicit Memory(double gigabytes = 0) : at(new std::atomic<int32_t>[SITUATIONS]) {
    for (int s = 0; s < SITUATIONS; s++) at[size_t(s)].store(-1, std::memory_order_relaxed);
    const char* e = std::getenv("GIGABYTES"); most = std::min<int64_t>(2000000000, int64_t((gigabytes > 0 ? gigabytes : e ? std::atof(e) : 9) * 1e9 / (UNIT * sizeof(float))));
    void* p = mmap(nullptr, bytes(most), PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS | MAP_NORESERVE, -1, 0); if (p == MAP_FAILED) fail("no memory"); madvise(p, bytes(most), MADV_HUGEPAGE); cell = static_cast<float*>(p);
  }
  Memory(const Memory&) = delete;
  ~Memory() { if (file) munmap(file, inFile); else munmap(cell, bytes(most)); }
  void* file = nullptr; size_t inFile = 0;
  /** Looks into a file without loading it, only for reading: so a strategy can be written while the learning goes on and needs the main memory for itself. */
  bool view(const std::string& name) {
    FILE* f = std::fopen(name.c_str(), "rb"); if (!f) return false; char m[8]; double head[5];
    bool ok = std::fread(m, 1, 8, f) == 8 && !std::memcmp(m, "EM541M4\n", 8) && std::fread(head, 8, 5, f) == 5 && int(head[4]) == SITUATIONS && std::fread(at.get(), 4, SITUATIONS, f) == SITUATIONS;
    const size_t first = 48 + size_t(SITUATIONS) * 4; if (ok) { inFile = first + bytes(int64_t(head[3])); ok = !std::fseek(f, 0, SEEK_END) && size_t(std::ftell(f)) >= inFile; } if (!ok) { std::fclose(f); return false; }
    munmap(cell, bytes(most)); file = mmap(nullptr, inFile, PROT_READ, MAP_SHARED, fileno(f), 0); std::fclose(f); if (file == MAP_FAILED) fail("cannot map the memory");
    cell = reinterpret_cast<float*>(static_cast<char*>(file) + first); minutes = head[0]; deals = head[1]; visits = head[2]; count = int64_t(head[3]); return true;
  }
  static size_t bytes(int64_t pieces) { return size_t(pieces) * UNIT * sizeof(float); }
  static int size(int s) { return (2 * groupsIn(s) * bits(choices(s)) + UNIT - 1) / UNIT; }
  float* where(int64_t piece) const { return cell + piece * UNIT; }
  Block block(int s) { const int32_t v = at[size_t(s)].load(std::memory_order_acquire); return { where(v >= 0 ? v : add(s, 0)), s }; }
  /** The same with patience. nothing: a place for one situation, with a copy of what is played there until it has room. What is written there does not count. weight: of this visit. */
  Block block(int s, float* nothing, float weight, uint64_t& bare, int more = 1) {      // more: so many times as patient
    const int32_t v = at[size_t(s)].load(std::memory_order_acquire); if (v >= 0) return { where(v), s };
    const int64_t left = most - count.load(std::memory_order_relaxed); const int need = more * (left > most / 2 ? patience : left > most / 4 ? patience * 4 : left > most / 10 ? patience * 16 : patience * 64);
    if (-1 - v >= need && left > 64 * LARGEST / UNIT) return { where(add(s, weight)), s };
    int32_t was = v; at[size_t(s)].compare_exchange_strong(was, v - 1); bare += more == 1; const Block b(nothing, s); std::memset(nothing, 0, size_t(2 * b.groups * b.wide) * sizeof(float));
    if (const Block y = similar(s, b.mask)) std::memcpy(nothing, y.x, size_t(b.groups * b.wide) * sizeof(float)); return b;
  }
  Block find(int s) const { const int32_t v = at[size_t(s)].load(std::memory_order_acquire); return v >= 0 ? Block{ where(v), s } : Block{}; }
  int32_t add(int s, float weight) {
    std::lock_guard<std::mutex> g(lock[s & 63]); int32_t v = at[size_t(s)].load(std::memory_order_acquire); if (v >= 0) return v;
    const int n = size(s); const int64_t x = count.fetch_add(n); if (x + n + 1 > most) fail("the memory is full: raise GIGABYTES");
    // It begins like the most similar situation, but with so small numbers that a few visits of its own count more.
    if (const Block b(where(x), s); weight > 0 && start > 0) if (const Block y = similar(s, b.mask)) for (int i = 0; i < b.groups; i++) {
      const float* r = y.regret(i); float sum = 0; for (int k = 0; k < b.wide; k++) sum += std::max(0.f, r[k]); if (!(sum > 0)) continue;
      const float f = float(start) * weight / sum; for (int k = 0; k < b.wide; k++) b.regret(i)[k] = std::max(r[k] * f, -2 * float(start) * weight);
    }
    at[size_t(s)].store(int32_t(x), std::memory_order_release); return int32_t(x);
  }
  /** The most similar situation that has room and the same choices: one step in one property, the cheapest steps first (the same order as in the file that is shipped, see train541.cpp). */
  Block similar(int s, uint8_t mask) const {
    Block b; const auto look = [&](int x) { const int32_t v = at[size_t(x)].load(std::memory_order_acquire); if (v < 0 || choices(x) != mask) return false; b = Block(where(v), x); return true; };
    const auto step = [&](int unit, int n, int far = 1) { const int d = s / unit % n; for (int k = 1; k <= far; k++) { if (d >= k && look(s - k * unit)) return true; if (d + k < n && look(s + k * unit)) return true; } return false; };
    if (s < PRE) {
      const int risk = s / PRE_CHIPS; if (step(ANTES, DEPTHS) || step(1, ANTES) || step(ANTES, DEPTHS, 3)) return b;
      if (risk) { const int own = (risk - 1) / 2; if (look(s + ((risk - 1) % 2 ? -1 : 1) * PRE_CHIPS) || (own > 0 && look(s - 2 * PRE_CHIPS)) || (own < 2 && look(s + 2 * PRE_CHIPS))) return b; }
      return b;
    }
    const int risk = (s - PRE) / POST_CHIPS, y = (s - PRE) % POST_CHIPS; const bool two = y < POST_TWO; const int first = PRE + risk * POST_CHIPS + (two ? 0 : POST_TWO), in = s - first;
    const auto turn = [&](int unit, int n, int last = 0) { const int d = in / unit % n; if (d > 0 && d != last && look(s - unit)) return true; return d + 1 < n && d + 1 != last && look(s + unit); };      // last: no step across this value
    const int pots = two ? TWO_POTS : MORE_POTS, leads = two ? TWO_LEADS : MORE_LEADS, kind = two ? TWO_KIND : MORE_KIND, parts = FORMS * pots * leads * FACING * (two ? TWO_PLACES : MORE_PLACES);
    if (turn(kind, two ? DEEPS : MORE_DEEPS) || turn(1, ROOMS) || turn(FORMS, pots)) return b;
    if ((risk && look(s - POST_CHIPS)) || (risk + 1 < POST_RISKS && look(s + POST_CHIPS))) return b;
    const int form = in / ROOMS % TEXTURES; for (int far = 1; far < 4; far++) for (int k = 0; k < TEXTURES; k++) if ((k / 4 != form / 4) + 2 * (k % 4 != form % 4) == far && look(s + (k - form) * ROOMS)) return b;
    if (turn(FORMS * pots, leads) || turn(parts, two ? TWO_PARTS : MORE_PARTS, two ? RIVER_TWO : RIVER_MORE) || turn(parts / (two ? TWO_PLACES : MORE_PLACES), two ? TWO_PLACES : MORE_PLACES)) return b;
    return b;
  }
  /** Forgets the situations after the flop that were met least, until the memory is no fuller than this, but none that would be shipped (least: see "write" in train541.cpp). Only while nobody learns.
   *  Before the flop there are few situations, and the rarest of them are the raise wars that wild tables are for (see Learner::wild): they all stay. */
  int64_t tidy(double full = .6, double least = .1) {
    struct One { int32_t from, s; float often; }; std::vector<One> v; for (int s = 0; s < SITUATIONS; s++) if (const int32_t x = at[size_t(s)]; x >= 0) { const Block b(where(x), s); double sum = 0; const float* u = b.used(0); for (int i = 0; i < b.groups * b.wide; i++) sum += u[i]; v.push_back({ x, s, float(sum / b.groups / std::max(minutes, 1e-9)) }); }
    std::vector<std::pair<float, int>> rare; for (const One& x : v) if (x.s >= PRE && x.often < least) rare.push_back({ x.often, size(x.s) }); std::sort(rare.begin(), rare.end()); int64_t keep = count; float cut = 0; for (const auto& x : rare) { if (double(keep) <= full * double(most)) break; keep -= x.second; cut = x.first; } if (cut <= 0 && double(keep) >= double(count)) return 0;
    std::sort(v.begin(), v.end(), [](const One& a, const One& b) { return a.from < b.from; }); int64_t to = 0, gone = 0;
    for (const One& x : v) { if (x.s >= PRE && x.often <= cut) { at[size_t(x.s)] = -1; gone++; continue; } const int n = size(x.s); if (to != x.from) std::memmove(where(to), where(x.from), bytes(n)); at[size_t(x.s)] = int32_t(to); to += n; }
    const int64_t old = count, page = int64_t(2) << 20, a = int64_t(bytes(to)), z = int64_t(bytes(old + 1)), up = std::min(z, (a + page - 1) / page * page), down = std::max(up, z / page * page); char* base = reinterpret_cast<char*>(cell);
    std::memset(base + a, 0, size_t(up - a)); if (down > up) madvise(base + up, size_t(down - up), MADV_DONTNEED); std::memset(base + down, 0, size_t(z - down)); count = to; return gone;      // what is free again must be zero
  }
  double gigabytes() const { return double(bytes(count)) / 1e9; }
  bool save(const std::string& name) const {
    const std::string next = name + ".new"; FILE* f = std::fopen(next.c_str(), "wb"); if (!f) return false; const int64_t n = count; const double head[5] = { minutes, deals, visits, double(n), double(SITUATIONS) };
    bool ok = std::fwrite("EM541M4\n", 1, 8, f) == 8 && std::fwrite(head, 8, 5, f) == 5 && std::fwrite(at.get(), 4, SITUATIONS, f) == SITUATIONS && std::fwrite(cell, bytes(1), size_t(n), f) == size_t(n);
    ok = std::fclose(f) == 0 && ok; if (ok && std::rename(next.c_str(), name.c_str()) == 0) return true; std::remove(next.c_str()); return false;      // the old file stays, and no half of a new one
  }
  bool load(const std::string& name) {
    FILE* f = std::fopen(name.c_str(), "rb"); if (!f) return false; char m[8]; double head[5];
    bool ok = std::fread(m, 1, 8, f) == 8 && std::fread(head, 8, 5, f) == 5 && int(head[4]) == SITUATIONS && std::fread(at.get(), 4, SITUATIONS, f) == SITUATIONS; int64_t n = int64_t(head[3]);
    if (ok && !std::memcmp(m, "EM541M3\n", 8)) {      // the older form, in which each group had room for all choices: it can be continued, too
      std::vector<std::pair<int32_t, int32_t>> v; for (int s = 0; s < SITUATIONS; s++) if (at[size_t(s)] >= 0) v.push_back({ at[size_t(s)], s }); std::sort(v.begin(), v.end()); int64_t seen = 0; std::vector<float> row; n = 0;
      for (const auto& x : v) {
        const Block b(where(n), x.second); if (x.first != seen || n + size(x.second) + 1 > most) { ok = false; break; } row.resize(size_t(2 * b.groups) * ACTIONS); if (!(ok = std::fread(row.data(), 4, row.size(), f) == row.size())) break;
        for (int g = 0; g < 2 * b.groups; g++) for (int a = 0, k = 0; a < ACTIONS; a++) if (b.mask >> a & 1) b.x[g * b.wide + k++] = row[size_t(g) * ACTIONS + size_t(a)];
        at[size_t(x.second)] = int32_t(n); n += size(x.second); seen += b.groups;
      }
    } else ok = ok && !std::memcmp(m, "EM541M4\n", 8) && n + 1 <= most && std::fread(cell, bytes(1), size_t(n), f) == size_t(n);
    std::fclose(f); if (ok) { minutes = head[0]; deals = head[1]; visits = head[2]; count = n; } return ok;
  }
};

/** Complete boards with the groups of all hands, prepared once for many deals. */
struct Boards {
  int count; std::vector<uint8_t> group, form, card; std::vector<uint64_t> used;
  Boards(int n, const Strengths& strength, uint64_t seed) : count(n), group(size_t(n) * 3 * COMBOS), form(size_t(n) * 3), card(size_t(n) * 5), used(size_t(n)) {
    std::atomic<int> todo{0};
    parallel([&](int) {
      em540::Scratch w;
      for (int i; (i = todo++) < count;) {
        Rng r(seed + uint64_t(i) * 7919); uint8_t* c = &card[size_t(i) * 5]; uint64_t u = 0;
        for (int k = 0; k < 5; k++) { int x; do x = r.below(52); while (u >> x & 1); u |= 1ull << x; c[k] = uint8_t(x); }
        used[size_t(i)] = u; Board b; uint8_t* g = &group[size_t(i) * 3 * COMBOS];
        for (int q = 0; q < 2; q++) { b.set(c, q + 3); form[size_t(i) * 3 + size_t(q)] = uint8_t(texture(b)); grouped(b, strength, g + q * COMBOS); }
        b.set(c, 5); form[size_t(i) * 3 + 2] = uint8_t(texture(b)); ended(b, w, g + 2 * COMBOS);
      }
    });
  }
  static void grouped(const Board& b, const Strengths& strength, uint8_t* g) {      // flop or turn
    std::memset(g, 255, COMBOS); const Shape s = strength.shape(b.card, b.n);
    for (int k = 0; k < COMBOS; k++) { const int x = T.first[k], y = T.second[k]; if ((b.used >> x & 1) || (b.used >> y & 1)) continue; g[k] = uint8_t(Strengths::levelOf(s, x, y) * 4 + b.draw(x, y, b.of(x, y))); }
  }
  static void ended(const Board& b, em540::Scratch& w, uint8_t* g) { std::memset(g, 255, COMBOS); const int f = flushSuit(b); em540::ranked(b, w, [&](int k, uint32_t, float x) { g[k] = uint8_t(levelRiver(x, blocks(b, f, T.first[k], T.second[k]))); }); }
};

/** Chips (the big blind is 100) for a depth of the list: any number for which it is the nearest one. where: 0 to 1, from the lower to the upper end. */
inline int stackOf(int depth, double where) {
  const int d = std::clamp(depth, 0, DEPTHS - 1); const double low = d ? std::sqrt(DEPTH[d - 1] * DEPTH[d]) : .6, high = d + 1 < DEPTHS ? std::sqrt(DEPTH[d] * DEPTH[d + 1]) : 330;
  return int(std::lround(100 * low * std::pow(high / low, where)));
}
struct Setup { int seats = 0, dealer = 0, chips[SEATS] = {}; Stakes stakes; double prize[SEATS] = {}; int places = 0; };
inline void antes(Rng& r, Setup& s) { const double a = r.real(); s.stakes = Stakes{ 50, 100, a < .5 ? 10 : a < .62 ? 13 : a < .82 ? 0 : 100, a >= .82, 0 }; }
/** Tables of all kinds for the strategy that counts chips. */
inline Setup anyTable(Rng& r) {
  Setup s; static const int kinds[] = { 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 5, 5, 6, 6, 6, 6, 7, 7, 8, 8, 8, 8, 8 };      // a deal with two players takes a fourth of the time of one with eight, and needs situations of its own
  s.seats = kinds[r.below(31)]; s.dealer = r.below(s.seats);
  static const double often[DEPTHS] = { .5, .7, 1, 1.2, 1.5, 2, 4, 5.5, 6.5, 7, 8, 9, 9, 9, 9, 8, 9, 5.5, 4 }, all = [] { double x = 0; for (double y : often) x += y; return x; }();      // small ones have few situations and are learned quickly
  int base = 0; for (double x = r.real() * all; base < DEPTHS - 1 && x >= often[base]; base++) x -= often[base]; const bool same = r.real() < .45;
  const double where = r.real(); for (int i = 0; i < s.seats; i++) s.chips[i] = same ? stackOf(base, where) : stackOf(base + int(std::lround(4.5 * (r.real() + r.real() - 1))), r.real());
  antes(r, s); if (s.seats >= 4 && r.real() < .05) s.stakes.straddle = 200; return s;
}
/** Tables with prize money: before and in the prizes, equal prizes and steep ones. */
inline Setup prizeTable(Rng& r) {
  Setup s; static const int kinds[] = { 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 6, 7, 7, 7, 8, 8, 8, 8 }; s.seats = kinds[r.below(20)]; s.dealer = r.below(s.seats);
  const double base = r.real() < .8 ? 5 * std::pow(9, r.real()) : 2 * std::pow(60, r.real()), wide = .6 + 1.4 * r.real();
  for (int i = 0; i < s.seats; i++) s.chips[i] = std::max(50, int(100 * base * std::exp(wide * (r.real() + r.real() - 1))));
  s.places = 2 + r.below(s.seats - 1); const double step = r.real() < .2 ? 1 : .4 + .5 * r.real(); if (step == 1 && s.places == s.seats) s.places--;      // the same prize for everybody: nothing to play for
  double x = 1, sum = 0; for (int i = 0; i < s.places; i++) { s.prize[i] = x; sum += x; x *= step; } for (double& p : s.prize) p /= sum;
  antes(r, s); return s;
}

constexpr int HANDS = 64;      // so many hands of each player are looked at together
/** Some hands that a player could hold in this deal. The first one is the one that was dealt. */
struct Hands { uint8_t card[HANDS][2], group[4][HANDS]; alignas(64) uint32_t score[HANDS]; uint64_t bit[HANDS]; int number[HANDS]; };

/** Somebody who plays after a fixed rule: then only one player learns, and what he learns is how much this rule can lose (see exploit541.cpp). */
struct Rule {
  virtual ~Rule() = default;
  virtual void choose(const Table& t, int board, const uint8_t (*hole)[2], uint64_t luck, int& action, int& to) = 0;
  /** The shares of the choices for many hands at once, for the same luck. */
  virtual void shares(const Table& t, int board, const Hands& h, uint64_t luck, Options& o, float (*sig)[HANDS]) = 0;
};

/** All-in before the flop: how often each of the 1,326 hands wins against each other one and how often they share the pot. Exact (made by equity541.cpp). */
struct Equity {
  std::vector<std::array<uint16_t, 2>> of;
  bool load(const std::string& name) {
    std::vector<uint16_t> w(2 * size_t(CLASSES) * COMBOS); FILE* f = std::fopen(name.c_str(), "rb"); if (!f) return false; const bool ok = std::fread(w.data(), 2, w.size(), f) == w.size(); std::fclose(f); if (!ok) return false;
    std::array<std::array<uint8_t, 2>, CLASSES> first{}; for (int k = COMBOS - 1; k >= 0; k--) first[T.pre[k]] = { T.first[k], T.second[k] }; of.resize(size_t(COMBOS) * COMBOS);
    for (int i = 0; i < COMBOS; i++) {
      int x = T.first[i], y = T.second[i]; const size_t kind = T.pre[i]; const int a = first[kind][0], b = first[kind][1]; if ((x >> 2) != (a >> 2)) std::swap(x, y);
      int to[4] = { -1, -1, -1, -1 }; to[x & 3] = a & 3; if ((y & 3) != (x & 3)) to[y & 3] = b & 3; bool used[4] = {}; for (int s : to) if (s >= 0) used[s] = true;      // rename the suits so that our hand becomes the stored one
      for (int s = 0, g = 0; s < 4; s++) if (to[s] < 0) { while (used[g]) g++; to[s] = g; used[g] = true; }
      for (int k = 0; k < COMBOS; k++) { const int c = T.first[k], d = T.second[k]; const size_t m = T.combo[(c & ~3) | to[c & 3]][(d & ~3) | to[d & 3]]; of[size_t(i) * COMBOS + size_t(k)] = { w[kind * COMBOS + m], w[(size_t(CLASSES) + kind) * COMBOS + m] }; }
    }
    return true;
  }
};

typedef float Lanes __attribute__((vector_size(32))); typedef int32_t Whole __attribute__((vector_size(32)));      // eight numbers at a time
inline Lanes lanes(const float* p) { Lanes v; std::memcpy(&v, p, 32); return v; }
inline void turn(Lanes* r) {      // eight rows become eight columns
  Lanes a[8], b[8];
  for (int i = 0; i < 8; i += 2) { a[i] = __builtin_shufflevector(r[i], r[i + 1], 0, 8, 1, 9, 4, 12, 5, 13); a[i + 1] = __builtin_shufflevector(r[i], r[i + 1], 2, 10, 3, 11, 6, 14, 7, 15); }
  for (int i = 0; i < 8; i += 4) for (int k = 0; k < 2; k++) { b[i + 2 * k] = __builtin_shufflevector(a[i + k], a[i + k + 2], 0, 1, 8, 9, 4, 5, 12, 13); b[i + 2 * k + 1] = __builtin_shufflevector(a[i + k], a[i + k + 2], 2, 3, 10, 11, 6, 7, 14, 15); }
  for (int i = 0; i < 4; i++) { r[i] = __builtin_shufflevector(b[i], b[i + 4], 0, 1, 2, 3, 8, 9, 10, 11); r[i + 4] = __builtin_shufflevector(b[i], b[i + 4], 4, 5, 6, 7, 12, 13, 14, 15); }
}

/** What the others do does not depend on our cards. So one walk through the hand teaches many of our hands at the same time what each choice is worth.
 *  And what another player has done so far says how likely each of his hands is: where the cards are compared, we play against all of them with these weights, not only against the one that was dealt.
 *  In the same way the shares of the choices are noted for all his hands. Both give the same mean as with the dealt hand alone, with much less luck in it. */
struct Learner {
  bool onlyAllIn = false;                                       // fold or all-in: a small game with a known solution, for the check
  bool oneDepth = false;                                        // all tables have the same depth, so our seat needs only one point of depth before the flop, too
  Rule* rule = nullptr; int alone = -1;                         // the others follow this rule; the seat that learns
  Memory& m; const Boards* boards; const Equity* equity; Rng r; float weight = 1; uint64_t visits = 0;
  uint8_t group[4][SEATS], hole[SEATS][2]; uint32_t score[SEATS]; uint64_t dealt = 0; const uint8_t *form, *card; uint64_t blur[SEATS][4]; int board = 0;
  uint64_t luck = 0;      // the others: one number for each player, round and number of raises, so that all choices that are compared meet the same luck
  /** How often each player does something at random. Usually once in a hundred decisions. At a wild table it is up to seven of ten before the flop: there the answers to raise wars with several players are learned, which hardly ever come up
   *  when everybody plays well. What happens at such a table counts only WILD as much as elsewhere. So it says what to do where nothing else is known, and changes next to nothing where the usual play leads. */
  static constexpr float WILD = .05f; float slip[SEATS] = { .01f, .01f, .01f, .01f, .01f, .01f, .01f, .01f }; bool wild = false;
  void tame() { wild = false; for (float& x : slip) x = .01f; }
  void unleash() { static constexpr float RATE[4] = { .01f, .15f, .4f, .7f }; wild = true; for (float& x : slip) x = RATE[r.below(4)]; }
  const Setup* setup = nullptr; Risk risk; double rate[SEATS], before[SEATS]; bool money = false;
  std::unique_ptr<float[]> nothing{ new float[Memory::LARGEST + 8] }; uint64_t bare = 0;                           // see Memory::block; bare: visits to situations without room
  std::vector<Hands> set{ size_t(SEATS) }; alignas(64) float likely[SEATS][HANDS];                                  // hands of each player, and how likely each is after what he has done so far (sum 1)
  Learner(Memory& m_, const Boards* b, const Equity* e, uint64_t seed) : m(m_), boards(b), equity(e), r(seed) {}

  Spot here(const Table& t) const { Spot s = situation(t, form, money ? &risk : nullptr); if (t.street || oneDepth) s.nearer(); return s; }
  /** What our seat has won when it holds "won" more chips than it has behind: chips, or chips that are worth the change in prize money. */
  double gained(const Table& t, const double* won, int me) const {
    if (!money) return won[me] - t.total[me]; double after[SEATS]; for (int i = 0; i < SEATS; i++) after[i] = t.stack[i] + won[i];
    return (worth(after, setup->chips, me, setup->prize, setup->places) - before[me]) * rate[me];
  }
  static void fill(float* out, double x) { for (int i = 0; i < HANDS; i++) out[i] = float(x); }

  /** The shares follow the regrets; when none is good, the least bad choice is played. hope: how many hands may still want a choice. */
  static void shares(const Block& block, const uint8_t* mine, uint8_t mask, float (*sig)[HANDS], Lanes* hope, float hopeless) {
    const Lanes none = {}, low = none - 1e30f, limit = none + hopeless; int at[ACTIONS]; for (int a = 0; a < ACTIONS; a++) at[a] = block.place(a);
    for (int i = 0; i < HANDS; i += 8) {
      Lanes x[8], sum = none, top = low; for (int j = 0; j < 8; j++) x[j] = lanes(block.regret(mine[i + j])); turn(x);
      const auto of = [&](int a) { return x[at[a]]; };
      for (int a = 0; a < ACTIONS; a++) if (mask >> a & 1) { sum += of(a) > none ? of(a) : none; top = of(a) > top ? of(a) : top; }
      const Whole good = sum > none; const Lanes part = 1.f / (good ? sum : none + 1.f); Lanes same = none; for (int a = 0; a < ACTIONS; a++) if (mask >> a & 1) same += of(a) == top ? none + 1.f : none; same = 1.f / same;
      for (int a = 0; a < ACTIONS; a++) if (mask >> a & 1) { const Lanes y = good ? (of(a) > none ? of(a) * part : none) : of(a) == top ? same : none; std::memcpy(&sig[a][i], &y, 32); if (hope) hope[a] += (y > none) | (of(a) >= limit) ? none + 1.f : none; }
    }
  }
  /** Adds one row for each choice to the numbers of the groups. at: the first of them. */
  template <class Row> static void add(const Block& block, float* at, const uint8_t* mine, Row row) {
    int act[ACTIONS], n = 0; for (int a = 0; a < ACTIONS; a++) if (block.mask >> a & 1) act[n++] = a;
    const auto go = [&](auto wide) { constexpr int W = decltype(wide)::value; for (int i = 0; i < HANDS; i += 8) { Lanes x[8] = {}; for (int k = 0; k < W; k++) x[k] = row(act[k], i); turn(x); for (int j = 0; j < 8; j++) { float* g = at + mine[i + j] * W; const Lanes y = lanes(g) + x[j]; std::memcpy(g, &y, W * sizeof(float)); } } };
    switch (n) { case 1: go(std::integral_constant<int, 1>()); break; case 2: go(std::integral_constant<int, 2>()); break; case 3: go(std::integral_constant<int, 3>()); break; case 4: go(std::integral_constant<int, 4>()); break; case 5: go(std::integral_constant<int, 5>()); break; case 6: go(std::integral_constant<int, 6>()); break; default: break; }
  }

  /** What each of our hands wins from here on. reach: how likely each of them plays so far down this path. odd: somebody has done what this strategy never does (another size). */
  void walk(const Table& t, int me, const float* reach, float* out, bool odd = false, int street = 0) {
    if (!money && (t.folded >> me & 1)) return fill(out, -t.total[me]);
    if (t.over) return ended(t, me, out, street);
    const int p = t.actor, q = t.street; const Lanes none = {}; alignas(64) float sig[8][HANDS];
    if (p != me) {
      uint64_t z = luck + uint64_t(p << 10 | q << 8 | t.raises); z = Rng::mix(z); Options o; float slips = 0; int a = -1, to = 0; alignas(64) float saved[HANDS]; float* const mine = likely[p];
      if (rule && p != alone) {
        rule->shares(t, board, set[size_t(p)], z, o, sig); float y = float(z >> 40) * 0x1p-24f; for (int k = 0; k < ACTIONS; k++) if ((o.mask >> k & 1) && sig[k][0] > 0) { a = k; if (y < sig[k][0]) break; y -= sig[k][0]; }
        to = o.to[a];
      } else {
        const Block block = m.block(here(t).pick(blur[p][q]), nothing.get(), weight, bare, wild ? 4 : 1); o = onlyAllIn ? allIn(t) : options(t, block.mask); if (o.mask & ~block.mask) fail("this small game needs a choice that the situation does not have"); const uint8_t* g = set[size_t(p)].group[q]; visits += HANDS;
        shares(block, g, o.mask, sig, nullptr, 0); const Lanes w = none + weight; add(block, block.used(0), g, [&](int k, int i) { return o.mask >> k & 1 ? lanes(&sig[k][i]) * lanes(mine + i) * w : none; });
        float y = float(z >> 40) * 0x1p-24f; for (int k = 0; k < ACTIONS; k++) if ((o.mask >> k & 1) && sig[k][0] > 0) { a = k; if (y < sig[k][0]) break; y -= sig[k][0]; }
        slips = onlyAllIn ? 0.f : q ? std::min(slip[p], .05f) : slip[p]; const bool slip_ = float(z & 0xfffff) * 0x1p-20f < slips; if (slip_) { uint64_t y = z; do { y = Rng::mix(y); a = int(y % ACTIONS); } while (!(o.mask >> a & 1)); }      // so that the answers to unusual play are learned too
        if (a > CALL) { const float u = float(z >> 20 & 0xfffff) * 0x1p-20f; to = a == ALLIN ? o.to[a] : slip_ && wild ? wildSize(t, o.to[a], u) : otherSize(t, o.to[a], u); }
      }
      const bool strange = odd || (a > CALL && to != o.to[a]); Table u = t; u.act(a, to); if (a == FOLD) return walk(u, me, reach, out, strange, q);
      std::memcpy(saved, mine, sizeof saved); const float base = slips / float(bits(o.mask)); float sum = 0; for (int i = 0; i < HANDS; i++) { mine[i] = saved[i] * ((1 - slips) * sig[a][i] + base); sum += mine[i]; }
      if (sum > 0) { sum = 1 / sum; for (int i = 0; i < HANDS; i++) mine[i] *= sum; } else { std::memset(mine, 0, sizeof saved); mine[0] = 1; }
      walk(u, me, reach, out, strange, q); std::memcpy(mine, saved, sizeof saved); return;
    }
    const Block block = m.block(here(t).pick(blur[p][q]), nothing.get(), weight, bare, wild ? 4 : 1); const uint8_t* const mine = set[size_t(me)].group[q];
    const Options o = onlyAllIn ? allIn(t) : options(t, block.mask); visits += HANDS; alignas(64) float v[8][HANDS]; Lanes hope[ACTIONS] = {}; shares(block, mine, o.mask, sig, hope, -60 * weight);
    // What the shares are averages of is noted when somebody else learns. But with two players left the answer to something odd is only met by the one who learns.
    if (odd && !rule) { const Lanes w = none + weight / HANDS; add(block, block.used(0), mine, [&](int a, int i) { return o.mask >> a & 1 ? lanes(&sig[a][i]) * lanes(reach + i) * w : none; }); }
    int tried = 0; alignas(64) float along[HANDS], ev[HANDS] = {};
    for (int a = 0; a < ACTIONS; a++) if (o.mask >> a & 1) {
      float any = 0; for (int i = 0; i < 8; i++) any += hope[a][i]; if (any == 0 && r.below(20)) continue;                // a choice that is hopeless for all hands is tried once in 20 times
      int twin = -1; for (int b = R1; b < a; b++) if ((tried >> b & 1) && o.to[a] == o.to[b]) twin = b;
      if (twin >= 0) std::memcpy(v[a], v[twin], sizeof v[a]);                                                               // the same bet under another name
      else { for (int i = 0; i < HANDS; i++) along[i] = reach[i] * sig[a][i]; Table u = t; u.act(a, o.to[a]); walk(u, me, along, v[a], odd, q); }
      for (int i = 0; i < HANDS; i++) ev[i] += sig[a][i] * v[a][i]; tried |= 1 << a;
    }
    const Lanes scale = none + weight / float(t.pot(me));      // in relation to the pot: else the few huge pots would decide what is learned for the many small ones of the same situation
    add(block, block.regret(0), mine, [&](int a, int i) { return tried >> a & 1 ? (lanes(&v[a][i]) - lanes(&ev[i])) * scale : none; });
    std::memcpy(out, ev, sizeof ev);
  }

  /** People do not bet in the sizes of this strategy. In one of five raises an opponent takes 0.7 to 2.2 times as much, in one of fifty any size up to all he has, so that the answers to that are learned too. */
  static int otherSize(const Table& t, int to, float chance) {
    if (chance < .8f) return to;
    const Legal l = t.legal(); const int unit = std::max(1, t.bb / 20); int x;
    if (chance < .98f) x = int((t.currentBet + (to - t.currentBet) * .7 * std::pow(3.2, (chance - .8) / .18)) / unit + .5) * unit;
    else { const double low = std::max(1, l.minRaiseTo - t.currentBet), high = std::max<double>(low, l.maxRaiseTo - t.currentBet); x = int((t.currentBet + low * std::pow(high / low, (chance - .98) / .02)) / unit + .5) * unit; }
    return std::min(l.maxRaiseTo, std::max(l.minRaiseTo, x));
  }

  /** The raise of somebody who plays at random: this size, the smallest possible one, or any. */
  static int wildSize(const Table& t, int to, float chance) {
    if (chance < .35f) return to; const Legal l = t.legal(); if (chance < .6f) return l.minRaiseTo; const int unit = std::max(1, t.bb / 20); const double low = std::max(1, l.minRaiseTo - t.currentBet), high = std::max<double>(low, l.maxRaiseTo - t.currentBet);
    return std::min(l.maxRaiseTo, std::max(l.minRaiseTo, int((t.currentBet + low * std::pow(high / low, (chance - .6) / .4)) / unit + .5) * unit));
  }

  // ---------------------------------------------------------------- the end of a hand

  /** Nobody can act any more before the last card: the mean of some ways to deal the rest, which takes much of the luck out. They are dealt once for a hand; one that needs a card of a hand does not count for that hand. */
  static constexpr int WAYS = 12; int seats = 0;
  struct Rest { bool dealt = false; uint8_t ready = 0; uint8_t card[WAYS][5]; Board board[WAYS]; alignas(64) uint32_t score[SEATS][WAYS][HANDS]; };                // for hands of two players: cards of the others can be among them
  struct Duel { bool ready = false; alignas(64) float win[HANDS][HANDS], tie[HANDS][HANDS], can[HANDS][HANDS]; };                                                    // [his hand][our hand]: won, shared; can: the two hands have no card in common
  std::vector<Rest> rest{ size_t(3) }; std::vector<Duel> duels{ size_t(4 * SEATS * SEATS) }; std::vector<int> spent;
  const uint32_t (*runs(int street, int i))[HANDS] {
    Rest& x = rest[size_t(street)]; const int n = street + 2;
    if (!x.dealt) {
      x.dealt = true; x.ready = 0; uint8_t left[52]; int c = 0; uint64_t used = 0; for (int k = 0; k < n; k++) used |= 1ull << card[k]; for (int k = 0; k < 52; k++) if (!(used >> k & 1)) left[c++] = uint8_t(k);
      const int need = 5 - n; for (int k = 0; k < WAYS * need; k++) std::swap(left[k], left[k + r.below(c - k)]);
      for (int w = 0; w < WAYS; w++) { for (int k = 0; k < n; k++) x.card[w][k] = card[k]; for (int k = 0; k < need; k++) x.card[w][n + k] = left[w * need + k]; x.board[w].set(x.card[w], 5); }
    }
    if (!(x.ready >> i & 1)) { x.ready |= uint8_t(1u << i); const Hands& h = set[size_t(i)]; for (int w = 0; w < WAYS; w++) { const Board& b = x.board[w]; for (int k = 0; k < HANDS; k++) x.score[i][w][k] = b.used & h.bit[k] ? 0 : b.of(h.card[k][0], h.card[k][1]); } }
    return x.score[i];
  }
  /** Our hands against his, with the cards known up to this street (3: all). */
  const Duel& duel(int me, int he, int street) {
    const int at = (street * SEATS + me) * SEATS + he; Duel& d = duels[size_t(at)]; if (d.ready) return d; d.ready = true; spent.push_back(at); const Hands &a = set[size_t(me)], &b = set[size_t(he)];
    for (int j = 0; j < HANDS; j++) for (int i = 0; i < HANDS; i++) d.can[j][i] = a.bit[i] & b.bit[j] ? 0.f : 1.f;
    if (street == 3) { for (int j = 0; j < HANDS; j++) { const int32_t y = int32_t(b.score[j]); for (int i = 0; i < HANDS; i++) { const int32_t x = int32_t(a.score[i]); d.win[j][i] = x > y ? d.can[j][i] : 0.f; d.tie[j][i] = x == y ? d.can[j][i] : 0.f; } } }
    else if (street == 0) { for (int i = 0; i < HANDS; i++) { const auto* e = &equity->of[size_t(a.number[i]) * COMBOS]; for (int j = 0; j < HANDS; j++) { const auto& z = e[b.number[j]]; d.win[j][i] = d.can[j][i] * float(z[0]) * (1.f / 65535); d.tie[j][i] = d.can[j][i] * float(z[1]) * (1.f / 65535); } } }
    else {
      const auto *x = runs(street, me), *y = runs(street, he); std::memset(d.win, 0, sizeof d.win); std::memset(d.tie, 0, sizeof d.tie); alignas(64) float n[HANDS];
      for (int j = 0; j < HANDS; j++) {
        std::memset(n, 0, sizeof n);
        for (int w = 0; w < WAYS; w++) { const int32_t s = int32_t(y[w][j]); if (!s) continue; const uint32_t* o = x[w]; for (int i = 0; i < HANDS; i++) { const int32_t c = int32_t(o[i]); n[i] += c ? 1.f : 0.f; d.win[j][i] += c > s ? 1.f : 0.f; d.tie[j][i] += c == s ? 1.f : 0.f; } }
        for (int i = 0; i < HANDS; i++) { const float f = n[i] > 0 ? d.can[j][i] / n[i] : 0.f; d.can[j][i] = n[i] > 0 ? d.can[j][i] : 0.f; d.win[j][i] *= f; d.tie[j][i] *= f; }
      }
    }
    return d;
  }

  /** For several others: ways to deal the rest without the cards that were dealt. */
  uint32_t way[3][WAYS][SEATS]; bool known[3], scored[3]; alignas(64) uint32_t ours[3][WAYS][HANDS]; float share[3][HANDS];      // ours: strength of our hands on these boards (0: cannot be); share: of one way
  void prepare(int street, int me) {
    if (!known[street]) {
      known[street] = true; scored[street] = false; const int n = street ? street + 2 : 0; uint64_t used = dealt; Board b; for (int i = 0; i < n; i++) used |= 1ull << card[i];
      for (int w = 0; w < WAYS; w++) {
        uint8_t* c = drawn[street][w]; uint64_t u = used; for (int i = 0; i < n; i++) c[i] = card[i]; for (int i = n; i < 5; i++) { int x; do x = r.below(52); while (u >> x & 1); u |= 1ull << x; c[i] = uint8_t(x); }
        b.set(c, 5); for (int i = 0; i < seats; i++) way[street][w][i] = b.of(hole[i][0], hole[i][1]);
      }
    }
    if (!scored[street]) {
      scored[street] = true; int possible[HANDS] = {}; const Hands& own = set[size_t(me)];
      for (int w = 0; w < WAYS; w++) { Board b; b.set(drawn[street][w], 5); for (int h = 0; h < HANDS; h++) { const bool no = b.used & own.bit[h]; ours[street][w][h] = no ? 0 : b.of(own.card[h][0], own.card[h][1]); possible[h] += !no; } }
      for (int h = 0; h < HANDS; h++) if (possible[h]) share[street][h] = 1.f / float(possible[h]); else { share[street][h] = 1; ours[street][0][h] = own.score[h]; }      // never seen in practice: the real board then
    }
  }
  uint8_t drawn[3][WAYS][5];
  void ended(const Table& t, int me, float* out, int street) {
    const unsigned l = t.live(), others = l & ~(1u << me); double won[SEATS]; const bool early = t.over == 2 && street < 3;
    if (t.over == 1) { t.settle(score, won); return fill(out, gained(t, won, me)); }
    if ((l >> me & 1) && bits(others) == 1) {
      const int he = __builtin_ctz(others); uint32_t s[SEATS] = {}; s[he] = 2; float v[3]; for (int k = 0; k < 3; k++) { s[me] = uint32_t(k + 1); t.settle(s, won); v[k] = float(gained(t, won, me)); }
      const Duel& d = duel(me, he, early ? street : 3); const float* w = likely[he]; alignas(64) float win[HANDS] = {}, tie[HANDS] = {}, all[HANDS] = {};
      for (int j = 0; j < HANDS; j++) { const float x = w[j]; if (x < 1e-6f) continue; const float *a = d.win[j], *b = d.tie[j], *c = d.can[j]; for (int i = 0; i < HANDS; i++) { win[i] += x * a[i]; tie[i] += x * b[i]; all[i] += x * c[i]; } }
      const float a = v[2] - v[0], b = v[1] - v[0], z = v[0]; for (int i = 0; i < HANDS; i++) { const float n = all[i] > 0 ? 1 / all[i] : 0; out[i] = all[i] > 0 ? z + (win[i] * a + tie[i] * b) * n : .5f * (v[2] + z); }
      return;
    }
    if (early) prepare(street, me);
    if (!(l >> me & 1)) {      // prize money, our cards do not matter
      if (!early) { t.settle(score, won); return fill(out, gained(t, won, me)); }
      double sum = 0; for (const auto& w : way[street]) { t.settle(w, won); sum += gained(t, won, me); } return fill(out, sum / WAYS);
    }
    // Several others: what we win depends only on our place among their hands.
    fill(out, 0); const int many = early ? WAYS : 1; const Hands& own = set[size_t(me)];
    for (int w = 0; w < many; w++) {
      const uint32_t *his = early ? way[street][w] : score, *x = early ? ours[street][w] : own.score; uint32_t sorted[SEATS] = {}; int d = 0; for (int i = 0; i < SEATS; i++) if (others >> i & 1) { int k = d++; while (k > 0 && sorted[k - 1] > his[i]) { sorted[k] = sorted[k - 1]; k--; } sorted[k] = his[i]; }
      uint32_t s[SEATS] = {}; for (int i = 0; i < SEATS; i++) if (others >> i & 1) { int k = 0; while (sorted[k] < his[i]) k++; s[i] = uint32_t(2 * k + 2); }      // equal hands get the number of the first of them
      int32_t place[HANDS] = {}; for (int k = 0; k < d; k++) { const uint32_t z = sorted[k]; const bool first = !k || sorted[k - 1] != z; for (int i = 0; i < HANDS; i++) place[i] += (x[i] > z ? 2 : 0) + (first && x[i] == z ? 1 : 0); }
      unsigned need = 0; for (int i = 0; i < HANDS; i++) need |= x[i] ? 1u << place[i] : 0; float v[2 * SEATS] = {}; for (unsigned z = need; z; z &= z - 1) { const int k = __builtin_ctz(z); s[me] = uint32_t(k + 1); t.settle(s, won); v[k] = float(gained(t, won, me)); }
      if (early) { const float* y = share[street]; for (int i = 0; i < HANDS; i++) out[i] += x[i] ? v[place[i]] * y[i] : 0; } else for (int i = 0; i < HANDS; i++) out[i] = v[place[i]];
    }
  }

  static Options allIn(const Table& t) { Options o; const Legal l = t.legal(); o.mask = l.canRaise && !t.raises ? 1 << FOLD | 1 << ALLIN : 1 << FOLD | 1 << CALL; o.to[ALLIN] = l.maxRaiseTo; return o; }

  /** One table for some hands: the risks of prize money are calculated once. */
  void sit(const Setup& s) {
    setup = &s; money = s.places > 0; if (!money) return;
    risks(s.chips, s.prize, s.places, risk, rate); double c[SEATS]; for (int i = 0; i < SEATS; i++) c[i] = s.chips[i]; for (int i = 0; i < s.seats; i++) before[i] = worth(c, s.chips, i, s.prize, s.places);
  }

  bool cards(const Setup& s) {
    board = r.below(boards->count); uint64_t used = boards->used[size_t(board)]; const uint8_t* g = &boards->group[size_t(board) * 3 * COMBOS]; form = &boards->form[size_t(board) * 3];
    card = &boards->card[size_t(board) * 5]; Board b; b.set(card, 5); dealt = 0; seats = s.seats; known[0] = known[1] = known[2] = false; for (Rest& x : rest) x.dealt = false; for (int i : spent) duels[size_t(i)].ready = false; spent.clear();
    for (int i = 0; i < s.seats; i++) {
      int x, y; do x = r.below(52); while (used >> x & 1); used |= 1ull << x; do y = r.below(52); while (used >> y & 1); used |= 1ull << y;
      hole[i][0] = uint8_t(x); hole[i][1] = uint8_t(y); dealt |= 1ull << x | 1ull << y;
      const int k = T.combo[x][y]; group[0][i] = T.pre[k]; for (int q = 0; q < 3; q++) group[q + 1][i] = g[q * COMBOS + k];
      score[i] = b.of(x, y); for (uint64_t& z : blur[i]) z = r.next();
    }
    return true;
  }
  /** Other hands that seat i could hold: pairs of the cards that neither the board nor the others hold. The first one is the one that was dealt. */
  void hands(int me) {
    const uint64_t mine = 1ull << hole[me][0] | 1ull << hole[me][1], used = boards->used[size_t(board)] | (dealt & ~mine); uint8_t left[52]; int n = 0; for (int x = 0; x < 52; x++) if (!(used >> x & 1)) left[n++] = uint8_t(x);
    const uint8_t* g = &boards->group[size_t(board) * 3 * COMBOS]; Board b; b.set(card, 5); int h = 0; Hands& own = set[size_t(me)];
    for (int round = 0; h < HANDS; round++) {
      if (!round) { int k = 0; for (int i = 0; i < n; i++) if (mine >> left[i] & 1) std::swap(left[i], left[k++]); }                                                                // the first round holds the dealt hand and pairs of the other cards
      for (int i = n - 1; i > (round ? 0 : 2); i--) std::swap(left[i], left[round ? r.below(i + 1) : 2 + r.below(i - 1)]);
      for (int i = 0; i + 1 < n && h < HANDS; i += 2, h++) { const int x = left[i], y = left[i + 1], k = T.combo[x][y]; own.card[h][0] = uint8_t(x); own.card[h][1] = uint8_t(y); own.bit[h] = 1ull << x | 1ull << y; own.number[h] = k; own.group[0][h] = T.pre[k]; for (int q = 0; q < 3; q++) own.group[q + 1][h] = g[q * COMBOS + k]; own.score[h] = b.of(x, y); }
    }
  }
  void learn(const Table& t, int me) {
    luck = r.next(); scored[0] = scored[1] = scored[2] = false; alignas(64) float reach[HANDS], out[HANDS]; for (float& x : reach) x = 1; for (int i = 0; i < seats; i++) for (float& x : likely[i]) x = 1.f / HANDS; walk(t, me, reach, out);
  }
  void deal(const Setup& s, int dealer) {
    cards(s); Table t; if (!t.start(s.chips, dealer, s.stakes) || t.over) return; for (int i = 0; i < s.seats; i++) hands(i);
    if (rule) return learn(t, alone);
    for (int i = 0; i < s.seats; i++) learn(t, i);
  }
};

}   // namespace em541
