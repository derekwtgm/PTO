// EightMax 5.41: how the strategy is learned (external-sampling Monte Carlo CFR, later rounds count more). Used by train541.cpp and by the checks.
#pragma once
#include <atomic>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <memory>
#include <mutex>
#include <string>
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

struct Node { float regret[ACTIONS], used[ACTIONS]; };
/** Room is taken only for situations that come up. The file can be continued. */
struct Memory {
  std::unique_ptr<std::atomic<int32_t>[]> at; Node* node; std::atomic<int64_t> count{0}; int64_t most; std::mutex lock[64]; double minutes = 0, deals = 0, visits = 0; int scale = 1;      // scale: more groups after the flop, for experiments
  explicit Memory(double gigabytes = 0) : at(new std::atomic<int32_t>[SITUATIONS]) {
    for (int s = 0; s < SITUATIONS; s++) at[size_t(s)].store(-1, std::memory_order_relaxed);
    const char* e = std::getenv("GIGABYTES"); most = std::min<int64_t>(2000000000, int64_t((gigabytes > 0 ? gigabytes : e ? std::atof(e) : 9) * 1e9 / sizeof(Node)));
    node = static_cast<Node*>(mmap(nullptr, size_t(most) * sizeof(Node), PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS | MAP_NORESERVE, -1, 0)); if (node == MAP_FAILED) fail("no memory"); madvise(node, size_t(most) * sizeof(Node), MADV_HUGEPAGE);
  }
  Memory(const Memory&) = delete;
  ~Memory() { munmap(node, size_t(most) * sizeof(Node)); }
  Node* block(int s) { const int32_t v = at[size_t(s)].load(std::memory_order_acquire); return node + (v >= 0 ? v : add(s)); }
  const Node* find(int s) const { const int32_t v = at[size_t(s)].load(std::memory_order_acquire); return v >= 0 ? node + v : nullptr; }
  int32_t add(int s) {
    std::lock_guard<std::mutex> g(lock[s & 63]); int32_t v = at[size_t(s)].load(std::memory_order_acquire); if (v >= 0) return v;
    const int size = groupsIn(s) * (s < PRE ? 1 : scale); const int64_t x = count.fetch_add(size); if (x + size > most) fail("the memory is full: raise GIGABYTES"); at[size_t(s)].store(int32_t(x), std::memory_order_release); return int32_t(x);
  }
  bool save(const std::string& name) const {
    const std::string next = name + ".new"; FILE* f = std::fopen(next.c_str(), "wb"); if (!f) return false; const int64_t n = count; const double head[4] = { minutes, deals, visits, double(n) };
    bool ok = std::fwrite("EM541M1\n", 1, 8, f) == 8 && std::fwrite(head, 8, 4, f) == 4 && std::fwrite(at.get(), 4, SITUATIONS, f) == SITUATIONS && std::fwrite(node, sizeof(Node), size_t(n), f) == size_t(n);
    ok = std::fclose(f) == 0 && ok; return ok && std::rename(next.c_str(), name.c_str()) == 0;
  }
  bool load(const std::string& name) {
    FILE* f = std::fopen(name.c_str(), "rb"); if (!f) return false; char m[8]; double head[4];
    bool ok = std::fread(m, 1, 8, f) == 8 && !std::memcmp(m, "EM541M1\n", 8) && std::fread(head, 8, 4, f) == 4 && std::fread(at.get(), 4, SITUATIONS, f) == SITUATIONS && int64_t(head[3]) <= most && std::fread(node, sizeof(Node), size_t(head[3]), f) == size_t(head[3]);
    std::fclose(f); minutes = head[0]; deals = head[1]; visits = head[2]; count = int64_t(head[3]); return ok;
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

struct Setup { int seats = 0, dealer = 0, chips[SEATS] = {}; Stakes stakes; double prize[SEATS] = {}; int places = 0; };
inline void antes(Rng& r, Setup& s) { const double a = r.real(); s.stakes = Stakes{ 50, 100, a < .5 ? 10 : a < .62 ? 13 : a < .82 ? 0 : 100, a >= .82, 0 }; }
/** Tables of all kinds for the strategy that counts chips. */
inline Setup anyTable(Rng& r) {
  Setup s; static const int kinds[] = { 2, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 6, 7, 7, 8, 8, 8, 8, 8 };
  s.seats = kinds[r.below(20)]; s.dealer = r.below(s.seats);
  static const double range[3][2] = { { 7, 45 }, { 45, 220 }, { 1, 320 } }; const double kind = r.real(), *depth = range[kind < .5 ? 0 : kind < .8 ? 1 : 2];      // big blinds
  const double base = depth[0] * std::pow(depth[1] / depth[0], r.real()); const bool same = r.real() < .45;
  for (int i = 0; i < s.seats; i++) { const double x = same ? base : base * std::exp(1.5 * (r.real() + r.real() - 1)); s.chips[i] = std::max(50, int(x * 100)); }
  antes(r, s); if (s.seats >= 4 && r.real() < .05) s.stakes.straddle = 200; return s;
}
/** Tables with prize money: before and in the prizes, equal prizes and steep ones. */
inline Setup prizeTable(Rng& r) {
  Setup s; static const int kinds[] = { 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 6, 7, 7, 7, 8, 8, 8, 8 }; s.seats = kinds[r.below(20)]; s.dealer = r.below(s.seats);
  const double base = r.real() < .8 ? 5 * std::pow(9, r.real()) : 2 * std::pow(60, r.real()), wide = .6 + 1.4 * r.real();
  for (int i = 0; i < s.seats; i++) s.chips[i] = std::max(50, int(100 * base * std::exp(wide * (r.real() + r.real() - 1))));
  s.places = 2 + r.below(s.seats - 1); const double step = r.real() < .2 ? 1 : .4 + .5 * r.real(); double x = 1, sum = 0; for (int i = 0; i < s.places; i++) { s.prize[i] = x; sum += x; x *= step; } for (double& p : s.prize) p /= sum;
  antes(r, s); return s;
}

/** Somebody who plays after a fixed rule: then only one player learns, and what he learns is how much this rule can lose (see exploit541.cpp). */
struct Rule { virtual ~Rule() = default; virtual void choose(const Table& t, int board, const uint8_t (*hole)[2], uint64_t luck, int& action, int& to) = 0; };

struct Learner {
  bool onlyAllIn = false;                                       // fold or all-in: a small game with a known solution, for the check
  Rule* rule = nullptr; int alone = -1;                         // the others follow this rule; the seat that learns
  Memory& m; const Boards* boards; Rng r; float weight = 1; uint64_t visits = 0;
  uint8_t group[4][SEATS], hole[SEATS][2]; uint32_t score[SEATS]; uint64_t dealt = 0; const uint8_t *form, *card; uint64_t blur[SEATS][4]; int board = 0;
  uint64_t luck = 0;      // the others: one number for each player, round and number of raises, so that all choices that are compared meet the same luck
  const Setup* setup = nullptr; Risk risk; double rate[SEATS], before[SEATS]; bool money = false;
  Learner(Memory& m_, const Boards* b, uint64_t seed) : m(m_), boards(b), r(seed) {}

  /** What our seat has won when it holds "won" more chips than it has behind: chips, or chips that are worth the change in prize money. */
  double gained(const Table& t, const double* won, int me) const {
    if (!money) return won[me] - t.total[me]; double after[SEATS]; for (int i = 0; i < SEATS; i++) after[i] = t.stack[i] + won[i];
    return (worth(after, setup->chips, me, setup->prize, setup->places) - before[me]) * rate[me];
  }

  /** own: how likely "me" plays so far down this path. odd: somebody has done what this strategy never does (another size). */
  double walk(const Table& t, int me, float own = 1, bool odd = false, int street = 0) {
    if (!money && (t.folded >> me & 1)) return -t.total[me];
    if (t.over) { if (t.over == 2 && street < 3) return allInValue(t, me, street); double won[SEATS]; t.settle(score, won); return gained(t, won, me); }
    const int p = t.actor, q = t.street;
    if (rule && p != alone) { uint64_t z = luck + uint64_t(p << 10 | q << 8 | t.raises); z = Rng::mix(z); int a, to; rule->choose(t, board, hole, z, a, to); Table u = t; u.act(a, to); return walk(u, me, own, false, q); }
    const Spot s = situation(t, form, money ? &risk : nullptr); const int at = s.pick(blur[p][q]);
    Node& n = m.block(at)[group[q][p]]; visits++; __builtin_prefetch(&n); __builtin_prefetch(&n.used[ACTIONS - 1]);
    const Options o = onlyAllIn ? allIn(t) : options(t, choices(at));
    float sig[ACTIONS], sum = 0, top = -1e30f;
    for (int a = 0; a < ACTIONS; a++) if (o.mask >> a & 1) { if (n.regret[a] > 0) sum += n.regret[a]; top = std::max(top, n.regret[a]); }
    int same = 0; if (sum <= 0) for (int a = 0; a < ACTIONS; a++) same += (o.mask >> a & 1) && n.regret[a] == top;
    for (int a = 0; a < ACTIONS; a++) sig[a] = !(o.mask >> a & 1) ? 0 : sum > 0 ? std::max(0.f, n.regret[a]) / sum : n.regret[a] == top ? 1.f / float(same) : 0;      // none is good: the least bad one
    if (p != me) {
      uint64_t z = luck + uint64_t(p << 10 | q << 8 | t.raises); z = Rng::mix(z); const float first = float(z >> 40) * 0x1p-24f; float x = first; int a = -1;
      for (int k = 0; k < ACTIONS; k++) if (o.mask >> k & 1) { n.used[k] += weight * sig[k]; if (x >= 0) { a = k; x -= sig[k]; } }
      const int slip = onlyAllIn ? 200 : int((z & 0xfffff) * 200 >> 20); int to = 0;                                                  // rare slips, so that the answers to unusual play are learned too
      if (slip < 2) do a = r.below(ACTIONS); while (!(o.mask >> a & 1));
      if (a > CALL) to = a == ALLIN ? o.to[a] : otherSize(t, o.to[a], float(z >> 20 & 0xfffff) * 0x1p-20f);
      Table u = t; u.act(a, to); return walk(u, me, own, odd || to != o.to[a], q);
    }
    // What the shares are averages of is noted when somebody else learns. But with two players left the answer to something odd is only met by the one who learns.
    if (odd || rule) for (int a = 0; a < ACTIONS; a++) n.used[a] += weight * own * sig[a];
    double v[ACTIONS], ev = 0; int tried = 0; const float hopeless = -400 * weight;
    for (int a = 0; a < ACTIONS; a++) if (o.mask >> a & 1) {
      if (n.regret[a] < hopeless && sig[a] <= 0 && r.below(20)) continue;                // a hopeless choice (never played now) is tried once in 20 times
      int twin = -1; for (int b = R1; b < a; b++) if ((tried >> b & 1) && o.to[a] == o.to[b]) twin = b;
      if (twin >= 0) v[a] = v[twin];                                                      // the same bet under another name
      else { Table u = t; u.act(a, o.to[a]); v[a] = walk(u, me, own * sig[a], odd, q); }
      ev += sig[a] * v[a]; tried |= 1 << a;
    }
    for (int a = 0; a < ACTIONS; a++) if (tried >> a & 1) n.regret[a] += weight * float((v[a] - ev) / t.bb);
    return ev;
  }

  /** People do not bet in the sizes of this strategy. In one of five raises an opponent takes 0.7 to 2.2 times as much, in one of fifty any size up to all he has, so that the answers to that are learned too. */
  static int otherSize(const Table& t, int to, float chance) {
    if (chance < .8f) return to;
    const Legal l = t.legal(); const int unit = std::max(1, t.bb / 20); int x;
    if (chance < .98f) x = int((t.currentBet + (to - t.currentBet) * .7 * std::pow(3.2, (chance - .8) / .18)) / unit + .5) * unit;
    else { const double low = std::max(1, l.minRaiseTo - t.currentBet), high = std::max<double>(low, l.maxRaiseTo - t.currentBet); x = int((t.currentBet + low * std::pow(high / low, (chance - .98) / .02)) / unit + .5) * unit; }
    return std::min(l.maxRaiseTo, std::max(l.minRaiseTo, x));
  }

  /** Nobody can act any more before the last card: the mean of some ways to deal the rest, which takes much of the luck out. They are dealt once for a hand. */
  static constexpr int WAYS = 12; uint32_t way[3][WAYS][SEATS]; bool known[3]; int seats = 0;
  double allInValue(const Table& t, int me, int street) {
    if (!known[street]) {
      known[street] = true; const int n = street ? street + 2 : 0; uint64_t used = dealt; uint8_t c[5]; Board b; for (int i = 0; i < n; i++) { c[i] = card[i]; used |= 1ull << c[i]; }
      for (auto& w : way[street]) {
        uint64_t u = used; for (int i = n; i < 5; i++) { int x; do x = r.below(52); while (u >> x & 1); u |= 1ull << x; c[i] = uint8_t(x); }
        b.set(c, 5); for (int i = 0; i < seats; i++) w[i] = b.of(hole[i][0], hole[i][1]);
      }
    }
    const unsigned l = t.live(); double won[SEATS], sum = 0;
    if (bits(l) == 2) {
      const int one = __builtin_ctz(l), two = __builtin_ctz(l & ~(1u << one)); int result[3] = {}; for (const auto& w : way[street]) result[w[one] < w[two] ? 0 : w[one] == w[two] ? 1 : 2]++;
      uint32_t s[SEATS] = {}; s[two] = 2; for (int k = 0; k < 3; k++) if (result[k]) { s[one] = uint32_t(k + 1); t.settle(s, won); sum += result[k] * gained(t, won, me); }
    } else for (const auto& w : way[street]) { t.settle(w, won); sum += gained(t, won, me); }
    return sum / WAYS;
  }

  static Options allIn(const Table& t) { Options o; const Legal l = t.legal(); o.mask = l.canRaise && !t.raises ? 1 << FOLD | 1 << ALLIN : 1 << FOLD | 1 << CALL; o.to[ALLIN] = l.maxRaiseTo; return o; }

  /** One table for some hands: the risks of prize money are calculated once. */
  void sit(const Setup& s) {
    setup = &s; money = s.places > 0; if (!money) return;
    risks(s.chips, s.prize, s.places, risk, rate); double c[SEATS]; for (int i = 0; i < SEATS; i++) c[i] = s.chips[i]; for (int i = 0; i < s.seats; i++) before[i] = worth(c, s.chips, i, s.prize, s.places);
  }

  bool cards(const Setup& s) {
    board = r.below(boards->count); uint64_t used = boards->used[size_t(board)]; const uint8_t* g = &boards->group[size_t(board) * 3 * COMBOS]; form = &boards->form[size_t(board) * 3];
    card = &boards->card[size_t(board) * 5]; Board b; b.set(card, 5); dealt = 0; seats = s.seats; known[0] = known[1] = known[2] = false;
    for (int i = 0; i < s.seats; i++) {
      int x, y; do x = r.below(52); while (used >> x & 1); used |= 1ull << x; do y = r.below(52); while (used >> y & 1); used |= 1ull << y;
      hole[i][0] = uint8_t(x); hole[i][1] = uint8_t(y); dealt |= 1ull << x | 1ull << y;
      const int k = T.combo[x][y]; group[0][i] = T.pre[k]; for (int q = 0; q < 3; q++) group[q + 1][i] = g[q * COMBOS + k];
      score[i] = b.of(x, y); for (uint64_t& z : blur[i]) z = r.next();
    }
    return true;
  }
  void deal(const Setup& s, int dealer) {
    cards(s); Table t; if (!t.start(s.chips, dealer, s.stakes) || t.over) return;
    if (rule) { luck = r.next(); walk(t, alone); return; }
    for (int i = 0; i < s.seats; i++) { luck = r.next(); walk(t, i); }
  }
};

}   // namespace em541
