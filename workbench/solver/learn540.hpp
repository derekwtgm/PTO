// EightMax 5.40: how the strategy is learned (external-sampling Monte Carlo CFR). Used by train540.cpp and by the check against a known solution.
#pragma once
#include <atomic>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <string>
#include <sys/mman.h>
#include <thread>
#include "game540.hpp"
using namespace em540;

static double seconds() { using namespace std::chrono; return duration<double>(steady_clock::now().time_since_epoch()).count(); }
static int threads() { const char* e = std::getenv("THREADS"); return e ? std::atoi(e) : int(std::thread::hardware_concurrency()); }
template <class F> static void parallel(F f) { std::vector<std::thread> v; for (int i = 0; i < threads(); i++) v.emplace_back(f, i); for (auto& t : v) t.join(); }
static void fail(const std::string& s) { std::fprintf(stderr, "%s\n", s.c_str()); std::exit(1); }

struct Node { float regret[ACTIONS], used[ACTIONS]; };
struct Memory {
  std::vector<size_t> at; Node* node; size_t count = 0;
  Memory() { at.resize(SITUATIONS); for (int s = 0; s < SITUATIONS; s++) { at[s] = count; count += size_t(handsIn(s)); }
    node = static_cast<Node*>(mmap(nullptr, count * sizeof(Node), PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS | MAP_NORESERVE, -1, 0)); if (node == MAP_FAILED) fail("no memory"); madvise(node, count * sizeof(Node), MADV_HUGEPAGE); }
};

struct Boards {      // complete boards with the groups of all hands, prepared once
  int count; std::vector<uint8_t> group, texture, card; std::vector<uint64_t> used;
  Boards(int n, const uint8_t* table, uint64_t seed) : count(n), group(size_t(n) * 3 * COMBOS), texture(size_t(n) * 3), card(size_t(n) * 5), used(n) {
    flops(); std::atomic<int> todo{0};
    parallel([&](int) {
      Scratch w;
      for (int i; (i = todo++) < count;) {
        Rng r(seed + uint64_t(i) * 7919); uint8_t* c = &card[size_t(i) * 5]; uint64_t u = 0;
        for (int k = 0; k < 5; k++) { int x; do x = r.below(52); while (u >> x & 1); u |= 1ull << x; c[k] = uint8_t(x); }
        used[i] = u; Board b; uint8_t* g = &group[size_t(i) * 3 * COMBOS];
        b.set(c, 3); groupsFlop(b, table, g); texture[size_t(i) * 3] = uint8_t(b.texture());
        b.set(c, 4); groups(b, w, g + COMBOS); texture[size_t(i) * 3 + 1] = uint8_t(b.texture());
        b.set(c, 5); groups(b, w, g + 2 * COMBOS); texture[size_t(i) * 3 + 2] = uint8_t(b.texture());
      }
    });
  }
};

struct Setup { int seats, dealer, chips[SEATS]; Stakes stakes; };
static Setup anyTable(Rng& r) {
  Setup s{}; static const int kinds[] = { 2, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 6, 7, 7, 8, 8, 8, 8, 8 };
  s.seats = kinds[r.below(20)]; s.dealer = r.below(s.seats);
  const double lo = r.real() < .65 ? 8 : 2, hi = lo > 2 ? 60 : 250, base = lo * std::pow(hi / lo, r.real()); const bool same = r.real() < .5;
  for (int i = 0; i < s.seats; i++) { const double x = same ? base : base * std::exp(1.4 * (r.real() + r.real() - 1)); s.chips[i] = std::max(60, int(x * 100)); }
  const double a = r.real(); s.stakes = Stakes{ 50, 100, a < .55 ? 10 : a < .65 ? 13 : a < .85 ? 0 : 100, a >= .85, 0 };
  return s;
}

struct Learner {
  bool onlyAllIn = false;                        // fold or all-in: a small game with a known solution, for the check
  Memory& m; const Boards& boards; Rng r; float weight = 1; uint64_t visits = 0;
  uint8_t group[4][SEATS]; uint32_t score[SEATS]; const uint8_t* texture; double blur[SEATS][4];
  Learner(Memory& m_, const Boards& b, uint64_t seed) : m(m_), boards(b), r(seed) {}

  static int pick(const Spot& s, double x) { int k = 0; while (k < s.n - 1 && x >= s.share[k]) x -= s.share[k++]; return s.at[k]; }

  /** own: how likely "me" plays so far down this path. odd: somebody has done what this strategy never does (another size, a limp). */
  double walk(const Table& t, int me, float own = 1, bool odd = false) {
    if ((t.folded >> me & 1)) return -t.total[me];
    if (t.over) { double won[SEATS]; t.settle(score, won); return won[me] - t.total[me]; }
    const int p = t.actor; const Spot s = situation(t, texture);
    const int at = pick(s, blur[p][int(t.street)]);
    Node& n = m.node[m.at[at] + group[int(t.street)][p]]; visits++; __builtin_prefetch(&n); __builtin_prefetch(&n.used[4]);
    const Options o = onlyAllIn ? allIn(t) : options(t, shoves(at));
    float sig[ACTIONS], sum = 0, top = -1e30f;
    for (int a = 0; a < ACTIONS; a++) if (o.mask >> a & 1) { if (n.regret[a] > 0) sum += n.regret[a]; top = std::max(top, n.regret[a]); }
    int same = 0; if (sum <= 0) for (int a = 0; a < ACTIONS; a++) same += (o.mask >> a & 1) && n.regret[a] == top;
    for (int a = 0; a < ACTIONS; a++) sig[a] = !(o.mask >> a & 1) ? 0 : sum > 0 ? std::max(0.f, n.regret[a]) / sum : n.regret[a] == top ? 1.f / float(same) : 0;      // none is good: the least bad one
    if (p != me) {
      double x = r.real(); int a = -1;
      for (int k = 0; k < ACTIONS; k++) if (o.mask >> k & 1) { n.used[k] += weight * sig[k]; if (x >= 0) { a = k; x -= sig[k]; } }
      const int luck = onlyAllIn ? 200 : r.below(200);                                                    // rare slips, so that the answers to unusual play are learned too
      if (luck < 2) do a = r.below(ACTIONS); while (!(o.mask >> a & 1)); else if (luck < 12 && o.rare) a = CALL;
      const int to = a == SMALL || a == BIG ? otherSize(t, o.to[a]) : o.to[a]; Table u = t; u.act(Action(a), to); return walk(u, me, own, odd || to != o.to[a] || !(o.mask >> a & 1));
    }
    // What the shares are averages of is noted when somebody else learns. But with two players left the answer to something odd is only met by the one who learns.
    if (odd) for (int a = 0; a < ACTIONS; a++) n.used[a] += weight * own * sig[a];
    double v[ACTIONS], ev = 0; int tried = 0; const float hopeless = -400 * weight;
    for (int a = 0; a < ACTIONS; a++) if (o.mask >> a & 1) {
      if (n.regret[a] < hopeless && sig[a] <= 0 && r.below(20)) continue;                // a hopeless choice (never played now) is tried once in 20 times
      const int twin = a > SMALL && (tried >> SMALL & 1) && o.to[a] == o.to[SMALL] ? SMALL : a > BIG && (tried >> BIG & 1) && o.to[a] == o.to[BIG] ? BIG : -1;
      if (twin >= 0) v[a] = v[twin];                                                      // the same bet under another name
      else { Table u = t; u.act(Action(a), o.to[a]); v[a] = walk(u, me, own * sig[a], odd); }
      ev += sig[a] * v[a]; tried |= 1 << a;
    }
    for (int a = 0; a < ACTIONS; a++) if (tried >> a & 1) n.regret[a] += weight * float((v[a] - ev) / t.bb);
    return ev;
  }

  /** People do not bet in the two sizes of this strategy. In one of five raises an opponent takes 0.7 to 2.2 times as much, so that the answers to that are learned too. */
  int otherSize(const Table& t, int to) {
    if (r.below(5)) return to;
    const Legal l = t.legal(); const int unit = std::max(1, t.bb / 20), x = int((t.currentBet + (to - t.currentBet) * .7 * std::pow(3.2, r.real())) / unit + .5) * unit;
    return std::min(l.maxRaiseTo, std::max(l.minRaiseTo, x));
  }

  static Options allIn(const Table& t) { Options o; const Legal l = t.legal(); o.mask = l.canRaise && !t.raises ? 1 << FOLD | 1 << ALLIN : 1 << FOLD | 1 << CALL; o.to[ALLIN] = l.maxRaiseTo; return o; }

  void deal(const Setup& s) {
    const int b = r.below(boards.count); uint64_t used = boards.used[b]; const uint8_t* g = &boards.group[size_t(b) * 3 * COMBOS]; texture = &boards.texture[size_t(b) * 3];
    Board board; board.set(&boards.card[size_t(b) * 5], 5);
    for (int i = 0; i < s.seats; i++) {
      int x, y; do x = r.below(52); while (used >> x & 1); used |= 1ull << x; do y = r.below(52); while (used >> y & 1); used |= 1ull << y;
      const int k = T.combo[x][y]; group[0][i] = T.pre[k]; for (int q = 0; q < 3; q++) group[q + 1][i] = g[q * COMBOS + k];
      score[i] = board.of(x, y); for (double& z : blur[i]) z = r.real();
    }
    Table t; if (!t.start(s.chips, s.dealer, s.stakes) || t.over) return;
    for (int i = 0; i < s.seats; i++) walk(t, i);
  }
};

