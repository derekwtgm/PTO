// EightMax 5.41, live solver: what the hands so far say about how one opponent plays, and how that changes what is expected of him.
// Everybody is expected to play the learned strategy. Each decision that was seen moves this expectation a little, each kind of decision for itself; the more decisions of a kind were
// seen, the surer the result. Two things must hold before any of it counts (see Trust). First, all his decisions together must prove that he does not play like the learned strategy:
// Seen::proof is a test that may be looked at after every hand, and its rate of false alarms has a mathematical upper limit. Then only the part of a difference counts that is certain enough.
// So a few hands change nothing, and somebody who plays like the strategy stays what he is.
#pragma once
#include "policy541.hpp"
namespace em541 {

constexpr int KINDS = 6, ACTS = 4;      // kinds of decisions; what can be done: fold, check or call, raise, all-in
/** Before the flop 0: nobody has raised, 1: one raise, 2: more raises or an all-in. After it 3: no bet, 4: a bet, 5: a raise or an all-in. */
inline int kindOf(const Table& t) {
  const bool all = t.raises && t.aggressor >= 0 && !t.stack[t.aggressor];
  if (!t.street) return !t.raises ? 0 : t.raises == 1 && !all ? 1 : 2;
  return !t.currentBet ? 3 : t.raises == 1 && !all ? 4 : 5;
}
inline int actOf(int a, int to, int cap) { return a <= CALL ? a : to >= cap ? 3 : 2; }      // cap: the highest bet that anybody can match

/** e^x, the same on every system (only plus, times and divided). */
inline double exp2of(double x) {      // 2^x
  if (x < -1000) return 0; if (x > 1000) x = 1000; const double whole = std::floor(x), y = (x - whole) * .6931471805599453; double s = 1; for (int k = 13; k > 0; k--) s = 1 + s * y / k;
  const uint64_t b = uint64_t(int64_t(whole) + 1023) << 52; double p; std::memcpy(&p, &b, 8); return s * p;
}
inline double expOf(double x) { return exp2of(x * 1.4426950408889634); }
/** Base-2 logarithm with full precision, the same on every system. */
inline double logOf(double x) {
  uint64_t b; std::memcpy(&b, &x, 8); int e = int(b >> 52) - 1023; b = (b & 0xfffffffffffffull) | 0x3ff0000000000000ull; double m; std::memcpy(&m, &b, 8); if (m > 1.4142135623730951) { m *= .5; e++; }
  const double z = (m - 1) / (m + 1), q = z * z; double s = 0; for (int k = 25; k > 0; k -= 2) s = s * q + 1. / k; return e + 2.8853900817779268 * z * s;
}
/** The part of a normal distribution that is more than z standard errors away from the middle, on both sides together. */
inline double beyondOf(double z) {
  static constexpr double C[10] = { -1.26551223, 1.00002368, .37409196, .09678418, -.18628806, .27886807, -1.13520398, 1.48851587, -.82215223, .17087277 };
  const double x = z / 1.4142135623730951, t = 1 / (1 + .5 * x); double s = 0; for (int i = 9; i >= 0; i--) s = s * t + C[i]; return std::min(1., t * expOf(s - x * x));
}

// ---------------------------------------------------------------- how good a group of hands is: the share of better hands

constexpr uint8_t BETTER[CLASSES] = {      // before the flop, in 255ths (won against any two cards, exact)
  122, 254, 252, 247, 249, 245, 232, 217, 195, 174, 149, 120, 82, 241, 90, 242, 237, 239, 235, 229, 208, 189, 165, 138, 113, 72,
  231, 218, 64, 223, 225, 220, 215, 202, 180, 158, 132, 102, 65, 227, 212, 197, 35, 211, 205, 198, 187, 176, 152, 125, 95, 54,
  228, 213, 200, 185, 21, 192, 183, 172, 161, 145, 115, 86, 57, 222, 207, 194, 178, 164, 9, 168, 155, 143, 130, 106, 80, 46,
  206, 201, 185, 170, 157, 142, 8, 140, 128, 110, 93, 68, 40, 191, 182, 178, 162, 147, 134, 117, 6, 108, 97, 75, 52, 31,
  169, 163, 154, 151, 135, 118, 100, 88, 5, 78, 62, 42, 23, 148, 136, 135, 126, 119, 103, 89, 74, 60, 4, 50, 33, 18,
  123, 117, 104, 100, 91, 85, 70, 58, 43, 36, 3, 28, 16, 99, 88, 84, 73, 67, 59, 47, 37, 26, 25, 20, 2, 13,
  60, 48, 44, 37, 38, 29, 25, 22, 14, 11, 10, 8, 1 };
struct Better {
  float of[3][CLASSES] = {};      // before the flop; flop and turn; river
  Better() {
    for (int g = 0; g < CLASSES; g++) of[0][g] = float(BETTER[g]) / 255;
    for (int g = 0; g < GROUPS; g++) { const int l = g / 4; of[1][g] = (l ? ABOVE[l - 1] : 0) * .5f + std::min(1.f, ABOVE[l]) * .5f; }
    for (int g = 0; g < GROUPS; g++) { const bool b = g >= RIVER_LEVELS; const int l = b ? g - RIVER_LEVELS : g; const float* up = b ? ABOVE_BLOCK : ABOVE_RIVER; of[2][g] = (l ? up[l - 1] : b ? .179f : 0) * .5f + std::min(1.f, up[l]) * .5f; }
  }
};
inline const Better BEST;
inline float better(int street, int group) { return BEST.of[street == 0 ? 0 : street == 3 ? 2 : 1][group]; }

// ---------------------------------------------------------------- what was seen

/** Ways to play differently that the test of evidence knows from the start (see Seen::note): how much of its money each of them gets, the kinds of decisions it is about (bits), how many times as
 *  often as usual somebody of this way does each action, and whether his raises are larger (or smaller) than usual. The first one is no fixed way: it is what the numbers say about him by now. */
struct Way { double part; int kinds; double times[ACTS]; double lean; };
constexpr int WAYS = 10, FACED = 1 << 1 | 1 << 2 | 1 << 4 | 1 << 5, BEFORE = 1 | 1 << 1 | 1 << 2, EVERY = 63;
constexpr Way WAY[WAYS] = {
  { .5, EVERY, { 1, 1, 1, 1 }, 0 },
  { .08, FACED, { 2, 1, 1, 1 }, 0 }, { .07, FACED, { 1. / 3, 1, 1, 1 }, 0 },          // gives up too often against bets; hardly ever gives up
  { .07, EVERY, { 1, 1, 3, 3 }, 0 }, { .06, EVERY, { 1, 1, .5, .5 }, 0 },              // raises too often; hardly ever raises
  { .06, EVERY, { 1, 1, 1, 5 }, 0 },                                                  // all-in too often
  { .05, BEFORE, { 2, 1, 1, 1 }, 0 }, { .05, BEFORE, { .5, 1, 1, 1 }, 0 },             // plays too few hands; too many
  { .03, 0, { 1, 1, 1, 1 }, 2 }, { .03, 0, { 1, 1, 1, 1 }, -2 } };                     // bets too much; too little
constexpr int LEANS = 3; constexpr double LEAN[LEANS] = { 0, 2, -2 };      // 0: Seen::lean

struct Seen {
  double hands = 0;
  double did[KINDS][ACTS] = {}, usual[KINDS][ACTS] = {}, spread[KINDS][ACTS] = {};      // how often he did it; how often the learned strategy would have done it; variance of that number
  double shift[KINDS][ACTS] = {}, sure[KINDS][ACTS];                                    // how much more (or less) likely the action is, as a logarithm; and how sure that is (1 / variance)
  double raises[2] = {}, size[2] = {};                                                  // before and after the flop: raises that were not all-in, and the sum of log2(size / usual size)
  double cards[5] = {}, shown = 0;                                                      // shown hands: how well "his cards do not matter" 0, 1/4 ... 1 explains what he did with them (logarithms)
  double proof[WAYS];                                                                   // the evidence that he does not play like the learned strategy, for each way (logarithms, see note)
  Seen() { for (auto& k : sure) for (double& x : k) x = 1; for (double& x : proof) x = -LEAST; }
  static constexpr int NUMBERS = 1 + 5 * KINDS * ACTS + 4 + 6 + WAYS;
  /** All numbers in one row, in thousandths, for the app that keeps them between the hands. */
  template <class F> void each(F f) { f(hands); for (auto* m : { did, usual, spread, shift, sure }) for (int k = 0; k < KINDS; k++) for (int a = 0; a < ACTS; a++) f(m[k][a]); for (double& x : raises) f(x); for (double& x : size) f(x); for (double& x : cards) f(x); f(shown); for (double& x : proof) f(x); }
  /** Can these numbers come from hands that were read? In a damaged file they need not. (The app keeps thousandths, so a little is lost with every hand.) */
  bool sound() const {
    const double some = .002 * (1 + hands); const auto in = [](double x, double low, double high) { return x >= low - .001 && x <= high + .001; }; if (!in(hands, 0, 1e7)) return false;
    for (int k = 0; k < KINDS; k++) for (int a = 0; a < ACTS; a++) if (!in(did[k][a], 0, 1e9) || !in(usual[k][a], 0, 1e9) || !in(spread[k][a], 0, usual[k][a] + some) || !in(shift[k][a], -FAR, FAR) || !in(sure[k][a], 1, MOST)) return false;
    for (int i = 0; i < 2; i++) if (!in(raises[i], 0, 1e9) || !in(size[i], -3 * raises[i] - some, 3 * raises[i] + some)) return false;
    for (double x : cards) if (!in(x, -1e6, 1e6)) return false;
    for (double x : proof) if (!in(x, -LEAST, PROVEN)) return false;
    return in(shown, 0, 1e7);
  }
  double count(int kind) const { double n = 0; for (double x : did[kind]) n += x; return n; }
  double count() const { double n = 0; for (int k = 0; k < KINDS; k++) n += count(k); return n; }

  static constexpr double MOST = 40, FAR = 9;      // surer than this it never gets: what was seen long ago counts less and less; no action becomes more than e^9 times as likely
  static constexpr double SLIPS = .03, LEAST = 20, PROVEN = 16;
  /** His raises are so much larger (or smaller) than usual, as a power of 2, with some caution. */
  double larger(int later) const { return std::clamp(size[later] / (raises[later] + 6), -1.5, 1.5); }
  /** For the bet on the size of his next raise: a size counts 2^(lean * its power of 2) times as much as usual. Fair, whatever it is, when it is divided by the average of that over the usual sizes. */
  double lean(int later) const { return std::clamp(larger(later) * 4, -3., 3.); }
  /**
   * One decision: what he did, what the learned strategy does here with the hands he can hold (base), and what was expected of him (now).
   * The evidence is a bet at fair odds against the learned strategy: before each decision everything is laid on the forecast "now", and what he really does pays 1 / base. Against somebody
   * who plays the learned strategy, also with slips in up to 3 of 100 decisions, such a bet wins nothing on average, whatever the forecast is. So the chance that it ever grows to the
   * n-fold is at most 1 / n (Ville's inequality), however often one looks. Half of the money is laid from the first decision on, the rest little by little later, for somebody who changes.
   * The money is shared out between several forecasts, each of them a fair bet of its own (WAY): so clear habits show after few hands, without having to be discovered first.
   * Nothing is laid on a decision when the forecast itself does not expect to win there (it says the same as the strategy, or nearly): that is fair, too, and keeps what has been won.
   * size: the same bet on the size of a raise, for each lean (1 when there was none).
   */
  void note(int kind, int act, const double* base, const double* now, const double* size_ = nullptr) {
    const double n = count() + 1, start = n < 1.5 ? .5 : .5 / (n * (n - 1));
    for (int i = 0; i < WAYS; i++) {
      const Way& w = WAY[i]; double all = 0, hope = 0, wins = 1; const bool says = !i || (w.kinds >> kind & 1); if (i && says) for (int a = 0; a < ACTS; a++) all += base[a] * w.times[a];
      if (!i || all > 0) for (int a = 0; a < ACTS; a++) {
        const double his = i ? base[a] * w.times[a] / all : now[a], win = ((1 - SLIPS) * his + SLIPS / ACTS) / std::max(base[a], (1 - SLIPS) * base[a] + SLIPS / ACTS);
        if (his > 0) hope += his * logOf(win); if (a == act) wins = win;
      }
      if (!(hope > 0)) wins = 1; const double sized = !size_ ? 1 : i == 0 ? size_[0] : w.lean > 0 ? size_[1] : w.lean < 0 ? size_[2] : 1;
      proof[i] = std::clamp(logOf((expOf(proof[i]) + start) * wins * std::min(sized, 8.)) * .6931471805599453, -LEAST, PROVEN);
    }
    for (int a = 0; a < ACTS; a++) {
      did[kind][a] += a == act; usual[kind][a] += base[a]; spread[kind][a] += base[a] * (1 - base[a]); if (now[a] <= 0 && a != act) continue;
      sure[kind][a] = std::min(MOST, sure[kind][a] + now[a] * (1 - now[a])); shift[kind][a] = std::clamp(shift[kind][a] + (double(a == act) - now[a]) / sure[kind][a], -FAR, FAR);
    }
  }
};

/** How careful to be: z = how strong the evidence must be that somebody plays differently at all: 1.5 allows a false alarm in at most 13.4 %, 2.5 in at most 1.2 % of all sessions with somebody who plays like the learned
 *  strategy. When that is proven, DOUBTED * z standard errors of each difference are still not believed. least = decisions of a kind that must have been seen before it counts at all. */
struct Trust { bool on = false; double z = 1.5; int least = 12; };
/** How often somebody who plays like the learned strategy would ever look so different, at most (1: nothing is proven). */
inline double chanceOf(const Seen& s) { const double n = s.count(); if (n <= 0) return 1; double all = .5 / n; for (int i = 0; i < WAYS; i++) all += WAY[i].part * expOf(s.proof[i]); return std::min(1., 1 / all); }

constexpr double EXTRA = .02;      // so much room there is for what the learned strategy never does, see Model::room
/** What counts of all that, ready for use. */
struct Model {
  static constexpr double SOFT = .12, DOUBTED = .5;      // SOFT: how soft the border between his hands is; DOUBTED: so much of z standard errors of a difference is not believed. Both were chosen by measuring how much more probability the model gives to the cards that somebody really holds (gain541 guess)
  bool on = false, use[KINDS] = {}; float factor[KINDS][ACTS], usual[KINDS][ACTS] = {}, loose = .5f, size[2] = { 0, 0 };      // usual: how often the strategy did each of the four things where he had to decide
  static double looseOf(const Seen& s) { double top = -1e9, all = 0, sum = 0; for (double x : s.cards) top = std::max(top, x); for (int i = 0; i < 5; i++) { const double p = expOf(s.cards[i] - top); all += p; sum += p * i / 4; } return sum / all; }
  /** all: also what is not certain yet (used only to learn from the next decision). */
  static Model of(const Seen& s, const Trust& t, bool all = false) {
    Model m; for (auto& k : m.factor) for (float& x : k) x = 1; if (!t.on && !all) return m; m.loose = float(looseOf(s));
    if (!all && t.z > 0 && chanceOf(s) > beyondOf(t.z)) return m;      // nothing is proven
    for (int k = 0; k < KINDS; k++) {
      if (!all && s.count(k) < t.least) continue; double n = 0; for (double x : s.usual[k]) n += x; for (int a = 0; a < ACTS; a++) m.usual[k][a] = n > 0 ? float(s.usual[k][a] / n) : 0;
      for (int a = 0; a < ACTS; a++) { const double x = s.shift[k][a], part = all ? std::abs(x) : std::max(0., std::abs(x) - DOUBTED * t.z / std::sqrt(s.sure[k][a])); if (part > 0) { m.factor[k][a] = float(expOf(x < 0 ? -part : part)); m.use[k] = m.on = true; } }
    }
    for (int i = 0; i < 2; i++) if (s.raises[i] >= (all ? 1 : std::max(3, t.least / 2))) { const double x = s.larger(i); if (std::abs(x) > (all ? .25 : std::max(.25, .6 * t.z / std::sqrt(s.raises[i])))) { m.size[i] = float(x); m.on = true; } }      // .6: about the usual spread
    return m;
  }
  /** So much does he do of what the strategy never does here: only what he does more often than usual, and all of it from twice as often on. */
  float room(int kind, int act) const { return float(EXTRA * std::clamp(log2of(double(factor[kind][act])), 0., 1.)); }
  /** Of all hands, sorted from the best to the worst, the part k is to stay. How often does the hand at this place (0: the best, 1: the worst) stay? The border between them is soft; the average over all places is exactly k. */
  static float stays(float place, float k) {
    static const double END = expOf(1 / SOFT); if (k >= 1) return 1; if (k <= 0) return 0;
    const double out = expOf((1 - double(k)) / SOFT), at = (END - out) / (out - 1); return float(1 / (1 + expOf(double(place) / SOFT) / at));
  }
  /** Changes the shares x of one group of hands from what the learned strategy does to what is expected of him.
   *  rate: how often the strategy does each of the four things here with all the hands that he can hold; place: which part of these hands is better than this group.
   *  First: how often does he give up? The factors change the rate of all his hands together. Somebody who gives up more often gives up the weakest of the hands that the strategy goes on with; somebody who gives up less
   *  often goes on with the next best ones. With loose = 1 his cards do not matter for the difference, and it is the same part of every hand.
   *  Then: how does he go on? What he does less often than usual he does less often with every hand alike, so it says as much about his hand as before. The hands that he adds go to what he does more often than usual:
   *  somebody who calls nearly everything still goes all-in with the hands that the strategy does it with. */
  void apply(int kind, const float* rate, float place, uint8_t mask, const int* to, int cap, float* x) const {
    if (!use[kind]) return; int ways[ACTS] = {}, of[ACTIONS] = {}; float has[ACTS] = {}, was[ACTS] = {}, is[ACTS] = {}, all = 0, sum = 0;
    for (int a = 0; a < ACTIONS; a++) if (mask >> a & 1) { of[a] = actOf(a, to[a], cap); ways[of[a]]++; has[of[a]] += x[a]; }
    for (int k = 0; k < ACTS; k++) if (ways[k]) all += was[k] = rate[k] + room(kind, k); if (!(all > 0)) return;
    for (int k = 0; k < ACTS; k++) sum += is[k] = (was[k] /= all) * factor[kind][k]; if (!(sum > 0)) return; for (float& y : is) y /= sum;
    const float went = 1 - was[0], goes = 1 - is[0], whole = 1 - has[0]; float on = whole, added = 0;      // of all his hands: how many the strategy goes on with, how many he does; of this group the same, and what he adds
    if (ways[0] && goes < went) { const float k = goes / went; on *= loose * k + (1 - loose) * stays(std::min(1.f, place / went), k); }
    else if (ways[0] && was[0] > 0) { const float k = is[0] / was[0]; added = has[0] * (1 - loose * k - (1 - loose) * stays(std::min(1.f, (1 - place) / was[0]), k)); }
    float part[ACTS] = {}, grows[ACTS] = {}, joins[ACTS] = {}, left = 0, up = 0, in = 0;
    for (int k = 1; k < ACTS; k++) if (ways[k]) {
      const float before = went > 0 ? was[k] / went : 0, now = goes > 0 ? is[k] / goes : 0, own = whole > 1e-6f ? has[k] / whole : before, less = before > 0 ? std::min(1.f, now / before) : 1;
      part[k] = own * less; left += own - part[k]; up += grows[k] = std::max(0.f, now - before); in += joins[k] = factor[kind][k] > 1 ? std::max(0.f, is[k] - was[k]) : 0;
    }
    if (!(in > 0)) for (int k = 1; k < ACTS; k++) if (ways[k]) in += joins[k] = is[k];
    if (mask & 1) x[0] = 1 - on - added;
    for (int a = 1; a < ACTIONS; a++) if (mask >> a & 1) { const int k = of[a]; x[a] = (on * (part[k] + (up > 0 ? left * grows[k] / up : 0)) + (in > 0 ? added * joins[k] / in : 0)) * (has[k] > 1e-6f ? x[a] / has[k] : 1.f / float(ways[k])); }
  }
};

}   // namespace em541
