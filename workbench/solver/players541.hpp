// EightMax 5.41: simple players with a fixed style. They sit at the table for practice (question section "style"), and all measurements use them: their exact chances are known.
//   learned  the learned strategy itself       calls    calls every bet, never raises            tight   plays few good hands, bets good ones, calls with decent ones
//   wild     raises every second time          random   fold, call or raise by the dice          shoves  all-in with nearly every second hand
//   folds    the learned strategy, but gives up most hands that are no clear case when somebody bets (in all a tenth to a quarter more often)      raises  the learned strategy, but raises far too often
//   big      the learned strategy with bets of twice the usual size                             old     the learned strategy of 5.40 (only for measuring)
//   waits    all-in with the best 5 of 100 hands, gives up all others (only for measuring)
#pragma once
#include "live541.hpp"
namespace em541 {

enum Style { S_LEARNED, S_CALLS, S_TIGHT, S_WILD, S_RANDOM, S_SHOVES, S_FOLDS, S_RAISES, S_BIG, S_OLD, S_WAITS, STYLES };
inline const char* const STYLE[STYLES] = { "learned", "calls", "tight", "wild", "random", "shoves", "folds", "raises", "big", "old", "waits" };
inline int styleOf(const std::string& s) { for (int i = 0; i < STYLES; i++) if (s == STYLE[i]) return i; return -1; }
/** The changed forms of the learned strategy: how many times as often as the strategy they do something with a hand. Half of what the strategy never does with it depends on the cards: the weakest hands give up first, the best raise first. */
struct Habit {
  bool on = false; float factor[KINDS][ACTS], size = 0;
  explicit Habit(int style = 0) { for (auto& k : factor) for (float& x : k) x = 1; on = style == S_FOLDS || style == S_RAISES; if (style == S_BIG) size = 1; for (int k = 0; k < KINDS; k++) { if (style == S_FOLDS && k != 0 && k != 3) factor[k][0] = 5; if (style == S_RAISES) { factor[k][2] = 5; factor[k][3] = 3; } } }
  void apply(int kind, int street, int group, uint8_t mask, const int* to, int cap, float* x) const {
    const float r = better(street, group); const auto first = [](float d) { return .5f + .5f * float(6.015 * expOf(-6 * double(d))); }; int ways[ACTS] = {}; float sum = 0; for (int a = 0; a < ACTIONS; a++) if (mask >> a & 1) ways[actOf(a, to[a], cap)]++;
    for (int a = 0; a < ACTIONS; a++) if (mask >> a & 1) { const int k = actOf(a, to[a], cap); const float f = factor[kind][k], extra = f > 1 ? float(EXTRA * std::min(1., log2of(double(f)))) * (k == 0 ? first(1 - r) : k == 1 ? 1 : first(r)) / float(ways[k]) : 0; sum += x[a] = (x[a] + extra) * f; }
    if (sum > 0) for (int a = 0; a < ACTIONS; a++) if (mask >> a & 1) x[a] /= sum;
  }
};

struct Move { int act, to; double p; };
/** The live calculation, but the others play a known style and not what is expected: what their hands and the results really are (up to the number of deals). */
struct Truth : Live {
  const int* style; Habit habit[SEATS]; const em540::Policy* past = nullptr; std::vector<float> good[3]; std::vector<uint8_t> pastGroup; uint8_t pastForm[3] = {}; Ranker rank[3]; long ranked[3] = { -1, -1, -1 };
  Truth(const Policy& p, const Tuning& t, const Question& question, const int* styles, const em540::Policy* old = nullptr) : Live(p, t, question), style(styles), past(old) { for (int i = 0; i < SEATS; i++) habit[i] = Habit(style[i]); }

  /** How good a hand is, for the simple styles: before the flop about .84 for ace king, later the share of worse hands. */
  static double goodPre(int k) { const int hi = std::max(k / 13, k % 13), lo = std::min(k / 13, k % 13); return hi == lo ? .62 + hi * .03 : hi * .045 + lo * .025 + (k / 13 > k % 13 ? .04 : 0); }
  static double goodOn(const Board& b, const Ranker& r, int x, int y) { const uint32_t s = b.of(x, y); return 1 - r.better(s) + (b.draw(x, y, s) >= 2 ? .1 : 0); }
  static bool simple(int s) { return s == S_TIGHT || s == S_SHOVES || s == S_WAITS; }

  /** The moves of the simple styles (good: strength of the hand). */
  static int moves(int s, const Table& t, double good_, Move* m) {
    const Legal l = t.legal(); int n = 0; const auto add = [&](int a, int to, double p) { if (a == FOLD && l.canCheck) a = CALL; if (a == ALLIN && !l.canRaise) a = CALL; if (a == ALLIN) to = std::min(l.maxRaiseTo, std::max(l.minRaiseTo, to)); else to = 0; for (int i = 0; i < n; i++) if (m[i].act == a && m[i].to == to) { m[i].p += p; return; } m[n++] = { a, to, p }; };
    if (s == S_CALLS) add(CALL, 0, 1);
    else if (s == S_RANDOM) { add(FOLD, 0, 1. / 3); add(CALL, 0, 1. / 3); for (int k = 0; k < 4; k++) add(ALLIN, l.minRaiseTo + t.pot() * k / 2, 1. / 12); }
    else if (s == S_WILD) { add(ALLIN, t.currentBet + t.pot(), .35); add(ALLIN, l.maxRaiseTo, .15); add(CALL, 0, .375); add(FOLD, 0, .125); }
    else if (s == S_SHOVES || s == S_WAITS) { if (good_ <= (s == S_WAITS ? t.street ? .9 : .8 : t.street ? .6 : .53)) add(FOLD, 0, 1); else add(ALLIN, l.maxRaiseTo, 1); }
    else {      // tight
      const double price = double(l.callAmount) / (t.pot(t.actor) + l.callAmount);
      if (!t.street) { if (good_ > (t.raises > 1 ? .9 : t.raises ? .82 : .70) && l.canRaise) add(ALLIN, 3 * t.currentBet, 1); else if (good_ > .7) add(CALL, 0, 1); else add(FOLD, 0, 1); }
      else if (good_ > .85 && l.canRaise && t.raises < 2) add(ALLIN, t.currentBet + (t.pot() + l.toCall) * 2 / 3, 1); else if (good_ > .55 + price) add(CALL, 0, 1); else add(FOLD, 0, 1);
    }
    return n;
  }
  /** The moves of a learned style for one fixed point of the situation and one group of hands. */
  int learnedMoves(int p, const Table& t, int at, int g, Move* m) {
    const uint8_t mask_ = choices(at); const Options o = options(t, mask_); float x[ACTIONS]; int n = 0; if (!policy.shares(at, g, x)) rule(t, mask_, g, x); const Habit& h = habit[p];
    if (h.on) { const Legal l = t.legal(); h.apply(kindOf(t), t.street, g, mask_, o.to, l.canRaise ? highest(t, l) : l.maxRaiseTo, x); }
    for (int a = 0; a < ACTIONS; a++) if ((mask_ >> a & 1) && x[a] > 0) m[n++] = { a <= CALL ? a : int(ALLIN), a <= CALL ? 0 : h.size != 0 ? resized(t, o.to[a], h.size) : o.to[a], x[a] };
    return n;
  }
  /** The strategy of 5.40, mixed over its fixed points. */
  int oldMoves(const Table& t, const uint8_t* forms, int g, Move* m) {
    const em540::Strategy s(*past); const em540::Spot spot = em540::asked(t, forms); const em540::Options o = em540::options(t, spot); const Legal l = t.legal(); float x[em540::ACTIONS]; int n = 0; s.shares(spot, o, g, double(l.callAmount) / (t.pot(t.actor) + l.callAmount), x);
    for (int a = 0; a < em540::ACTIONS; a++) if ((o.mask >> a & 1) && x[a] > 0) m[n++] = { a <= em540::CALL ? a : int(ALLIN), a <= em540::CALL ? 0 : o.to[a], x[a] }; return n;
  }

  /** What is known about the board, for the styles that look at it in their own way. */
  void ready() {
    for (int s = 0; s < 3; s++) if (q.n >= s + 3) { Board b; uint8_t c[5]; for (int i = 0; i < 5; i++) c[i] = uint8_t(q.board[i]); b.set(c, s + 3); rank[s].set(b); good[s].assign(COMBOS, 0.f); for (int k = 0; k < COMBOS; k++) if (!(b.used >> T.first[k] & 1) && !(b.used >> T.second[k] & 1)) good[s][size_t(k)] = float(goodOn(b, rank[s], T.first[k], T.second[k])); }
    if (past) { pastGroup.assign(3 * COMBOS, 255); em540::Scratch w; for (int s = 0; s < 3; s++) if (q.n >= s + 3) { Board b; uint8_t c[5]; for (int i = 0; i < 5; i++) c[i] = uint8_t(q.board[i]); b.set(c, s + 3); pastForm[s] = uint8_t(b.texture()); if (s) em540::groups(b, w, &pastGroup[size_t(s) * COMBOS]); else em540::groupsFlop(b, past->flop, &pastGroup[0]); } }
  }

  /** An action really says this about the hands of a player of this style. A raise counts as the nearest one that he makes in this situation; when he never does such a thing, it says nothing. */
  void really(int p, int action, int to) {
    const Table& t = table; auto& r = range[p]; const std::vector<float> before_ = r; float like[CLASSES], top = 0; const uint8_t* g = t.street ? &group[size_t(t.street - 1) * COMBOS] : T.pre; const int s = style[p]; Move m[16]; double far = 1e300; int size_ = 0;
    const auto look = [&](int n) { for (int i = 0; i < n; i++) if (m[i].act == ALLIN && m[i].p > 0) { const double d = std::abs(log2of(double(m[i].to) / to)); if (d < far) { far = d; size_ = m[i].to; } } };
    const auto part = [&](int n) { double x = 0; for (int i = 0; i < n; i++) if (action == 2 ? m[i].act == ALLIN && m[i].to == size_ : m[i].act == action) x += m[i].p; return float(x); };
    if (s == S_LEARNED || s == S_FOLDS || s == S_RAISES || s == S_BIG) {
      const int hands = t.street ? GROUPS : CLASSES; std::fill(like, like + CLASSES, 0.f);
      const auto s_ = situation(t, form, risky ? &risk : nullptr); if (action == 2) s_.each([&](int at, float) { for (int k = 0; k < hands; k++) look(learnedMoves(p, t, at, k, m)); });      // the nearest one of all fixed points: where it does not exist, he never does it
      s_.each([&](int at, float w) { for (int k = 0; k < hands; k++) like[k] += w * part(learnedMoves(p, t, at, k, m)); });
      for (int h = 0; h < COMBOS; h++) if (r[size_t(h)] > 0) r[size_t(h)] *= like[g[h]];
    } else {
      const uint8_t* const o = s != S_OLD ? nullptr : t.street ? &pastGroup[size_t(t.street - 1) * COMBOS] : T.pre; bool done[CLASSES] = {};
      const auto of = [&](int h) { return o ? oldMoves(t, pastForm, o[h], m) : moves(s, t, !simple(s) ? 0 : t.street ? good[t.street - 1][size_t(h)] : goodPre(T.pre[h]), m); };
      if (action == 2) for (int h = 0; h < COMBOS; h++) if (r[size_t(h)] > 0) { if (o) { if (done[o[h]]) continue; done[o[h]] = true; } look(of(h)); if (!o && !simple(s)) break; }
      std::fill(like, like + CLASSES, -1.f); for (int h = 0; h < COMBOS; h++) if (r[size_t(h)] > 0) { if (o) { float& x = like[o[h]]; if (x < 0) x = part(of(h)); r[size_t(h)] *= x; } else r[size_t(h)] *= part(of(h)); }
    }
    for (float x : r) top = std::max(top, x); if (top > 0) for (float& x : r) x /= top; else r = before_; fresh[p] = false;
  }
  bool replayReally() {
    if (!open(false)) return false; ready();
    for (const auto& step : q.steps) { if (!possible(step)) return false; if (table.actor != q.seat) really(table.actor, step.action, step.to); advance(step); }
    if (table.over || table.actor != q.seat) return false; if (q.n != (table.street ? table.street + 2 : 0)) return fail("board and actions do not match");
    for (const auto& g : q.given) if (!g.empty()) return fail("hands and a way of playing at once"); thin(); return true;
  }

  double goodIn(Deal& d, int street, int p) {
    const int x = d.card[p][0], y = d.card[p][1]; if (!street) return goodPre(T.pre[T.combo[x][y]]); const int s = street - 1; if (q.n >= street + 2) return good[s][size_t(T.combo[x][y])];
    groupOf(d, street, p); if (ranked[s] != d.number) { ranked[s] = d.number; rank[s].set(d.at[s]); } return goodOn(d.at[s], rank[s], x, y);
  }
  static void take(const Move* m, int n, double u, int& a, int& to) { a = m[0].act; to = m[0].to; for (int i = 0; i < n; i++) { a = m[i].act; to = m[i].to; if (u < m[i].p) break; u -= m[i].p; } }
  void play(const Table& t, Deal& d, int p, int turn, int& a, int& to) override {
    const int s = p == q.seat ? int(S_LEARNED) : style[p]; const double u = d.u[p][turn % DECISIONS]; Move m[16]; int n;
    if (s == S_LEARNED || s == S_FOLDS || s == S_RAISES || s == S_BIG) { const int g = groupOf(d, t.street, p); n = learnedMoves(p, t, situation(t, d.texture, risky ? &risk : nullptr).pick(d.draw(p, turn)), g, m); }
    else if (s == S_OLD) {
      int g = T.pre[T.combo[d.card[p][0]][d.card[p][1]]]; uint8_t f[3] = { pastForm[0], pastForm[1], pastForm[2] };
      if (t.street) { const int k = t.street - 1; if (q.n >= t.street + 2) g = pastGroup[size_t(k) * COMBOS + size_t(T.combo[d.card[p][0]][d.card[p][1]])]; else { groupOf(d, t.street, p); const Board& b = d.at[k]; f[k] = uint8_t(b.texture()); if (k) { if (ranked[k] != d.number) { ranked[k] = d.number; rank[k].set(b); } g = rank[k].group(b, d.card[p][0], d.card[p][1]); } else { const int x = d.card[p][0], y = d.card[p][1], me = em540::Flops::index(b.card[0], b.card[1], b.card[2]); const auto* w = em540::Flops::suits()[em540::flops().turn[me]]; const int c = T.combo[em540::Flops::moved(x, w)][em540::Flops::moved(y, w)], v = past->flop[size_t(em540::flops().row[me]) * 663 + size_t(c >> 1)] >> (c & 1 ? 4 : 0) & 15; g = v * 4 + b.draw(x, y, b.of(x, y)); } } }
      n = oldMoves(t, f, g, m);
    } else n = moves(s, t, simple(s) ? goodIn(d, t.street, p) : 0, m);
    take(m, n, u, a, to);
  }
};

}   // namespace em541
