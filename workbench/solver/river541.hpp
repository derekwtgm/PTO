// EightMax 5.41, live solver: the river between two players, solved and not tried out. All hands of both players, exact card removal, no groups of hands: for the given ranges and sizes
// the strategies of both players approach an equilibrium, and what is still missing is measured (gap: how much a perfect opponent would win on average, in shares of the pot).
// Method: discounted CFR in turns (Brown and Sandholm 2019), the same number of rounds for the same question, so the answer never depends on the speed of the computer.
#pragma once
#include <functional>
#include "model541.hpp"
namespace em541 {

constexpr double SIZES[10] = { .2, .25, .33, .5, .66, .75, 1, 1.25, 1.5, 2 };      // bets in shares of the pot (for a raise: of the pot after the call)
/** The bets and raises that are tried: whole bet of each, rising; the last one is all-in. wide: all ten sizes (of a raise those that are large enough for the rules), else those of the learned strategy. A bet that leaves less than a quarter of the chips behind is all-in. */
inline void amounts(const Table& t, bool wide, std::vector<int>& to) {
  to.clear(); const Legal l = t.legal(); if (!l.canRaise) return; const int p = t.actor, cap = highest(t, l), unit = std::max(1, t.bb / 20), pot = t.pot(p) + l.callAmount;
  const auto put = [&](double f) { int x = int((t.currentBet + pot * f) / unit + .5) * unit; if (x < l.minRaiseTo) { if (wide && t.raises) return; x = l.minRaiseTo; } if (x - t.bet[p] <= .75 * (cap - t.bet[p]) && (to.empty() || x > to.back())) to.push_back(x); };
  if (wide) for (double f : SIZES) put(f); else if (t.raises == 0) for (double f : { .33, .75, 1.5 }) put(f); else if (t.raises == 1) for (double f : { .65, 1.2 }) put(f);
  to.push_back(cap);
}

struct River {
  static constexpr int LARGEST = 800;      // decisions of a tree: usual ones have less than 300; only dozens of tiny raises make it larger, and then nothing is solved
  static constexpr int MOST = 19;      // fold, call, ten sizes, all-in, six more that somebody asks for
  struct Side { int n = 0, seat = 0; std::vector<int16_t> combo; std::vector<uint8_t> a, b; std::vector<float> reach; std::vector<uint32_t> score; std::vector<int> low, high, twin; } side[2];      // hands from the weakest to the strongest; low, high: hands of the other one that are weaker, not stronger; twin: the same two cards
  struct Node { int8_t who = 0, n = 0; int path = -1; int child[MOST] = {}, act[MOST] = {}, to[MOST] = {}; float forced = 0; std::vector<float> regret, sum, habit; };
  struct End { bool shown = false; float u[2][3] = {}; };      // what each player has at the end when he is beaten, shares, wins
  std::vector<Node> nodes; std::vector<End> ends; std::vector<float> pool; int here = -1, rounds = 0, deep = 0, wide = 0; bool large = false;      // deep, wide: actions one after the other, choices of one player: so much room is needed

  using Worth = std::function<void(const Table&, bool, float (*)[3])>;                // fills End::u
  using Habit = std::function<float(const Table&, const Node&, int, std::vector<float>&)>;      // how a player is known to act at a node: share of it, and the shares of his choices for each of his hands

  /** range: weights of the 1,326 hands of both players; start: the table when the river card lies there; path: what has happened on the river; also: bets that are looked at beside the usual ones at the decision that is asked for. */
  void build(const Board& board, const Table& start, const int* seats, const float* const* range, const std::vector<std::pair<int, int>>& path, const Worth& worth, const Habit& habit, const std::vector<int>& also = {}) {
    for (int k = 0; k < 2; k++) {
      Side& s = side[k]; s = Side{}; s.seat = seats[k]; float top = 0; for (int h = 0; h < COMBOS; h++) top = std::max(top, range[k][h]); std::vector<std::pair<uint32_t, int>> order;
      for (int h = 0; h < COMBOS; h++) if (range[k][h] > 1e-5f * top && !(board.used >> T.first[h] & 1) && !(board.used >> T.second[h] & 1)) order.push_back({ board.of(T.first[h], T.second[h]), h });
      std::sort(order.begin(), order.end()); s.n = int(order.size()); double all = 0; for (const auto& o : order) all += range[k][o.second];
      for (const auto& o : order) { s.combo.push_back(int16_t(o.second)); s.a.push_back(T.first[o.second]); s.b.push_back(T.second[o.second]); s.reach.push_back(float(range[k][o.second] / all)); s.score.push_back(o.first); }
    }
    for (int k = 0; k < 2; k++) {
      Side& s = side[k]; const Side& o = side[1 - k]; std::vector<int> at(COMBOS, -1); for (int i = 0; i < o.n; i++) at[size_t(o.combo[size_t(i)])] = i;
      for (int i = 0; i < s.n; i++) { s.low.push_back(int(std::lower_bound(o.score.begin(), o.score.end(), s.score[size_t(i)]) - o.score.begin())); s.high.push_back(int(std::upper_bound(o.score.begin(), o.score.end(), s.score[size_t(i)]) - o.score.begin())); s.twin.push_back(at[size_t(s.combo[size_t(i)])]); }
    }
    nodes.clear(); ends.clear(); here = -1; rounds = deep = wide = 0; large = false; grow(start, path, 0, worth, habit, also, 1); if (large) { here = -1; return; }
    pool.assign(size_t(std::max(side[0].n, side[1].n) + 1) * size_t(2 * (wide + 1)) * size_t(deep + 1), 0.f);
  }

  int grow(const Table& t, const std::vector<std::pair<int, int>>& path, int step, const Worth& worth, const Habit& habit, const std::vector<int>& also, int level) {      // step: number of actions of the path so far, -1 beside it
    if (t.over) { End e; e.shown = t.over == 2; worth(t, e.shown, e.u); ends.push_back(e); return -int(ends.size()); }
    if (nodes.size() >= LARGEST) { large = true; return -1; }
    const Legal l = t.legal(); Node k; k.who = int8_t(t.actor == side[0].seat ? 0 : 1); const bool now = step == int(path.size()), before = step >= 0 && !now; std::vector<int> to; amounts(t, now, to); deep = std::max(deep, level);
    if (now && l.canRaise && !also.empty()) { for (int x : also) if (x > t.currentBet) { x = std::min(x, highest(t, l)); if (std::find(to.begin(), to.end(), x) == to.end()) to.push_back(x); } std::sort(to.begin(), to.end()); }
    if (before && path[size_t(step)].first == 2 && l.canRaise) {      // the bet that was really made takes the place of the one that is nearest to it, all-in stays
      const int x = std::min(path[size_t(step)].second, highest(t, l)); size_t best = 0; double far = 1e9;
      for (size_t i = 0; i < to.size(); i++) { const double d = std::abs(log2of(double(std::max(1, x - t.currentBet)) / std::max(1, to[i] - t.currentBet))); if (d < far) { far = d; best = i; } }
      if (to[best] != x) { if (best + 1 < to.size() && far < .7) to[best] = x; else to.push_back(x); std::sort(to.begin(), to.end()); }
    }
    const auto add = [&](int act, int x) { k.act[k.n] = act; k.to[k.n++] = x; };
    if (!l.canCheck) add(FOLD, 0);
    add(CALL, 0); for (int x : to) if (k.n < MOST) add(ALLIN, x);
    if (before) { const auto& p = path[size_t(step)]; for (int i = 0; i < k.n; i++) if (p.first == 2 ? k.act[i] == ALLIN && k.to[i] == std::min(p.second, highest(t, l)) : k.act[i] == p.first) k.path = i; }
    const size_t n = size_t(side[k.who].n); const int me = int(nodes.size()); if (now) here = me;
    wide = std::max(wide, int(k.n)); k.regret.assign(n * size_t(k.n), 0.f); k.sum = k.regret; k.forced = habit(t, k, k.who, k.habit); if (k.forced <= 0) k.habit.clear();
    nodes.push_back(std::move(k));
    for (int i = 0; i < nodes[size_t(me)].n; i++) { Table u = t; u.act(nodes[size_t(me)].act[i], nodes[size_t(me)].to[i]); const int c = grow(u, path, step >= 0 && i == nodes[size_t(me)].path ? step + 1 : -1, worth, habit, also, level + 1); nodes[size_t(me)].child[i] = c; }
    return me;
  }

  /** What the hands of player me are worth at the end against the hands of the other one. */
  void finish(const End& e, int me, const float* __restrict theirs, float* __restrict out) const {
    const Side &s = side[me], &o = side[1 - me]; float card[52] = {}, all = 0; for (int i = 0; i < o.n; i++) { const float x = theirs[i]; all += x; card[o.a[size_t(i)]] += x; card[o.b[size_t(i)]] += x; }
    const float *u = e.u[me];
    if (!e.shown) { for (int i = 0; i < s.n; i++) { const size_t k = size_t(i); out[i] = u[0] * (all - card[s.a[k]] - card[s.b[k]] + (s.twin[k] >= 0 ? theirs[s.twin[k]] : 0)); } return; }
    float less[52] = {}, sum = 0; int j = 0; const float win = u[2] - u[1], tie = u[1] - u[0];
    for (int i = 0; i < s.n;) {
      int end = i; while (end < s.n && s.score[size_t(end)] == s.score[size_t(i)]) end++;
      const auto pass = [&](int until) { for (; j < until; j++) { const float x = theirs[j]; sum += x; less[o.a[size_t(j)]] += x; less[o.b[size_t(j)]] += x; } };
      pass(s.low[size_t(i)]); for (int h = i; h < end; h++) { const size_t k = size_t(h); out[h] = u[0] * (all - card[s.a[k]] - card[s.b[k]] + (s.twin[k] >= 0 ? theirs[s.twin[k]] : 0)) + win * (sum - less[s.a[k]] - less[s.b[k]]); }
      pass(s.high[size_t(i)]); for (int h = i; h < end; h++) { const size_t k = size_t(h); out[h] += tie * (sum - less[s.a[k]] - less[s.b[k]] + (s.twin[k] >= 0 ? theirs[s.twin[k]] : 0)); }
      i = end;
    }
  }

  /** The shares of all hands at a node: from the regrets (while learning) or on average (afterwards). free: the part that is not habit. */
  void shares(const Node& k, bool average, float* __restrict s, bool free = false) const {
    const int n = side[k.who].n, m = k.n; const float* __restrict v = average ? k.sum.data() : k.regret.data(); float* __restrict all = s + n * m; for (int i = 0; i < n; i++) all[i] = 0;
    for (int a = 0; a < m; a++) { const float* __restrict x = v + a * n; float* __restrict y = s + a * n; for (int i = 0; i < n; i++) { y[i] = x[i] > 0 ? x[i] : 0; all[i] += y[i]; } }
    const float even = 1.f / float(m); for (int a = 0; a < m; a++) { float* __restrict y = s + a * n; for (int i = 0; i < n; i++) y[i] = all[i] > 1e-20f ? y[i] / all[i] : even; }
    if (k.forced > 0 && !free) for (int i = 0; i < n * m; i++) s[i] = (1 - k.forced) * s[i] + k.forced * k.habit[size_t(i)];
  }

  enum Mode { LEARN, VALUE, BEST };
  std::vector<float> atHere;       // VALUE: what each choice at the node "here" is worth to each hand of the player to act there
  std::vector<float> theirsHere;
  void walk(int at, int me, const float* mine, const float* theirs, float* __restrict out, float* w, Mode mode) {
    if (at < 0) return finish(ends[size_t(-at - 1)], me, theirs, out);
    Node& k = nodes[size_t(at)]; const int n = side[me].n, m = k.n; float* s = w;
    if (k.who != me) {
      const int o = side[k.who].n; shares(k, mode != LEARN, s); w += o * (m + 1); float *r = w, *v = w + o; w += o + n; for (int i = 0; i < n; i++) out[i] = 0;
      for (int a = 0; a < m; a++) {
        float all = 0; const float* x = s + a * o; for (int i = 0; i < o; i++) { r[i] = theirs[i] * x[i]; all += r[i]; } if (all <= 0) continue;
        walk(k.child[a], me, mine, r, v, w, mode); for (int i = 0; i < n; i++) out[i] += v[i];
      }
      return;
    }
    shares(k, mode != LEARN, s, mode == LEARN); w += n * (m + 1); float *v = w, *r = w + n * m; w += n * (m + 1);
    for (int a = 0; a < m; a++) {
      // For the average the hands go whole through what has really happened: also those that hardly ever do it must learn what comes after it.
      const float* x = s + a * n; if (mode == LEARN) { if (k.path == a) for (int i = 0; i < n; i++) r[i] = mine[i]; else if (k.forced > 0) { const float* f = &k.habit[size_t(a * n)]; for (int i = 0; i < n; i++) r[i] = mine[i] * ((1 - k.forced) * x[i] + k.forced * f[i]); } else for (int i = 0; i < n; i++) r[i] = mine[i] * x[i]; }
      walk(k.child[a], me, r, theirs, v + a * n, w, mode);
    }
    if (mode == BEST) {
      for (int i = 0; i < n; i++) { float b = v[i]; for (int a = 1; a < m; a++) b = std::max(b, v[a * n + i]); out[i] = b; }
      if (k.forced > 0) for (int i = 0; i < n; i++) { float f = 0; for (int a = 0; a < m; a++) f += k.habit[size_t(a * n + i)] * v[a * n + i]; out[i] = (1 - k.forced) * out[i] + k.forced * f; }
      return;
    }
    for (int i = 0; i < n; i++) out[i] = 0;
    for (int a = 0; a < m; a++) { const float *x = s + a * n, *y = v + a * n; for (int i = 0; i < n; i++) out[i] += x[i] * y[i]; }
    if (mode == VALUE) { if (at == here) { atHere.assign(v, v + n * m); theirsHere.assign(theirs, theirs + side[1 - me].n); } return; }
    const float up = gain, down = .5f, old = fade;      // LEARN
    for (int a = 0; a < m; a++) {
      const float *y = v + a * n, *x = s + a * n; float *g = &k.regret[size_t(a * n)], *u = &k.sum[size_t(a * n)];
      for (int i = 0; i < n; i++) { g[i] = g[i] * (g[i] > 0 ? up : down) + (y[i] - out[i]); u[i] = u[i] * old + mine[i] * x[i]; }
    }
    if (k.forced > 0) for (int i = 0; i < n; i++) { float f = 0; for (int a = 0; a < m; a++) f += k.habit[size_t(a * n + i)] * v[a * n + i]; out[i] = (1 - k.forced) * out[i] + k.forced * f; }
  }
  float gain = 1, fade = 1;

  /** Some more rounds. */
  void learn(int more) {
    std::vector<float> out(size_t(std::max(side[0].n, side[1].n)));
    for (int until = rounds + more; rounds < until;) {
      const double t = rounds++, p = t * std::sqrt(t); gain = float(p / (p + 1)); fade = float((t / (t + 1)) * (t / (t + 1)));
      for (int me = 0; me < 2; me++) walk(0, me, side[me].reach.data(), side[1 - me].reach.data(), out.data(), pool.data(), LEARN);
    }
  }
  /** How much both players together could still win by playing better, half of it, in the unit of End::u. */
  double missing() {
    std::vector<float> a(size_t(std::max(side[0].n, side[1].n))), b = a; double sum = 0, pairs = 0;
    for (int i = 0; i < side[0].n; i++) { const int c = side[0].combo[size_t(i)]; double x = 0; if (!i) { all_.assign(52, 0); total_ = 0; for (int j = 0; j < side[1].n; j++) { const double y = side[1].reach[size_t(j)]; total_ += y; all_[side[1].a[size_t(j)]] += y; all_[side[1].b[size_t(j)]] += y; } }
      x = total_ - all_[T.first[c]] - all_[T.second[c]] + (side[0].twin[size_t(i)] >= 0 ? side[1].reach[size_t(side[0].twin[size_t(i)])] : 0); pairs += side[0].reach[size_t(i)] * x; }
    for (int me = 0; me < 2; me++) {
      walk(0, me, nullptr, side[1 - me].reach.data(), a.data(), pool.data(), BEST); walk(0, me, nullptr, side[1 - me].reach.data(), b.data(), pool.data(), VALUE);
      for (int i = 0; i < side[me].n; i++) sum += double(side[me].reach[size_t(i)]) * double(a[size_t(i)] - b[size_t(i)]);
    }
    return pairs > 0 ? sum / 2 / pairs : 0;
  }
  std::vector<double> all_; double total_ = 0;
  /** With which weight each hand of a player comes to the decision that is asked for: what he had at the start, times how often the solution makes with it what has happened. */
  std::vector<float> reached(int k) {
    std::vector<float> r = side[k].reach; const size_t n = r.size();
    for (int at = 0; at != here;) { if (at < 0) return {}; const Node& x = nodes[size_t(at)]; if (x.path < 0) return {}; if (x.who == k) { shares(x, true, pool.data()); for (size_t i = 0; i < n; i++) r[i] *= pool[size_t(x.path) * n + i]; } at = x.child[x.path]; } return r;
  }
  int find(int k, int combo) const { for (int i = 0; i < side[k].n; i++) if (side[k].combo[size_t(i)] == combo) return i; return -1; }
  /** Shares and values of the choices at "here" for the hands of player k (the one who acts there): share[a * n + i], value[a * n + i]. Hands that meet none of the other's hands get no value (NaN). */
  bool answers(int k, std::vector<float>& share, std::vector<float>& value) {
    const Side& s = side[k]; const size_t n = size_t(s.n); std::vector<float> out(n); atHere.clear(); walk(0, k, nullptr, side[1 - k].reach.data(), out.data(), pool.data(), VALUE); if (atHere.empty()) return false;
    const Node& x = nodes[size_t(here)]; shares(x, true, pool.data(), true); share.assign(pool.begin(), pool.begin() + std::ptrdiff_t(n * size_t(x.n))); value = atHere; const Side& o = side[1 - k]; double card[52] = {}, all = 0;
    for (int i = 0; i < o.n; i++) { const double y = theirsHere[size_t(i)]; all += y; card[o.a[size_t(i)]] += y; card[o.b[size_t(i)]] += y; }
    for (size_t i = 0; i < n; i++) { const double mass = all - card[s.a[i]] - card[s.b[i]] + (s.twin[i] >= 0 ? theirsHere[size_t(s.twin[i])] : 0); for (int a = 0; a < x.n; a++) value[size_t(a) * n + i] = mass > 1e-9 * all ? float(value[size_t(a) * n + i] / mass) : __builtin_nanf(""); }
    return all > 0;
  }
  /** The same for one hand. False when the other one never gets there with a hand that is possible beside it. */
  bool answer(int k, int hand, std::vector<double>& share, std::vector<double>& value) {
    std::vector<float> s, v; if (!answers(k, s, v)) return false; const size_t n = size_t(side[k].n), m = size_t(nodes[size_t(here)].n); share.assign(m, 0); value = share;
    for (size_t a = 0; a < m; a++) { share[a] = s[a * n + size_t(hand)]; value[a] = v[a * n + size_t(hand)]; if (!(std::abs(value[a]) < 1e30)) return false; } return true;
  }
};

}   // namespace em541
