// EightMax 5.41, live solver. One question in, one answer out:
//   1. replays the hand by the rules of the table; every step must be possible,
//   2. works out from the actions of each player which hands they can hold: the learned strategy says how often each hand acts so. What is known about how this opponent plays
//      changes that, as far as it is certain enough (model541.hpp),
//   3. values every choice: exactly, where that is possible in time (the river between two players, a call that ends the betting), else by playing the hand to its end some thousand times,
//   4. mixes the choices: the learned shares, corrected by the values.
// Everything is an estimate. The same question always gets the same answer: the work depends on the question alone, never on the clock.
//
// Question: sections "name count number number ..." in any order, whole numbers unless said otherwise:
//   hand    id roll seed  sb bb ante kind straddle  rake cap  dealer seat  chips*8  card card  n board*n  m (action to)*m
//           roll 0..999 picks among the shares; kind 0: everybody pays the ante, 1: only the big blind; rake: per mille of the pot, cap in chips (0: no cap); chips: before the hand,
//           0 = no player; card -1 -1: not known (only for the other modes); action 0 fold, 1 check or call, 2 raise to (the whole bet of this round)
//   prizes  what the places still to be won pay, the first one first (may have decimals). Without it chips count.
//   field   (chips players)*k: the players at other tables of the tournament
//   adapt   on z least: whether to adjust to the opponents; z x 100 standard errors of a difference are not believed; decisions of a kind that must have been seen before it counts
//   seen    seat numbers*: what is known about how this player plays, as --read541 gave it
//   also    amounts*: choices that are valued too but never taken (1: to call, else a raise to this bet)
//   range   seat weights*1326: this player holds these hands at this decision (0..1000 each), whatever he did before
//   shown   (seat card card)*k: cards that were shown at the end (only for --read541)
//   effort  0..4: how much is calculated, 2 = as at the table
//   against (seat style)*: these players are known to play this style (players541.hpp), nothing about them has to be found out
//   style, want, pick: see modes541.hpp
#pragma once
#include <chrono>
#include <iostream>
#include <memory>
#include <sstream>
#include "live540.hpp"
#include "river541.hpp"
#include "worth541.hpp"
namespace em541 {
using em540::Ranker;

struct Question {
  int id = 0, roll = 0; uint64_t seed = 0; Stakes stakes; int rake = 0, cap = 0, dealer = 0, seat = 0, chips[SEATS] = {}, card[2] = { -1, -1 }, n = 0, board[5] = {}, effort = 2;
  struct Step { int action, to; }; std::vector<Step> steps; std::vector<double> prize; std::vector<std::pair<double, int>> field; std::vector<int> also;
  Trust trust; bool known[SEATS] = {}; Seen seen[SEATS]; std::vector<float> given[SEATS]; int shown[SEATS][2]; Question() { for (auto& s : shown) s[0] = s[1] = -1; }
};
struct Choice {
  const char* type; int act, to; float learned = 0; bool also = false, leads = false; int kin = -1;      // learned: how often the strategy makes it, 0 for a size that it does not have; kin: the learned choice it belongs to; leads: stands for this choice
  double value = 0, error = 0, gap = 0, noise = 0, doubt = 0; int share = 0;                               // gap: behind the best value; noise: standard error of that; doubt: the same for whoever judges it, see Live::tryOut
  bool fresh = false, known = false, rare = false, vague = false, asked = false; double use = 0; float mine = 0, start = 0, open = 1;              // raises: fresh: the strategy does not have this size; use, mine: how often it makes it here, with all its hands and with ours, or the size next to it; known: see Live::answered; rare: see Live::rare; vague: a rare one, and how the others would answer it is only estimated; asked: somebody wants its value; start: the share with which the mixing begins, that of the learned choice it stands for
};
struct Answer {
  std::vector<Choice> choices; int chosen = -1; const char* method = "learned"; long deals = 0; double error = 0, ms = 0, gap = 0, unknown = 0; bool money = false, met = true; int assumed[SEATS]; bool adapted[SEATS] = {}; double risk = 0;
};
/** doubt: how far everybody may play differently from the learned strategy. The others: see Live::weigh(). All of them were chosen by measuring (tune541.cpp). */
struct Tuning {
  double doubt = .08, calm = .02, noise = 1, small = .1, floor = .03, least = .05;      // calm: of the pot, small: big blinds
  double early = 10, prized = 4, adapted = 1, unmet = .5;                               // factors for the softness: before the flop, there with prize money (against a raise of an unusual size: as without), with a known opponent, without learned shares
  double open = 1;                                                                     // before the flop, where a call is better than giving up, and with prize money the other way round, too: that softness is for what is still to come, so it grows with what can still be bet after the call and is whole when that is as much as the pot. 0: always whole
  double sure = .25;                                                                   // there, when the values are exact: a part of the softness
  double habit = .85, path = .1, gap = .01, rough = .5, deep = 8;      // river: how much a known opponent is held to his habits; learned part of what has already happened; near enough to the solution, too far from it to be used (parts of the pot); stacks as deep as so many pots are enough (0: always whole)
  double others = 1, seldom = .02, much = 2.7, bluff = .2, lead = .1;                  // raises that the strategy hardly ever makes (Live::Odd, Live::rare): with less than this part of its hands; after the flop only those above so many times the pot, over a bet all of them when our hand raises less often than bluff, and all bets when our hand bets less often than lead. seldom = 0: everything as it was learned, also the answers to raises that are never made (to check the calculation)
  double ruled = 1, trash = .3, light = 2, fair = .5;                                  // how often all may give up together against a raise before the flop, see Live::price: ruled: this part of it (0: without this rule); trash: a raise with any two cards that is called still wins the pot so often; light: more often, the more the raiser's hands win on average; fair: with prize money they may give up more often by this part of their risk
  double gains = 1, longer = 3;                                                        // gains: with prize money a chip is worth at most what each chip of this pot is worth to us when we win it (0: only what one more chip is worth); longer: so many times the work before the flop when it is known how somebody plays
  long first = 1024, most = 16384; double work = 60000; bool solve = true, play = true, exact = true, guard = true; double more = 1.2, dear = .35; int sizes = 1;      // guard, more, dear: the rule for all-ins before the flop, see Live::guard; sizes: 0 only the learned ones; 2 everything, also what is rare: when it is known how everybody plays, and for measuring
};

constexpr int DECISIONS = 12;
struct Deal { uint8_t card[SEATS][2], board[5], group[3][SEATS], texture[3]; bool ready[3], scored; uint32_t score[SEATS]; float u[SEATS][DECISIONS]; uint64_t blur[SEATS]; Board at[3]; Shape shape[2]; long number;
  /** Which of the fixed points around a decision is played: drawn anew for every decision of a player, as the ranges take it (with one draw for a whole street, what he does later would say something about what he did before). */
  uint64_t draw(int p, int turn) const { uint64_t z = blur[p] + uint64_t(turn) * 0xd1342543de82ef95ull; return Rng::mix(z); }
};

/** Shares of the learned choices for a raise "to" that lies between two of them. */
inline void nearest(const Options& o, const Table& t, int to, float* w) {
  int low = -1, high = -1; for (int a = 0; a < ACTIONS; a++) w[a] = 0;
  for (int a = R1; a <= ALLIN; a++) if (o.mask >> a & 1) { if (o.to[a] <= to) low = a; else if (high < 0) high = a; }
  if (low < 0 && high < 0) return;
  double part = low < 0 ? 0 : 1;      // of the lower one
  if (low >= 0 && high >= 0) { const double pot = t.pot() + t.legal().toCall, x = (to - t.currentBet) / pot, a = (o.to[low] - t.currentBet) / pot, b = (o.to[high] - t.currentBet) / pot; part = (b - x) * (1 + a) / ((b - a) * (1 + x)); }
  for (int a = R1; a <= ALLIN; a++) if (o.mask >> a & 1) w[a] = float(low >= 0 && o.to[a] == o.to[low] ? part : high >= 0 && o.to[a] == o.to[high] ? 1 - part : 0);      // two choices can be the same bet
}
/** Somebody whose bets are larger (or smaller) than usual by the factor 2^by. */
inline int resized(const Table& t, int to, double by) {
  const Legal l = t.legal(); const int unit = std::max(1, t.bb / 20), x = int((t.currentBet + (to - t.currentBet) * exp2of(by)) / unit + .5) * unit; return std::min(l.maxRaiseTo, std::max(l.minRaiseTo, x));
}

/** The whole calculation for one decision. */
struct Live {
  const Policy& policy; const Tuning tuning; const Question& q; Table table; const char* wrong = nullptr;
  uint8_t form[3] = {}; uint64_t dead = 0, mine = 0;      // dead: the board; mine: our own cards
  std::vector<uint8_t> group;                             // 3 x 1,326: groups on the known streets
  std::vector<float> range[SEATS]; bool fresh[SEATS];     // what each player can hold, seen from outside (without our own cards)
  Model model[SEATS]; Money own_; Money& money; const Live* const like; Risk risk; double rate[SEATS] = {}; bool risky = false; uint64_t asked = 0, unknown = 0;
  double left[52]; bool thinned = false;                  // the chance of each card not to be with somebody who has folded, as a part of the largest one
  Table before; std::vector<float> early[SEATS]; std::vector<std::pair<int, int>> path;      // the start of the river (or of its last part, see advance), and what happened since
  std::vector<std::unique_ptr<Ranker>> cache; std::vector<int16_t> where; Ranker own; long drawn = -1, number = 0;

  /** same: another one at the same table, whose prize money is worked out already (it must stay as long as this one). */
  Live(const Policy& p, const Tuning& t, const Question& question, Live* same = nullptr) : policy(p), tuning(t), q(question), money(same ? same->money : own_), like(same) {}
  virtual ~Live() = default;
  bool fail(const char* why) { wrong = why; return false; }

  // ---------------------------------------------------------------- all hands of a player together (for what is known about him, see Model::apply)

  /** All hands that somebody can hold: how much of each group, and which part of them all is better than this group. */
  struct Hands { int n = 0; double mass[CLASSES] = {}, all = 0; float place[CLASSES] = {}; };
  static void sorted(Hands& o, int street) {
    static const auto ORDER = [] { std::array<std::array<uint8_t, CLASSES>, 3> all; for (int s = 0; s < 3; s++) { auto& x = all[size_t(s)]; for (int i = 0; i < CLASSES; i++) x[size_t(i)] = uint8_t(i); std::stable_sort(x.begin(), x.begin() + (s ? GROUPS : CLASSES), [s](int a, int b) { return better(s == 2 ? 3 : s, a) < better(s == 2 ? 3 : s, b); }); } return all; }();
    const auto& x = ORDER[street == 0 ? 0 : street == 3 ? 2 : 1]; double sum = 0; o.n = street ? GROUPS : CLASSES; if (!(o.all > 0)) return;
    for (int i = 0; i < o.n;) { int j = i; double same = 0; for (const float r = better(street, x[size_t(i)]); j < o.n && better(street, x[size_t(j)]) == r; j++) same += o.mass[x[size_t(j)]]; for (; i < j; i++) o.place[x[size_t(i)]] = float((sum + same / 2) / o.all); sum += same; }
  }
  Hands handsOf(int p, int street) const {
    Hands o; const uint8_t* g = street ? &group[size_t(street - 1) * COMBOS] : T.pre; for (int h = 0; h < COMBOS; h++) if (const float r = range[p][size_t(h)]; r > 0) { o.mass[g[h]] += r; o.all += r; } sorted(o, street); return o;
  }
  /** How often the learned strategy does each of the four things at a fixed point with all these hands. */
  void rates(const Table& t, int at, const Options& o, uint8_t mask_, int cap, const Hands& his, float* rate) const {
    double of[ACTS] = {}; for (int k = 0; k < his.n; k++) if (his.mass[k] > 0) { float x[ACTIONS]; if (!policy.shares(at, k, x)) rule(t, mask_, k, x); for (int a = 0; a < ACTIONS; a++) if (x[a] > 0) of[actOf(a, o.to[a], cap)] += his.mass[k] * x[a]; }
    for (int i = 0; i < ACTS; i++) rate[i] = his.all > 0 ? float(of[i] / his.all) : 0;
  }
  struct Often { int at = -1, p = -1; float rate[ACTS]; }; std::vector<Often> often; std::vector<Hands> holds;      // both only while hands are played to their end: what was already counted, and what everybody holds on the street of the table

  // ---------------------------------------------------------------- raises that the strategy hardly ever makes

  /** How to answer a raise that is hardly ever made, the strategy has learned from slips alone, when any hand can be behind it. So it answers far too loosely: a bet of two pots made fewer hands fold than one of one and a half, and
   *  an all-in for fifteen pots was called with every fourth hand. Here everybody answers such a raise as he answers the nearest one that is really made (as), and the larger it is than that one, the fewer hands go on, the strongest ones:
   *  so many that it brings a player without any chance to win neither more nor less than the other one would (pot + as) / (pot + to). For a smaller raise it is the other way round: more hands go on.
   *  With short stacks the strategy often goes all-in and hardly ever makes a small raise. The answers to the all-in (much) do not say what to do against a small one: whoever is asked for all his chips can only call. So that comes from
   *  the answers to the small raise (as). The all-in only says how many hands may go on at most, by the same rule, because those answers can be too loose, and at least: those that would even call the all-in. */
  struct Odd { int street = -1, raises = 0, by = -1, to = 0, as = 0, much = 0, pot = 0, put = 0, last = 0, lastMuch = 0; bool only = false, free = false; int8_t ready[SEATS] = {}; float stay[SEATS][CLASSES], join[SEATS][CLASSES]; };      // much: the all-in, when it is made often; only: no small raise is; free: he could have checked; ready: 1 + how many have called before; stay: this part of those who go on; join: this part of the others goes on too
  Odd last; const Odd* now = &last;                       // last: the raise that really has to be answered; now: the one of the choice that is being played to its end
  static bool fits(const Odd& o, const Table& t) { return o.as && t.street == o.street && t.raises == o.raises && t.aggressor == o.by; }

  /** Is a raise of the player to act such a one? size, use: the raises that the strategy has here, and with which part of his hands he makes each of them. When it makes none of them often enough, all count. Small ones that are
   *  made often enough together count too, each of them that makes up a part of that. */
  Odd odd(const Table& t, int to, const int* size, const double* use) const {
    if (tuning.seldom <= 0) return Odd{}; const int cap = highest(t, t.legal()); Odd o; int low = 0, high = 0, least = 0, most = 0, from = 0, till = 0; double small = 0; bool all = false; to = std::min(to, cap);
    for (int a = R1; a <= ALLIN; a++) if (size[a]) {
      double u = 0; bool again = false; for (int b = R1; b <= ALLIN; b++) if (size[b] == size[a]) { u += use[b]; again |= b < a; } const bool often = u >= tuning.seldom; if (size[a] >= cap) { all |= often; continue; }
      least = least ? std::min(least, size[a]) : size[a]; most = std::max(most, size[a]); if (often) { low = low ? std::min(low, size[a]) : size[a]; high = std::max(high, size[a]); }
      if (!again) small += u; if (u >= tuning.seldom / 4) { from = from ? std::min(from, size[a]) : size[a]; till = std::max(till, size[a]); }
    }
    if (!high && small >= tuning.seldom && till) { low = from; high = till; } if (!high && !all) { low = least; high = most; }
    const bool ruled = !t.street && tuning.ruled > 0; int as = high ? (to > high ? high : to < low ? low : 0) : all ? least ? std::clamp(to, least, most) : to : 0; if (to >= cap && all) as = 0; if ((!as || (as == to && high)) && !ruled) return o; if (!as) as = to;
    Table x = t; x.act(ALLIN, as); o.street = t.street; o.raises = t.raises + 1; o.by = t.actor; o.to = to; o.as = as; o.pot = t.pot(); o.put = t.bet[t.actor]; o.last = x.lastRaise; o.free = t.currentBet <= o.put;
    if (all && to < cap && (!high || as != to)) { x = t; x.act(ALLIN, o.much = cap); o.lastMuch = x.lastRaise; o.only = !high; } return o;
  }
  /** The table as if the other raise had been made. */
  static Table asif(const Odd& o, const Table& t, bool much = false) {
    Table u = t; const int to = much ? o.much : o.as, less = u.bet[o.by] - to; u.stack[o.by] += less; u.total[o.by] -= less; u.bet[o.by] = u.currentBet = to; u.lastRaise = much ? o.lastMuch : o.last; const uint8_t bit = uint8_t(1u << o.by); if (u.stack[o.by] > 0) u.funded |= bit; else u.funded &= uint8_t(~bit); return u;
  }
  /** Somebody who goes all-in more often than usual does that also where the strategy never does it: then this is one of his choices. */
  static void more(const Model& m, int kind, const Legal& l, int cap, Options& o) {
    if (!m.use[kind] || m.factor[kind][3] <= 1 || !l.canRaise) return; for (int a = R1; a <= ALLIN; a++) if ((o.mask >> a & 1) && o.to[a] >= cap) return; o.mask |= 1 << ALLIN; o.to[ALLIN] = cap;
  }
  /** Which part of each group of hands goes on (go: as the strategy says, want: as it shall be), and which part of all his hands that is (on). */
  struct Going { int p = -1; Hands his; float go[CLASSES] = {}, want[CLASSES] = {}, up[CLASSES] = {}; double on = 0; };      // up: which part raises again. After the flop only the first places are used, the others stay empty
  double goes(const Table& u, const Table& t, const Hands& his, const Model* m, float* go, float* up = nullptr) const {
    const int hands = t.street ? GROUPS : CLASSES; std::fill(go, go + hands, 0.f); double sum = 0; float x[CLASSES], z[CLASSES] = {}, y[ACTIONS];
    situation(u, form, risky ? &risk : nullptr).each([&](int at, float w) {
      const uint8_t mask_ = choices(at); if (!m) { policy.folds(at, hands, x, z); for (int k = 0; k < hands; k++) { if (x[k] < 0) { rule(u, mask_, k, y); x[k] = y[FOLD]; z[k] = 0; } go[k] += w * (1 - x[k]); if (up) up[k] += w * z[k]; } return; }
      const Legal l = t.legal(); const int kind = kindOf(t), cap = l.canRaise ? highest(t, l) : l.maxRaiseTo; Options s = options(t, mask_); float rate_[ACTS] = {}; rates(u, at, s, mask_, cap, his, rate_); more(*m, kind, l, cap, s);
      for (int k = 0; k < hands; k++) { if (!policy.shares(at, k, y)) rule(u, mask_, k, y); m->apply(kind, rate_, his.place[k], s.mask, s.to, cap, y); go[k] += w * (1 - y[FOLD]); } });
    for (int k = 0; k < hands; k++) sum += his.mass[k] * go[k]; return his.all > 0 ? sum / his.all : 0;
  }
  /** The groups of hands on a street, the strongest first. */
  static const uint8_t* order(int street) {
    static const auto ALL = [] { std::array<std::array<uint8_t, CLASSES>, 3> all; for (int s = 0; s < 3; s++) { auto& x = all[size_t(s)]; for (int i = 0; i < CLASSES; i++) x[size_t(i)] = uint8_t(i); std::stable_sort(x.begin(), x.begin() + (s ? GROUPS : CLASSES), [s](int a, int b) { return better(s == 2 ? 3 : s, a) < better(s == 2 ? 3 : s, b); }); } return all; }();
    return ALL[street == 0 ? 0 : street == 3 ? 2 : 1].data();
  }
  /** What the player to act does with each group of hands against such a raise. */
  void going(const Odd& o, const Table& t, const Model* m, Going& x) const {
    const int p = x.p = t.actor, street = t.street, hands = street ? GROUPS : CLASSES, chips = t.stack[p] + t.bet[p]; x.his = handsOf(p, street); double on = goes(asif(o, t), t, x.his, m, x.go, x.up); float full[CLASSES] = {}; const uint8_t* best = order(street);
    const double all_in = o.much ? goes(asif(o, t, true), t, x.his, m, full) : 0; const auto with = [&](int to) { return double(std::max(1, o.pot + std::min(to, chips) - o.put)); }; for (int k = 0; k < hands; k++) x.want[k] = x.go[k];
    // hands: up to so many of them, the strongest first; none less often than before
    const auto fill_ = [&](double more, const auto& most) { for (int i = 0; i < hands && more > 1e-12; i++) { const int k = best[i]; const double y = x.his.mass[k] / std::max(1e-300, x.his.all) * std::max(0.f, most(k) - x.want[k]); if (y <= 0) continue; const double part = std::min(1., more / y); x.want[k] += float(part) * (most(k) - x.want[k]); more -= part * y; } };
    if (o.much && o.only) {      // only the all-in is usual
      const double f = with(o.much) / with(o.to), wanted = std::clamp(on * std::min(1., with(o.as) / with(o.to)), all_in, std::max(all_in, std::min(1., f * all_in))); if (wanted < on) { std::copy(full, full + hands, x.want); fill_(wanted - all_in, [&](int k) { return x.go[k]; }); } else for (int k = 0; k < hands; k++) x.want[k] = std::max(x.go[k], full[k]);
    } else if (o.to != o.as) {      // as many as the price allows, but at least those who would even go on against the all-in
      const double f = with(o.as) / with(o.to); if (f < 1) { for (int k = 0; k < hands; k++) x.want[k] = full[k]; fill_(f * on - all_in, [&](int k) { return x.go[k]; }); } else { for (int k = 0; k < hands; k++) x.want[k] = std::max(x.want[k], full[k]); fill_(std::min(1., f * on) - part(x), [](int) { return 1.f; }); }
    }
    x.on = part(x);
  }
  static double part(const Going& x) { double sum = 0; for (int k = 0; k < CLASSES; k++) sum += x.his.mass[k] * x.want[k]; return x.his.all > 0 ? sum / x.his.all : 0; }
  /** A raise that is hardly ever answered pays with any two cards, whatever the raiser holds. So all who still have to answer it may give up together only with this chance: then somebody who raises with any two cards, and with them still wins
   *  the pot in a part of all cases when he is called (Tuning::trash), comes out as if he had given up, or checked when that was free. Whoever has already shown strength in this hand holds better cards than any two and wins more often then, as long as chips are left behind (light).
   *  again: the chance that somebody raises him. Then he has lost what he has put in, unless so few chips are missing that he goes on even with nothing. With prize money the chips count what they are worth to him, and because everybody else has more to lose than to win too, they may
   *  give up more often by a part of their risk (Tuning::fair), as far as the call costs a part of their chips. When somebody in the pot is already all-in, nobody can win it by a raise alone: then there is no such limit. The strategy itself gives up too much against raises that nobody made in
   *  the learning, and also against some that came up often. */
  double price(const Odd& o, const Table& t, double again) const {
    int who = -1, n = 0; double extra = 0; for (int i = 0; i < SEATS; i++) if (i != o.by && (t.live() >> i & 1)) { if (!(t.pending >> i & 1)) return 1; if (who < 0 || t.bet[i] > t.bet[who]) who = i; if (money.on && risky) { extra += (exp2of(risk.of[i][o.by]) - 1) * std::min(1., double(o.to - t.bet[i]) / std::max(1, t.stack[i])); n++; } } if (who < 0) return 1;
    const double risk_ = std::max(1, o.to - o.put), pot = std::max(1, o.pot), call = std::max(0, std::min(o.to, t.stack[who] + t.bet[who]) - t.bet[who]); double x[SEATS]; for (int i = 0; i < SEATS; i++) x[i] = t.stack[i];
    // what the raiser has in the end when so much of the middle comes back to him; he wins all of it or nothing, which is not the same as a part of it when prizes count
    const auto worth_ = [&](double back) { if (!money.on) return back; const double a = x[o.by], b = x[who]; x[o.by] += back; x[who] += pot + risk_ - back; const double v = money.value(x, o.by); x[o.by] = a; x[who] = b; return v; }; const auto drawn = [&](double wins, double all, double none) { return wins * worth_(all) + (1 - wins) * worth_(none); };
    const double more = std::max(0., std::min(x[o.by], x[who] - call)), part_ = tuning.trash + std::min(.15, tuning.light * std::max(0., mean(handsOf(o.by, 0)) - .5)) * std::min(1., more / (pot + risk_ + call));
    const double win = worth_(risk_ + pot), leave = o.free ? drawn(tuning.trash, risk_ + pot, risk_) : worth_(risk_), called = drawn(part_, pot + risk_ + call, 0), lost = std::min(called, std::max(worth_(0), drawn(tuning.trash, pot + risk_ + call + more, -more)));
    const double most = std::clamp(win > called ? (leave - called + again * (called - lost)) / (win - called) : 1., risk_ / (risk_ + pot) / 2, 1.);
    return n ? 1 - (1 - most) / (1 + tuning.fair * extra / n) : most;
  }
  /** How often each starting hand wins against any other hand when all cards are dealt. */
  const float* chance() const {
    static const auto ALL = [this] { std::array<float, CLASSES> all{}; std::vector<std::array<float, 2>> odds(COMBOS); for (int h = COMBOS - 1; h >= 0; h--) { const int c = T.pre[h]; if (all[size_t(c)] > 0) continue; double sum = 0; int n = 0; if (policy.chances(T.first[h], T.second[h], reinterpret_cast<float(*)[2]>(odds.data()))) for (int k = 0; k < COMBOS; k++) if (!(two(k) & two(h))) { sum += odds[size_t(k)][0] + odds[size_t(k)][1] / 2; n++; } all[size_t(c)] = n ? float(sum / n) : 1.f; } return all; }(); return ALL.data();
  }
  /** How often a hand of somebody wins against any other one, on average over all hands that he can hold. */
  double mean(const Hands& his) const { const float* wins = chance(); double sum = 0; for (int k = 0; k < CLASSES; k++) sum += his.mass[k] * wins[k]; return his.all > 0 ? sum / his.all : .5; }
  /** With chips behind, two cards of one suit or close to each other win more than when all cards are just dealt: about so much more. */
  static float plays(int k) { const int a = std::max(k / 13, k % 13), b = std::min(k / 13, k % 13), gap = a - b; return a == b ? 0 : (k / 13 > k % 13 ? .05f : 0) + (gap == 1 && a > 3 ? .03f : gap == 2 && a > 4 ? .02f : 0); }
  /** Gives up at most so often: the best of the hands that would give up go on, as long as they win often enough against any hand for what the call costs. */
  void rarely(const Odd& o, const Table& t, double most, Going& x) const {
    double more = 1 - most - x.on; if (more <= 0) return; const int p = t.actor; const Legal l = t.legal(); double need = double(l.callAmount) / std::max(1, t.pot(p) + l.callAmount); const float* wins = chance();
    if (money.on) { double y[SEATS]; for (int i = 0; i < SEATS; i++) y[i] = t.stack[i]; const double pot = t.pot(), his = t.pot(p), c = l.callAmount; y[o.by] += pot; const double fold = money.value(y, p); y[p] -= c; y[o.by] += c; const double lose = money.value(y, p); y[p] += his + c; y[o.by] -= his + c; const double win = money.value(y, p); need = win > lose ? (fold - lose) / (win - lose) : 1; }
    const double left_ = std::min(1., std::max(0., double(std::min(t.stack[p] - l.callAmount, t.stack[o.by]))) / std::max(1, t.pot(p) + l.callAmount)); float good[CLASSES]; int best[CLASSES]; for (int k = 0; k < CLASSES; k++) { good[k] = wins[k] + float(left_) * plays(k); best[k] = k; } std::stable_sort(best, best + CLASSES, [&](int a, int b) { return good[a] > good[b]; });
    for (int i = 0; i < CLASSES && more > 1e-12; i++) { const int k = best[i]; if (good[k] < need) continue; const double y = x.his.mass[k] / std::max(1e-300, x.his.all) * (1 - x.want[k]); if (y <= 0) continue; const double part_ = std::min(1., more / y); x.want[k] += float(part_ * (1 - x.want[k])); more -= part_ * y; }
    x.on = part(x);
  }
  static void set(Odd& o, const Table& t, const Going& x) {
    const int p = t.actor, hands = t.street ? GROUPS : CLASSES; o.ready[p] = int8_t(1 + t.callers); for (int k = 0; k < hands; k++) { const float a = x.go[k], b = x.want[k]; o.stay[p][k] = b < a ? b / a : 1; o.join[p][k] = b > a ? std::min(1.f, (b - a) / (1 - a)) : 0; }
  }
  void fill(Odd& o, const Table& t, const Model& m) const { Going x; going(o, t, m.on && m.use[kindOf(t)] ? &m : nullptr, x); set(o, t, x); }
  /** The same for everybody who still has to answer it, each one as if those before him had folded. */
  void everybody(Odd& o, Table t) const {
    if (t.over || !fits(o, t)) return; const bool ruled = !t.street && !t.callers && tuning.ruled > 0 && !o.ready[t.actor]; if (!ruled) { while (!t.over && fits(o, t)) { if (o.ready[t.actor] != 1 + t.callers) fill(o, t, model[t.actor]); t.act(FOLD, 0); } return; }
    std::vector<Going> all; std::vector<Table> at; double none = 1, again = 0; for (Table u = t; !u.over && fits(o, u); u.act(FOLD, 0)) { all.emplace_back(); at.push_back(u); Going& x = all.back(); going(o, u, nullptr, x); double up = 0; for (int k = 0; k < CLASSES; k++) if (x.go[k] > 0) up += x.his.mass[k] * x.up[k] * std::min(1.f, x.want[k] / x.go[k]); if (x.his.all > 0) again += none * up / x.his.all; none *= std::max(0., 1 - x.on); }
    const double most = price(o, t, again) * tuning.ruled, power = none > most && none < 1 && most > 0 ? log2of(most) / log2of(none) : 1;
    for (size_t i = 0; i < all.size(); i++) { const Model& m = model[at[i].actor]; if (m.on && m.use[kindOf(at[i])]) { fill(o, at[i], m); continue; } if (power > 1) rarely(o, at[i], std::pow(std::max(0., 1 - all[i].on), power), all[i]); set(o, at[i], all[i]); }
  }
  static void answer(const Odd& o, int p, int g, bool raise, float* x) {
    if (!raise) for (int a = R1; a < ACTIONS; a++) { x[CALL] += x[a]; x[a] = 0; }
    if (const float s = o.stay[p][g]; s < 1) { float on = 0; for (int a = CALL; a < ACTIONS; a++) { on += x[a]; x[a] *= s; } x[FOLD] += on * (1 - s); } else if (const float y = x[FOLD] * o.join[p][g]; y > 0) { x[FOLD] -= y; x[CALL] += y; }
  }
  /** The fixed points around the decision at the table, and what the strategy does there with a group of hands. */
  Spot spot(const Model& m) { if (!fits(last, table)) return situation(table, form, risky ? &risk : nullptr); if (last.ready[table.actor] != 1 + table.callers) fill(last, table, m); return situation(asif(last, table), form, risky ? &risk : nullptr); }
  Spot spot() { return spot(model[table.actor]); }
  bool ask(int at, int g, float* x) const { if (!policy.shares(at, g, x)) return false; if (fits(last, table)) answer(last, table.actor, g, table.legal().canRaise, x); return true; }

  /** Checks the question and deals out the hand. */
  bool open(bool reading, bool blind = false) {
    uint64_t used = 0; const auto card = [&](int c) { if (c < 0 || c > 51 || (used >> c & 1)) return false; used |= 1ull << c; return true; };
    if (q.seat < 0 || q.seat >= SEATS || q.dealer < 0 || q.dealer >= SEATS || q.roll < 0 || q.roll > 999) return fail("seat, dealer or roll");
    if (q.n != 0 && q.n != 3 && q.n != 4 && q.n != 5) return fail("number of board cards");
    for (int i = 0; i < q.n; i++) { if (!card(q.board[i])) return fail("board cards"); }
    dead = used; if (q.card[0] >= 0 || q.card[1] >= 0) { if (!card(q.card[0]) || !card(q.card[1])) return fail("own cards"); mine = used & ~dead; } else if (!reading && !blind) return fail("own cards");
    const Stakes& k = q.stakes; if (k.bb < 1 || k.bb > 10000000 || k.sb < 0 || k.sb > k.bb || k.ante < 0 || k.ante > 4 * k.bb || k.straddle < 0 || (k.straddle && k.straddle < k.bb)) return fail("blinds");
    if (q.rake < 0 || q.rake > 500 || q.cap < 0) return fail("rake");
    double sum = 0; for (int c : q.chips) { if (c < 0) return fail("chips"); sum += c; } if (sum > 1e9) return fail("chips");
    for (size_t i = 0; i < q.prize.size(); i++) if (!(q.prize[i] >= 0) || q.prize[i] > 1e12 || (i && q.prize[i] > q.prize[i - 1])) return fail("prizes");
    double far = 0; for (const auto& f : q.field) { if (!(f.first >= 1) || f.first > 1e9 || f.second < 1 || f.second > 100000) return fail("other tables"); far += f.first * f.second; } if (far > 1e12) return fail("other tables");
    if (!table.start(q.chips, q.dealer, k)) return fail("players");
    if (like) { risk = like->risk; std::copy(like->rate, like->rate + SEATS, rate); risky = like->risky; } else money.set(q.prize, q.field, q.chips);
    if (money.on && !like) { money.risk(risk, rate); for (auto& r : risk.of) for (float x : r) risky |= x > .02f; if (!risky && !money.others && money.places < 2) { for (double& r : rate) r = std::max(r, 1e-300); } }
    group.assign(3 * COMBOS, 255); Board b; uint8_t c[5]; for (int i = 0; i < q.n; i++) c[i] = uint8_t(q.board[i]);
    for (int s = 0; s < 3; s++) if (q.n >= s + 3) { b.set(c, s + 3); form[s] = uint8_t(texture(b)); s < 2 ? grouped(b, &group[size_t(s) * COMBOS]) : ended(b, &group[2 * COMBOS]); }
    for (int i = 0; i < SEATS; i++) {
      fresh[i] = true; if (table.in >> i & 1) { range[i].assign(COMBOS, 1.f); for (int h = 0; h < COMBOS; h++) if ((dead >> T.first[h] & 1) || (dead >> T.second[h] & 1)) range[i][size_t(h)] = 0; }
      model[i] = Model::of(q.seen[i], q.trust, reading); if (!reading && (i == q.seat || !q.known[i])) model[i] = Model::of(Seen{}, Trust{});
    }
    before = table; return true;
  }
  void grouped(const Board& b, uint8_t* g) const { std::memset(g, 255, COMBOS); const Shape s = policy.strength.shape(b.card, b.n); for (int k = 0; k < COMBOS; k++) { const int x = T.first[k], y = T.second[k]; if (!(b.used >> x & 1) && !(b.used >> y & 1)) g[k] = uint8_t(Strengths::levelOf(s, x, y) * 4 + b.draw(x, y, b.of(x, y))); } }
  static void ended(const Board& b, uint8_t* g) { static thread_local em540::Scratch w; std::memset(g, 255, COMBOS); const int f = flushSuit(b); em540::ranked(b, w, [&](int k, uint32_t, float x) { g[k] = uint8_t(levelRiver(x, blocks(b, f, T.first[k], T.second[k]))); }); }

  /** One step of the hand: possible? */
  bool possible(const Question::Step& step) {
    if (table.over) return fail("an action after the end of the hand");
    if (table.street > 0 && q.n < table.street + 2) return fail("the board is missing");
    const Legal l = table.legal(); if (step.action < 0 || step.action > 2) return fail("unknown action");
    if (step.action == 2 && (!l.canRaise || step.to <= table.currentBet || step.to > l.maxRaiseTo || (step.to < l.minRaiseTo && step.to != l.maxRaiseTo))) return fail("an impossible raise");
    return true;
  }
  void advance(const Question::Step& step) {
    const int s = table.street, left = bits(table.live()), p = table.actor; const bool facing = step.action == 1 && !s && table.legal().callAmount > 0; table.act(step.action == 2 ? int(ALLIN) : step.action, step.to);
    if (facing && !table.street && table.callers > 0 && !table.stack[p] && table.bet[p] < table.unit) table.callers--;      // all-in with less than a big blind: that says nothing about his hand, and he takes nothing from the pot that is worth a thought
    // a game of two begins with the river, or when the last of the others folds there: what the two did before that is already in what they can hold
    if (table.street == 3 && (s < 3 || bits(table.live()) < left)) { before = table; path.clear(); for (int i = 0; i < SEATS; i++) if (table.live() >> i & 1) early[i] = range[i]; } else if (s == 3) path.push_back({ step.action, step.to });
  }

  /** Replays the hand. Then table is the state before the decision, and range[] says what the players can hold. */
  bool replay(bool blind = false) {      // blind: without our own cards (only to look at the strategy)
    if (!open(false, blind)) return false;
    for (const auto& step : q.steps) { if (!possible(step)) return false; learn(table.actor, step.action, step.to); advance(step); }
    if (table.over || table.actor != q.seat) return fail("it is not the turn of this seat");
    if (q.n != (table.street ? table.street + 2 : 0)) return fail("board and actions do not match");
    for (int i = 0; i < SEATS; i++) if (!q.given[i].empty()) {
      if (i == q.seat || !(table.live() >> i & 1)) return fail("a range for somebody who is not in the hand");
      double sum = 0; for (int h = 0; h < COMBOS; h++) { range[i][size_t(h)] = (dead >> T.first[h] & 1) || (dead >> T.second[h] & 1) ? 0 : q.given[i][size_t(h)]; if (!(mine >> T.first[h] & 1) && !(mine >> T.second[h] & 1)) sum += range[i][size_t(h)]; }
      if (sum <= 0) return fail("a range without possible hands"); fresh[i] = false; custom = true;
    }
    if (!custom) thin(); return true;
  }
  bool custom = false;
  /** Who folds had rather low cards. They are missing in the hands of the others and on the board: high ones come up more often there. Each card counts for itself, whatever else the same player
   *  held; so nobody has to deal hands to those who have folded. A range that somebody has given is taken as it is. */
  void thin() {
    for (double& x : left) x = 1; const uint64_t seen = dead | mine; double top = 0;
    for (int i = 0; i < SEATS; i++) if (table.folded >> i & 1) { double of[52] = {}, all = 0; for (int h = 0; h < COMBOS; h++) if (const double w = range[i][size_t(h)]; w > 0 && !(seen & two(h))) { of[T.first[h]] += w; of[T.second[h]] += w; all += w; } if (all > 0) { thinned = true; for (int c = 0; c < 52; c++) left[c] *= std::max(1e-3, 1 - of[c] / all); } }
    if (thinned) { for (int c = 0; c < 52; c++) if (!(seen >> c & 1)) top = std::max(top, left[c]); for (double& x : left) x = std::min(1., x / top); }
  }
  /** How likely a hand is beside those who have folded. */
  double part(int h) const { return thinned ? left[T.first[h]] * left[T.second[h]] : 1; }

  // ---------------------------------------------------------------- what an action says about the hands

  /** What was never learned (a situation or a group of hands that never came up): a rough rule by the strength of the hand and the price. */
  static void rule(const Table& t, uint8_t mask, int g, float* x) {
    for (int a = 0; a < ACTIONS; a++) x[a] = 0; if (!(mask >> FOLD & 1)) { x[CALL] = 1; return; }
    const Legal l = t.legal(); const double price = double(l.callAmount) / (t.pot(t.actor) + l.callAmount), good = 1 - better(t.street, g); x[good <= .35 + price ? FOLD : CALL] = 1;
  }

  /** Shares of all groups of hands for what the player to act does: base: the learned strategy, now: with what is known about him. like: how often each group does exactly this (action, to), for a raise in relation to all others. */
  struct Acts { double base[ACTS] = {}, now[ACTS] = {}, size = 0, sized = 0, lean[LEANS] = {}, leant[LEANS] = {}, use[ACTIONS] = {}; int to[ACTIONS] = {}; float like[CLASSES] = {}; bool met = false; };      // size: of the raises that are not all-in; leant: see Seen::lean; use, to: how often he makes each raise, and how large it is
  /** Are two raises as good as the same? 1 up to a twentieth more or less, 0 from a third on. */
  double alike(int a, int b) const { return std::clamp((.42 - std::abs(log2of(double(std::max(1, a - table.currentBet)) / std::max(1, b - table.currentBet)))) / .34, 0., 1.); }
  void study(int p, int action, int to, const Model& m, Acts& out) {
    const Legal l = table.legal(); const int cap = l.canRaise ? highest(table, l) : l.maxRaiseTo, street = table.street, hands = street ? GROUPS : CLASSES, kind = kindOf(table); to = std::min(to, cap);
    const double by = m.size[street > 0]; int usual = to; if (action == 2 && by != 0 && to < cap) usual = std::max(l.minRaiseTo, int(table.currentBet + (to - table.currentBet) * exp2of(-by) + .5));
    const Hands his_ = handsOf(p, street); const double *const mass = his_.mass, all = his_.all; const bool special = m.on && m.use[kind];
    // How often each group makes this raise. same: a raise of about this size; at a fixed point where the strategy has none it never makes it. near: the raises next to it. any: a raise at all.
    double part[CLASSES] = {}, whole[CLASSES] = {}, same[CLASSES] = {}, any[CLASSES] = {}, able = 0, known_ = 0, plainOne[CLASSES] = {}, plainTwo[CLASSES] = {}; float rough[CLASSES]; std::fill(rough, rough + hands, -1.f); const Spot around = spot(m); const bool odd_ = fits(last, table);
    around.each([&](int at, float weight) {
      const uint8_t mask = choices(at); const Options o = options(table, mask); Options his = o; more(m, kind, l, cap, his); float w[ACTIONS] = {}, like_[ACTIONS] = {}; bool can = true; for (int a = R1; a <= ALLIN; a++) if (mask >> a & 1) out.to[a] = o.to[a];
      if (action != 2) w[action] = 1; else { nearest(his, table, usual, w); can = false; for (int a = R1; a <= ALLIN; a++) { can |= w[a] > 0; if (his.mask >> a & 1) known_ = std::max(known_, alike(his.to[a], usual)), like_[a] = float(alike(his.to[a], usual)); } }
      if (can) able += weight; float rate_[ACTS] = {}; if (special) rates(table, at, o, mask, cap, his_, rate_);
      for (int k = 0; k < hands; k++) if (mass[k] > 0) {
        float x[ACTIONS], b[ACTIONS]; const bool seen = policy.shares(at, k, x); if (!seen) { if (l.canCheck) { for (float& y : x) y = 0; x[CALL] = 1; } else rule(table, mask, k, x); } out.met |= seen; std::copy(x, x + ACTIONS, b); if (odd_ && seen) answer(last, p, k, l.canRaise, b);
        const double y = weight * mass[k] / all; for (int a = 0; a < ACTIONS; a++) if (b[a] > 0) { out.use[a] += y * b[a]; out.base[actOf(a, o.to[a], cap)] += y * b[a]; if (a > CALL && o.to[a] < cap) { const double z = log2of(std::max(1, o.to[a] - table.currentBet)); out.size += y * b[a] * z; out.sized += y * b[a]; for (int i = 0; i < LEANS; i++) if (out.lean[i] != 0) out.leant[i] += y * b[a] * exp2of(out.lean[i] * z); } }
        if (m.on) { if (special) m.apply(kind, rate_, his_.place[k], his.mask, his.to, cap, x); if (odd_ && seen) answer(last, p, k, l.canRaise, x); } else std::copy(b, b + ACTIONS, x);
        for (int a = 0; a < ACTIONS; a++) if (x[a] > 0) out.now[actOf(a, his.to[a], cap)] += y * x[a];
        double s = 0, z = 0; for (int a = 0; a < ACTIONS; a++) { s += w[a] * x[a]; z += w[a] * b[a]; } if (can && seen) { out.like[k] += float(weight * s); plainTwo[k] += weight * z; part[k] += weight; } else if (can && !l.canCheck) rough[k] = float(s);
        if (seen) { whole[k] += weight; for (int a = R1; a < ACTIONS; a++) { any[k] += weight * x[a]; same[k] += weight * like_[a] * x[a]; plainOne[k] += weight * like_[a] * b[a]; } }
      }
    });
    if (action != 2 || !out.met) { for (int k = 0; k < hands; k++) out.like[k] = part[k] > 0 ? float(out.like[k] / part[k]) : able > 0 && !out.met ? rough[k] : -1; return; }
    // What a raise says about the hands is known only as well as the strategy makes this raise often enough: one that comes up in one of 200 cases is made with hands that chance has chosen. The rest says that the hand raises at all.
    double sum = 0, one = 0, two = 0, all_ = 0, usualOne = 0, usualTwo = 0; for (int k = 0; k < hands; k++) if (whole[k] > 0) { usualOne += mass[k] * plainOne[k] / whole[k]; if (part[k] > 0) usualTwo += mass[k] * plainTwo[k] / part[k]; any[k] /= whole[k]; same[k] /= whole[k]; out.like[k] = part[k] > 0 ? float(out.like[k] / part[k]) : float(any[k]); sum += mass[k]; one += mass[k] * same[k]; two += mass[k] * out.like[k]; all_ += mass[k] * any[k]; }
    // It counts how often the strategy does it, also for somebody who does it less often: his raise is rare, but the hands for it are not a matter of chance. (Else the first all-in of somebody who had only ever called would say nothing about his cards.)
    one /= sum; two /= sum; all_ /= sum; if (one < 1e-6) known_ = 0; double plain = 0; for (int a = R1; a <= ALLIN; a++) plain += out.use[a];
    const double use = known_ * one + (1 - known_) * two, often = std::max(use, (known_ * usualOne + (1 - known_) * usualTwo) / sum), sure = use > 0 ? often * often / (often * often + tuning.seldom * tuning.seldom) : 0, some = std::max(all_, plain) / (std::max(all_, plain) + .003);
    for (int k = 0; k < hands; k++) out.like[k] = whole[k] <= 0 ? -1 : all_ < 1e-5 ? 0 : float(sure * ((known_ > 0 ? known_ * same[k] / one : 0) + (two > 0 ? (1 - known_) * out.like[k] / two : 0)) + (1 - sure) * (some * any[k] / all_ + 1 - some));
    if (const Odd o = odd(table, to >= cap ? to : usual, out.to, out.use); o.as && !o.only && o.to > o.as) beyond(p, o, out.to, hands, mass, out.like, m, m.on && m.use[kind] ? 1 / std::max(1.f, m.factor[kind][to >= cap ? 3 : 2]) : 1);
  }

  /** A raise at the table: how everybody who is left will answer it. */
  void raised(int to, const Acts& x) { last = odd(table, to, x.to, x.use); if (!last.as || table.street) return; Table t = table; t.act(ALLIN, last.to); everybody(last, t); }
  /** An action of a player: hands that act so more often become more likely. */
  void learn(int p, int action, int to) {
    Acts x; study(p, action, to, model[p], x); note(p, x); if (action == 2 || table.legal().callAmount) joined |= 1u << p; if (action != 2) return;
    asker = { kindOf(table), to >= highest(table, table.legal()) ? 3 : 2, bits(joined & table.live() & ~(1u << p) & ~(1u << q.seat)), bits(table.live()) == 2, !table.raises && !table.callers }; raised(to, x);
  }
  /** The last raise: what kind of decision it was and whether it was all-in (as in Model); others: how many players, besides the raiser and us, had called or raised before it; alone: only the raiser and one other player were still in the hand; first: nobody had called or raised before it. */
  struct Asker { int kind = 0, act = 0, others = 0; bool alone = false, first = false; } asker; unsigned joined = 0;      // joined: who has called or raised
  void note(int p, const Acts& x) {
    const uint8_t* g = table.street ? &group[size_t(table.street - 1) * COMBOS] : T.pre; auto& r = range[p]; double sum = 0, mass = 0;
    for (int h = 0; h < COMBOS; h++) if (r[size_t(h)] > 0 && x.like[g[h]] >= 0) { sum += r[size_t(h)] * x.like[g[h]]; mass += r[size_t(h)]; }
    const float mean = mass > 0 ? float(sum / mass) : 0; if (mean <= 1e-5f) return;                 // the strategy never does this here: the action says nothing
    const float d = float(tuning.doubt) * mean; float top = 0;
    for (int h = 0; h < COMBOS; h++) if (r[size_t(h)] > 0) { r[size_t(h)] *= (x.like[g[h]] < 0 ? mean : x.like[g[h]] * (1 - float(tuning.doubt)) + d) / mean; top = std::max(top, r[size_t(h)]); }
    if (top > 0) for (float& y : r) y /= top;
    fresh[p] = false;
  }

  /** A raise far beyond those that the strategy really makes, for example all-in with 200 big blinds: its shares say little about it. Then the hands count more that would also go on against a raise of this size (the player
   *  makes a small raise, somebody goes that high, and it is his turn again), and of all others only so many that calling with a middling hand brings neither profit nor loss: bet / (pot + bet) of them for each strong one. With more of
   *  them the calculation would call far too often, with fewer hardly ever. part: of the raise that this holds for; the rest is the habit of a player who is known to raise like that more often. */
  void beyond(int p, const Odd& o, const int* size_, int hands, const double* mass, float* like, const Model& m, double part) {
    const double s = std::min(1., log2of(double(o.to - table.currentBet) / (2.2 * std::max(1, o.as - table.currentBet))) / 2.3); if (s <= 0) return;      // up to 2.2 times as much is not far; the whole effect from 11 times on
    int small = 0; for (int a = R1; a <= ALLIN; a++) if (size_[a]) small = small ? std::min(small, size_[a]) : size_[a];
    Table t = table; t.act(R1, small); int rich = -1; for (int i = 0; i < SEATS; i++) if (i != p && (t.able() >> i & 1) && (rich < 0 || t.stack[i] + t.bet[i] > t.stack[rich] + t.bet[rich])) rich = i;
    while (!t.over && t.street == table.street && t.actor != rich) { if (t.actor == p) return; t.act(FOLD, 0); }
    if (t.over || t.street != table.street) return;
    const Legal l = t.legal(); if (!l.canRaise) return;
    int sizes[ACTIONS] = {}; double use[ACTIONS] = {}; const int high = std::min(l.maxRaiseTo, std::max(l.minRaiseTo, o.to)); uses(t, sizes, use); Odd x_ = odd(t, high, sizes, use); t.act(ALLIN, high); while (!t.over && t.street == table.street && t.actor != p) t.act(FOLD, 0);
    if (t.over || t.street != table.street) return;
    if (x_.as) fill(x_, t, m); float folds[CLASSES] = {}, seen[CLASSES] = {}; situation(x_.as ? asif(x_, t) : t, form, risky ? &risk : nullptr).each([&](int at, float w) { for (int g = 0; g < hands; g++) { float x[ACTIONS]; if (policy.shares(at, g, x)) { if (x_.as) answer(x_, p, g, false, x); folds[g] += w * x[FOLD]; seen[g] += w; } } });
    double strong = 0, others_ = 0, was = 0, is = 0; for (int g = 0; g < hands; g++) if (like[g] > 0) { folds[g] = seen[g] > 0 ? folds[g] / seen[g] : 1; strong += mass[g] * like[g] * (1 - folds[g]); others_ += mass[g] * like[g] * folds[g]; }
    if (strong <= 1e-9) return; const double few = std::min(1., tuning.others * strong / std::max(1e-9, others_) * (o.to - o.put) / (o.pot + o.to - o.put)); float now_[CLASSES];
    for (int g = 0; g < hands; g++) if (like[g] > 0) { now_[g] = like[g] * float(1 - s + s * (1 - folds[g] + folds[g] * few)); was += mass[g] * like[g]; is += mass[g] * now_[g]; }
    for (int g = 0; g < hands; g++) if (like[g] > 0) like[g] = float((1 - part) * like[g] / was + part * now_[g] / is);
  }
  /** The raises of the strategy for the player to act (size), and with which part of all the hands that he can have he makes each of them (use). */
  void uses(const Table& t, int* size_, double* use) const {
    const bool same = &t == &table && fits(last, t); const uint8_t* g = t.street ? &group[size_t(t.street - 1) * COMBOS] : T.pre; const auto& r = range[t.actor]; double mass[CLASSES] = {}, all = 0; for (int h = 0; h < COMBOS; h++) if (r[size_t(h)] > 0) { mass[g[h]] += r[size_t(h)]; all += r[size_t(h)]; }
    if (all > 0) situation(same ? asif(last, t) : t, form, risky ? &risk : nullptr).each([&](int at, float w) {
      const uint8_t mask_ = choices(at); const Options o = options(t, mask_); for (int a = R1; a <= ALLIN; a++) if (mask_ >> a & 1) size_[a] = o.to[a];
      for (int k = 0; k < CLASSES; k++) if (mass[k] > 0) { float x[ACTIONS]; if (same ? ask(at, k, x) : policy.shares(at, k, x)) for (int a = 0; a < ACTIONS; a++) use[a] += w * mass[k] / all * x[a]; }
    });
  }

  // ---------------------------------------------------------------- playing the hand to its end

  /** The ranking of the river board of this deal. After the flop few boards are possible: they are kept. */
  const Ranker& ranker(const Deal& d) {
    if (q.n < 3) { if (drawn != d.number) { drawn = d.number; own.set(d.at[2]); } return own; }
    const int key = q.n == 3 ? T.combo[d.board[3]][d.board[4]] : d.board[4]; if (where.empty()) where.assign(COMBOS, -1);
    if (where[size_t(key)] < 0) { where[size_t(key)] = int16_t(cache.size()); cache.push_back(std::make_unique<Ranker>()); cache.back()->set(d.at[2]); }
    return *cache[size_t(where[size_t(key)])];
  }
  int groupOf(Deal& d, int street, int p) {
    const int x = d.card[p][0], y = d.card[p][1]; if (!street) return T.pre[T.combo[x][y]];
    const int s = street - 1; if (q.n >= street + 2) return group[size_t(s) * COMBOS + size_t(T.combo[x][y])];
    Board& b = d.at[s]; if (!d.ready[s]) { d.ready[s] = true; b.set(d.board, street + 2); d.texture[s] = uint8_t(texture(b)); if (s < 2) d.shape[s] = policy.strength.shape(d.board, street + 2); std::memset(d.group[s], 254, SEATS); }
    uint8_t& g = d.group[s][p]; if (g != 254) return g;
    const uint32_t v = b.of(x, y); return g = uint8_t(s < 2 ? Strengths::levelOf(d.shape[s], x, y) * 4 + b.draw(x, y, v) : levelRiver(ranker(d).better(v), blocks(b, flushSuit(b), x, y)));
  }
  /** What a player does in this deal, after the learned strategy and what is known about him. */
  virtual void play(const Table& t, Deal& d, int p, int turn, int& a, int& to) {
    const bool other = fits(*now, t) && now->ready[p]; const int g = groupOf(d, t.street, p), at = situation(other ? asif(*now, t) : t, d.texture, risky ? &risk : nullptr).pick(d.draw(p, turn)); Options o = options(t, choices(at)); float x[ACTIONS]; asked++;
    const bool seen = policy.shares(at, g, x); if (!seen) { unknown++; rule(t, o.mask, g, x); }
    const Model& m = model[p]; if (m.on) if (const int kind = kindOf(t); m.use[kind]) {
      // On the street of the table his hands are known, and how often the strategy does each thing with them is counted once for each fixed point. On later streets the average over the decisions of this kind that were seen has to do.
      const Legal l = t.legal(); const int cap = l.canRaise ? highest(t, l) : l.maxRaiseTo; const float* rate_ = m.usual[kind]; float place = better(t.street, g);
      if (t.street == table.street) {
        if (holds.empty()) { holds.resize(SEATS); often.resize(1024); } Hands& his = holds[size_t(p)]; if (!his.n) his = handsOf(p, t.street);
        if (his.all > 0) { place = his.place[g]; Often& c = often[(size_t(at) * SEATS + size_t(p)) % often.size()]; if (c.at != at || c.p != p) { c.at = at; c.p = p; rates(t, at, o, o.mask, cap, his, c.rate); } rate_ = c.rate; }
      }
      more(m, kind, l, cap, o); m.apply(kind, rate_, place, o.mask, o.to, cap, x);
    }
    if (other && seen) answer(*now, p, g, t.legal().canRaise, x);
    float u = d.u[p][turn % DECISIONS]; a = CALL; for (int k = 0; k < ACTIONS; k++) if (o.mask >> k & 1) { a = k; if (u < x[k]) break; u -= x[k]; }
    to = o.to[a]; if (a > CALL && m.on && m.size[t.street > 0] != 0 && to < highest(t, t.legal())) to = resized(t, to, m.size[t.street > 0]);      // all-in stays all-in
  }
  enum Later { LEARNED, QUIET, CALLING };      // how we play on: after the learned strategy, without one more chip, or never folding
  /** Plays the hand to its end. Gives the chips or the prize money of our seat. */
  double finish(Table t, Deal& d, Later way) {
    int used[SEATS] = {}; const int me = q.seat;
    while (!t.over) {
      if (!money.on && (t.folded >> me & 1)) return t.stack[me];
      const int p = t.actor; if (p == me && way != LEARNED) { t.act(way == CALLING || t.currentBet <= t.bet[p] ? CALL : FOLD, 0); continue; }
      int a, to; play(t, d, p, used[p]++, a, to); t.act(a, to);
    }
    if (t.over == 2 && !d.scored) { Board b; b.set(d.board, 5); for (int i = 0; i < SEATS; i++) if (table.live() >> i & 1) d.score[i] = b.of(d.card[i][0], d.card[i][1]); d.scored = true; }
    return result(t, d.score);
  }
  double result(const Table& t, const uint32_t* score) {
    const int me = q.seat; double won[SEATS];
    if (!money.on) { if (t.folded >> me & 1) return t.stack[me]; t.settle(score, won); return t.stack[me] + won[me] - (q.rake && (t.over == 2 || t.street) ? raked(t, won, me) : 0); }
    t.settle(score, won); int after[SEATS]; for (int i = 0; i < SEATS; i++) after[i] = t.stack[i] + int(won[i]);
    return money.value(after, me);
  }
  /** A player's part of the rake: it is taken from what more than one player has paid for, once a flop was dealt. */
  double raked(const Table& t, const double* won, int me) const {
    int most = 0, second = 0, who = 0; for (int i = 0; i < SEATS; i++) { const int x = t.total[i] - (i == t.deadSeat ? t.dead : 0); if (x > most) { second = most; most = x; who = i; } else second = std::max(second, x); }
    const double back = t.folded >> who & 1 ? 0 : most - second, pot = t.pot() - back, gets = won[me] - (who == me ? back : 0); double r = std::floor(pot * q.rake / 1000);
    if (q.cap) r = std::min<double>(r, q.cap);
    return pot > 0 ? r * gets / pot : 0;
  }

  /** Draws hands for the opponents and the rest of the board. */
  struct Sampler { int seat; std::vector<int> hand; std::vector<double> until; };
  std::vector<Sampler> known; std::vector<int> others;
  bool prepare() {
    for (int i = 0; i < SEATS; i++) if ((i != q.seat || q.card[0] < 0) && (table.live() >> i & 1)) {
      if (fresh[i]) { others.push_back(i); continue; }
      Sampler s; s.seat = i; double sum = 0; for (int h = 0; h < COMBOS; h++) if (range[i][size_t(h)] > 0 && !(mine >> T.first[h] & 1) && !(mine >> T.second[h] & 1)) { sum += range[i][size_t(h)] * part(h); s.hand.push_back(h); s.until.push_back(sum); }
      if (s.hand.empty()) return false; known.push_back(std::move(s));
    }
    return true;
  }
  std::vector<int> held; long tried = 0, dealt = 0; bool chained = false;
  static uint64_t two(int h) { return 1ull << T.first[h] | 1ull << T.second[h]; }
  /** Rarely the hands that are still likely overlap so much that independent draws nearly always clash. Then the players get new hands one after the other that fit to those that the others hold,
   *  and every two of them share out their four cards anew (a Gibbs sampler: in the long run every combination of hands comes up as often as it should). */
  bool chain(Rng& r) {
    const size_t n = known.size(); const auto weight = [&](size_t k, int h) { return range[known[k].seat][size_t(h)] * part(h); };
    if (held.empty()) {      // some combination without a clash: the likeliest hands first, back again where nothing fits
      std::vector<std::vector<int>> order(n); for (size_t k = 0; k < n; k++) { order[k] = known[k].hand; std::stable_sort(order[k].begin(), order[k].end(), [&](int a, int b) { return weight(k, a) > weight(k, b); }); }
      std::vector<size_t> at(n, 0); std::vector<uint64_t> used(n + 1, dead | mine); size_t k = 0;
      for (long steps = 0; k < n; steps++) {
        if (steps > 2000000) return false; const auto& o = order[k]; while (at[k] < o.size() && (used[k] & two(o[at[k]]))) at[k]++;
        if (at[k] < o.size()) { used[k + 1] = used[k] | two(o[at[k]]); if (++k < n) at[k] = 0; } else { if (!k) return false; k--; at[k]++; }
      }
      held.resize(n); for (k = 0; k < n; k++) held[k] = order[k][at[k]];
    }
    for (int round = 0; round < 3; round++) {
      for (size_t k = 0; k < n; k++) {
        uint64_t used = dead | mine; for (size_t j = 0; j < n; j++) if (j != k) used |= two(held[j]);
        double sum = 0; for (int h : known[k].hand) if (!(used & two(h))) sum += weight(k, h);
        double x = r.real() * sum; for (int h : known[k].hand) if (!(used & two(h))) { held[k] = h; x -= weight(k, h); if (x < 0) break; }
      }
      for (size_t j = 0; j < n; j++) for (size_t k = j + 1; k < n; k++) {
        const int c[4] = { T.first[held[j]], T.second[held[j]], T.first[held[k]], T.second[held[k]] }; static constexpr int SHARED[6][4] = { { 0, 1, 2, 3 }, { 2, 3, 0, 1 }, { 0, 2, 1, 3 }, { 1, 3, 0, 2 }, { 0, 3, 1, 2 }, { 1, 2, 0, 3 } };
        int a[6], b[6]; double w[6], sum = 0; for (int i = 0; i < 6; i++) { const int* o = SHARED[i]; a[i] = T.combo[c[o[0]]][c[o[1]]]; b[i] = T.combo[c[o[2]]][c[o[3]]]; sum += w[i] = weight(j, a[i]) * weight(k, b[i]); }
        double x = r.real() * sum; for (int i = 0; i < 6; i++) if (w[i] > 0) { held[j] = a[i]; held[k] = b[i]; x -= w[i]; if (x < 0) break; }
      }
    }
    return true;
  }
  bool deal(Deal& d, Rng& r) {
    uint64_t used = 0; dealt++;
    for (int tries = 0;; tries++) {
      if (chained || tries > 2000 || (tried > 2000 && tried > 40 * dealt)) {
        chained = true; if (!chain(r)) return false; used = dead | mine; for (size_t k = 0; k < known.size(); k++) { const int h = held[k]; used |= two(h); d.card[known[k].seat][0] = T.first[h]; d.card[known[k].seat][1] = T.second[h]; } break;
      }
      tried++; used = dead | mine; bool ok = true;
      for (const auto& s : known) {      // independent draws; a clash of cards discards all of them, so the joint chances stay right
        const double x = r.real() * s.until.back(); const int h = s.hand[size_t(std::upper_bound(s.until.begin(), s.until.end() - 1, x) - s.until.begin())];
        if (used & two(h)) { ok = false; break; }
        used |= two(h); d.card[s.seat][0] = T.first[h]; d.card[s.seat][1] = T.second[h];
      }
      if (ok) break;
    }
    const auto draw = [&] { int c; do c = r.below(52); while ((used >> c & 1) || (thinned && r.real() > left[c])); used |= 1ull << c; return uint8_t(c); };
    for (int i : others) { d.card[i][0] = draw(); d.card[i][1] = draw(); }
    if (q.card[0] >= 0) { d.card[q.seat][0] = uint8_t(q.card[0]); d.card[q.seat][1] = uint8_t(q.card[1]); }
    for (int i = 0; i < 5; i++) d.board[i] = i < q.n ? uint8_t(q.board[i]) : draw();
    d.scored = false; d.number = number++; for (int s = 0; s < 3; s++) { d.ready[s] = false; d.texture[s] = form[s]; }
    for (int i = 0; i < SEATS; i++) if (table.live() >> i & 1) { for (float& x : d.u[i]) x = float(r.next() >> 40) * 0x1p-24f; d.blur[i] = r.next(); }
    return true;
  }

  // ---------------------------------------------------------------- the choices

  /** What the rules for a decision need to know about it. */
  struct Where { bool met = true, adapted = false, prize = false, plain = false; int street = 0; double pot = 0, bb = 0, unit = 1; bool bet = false; double raises = 1; bool sure = false, given = false; double open = 1, strange = 0; };      // plain: nothing was calculated; bet: somebody has bet; raises: how often the strategy raises with our hand; sure: the values were calculated exactly; given: somebody has said what the others can hold
  float learned[ACTIONS] = {}; uint8_t mask = 0; bool met = false; int size[ACTIONS] = {}; double used[ACTIONS] = {};
  /** The learned choices with their shares, then the other sizes. Each of those belongs to the learned one that is most like it, or stands alone.
   *  Before the flop there are other sizes only when something is known about the others, or when nothing was learned here (see rare). */
  void list(Answer& out) {
    const Legal l = table.legal(); const int me = T.combo[q.card[0]][q.card[1]], g = table.street ? group[size_t(table.street - 1) * COMBOS + size_t(me)] : T.pre[me], cap = l.canRaise ? highest(table, l) : 0; double part = 0;
    spot().each([&](int at, float w) { const uint8_t m = choices(at); float x[ACTIONS]; mask |= m; if (!ask(at, g, x)) return; part += w; for (int a = 0; a < ACTIONS; a++) learned[a] += w * x[a]; });
    if (l.canRaise) uses(table, size, used); const double* use = used;
    met = part > 1e-3; for (float& x : learned) x = met ? float(x / part) : 0; if (l.canCheck) mask &= uint8_t(~(1 << FOLD)); if (!l.canRaise) mask &= 3;
    for (int a = 0; a < ACTIONS; a++) if (mask >> a & 1) {
      if (a > CALL) { bool twin = false; for (auto& c : out.choices) if (c.act == ALLIN && c.to == size[a]) { c.learned += learned[a]; c.mine += learned[a]; c.use += use[a]; twin = true; } if (twin) continue; }      // the same bet under another name
      out.choices.push_back({ a == FOLD ? "fold" : a == CALL ? (l.canCheck ? "check" : "call") : "raise", a <= CALL ? a : int(ALLIN), a > CALL ? size[a] : 0, learned[a], false, true, int(out.choices.size()) }); if (a > CALL) { out.choices.back().use = use[a]; out.choices.back().mine = learned[a]; }
    }
    const size_t base = out.choices.size(); double least = 0;
    const auto next = [&](int x) { least = 1e9; int kin = -1; for (size_t k = 0; k < base; k++) if (out.choices[k].act == ALLIN) { const double d = std::abs(log2of(double(std::max(1, x - table.currentBet)) / std::max(1, out.choices[k].to - table.currentBet))); if (d < least) { least = d; kin = int(k); } } return kin; };
    const auto other = [&](int x, bool also) { Choice c{ "raise", ALLIN, x, 0, also, false, -1 }; c.fresh = true; const int kin = next(x); const bool alone = kin < 0 || least > .8; if (!alone) { c.use = out.choices[size_t(kin)].use; c.mine = out.choices[size_t(kin)].mine; } if (!also) { c.leads = alone; c.kin = alone ? int(out.choices.size()) : kin; } out.choices.push_back(c); };
    if (l.canRaise && tuning.sizes && (table.street || !met || adapted || tuning.sizes > 1)) {
      const int p = table.actor, unit = std::max(1, table.bb / 20); std::vector<int> to;
      if (table.street) { amounts(table, true, to); if (table.raises == 0) for (int& x : to) if (x < cap && x - table.bet[p] > .75 * (cap - table.bet[p])) x = cap; }
      else {
        const double bet = table.currentBet, n = table.callers * bet; const auto put = [&](double x) { const int y = std::max(int(x / unit + .5) * unit, l.minRaiseTo); if (y - table.bet[p] <= .6 * (cap - table.bet[p])) to.push_back(y); };
        if (table.raises == 0) for (double f : { 2., 2.5, 3., 3.5, 4., 5., 6. }) put(f * bet + n); else if (table.raises == 1) for (double f : { 2.2, 2.6, 3., 3.5, 4., 5. }) put(f * bet + n); else if (table.raises <= 3) for (double f : { 2., 2.3, 2.7, 3.2 }) put(f * bet + n * .5);
        to.push_back(cap);
      }
      std::sort(to.begin(), to.end());
      for (int x : to) {
        bool listed = false; for (const auto& c : out.choices) listed |= c.act == ALLIN && (c.to == x || std::abs(log2of(double(std::max(1, x - table.currentBet)) / std::max(1, c.to - table.currentBet))) < .11);
        if (!listed) other(x, false);
      }
    }
    for (int x : q.also) {
      if (x == 1 ? l.canCheck : (!l.canRaise || x <= table.currentBet || x > l.maxRaiseTo || (x < l.minRaiseTo && x != l.maxRaiseTo))) { wrong = "the choice to value too is impossible"; return; }
      bool listed = false; for (auto& c : out.choices) if (x == 1 ? c.act == CALL : c.act == ALLIN && c.to == std::min(x, cap)) { listed = c.asked = true; if (x > 1 && x > cap) c.to = x; }      // more than anybody can match is the same bet as all they can match
      if (!listed && x == 1) out.choices.push_back({ "call", CALL, 0, 0, true, false, -1 }); else if (!listed) other(x, true);
    }
    for (auto& c : out.choices) { c.known = c.act == ALLIN && answered(c.to); if (tuning.open > 0 && c.act != ALLIN) c.open = c.act == FOLD ? 0 : float(std::min(1., tuning.open * ahead())); }
    const Where w = place(out); for (auto& c : out.choices) if ((c.rare = rare(tuning, w, c))) { const Odd o = odd(table, c.to, size, used); c.vague = (w.street && w.bet && w.raises < tuning.bluff) || (o.as && std::abs(log2of(double(o.to - table.currentBet) / std::max(1, (o.only ? o.much : o.as) - table.currentBet))) > .3); }
  }

  /** After a call: what can still be bet later, in relation to the pot. */
  double ahead() const { Table t = table; const int me = t.actor; t.act(CALL, 0); int most = 0; for (int i = 0; i < SEATS; i++) if (i != me && (table.live() >> i & 1)) most = std::max(most, t.stack[i]); return double(std::min(t.stack[me], most)) / std::max(1, t.pot()); }
  /** Is it known how each of the others who can still answer a raise to so much decides then? That somebody plays few hands does not say whether he gives up those that he plays. */
  bool answered(int to) const {
    if (!adapted) return false; Table t = table; const int me = t.actor; t.act(ALLIN, to); const int kind = kindOf(t);
    for (int i = 0; i < SEATS; i++) if (i != me && (t.able() >> i & 1) && !(model[i].on && model[i].use[kind])) return false; return true;
  }
  /** A raise that the strategy hardly ever makes here: the calculation does not take it by itself, because how the others answer it nobody has really learned (see Odd), and what looks too good by mistake would be taken again and again.
   *  Before the flop that is every size that the strategy does not have, and one that it never makes with this hand, or with too few of all its hands. After the flop it is a raise far above the pot, and every raise over a bet when the
   *  strategy seldom raises with our hand: against careful players such raises only lost (docs/records/6.14.md). When somebody has said what the others can hold, it does not matter what the strategy does with our hand against others. */
  static bool rare(const Tuning& u, const Where& w, const Choice& c) {
    if (c.act != ALLIN || !w.met || c.known || u.sizes != 1) return false; const bool far = !w.street || c.to > u.much * w.pot; if (w.given) return far && ((!w.street && c.fresh) || c.use < u.seldom);
    return (w.street && w.raises < (w.bet ? u.bluff : u.lead)) || (far && ((!w.street && c.fresh) || c.mine < .01f || (c.use < u.seldom && c.mine < .25f)));
  }
  static void usual(const Tuning& u, const Where& w, std::vector<Choice>& c) {
    std::vector<int> now(c.size(), -1); std::vector<Choice> rest; for (size_t k = 0; k < c.size(); k++) if (c[k].also || !rare(u, w, c[k])) { now[k] = int(rest.size()); rest.push_back(c[k]); } else if (c[k].asked) { rest.push_back(c[k]); rest.back().also = true; rest.back().leads = false; rest.back().kin = -1; }      // asked for: it is valued, but not taken
    for (size_t k = 0; k < rest.size(); k++) if (!rest[k].also && (rest[k].kin = now[size_t(rest[k].kin)]) < 0) { rest[k].kin = int(k); rest[k].leads = true; }      // what it belonged to is gone: it stands alone
    c = std::move(rest);
  }

  /** How many hands a player has effectively left, in thousandths of all hands that the cards we see leave possible. */
  int width(int i) const {
    double a = 0, b = 0; int possible = 0; for (int h = 0; h < COMBOS; h++) if (!((dead | mine) & (1ull << T.first[h] | 1ull << T.second[h]))) { const double x = range[i][size_t(h)]; a += x; b += x * x; possible++; }
    return b > 0 ? std::min(1000, int(1000 * a * a / b / possible + .5)) : 0;
  }

  Answer decide() {
    const auto began = std::chrono::steady_clock::now(); Answer out; const int h = q.seat;
    for (int i = 0; i < SEATS; i++) { const bool in = i != h && (table.live() >> i & 1); out.assumed[i] = in ? fresh[i] ? 1000 : width(i) : -1; if (in && model[i].on) { out.adapted[i] = true; adapted = true; } }
    list(out); if (wrong) return out;
    out.money = money.on; out.met = met; out.unknown = 0; if (money.on) { double most = 0; for (int i = 0; i < SEATS; i++) if (i != h && (table.live() >> i & 1)) most = std::max(most, double(risk.of[h][i])); out.risk = exp2of(most); }
    unit = money.on ? (rate[h] > 0 ? 1 / rate[h] : 1e-12) : 1; if (money.on && tuning.gains > 0) unit = std::min(unit, std::max(1e-12, gains()));
    const bool river = tuning.solve && table.street == 3 && bits(table.live()) == 2; if (!river) usual(tuning, place(out), out.choices);
    if (out.choices.size() < 2) { out.chosen = 0; out.choices[0].share = 1000; out.ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - began).count(); return out; }
    if (river && solve(out)) for (auto& c : out.choices) c.rare = c.vague = false;      // solved, so nothing depends on what the others have learned
    else {
      if (river) usual(tuning, place(out), out.choices);
      if (tuning.play && !(tuning.exact && ends(out)) && !tryOut(out)) { wrong = "no result"; return out; }
      mix(out);
    }
    out.error = out.choices[size_t(out.chosen)].error; out.unknown = asked ? double(unknown) / double(asked) : 0;
    out.ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - began).count(); return out;
  }
  /** With prize money: what each chip of the pot is worth to us when we win all of it. The more chips somebody has, the less one more is worth. So with few chips left this is much less than what the first chip more would be worth. */
  double gains() const { double x[SEATS]; const int me = q.seat; int who = -1; for (int i = 0; i < SEATS; i++) { x[i] = table.stack[i]; if (i != me && (table.live() >> i & 1) && (who < 0 || table.total[i] > table.total[who])) who = i; } const double pot = std::max(1, table.pot(me)); if (who < 0) return 0; x[who] += pot; const double less = money.value(x, me); x[who] -= pot; x[me] += pot; return (money.value(x, me) - less) / pot; }
  bool adapted = false; double unit = 1;      // unit: what one chip is worth to us

  /** Only to fold or to call is left, against one player, and nobody acts any more after the call: that can be calculated exactly for his hands. */
  bool ends(Answer& out) {
    if (bits(table.live()) != 2) return false; const int me = q.seat, he = __builtin_ctz(table.live() & ~(1u << me)); Table t = table, f = table; t.act(CALL, 0); if (t.over != 2) return false;
    for (const auto& c : out.choices) if (c.act != CALL && c.act != FOLD) return false;
    std::vector<std::array<float, 2>> odds(COMBOS); if (q.n == 0) { if (!policy.chances(q.card[0], q.card[1], reinterpret_cast<float(*)[2]>(odds.data()))) return false; }
    else {
      const uint64_t used = dead | mine; uint8_t c[5]; for (int i = 0; i < q.n; i++) c[i] = uint8_t(q.board[i]); std::vector<uint8_t> free; for (int x = 0; x < 52; x++) if (!(used >> x & 1)) free.push_back(uint8_t(x)); std::vector<float> n(COMBOS, 0.f); std::vector<int> hands; const auto often = [&](int x) { return thinned ? float(left[x]) : 1.f; };
      for (int k = 0; k < COMBOS; k++) { odds[size_t(k)] = { 0, 0 }; if (range[he][size_t(k)] > 0 && !(used >> T.first[k] & 1) && !(used >> T.second[k] & 1)) hands.push_back(k); }
      Board b; const auto add = [&](float w) { b.set(c, 5); const uint32_t own_ = b.of(q.card[0], q.card[1]); for (int k : hands) { if ((b.used >> T.first[k] & 1) || (b.used >> T.second[k] & 1)) continue; const uint32_t his = b.of(T.first[k], T.second[k]); odds[size_t(k)][own_ > his ? 0 : 1] += own_ >= his ? w : 0.f; n[size_t(k)] += w; } };
      if (q.n == 5) add(1); else if (q.n == 4) for (uint8_t x : free) { c[4] = x; add(often(x)); } else for (size_t x = 0; x < free.size(); x++) for (size_t y = 0; y < x; y++) { c[3] = free[x]; c[4] = free[y]; add(often(c[3]) * often(c[4])); }
      for (int k : hands) if (n[size_t(k)] > 0) { odds[size_t(k)][0] /= n[size_t(k)]; odds[size_t(k)][1] /= n[size_t(k)]; }
    }
    uint32_t s[SEATS] = {}; double v[3]; s[he] = 2; for (int k = 0; k < 3; k++) { s[me] = uint32_t(k + 1); v[k] = result(t, s); }
    double sum = 0, all = 0; for (int k = 0; k < COMBOS; k++) if (const double w = range[he][size_t(k)] * part(k); w > 0 && !((dead | mine) & two(k))) { const double a = odds[size_t(k)][0], e = odds[size_t(k)][1]; sum += w * (a * v[2] + e * v[1] + (1 - a - e) * v[0]); all += w; }
    if (all <= 0) return false; double error = 0; if (q.n == 0 && thinned) sum += all * boards(he, v, error);
    f.act(FOLD, 0); const double base = money.on ? 0 : table.stack[me]; for (auto& c : out.choices) { c.value = (c.act == CALL ? sum / all : result(f, s)) - base; if (c.act == CALL) c.error = c.noise = error; } out.method = "exact"; return true;
  }

  /** Before the flop the chances come from a table that counts all boards alike. Who has folded had some of the cards: by how much that changes the value of a call. It is little, so some thousand boards say it well. */
  double boards(int he, const double* v, double& error) {
    std::vector<int> hand; std::vector<double> until, w, x; double all = 0; for (int k = 0; k < COMBOS; k++) if (const double y = range[he][size_t(k)] * part(k); y > 0 && !(mine & two(k))) { all += y; hand.push_back(k); until.push_back(all); }
    Rng r(q.seed * 2654435761u + 0x542); double sum = 0, mean = 0, weighed = 0; const int n = 4096;
    for (int i = 0; i < n; i++) {
      const int h = hand[size_t(std::upper_bound(until.begin(), until.end() - 1, r.real() * all) - until.begin())]; uint64_t used = mine | two(h); uint8_t c[5]; double y = 1; for (uint8_t& z : c) { int k; do k = r.below(52); while (used >> k & 1); used |= 1ull << k; z = uint8_t(k); y *= left[k]; }
      Board b; b.set(c, 5); const uint32_t own_ = b.of(q.card[0], q.card[1]), his = b.of(T.first[h], T.second[h]); const double z = v[own_ > his ? 2 : own_ == his ? 1 : 0]; w.push_back(y); x.push_back(z); sum += y; mean += z / n; weighed += y * z;
    }
    weighed /= sum; double s = 0; for (int i = 0; i < n; i++) { const double d = w[size_t(i)] * n / sum * (x[size_t(i)] - weighed) - (x[size_t(i)] - mean); s += d * d; } error = std::sqrt(s) / n; return weighed - mean;
  }

  /** How far a mean of n numbers can be off by chance: one standard error. part(i): how much number i pulls the mean away from what was found. Hands that follow from each other say less than new ones. Then it also counts how far the
   *  sums of long stretches lie apart, a 32nd and a 16th of all: what one hand still knows of the last one is lost within such a stretch. */
  template <class F> double off(size_t n, F part) const {
    double most = 0; for (const size_t pieces : { n, size_t(32), size_t(16) }) {
      if (pieces > n || pieces < 2) continue; double all = 0, sum = 0; size_t at = 0; for (size_t i = 0; i < n; i++) { const size_t k = i * pieces / n; if (k != at) { all += sum * sum; sum = 0; at = k; } sum += part(i); }
      most = std::max(most, (all + sum * sum) * double(pieces) / double(pieces - 1)); if (!chained) break;
    }
    return std::sqrt(most);
  }

  /** Plays the choices to the end, all with the same cards and the same luck. First all of them, then only those that still can be taken. */
  bool tryOut(Answer& out) {
    if (!prepare()) return false; const size_t m = out.choices.size(); Rng r(q.seed * 2654435761u + 0x541); Deal d; std::vector<Table> after(m, table); for (size_t k = 0; k < m; k++) after[k].act(out.choices[k].act, out.choices[k].to);
    struct Line { size_t choice; Later way; bool on = true; std::vector<double> v; }; std::vector<Line> lines; const int h = q.seat;
    for (size_t k = 0; k < m; k++) { lines.push_back({ k, LEARNED, true, {} }); if (out.choices[k].act != FOLD && !after[k].over && after[k].stack[h] > 0) { lines.push_back({ k, QUIET, true, {} }); lines.push_back({ k, CALLING, true, {} }); } }
    std::vector<Odd> odds(m, last); for (size_t k = 0; k < m; k++) { if (out.choices[k].act == ALLIN) odds[k] = odd(table, out.choices[k].to, size, used); everybody(odds[k], after[k]); }
    // How do we play on ourselves? After the learned strategy, without one more chip (with a hand that the strategy never has here its bluffs only cost), or without folding again (against somebody
    // who bluffs too often). All ways are tried until it is clear which one is the best. So a check does not look worse than to fold at once.
    const auto compare = [&](const Line& a, const Line& b, double& noise) { const size_t n = std::min(a.v.size(), b.v.size()); double s = 0; for (size_t i = 0; i < n; i++) s += a.v[i] - b.v[i]; s /= double(n); noise = off(n, [&](size_t i) { return (a.v[i] - b.v[i] - s) / double(n); }); return s; };
    std::vector<size_t> top(m); const double level = tau(0) , scale = q.effort <= 0 ? .25 : q.effort == 1 ? .5 : q.effort == 2 ? 1 : q.effort == 3 ? 4 : 16; long most = long(double(tuning.most) * scale); const long first = std::min(long(double(tuning.first) * scale), most); double left = tuning.work * scale * (adapted && !table.street ? tuning.longer : 1); size_t best = 0; long done = 0;
    for (long until = first;; until = std::min(most, 2 * until)) {
      for (; done < until; done++) { if (!deal(d, r)) { if (!done) return false; until = most = done; break; } for (auto& x : lines) if (x.on) { now = &odds[x.choice]; x.v.push_back(!money.on && out.choices[x.choice].act == FOLD ? table.stack[h] : finish(after[x.choice], d, x.way)); } }
      double noise; std::vector<char> live(m, 0);
      for (size_t k = 0; k < m; k++) { size_t b = lines.size(); for (size_t i = 0; i < lines.size(); i++) if (lines[i].choice == k && lines[i].on) { live[k] = 1; if (b == lines.size() || compare(lines[i], lines[b], noise) > 0) b = i; } if (live[k]) { top[k] = b; for (size_t i = 0; i < lines.size(); i++) if (i != b && lines[i].choice == k && lines[i].on && compare(lines[b], lines[i], noise) > 3 * noise) lines[i].on = false; } }
      bool any = false; for (size_t k = 0; k < m; k++) if (live[k] && !out.choices[k].also && (!any || compare(lines[top[k]], lines[top[best]], noise) > 0)) { best = k; any = true; }
      int open = 0; size_t running = 0; bool rough = false; for (size_t k = 0; k < m; k++) if (live[k] && k != best) { const double gap = compare(lines[top[best]], lines[top[k]], noise); if (gap > 3.5 * noise + 5 * level && !out.choices[k].also) { for (auto& x : lines) if (x.choice == k) x.on = false; continue; } open++; rough |= noise > .3 * level; }
      for (const auto& x : lines) running += x.on; left -= double(running) * double(done); if (!open || !rough || done >= most || left < double(running) * double(done)) break;
    }
    now = &last; out.deals = done; out.method = "played"; const double base = money.on ? 0 : table.stack[h]; const auto& b = lines[top[best]].v; double mean = 0; for (double x : b) mean += x; mean /= double(b.size());
    for (size_t k = 0; k < m; k++) { Choice& c = out.choices[k]; const Line& x = lines[top[k]]; c.gap = k == best ? 0 : compare(lines[top[best]], x, c.noise); if (!money.on && c.act == FOLD && k != best) { c.gap = mean - base; c.noise = off(b.size(), [&](size_t i) { return (b[i] - mean) / double(b.size()); }); } c.value = mean - c.gap - base;
      // The value comes from the best choice (all hands) and from the distance to it (the hands until this choice was left), so both can be off.
      const auto unsure = [&](const Line& y, double far) { const size_t n = std::min(b.size(), y.v.size()); return off(b.size(), [&](size_t i) { return (b[i] - mean) / double(b.size()) - (&y != &lines[top[best]] && i < n ? (b[i] - y.v[i] - far) / double(n) : 0); }); };
      c.doubt = c.noise; c.error = !money.on && c.act == FOLD ? 0 : unsure(x, c.gap);
      // The best way to play on was picked with the same cards, so another one can just have had bad luck. Then the errors of the picked way alone say too little. For whoever reads the numbers, every way counts that is not clearly
      // worse than the picked one: for the distance the one by which it is least sure that this choice is behind, for the value the one that reaches highest (two standard errors above its value).
      for (const Line& y : lines) if (&y != &x && y.choice == k && y.v.size() == x.v.size()) {
        double apart, own; const double less = compare(x, y, apart); if (less > 3 * apart) continue;
        const double far = compare(lines[top[best]], y, own); c.error = std::max(c.error, unsure(y, far) - less / 2); if (k != best) c.doubt = std::max(c.doubt, c.gap > 0 && far > 0 ? own * c.gap / far : own);
      }
    }
    return true;
  }

  /** What may be missing at the best value before a choice becomes rare: a part of the pot, a part of the big blind, or the noise of the estimate. Before the flop much may be missing, because so much is still to come that is only estimated;
   *  but not when the values are exact (a call after which nobody acts any more). */
  static double tau(const Tuning& u, const Where& w, double noise) {
    const double soft = !w.met || w.given ? u.unmet : w.adapted ? u.adapted : w.street ? 1 : w.sure ? u.sure : 1 + ((w.prize ? u.prized + std::max(0., u.early - u.prized) * w.strange : u.early) - 1) * w.open; return std::max({ u.calm * w.pot * w.unit * soft, u.small * w.bb * w.unit * soft, u.noise * noise });
  }
  Where place(const Answer& out) const { double raises = 0; for (int a = R1; a <= ALLIN; a++) raises += learned[a]; return { met, adapted, money.on && risky, out.method[0] == 'l', table.street, double(table.pot(q.seat)), double(table.bb), unit, table.street && !table.legal().canCheck, raises, out.method[0] == 'e', custom, 1, strange() }; }
  /** How unusual the size of the raise is that has to be answered before the flop: from 0 (the strategy makes such raises) to 1. */
  double strange() const { return table.street || !fits(last, table) ? 0 : last.only ? 1 : std::min(1., std::abs(log2of(double(last.to) / std::max(1, last.as))) / .25); }
  double tau(double noise) const { return tau(tuning, { met, adapted, money.on && risky, false, table.street, double(table.pot(q.seat)), double(table.bb), unit, false, 1, false, custom, 1, strange() }, noise); }
  /** From values to shares. The learned shares are the start; a choice loses its share the more it stays behind the best one. The strategy has learned against other hands than those that somebody has given: then all choices start alike. */
  static void weigh(const Tuning& u, const Where& w, std::vector<Choice>& c, std::vector<double>& x) {
    const size_t m = c.size(); size_t best = 0; for (auto& y : c) y.start = w.given && !w.plain ? 0 : y.learned; for (size_t k = 0; k < m; k++) if (!c[k].also && (c[best].also || c[k].value > c[best].value)) best = k;
    // What is known about the others makes the values surer, but not that of a raise when nobody has seen yet how they answer it.
    // And a call that is worth more than giving up is not left out because of what is still to come when nothing is (Tuning::open). The other way round the learned share stays: a call that only looks bad against the hands that are expected may be right against somebody who raises with more. Not with prize money, where a call that loses costs more than chips.
    const auto soft = [&](const Choice& y, double noise) { Where z = w; z.open = c[best].act == FOLD && !w.prize ? 1 : std::max(y.open, c[best].open); z.adapted = w.adapted && (y.act != ALLIN || y.known) && (c[best].act != ALLIN || c[best].known); return tau(u, z, noise); };
    if (!w.plain) {
      for (auto& y : c) y.gap = c[best].value - y.value;
      for (size_t k = 0; k < m; k++) if (!c[k].leads && !c[k].also) { Choice& a = c[size_t(c[k].kin)]; size_t lead = size_t(c[k].kin); for (size_t j = 0; j < m; j++) if (c[j].kin == c[k].kin && c[j].leads) lead = j; if (c[k].value - c[lead].value > 1.5 * std::sqrt(c[k].noise * c[k].noise + c[lead].noise * c[lead].noise) + .5 * soft(c[k], 0)) { c[k].start = a.start; c[lead].leads = false; c[k].leads = true; } }
    }
    x.assign(m, 0.); double all = 0; for (size_t k = 0; k < m; k++) if (c[k].leads && !c[k].also) { x[k] = std::max<double>(c[k].start, w.met && w.plain ? 0 : u.floor) * (c[k].gap > 0 ? expOf(-c[k].gap / soft(c[k], c[k].noise)) : 1); all += x[k]; }
    if (all <= 0) { x[best] = all = 1; } trim(u, x, all);
  }
  std::vector<Choice>* keep = nullptr;      // measuring only: the choices with their values as they were before the shares were made
  void mix(Answer& out) { if (keep) *keep = out.choices; std::vector<double> x; weigh(tuning, place(out), out.choices, x); guard(out.choices, x); out.chosen = draw(out.choices, x, q.roll); }
  /** Before the flop, when a raise asks for all our chips, or for all that the raiser has, and nobody has called it yet. The values count the hands with which the strategy makes such a raise. After a call or a raise those are good ones, or, where it hardly ever makes it, whatever chance
   *  has left there while it learned. But somebody nobody knows yet may do it with any two cards, and against that the strategy by heart keeps just enough calls (price). When the calculation gives those up because each of them alone looks bad, everybody together gives up too much, and
   *  any two cards win. So at least as many hands go on as by heart, the best ones first (between). And in a hand of two, when somebody had called or raised before and the call is dear (Tuning::dear, a part of the pot counted with the call), at most a fifth more: there the calculation called
   *  too much, and good hands won by that. A cheap call is another matter: it wins with nearly everything.
   *  The calculation alone decides where it can be believed, or where by heart is no better. When nobody had called or raised before the all-in: then the hands are of every kind (only where the strategy hardly ever makes it, at least as many hands go on as by heart). While others are still in
   *  the hand, when the call does not take our last chips (they could still raise us out), when one of them is all-in already, and with prize money, also when two or more others were in the pot. And against a raiser who is known to raise less often than usual. There is no upper limit with
   *  prize money, nor against one who is known to raise as often as usual or more often. All this was found and measured by counting what all-ins of every kind bring to somebody who knows the answers (tests/solver/second-count.js), and by what the answers win against players of many kinds
   *  (allin541.cpp). */
  bool guarded() const {
    const int he = table.aggressor; if (!tuning.guard || table.street || table.callers || !met || custom || he < 0) return false;
    const int cost = table.legal().callAmount, own = table.stack[q.seat]; if ((table.stack[he] && cost < own) || (asker.first && strange() < .5) || (money.on && risky && asker.others > 1)) return false;
    const unsigned others = table.live() & ~(1u << he) & ~(1u << q.seat); if (others && (cost < own || (money.on && risky))) return false; for (int i = 0; i < SEATS; i++) if ((others >> i & 1) && !table.stack[i]) return false; return true;
  }
  /** How often our hand goes on when of the hands that the strategy has here as many go on as by heart (least), or so many times as many (most, Tuning::more), the best ones first: those that win most often, half against the hands of the raiser and half against any two cards.
   *  What wins even against the best hands alone always goes on, when nobody else is left. What loses even against any two cards does not go on because of this rule: then least is below 0, and the calculation alone decides. */
  struct Between { double least = -1, most = 1; };
  Between between() {
    const int me = q.seat, he = table.aggressor, mine_ = T.combo[q.card[0]][q.card[1]], g = T.pre[mine_]; std::vector<std::array<float, 2>> odds(COMBOS); const auto look = [&](int h) { return policy.chances(T.first[h], T.second[h], reinterpret_cast<float(*)[2]>(odds.data())); };
    Table t = table, f = table; t.act(CALL, 0); while (!t.over && !t.street) t.act(FOLD, 0); f.act(FOLD, 0); while (!f.over && !f.street) f.act(FOLD, 0);      // as if nobody else goes on
    if (t.over == 2 && bits(t.live()) == 2 && f.over == 1) {
      if (!look(mine_)) return {}; uint32_t s[SEATS] = {}; double v[3]; s[he] = 2; for (int k = 0; k < 3; k++) { s[me] = uint32_t(k + 1); v[k] = result(t, s); } const double gone = result(f, s);
      const auto worth = [&](auto in) { double sum = 0; int n = 0; for (int k = 0; k < COMBOS; k++) if (!(two(k) & mine) && in(T.pre[k])) { const double a = odds[size_t(k)][0], e = odds[size_t(k)][1]; sum += a * v[2] + e * v[1] + (1 - a - e) * v[0]; n++; } return sum / n; };
      if (worth([](int) { return true; }) <= gone) return {}; if (bits(table.live()) == 2 && worth([](int k) { const int a = std::max(k / 13, k % 13), b = std::min(k / 13, k % 13); return b >= 9 && (a == b || b == 11); }) >= gone) return { 1, 1 };      // aces to jacks, ace-king
    }
    double hands[CLASSES] = {}, on[CLASSES] = {}, seen[CLASSES] = {}, wins[CLASSES]; int one[CLASSES]; for (int h = COMBOS - 1; h >= 0; h--) { hands[T.pre[h]] += range[me][size_t(h)]; one[T.pre[h]] = h; }
    spot().each([&](int at, float w) { for (int k = 0; k < CLASSES; k++) if (float x[ACTIONS]; hands[k] > 0 && ask(at, k, x)) { on[k] += w * (1 - x[FOLD]); seen[k] += w; } });
    const float* any = chance(); double go = 0, better_ = 0; for (int k = 0; k < CLASSES; k++) if (hands[k] > 0 || k == g) {
      if (!look(one[k])) return {}; double sum = 0, all = 0; for (int j = 0; j < COMBOS; j++) if (const double w = two(j) & two(one[k]) ? 0 : range[he][size_t(j)]; w > 0) { sum += w * (odds[size_t(j)][0] + odds[size_t(j)][1] / 2); all += w; } wins[k] = (all > 0 ? sum / all : 0) + any[k];
    }
    for (int k = 0; k < CLASSES; k++) if (hands[k] > 0) { if (seen[k] > 0) go += hands[k] * on[k] / seen[k]; if (wins[k] > wins[g]) better_ += hands[k]; }
    const auto ours = [&](double all) { return hands[g] > 0 ? std::clamp((all - better_) / hands[g], 0., 1.) : all > better_ ? 1. : 0.; }; return { ours(go), ours(tuning.more * go) };
  }
  void guard(const std::vector<Choice>& c, std::vector<double>& x) {
    if (!guarded()) return; const Model& m = model[table.aggressor]; const bool known = m.on && m.use[asker.kind]; if (known && m.factor[asker.kind][asker.act] < 1) return;
    size_t fold = c.size(), call = fold; for (size_t k = 0; k < c.size(); k++) if (!c[k].also) { if (c[k].act == FOLD) fold = k; if (c[k].act == CALL) call = k; } if (fold == c.size() || call == c.size()) return;
    const Between on = between(); if (on.least < 0) return; const double goes = 1 - x[fold], cost = table.legal().callAmount;
    if (goes < on.least) { x[call] += on.least - goes; x[fold] = 1 - on.least; }
    else if (goes > on.most && asker.alone && !asker.first && !known && !(money.on && risky) && cost >= tuning.dear * (table.pot(q.seat) + cost)) { for (double& y : x) y *= on.most / goes; x[fold] = 1 - on.most; }
  }
  static void trim(const Tuning& u, std::vector<double>& x, double all) { double left = 0; for (double& y : x) { y /= all; if (y < u.least) y = 0; left += y; } if (left > 0) for (double& y : x) y /= left; }
  /** The shares in thousandths, and the choice that the number of the app (0 to 999) picks among them. */
  static int draw(std::vector<Choice>& c, const std::vector<double>& x, int roll) {
    int left = 1000; size_t top = 0; for (size_t k = 0; k < c.size(); k++) { c[k].share = int(1000 * x[k] + .5); left -= c[k].share; if (x[k] > x[top]) top = k; }
    c[top].share += left; for (size_t k = 0; k < c.size(); k++) { if (roll < c[k].share) return int(k); roll -= c[k].share; } return -1;
  }

  // ---------------------------------------------------------------- the river between two players

  /** The shares of the learned strategy at a node of the river, for all hands of a player; with what is known about him when m is given. */
  void habits(const Table& t, const River::Node& k, const River::Side& s, const Model* m, const Hands& his, std::vector<float>& out) {
    const size_t n = size_t(s.n); out.assign(n * size_t(k.n), 0.f); std::vector<float> row(size_t(GROUPS) * size_t(k.n), 0.f); const Legal l = t.legal(); const int cap = l.canRaise ? highest(t, l) : l.maxRaiseTo; const bool use = m && m->on && m->use[kindOf(t)];
    situation(t, form, risky ? &risk : nullptr).each([&](int at, float w) {
      Options o = options(t, choices(at)); float rate_[ACTS] = {}; if (use) { rates(t, at, o, o.mask, cap, his, rate_); more(*m, kindOf(t), l, cap, o); } const uint8_t mask_ = o.mask; int to[ACTIONS]; for (int a = 0; a < ACTIONS; a++) { to[a] = -1; if (!(mask_ >> a & 1)) continue; if (a <= CALL) { for (int i = 0; i < k.n; i++) if (k.act[i] == a) to[a] = i; if (to[a] < 0) to[a] = a == FOLD ? 0 : k.n > 1 && k.act[0] == FOLD ? 1 : 0; continue; }
        const int x = m && m->on && m->size[1] != 0 && o.to[a] < cap ? resized(t, o.to[a], m->size[1]) : o.to[a]; double far = 1e9; for (int i = 0; i < k.n; i++) if (k.act[i] == ALLIN) { const double d = std::abs(log2of(double(std::max(1, x - t.currentBet)) / std::max(1, k.to[i] - t.currentBet))); if (d < far) { far = d; to[a] = i; } } if (to[a] < 0) for (int i = 0; i < k.n; i++) if (k.act[i] == CALL) to[a] = i; }
      for (int g = 0; g < GROUPS; g++) { float x[ACTIONS]; if (!policy.shares(at, g, x)) rule(t, mask_, g, x); if (use) m->apply(kindOf(t), rate_, his.place[g], mask_, o.to, cap, x); for (int a = 0; a < ACTIONS; a++) if ((mask_ >> a & 1) && x[a] > 0) row[size_t(g * k.n + to[a])] += w * x[a]; }
    });
    const uint8_t* g = &group[2 * COMBOS]; for (size_t i = 0; i < n; i++) for (int a = 0; a < k.n; a++) out[size_t(a) * n + i] = row[size_t(g[s.combo[i]] * k.n + a)];
  }
  /** On a solved river the two hold here what the solution has led to this decision, not what the learned strategy would have. What is shown must fit to the values. */
  void led(River& game) {
    for (int k = 0; k < 2; k++) {
      const River::Side& s = game.side[k]; const std::vector<float> r = game.reached(k); std::vector<float> now_(COMBOS, 0.f); float top = 0; for (size_t i = 0; i < r.size(); i++) { const size_t h = size_t(s.combo[i]); now_[h] = float(r[i] / part(int(h))); top = std::max(top, now_[h]); }
      if (top > 0) { for (float& x : now_) x /= top; range[s.seat].swap(now_); fresh[s.seat] = false; }
    }
  }
  struct RiverPlay { River game; double base[2] = {}, per[2] = { 1, 1 }, pot = 1, shift = 0, gap = 0; std::vector<float> share, value, half; };      // per: chips for a unit of prize money; shift: from the start of the river to now; share, value: of all our hands at the decision (see River::answers); half: the values after half of the rounds
  /** Builds and solves the river between us (side 0) and the last other player (side 1). hand: ours, or -1. learn: false only builds it.
   *  Very deep stacks: hardly any hand bets a hundred pots on the river. But in the few rounds that there is time for, the thousands of chips that such bets win and lose at the beginning drown everything else: with 300 big blinds each in a pot of two, 264 rounds gave away
   *  four times as much as with the rest of the chips set aside, and the more chips, the worse. So the game has stacks of eight pots, or of three pots after a call of the largest bet so far. Everything at the decision itself is real, though: what needs more chips, the all-in
   *  above all, gets a small game of its own (River::beside). And nothing is set aside when the opponent is known to go all-in even so. */
  bool river(RiverPlay& x, int hand, bool learn = true) { bool often = false; if (!river(x, hand, learn, tuning.deep, often)) return false; if (!often) return true; often = false; return river(x, hand, learn, 0, often); }
  bool river(RiverPlay& x, int hand, bool learn, double deep, bool& often) {
    const int me = q.seat, he = __builtin_ctz(table.live() & ~(1u << me)); const Table& full = custom ? table : before; Table start = full; const std::vector<std::pair<int, int>> none; const auto& way = custom ? none : path; x = RiverPlay{}; River& game = x.game;
    if (deep > 0) {      // so deep that every usual size still has its room over the largest bet so far
      const double pot = std::max(1, full.pot()); int most = full.currentBet; for (const auto& y : way) most = std::max(most, y.second); const double limit = std::max(deep * pot, most + 3 * (pot + 2. * most));
      for (int p : { me, he }) if (const double left_ = std::max(1., limit - start.bet[p]); start.stack[p] > 1.5 * left_) { game.aside[p] = start.stack[p] - int(left_); start.stack[p] = int(left_); }
    }
    const bool cut = game.aside[me] > 0 || game.aside[he] > 0; const auto chips = [](const Table& t) { long n = t.pot(); for (int i = 0; i < SEATS; i++) n += t.stack[i]; return n; }; const long inside = chips(start);
    std::vector<float> a = custom ? range[me] : early[me], b = custom ? range[he] : early[he]; if (thinned) for (int h = 0; h < COMBOS; h++) { a[size_t(h)] *= float(part(h)); b[size_t(h)] *= float(part(h)); } float top = 0; for (float y : a) top = std::max(top, y); if (hand >= 0) a[size_t(hand)] = std::max(a[size_t(hand)], .02f * top); const float* r[2] = { a.data(), b.data() }; const int seats[2] = { me, he };
    Board board; uint8_t c[5]; for (int i = 0; i < 5; i++) c[i] = uint8_t(q.board[i]); board.set(c, 5); x.pot = std::max(1, start.pot()); if (money.on) for (int k = 0; k < 2; k++) { int s[SEATS]; for (int i = 0; i < SEATS; i++) s[i] = q.chips[i]; x.base[k] = money.value(s, seats[k]); x.per[k] = std::max(rate[seats[k]], 1e-12); }
    const auto worth_ = [&](const Table& t, bool, float (*u)[3]) {
      const bool all = !cut || chips(t) != inside; const Table& from = all ? full : start;      // all: the chips that were set aside are at the table here
      for (int k = 0; k < 2; k++) for (int y = 0; y < 3; y++) {
        uint32_t s[SEATS] = {}; s[seats[k]] = uint32_t(1 + y); s[seats[1 - k]] = 2; double won[SEATS]; t.settle(s, won); const int p = seats[k];
        if (money.on) { int after[SEATS]; for (int i = 0; i < SEATS; i++) after[i] = t.stack[i] + (all ? 0 : game.aside[i]) + int(won[i]); u[k][y] = float((money.value(after, p) - x.base[k]) * x.per[k] / x.pot); }
        else u[k][y] = float((t.stack[p] + won[p] - (q.rake ? raked(t, won, p) : 0) - from.stack[p]) / x.pot);
      }
    };
    Hands held; const auto habit = [&](const Table& t, const River::Node& k, int who, std::vector<float>& y) {
      const bool his = who == 1; const Model& m = model[he]; double part = 0;
      if (his && m.on && m.use[kindOf(t)]) { const double n = q.seen[he].count(kindOf(t)); part = tuning.habit * n / (n + 8); }
      if (k.path >= 0) part = std::max(part, tuning.path); if (part <= 0) return 0.f;
      if (his && !held.n) { const River::Side& s = game.side[who]; for (int i = 0; i < s.n; i++) { held.mass[group[2 * COMBOS + size_t(s.combo[size_t(i)])]] += s.reach[size_t(i)]; held.all += s.reach[size_t(i)]; } sorted(held, 3); }
      habits(t, k, game.side[who], his ? &m : nullptr, held, y);
      if (cut && his && k.act[k.n - 1] == ALLIN) { const River::Side& s = game.side[who]; double sum = 0; for (int i = 0; i < s.n; i++) sum += s.reach[size_t(i)] * y[size_t(k.n - 1) * size_t(s.n) + size_t(i)]; often |= m.on && m.use[kindOf(t)] && sum > .02; }
      // Somebody has done this, however seldom the strategy does it: a tenth of the habit does it with every hand. Without that no hand might be left for it, and nobody would learn what comes after it.
      if (k.path >= 0) { const size_t n = size_t(game.side[who].n); for (float& x : y) x *= .9f; for (size_t i = 0; i < n; i++) y[size_t(k.path) * n + i] += .1f; } return float(part);
    };
    game.build(board, start, seats, r, way, worth_, habit, q.also); if (game.here < 0 || !game.side[0].n || !game.side[1].n) return false; if (!learn || often) return true;
    const double size_ = double(game.nodes.size() + game.ends.size() / 2) * double(game.side[0].n + game.side[1].n), scale = q.effort <= 0 ? .4 : q.effort == 1 ? .7 : q.effort == 2 ? 1 : q.effort == 3 ? 3 : 10;
    x.shift = money.on ? x.base[0] : full.stack[me] - table.stack[me]; const int first = int(std::clamp(1.8e7 / size_, 60., 250.) * scale), last = q.effort < 2 ? first : std::max(first, std::min(4 * first, int(7.2e7 / size_ * scale))); const int small = q.effort < 2 ? 200 : 400; game.small = small / 2; game.learn(first / 2); if (!game.answers(0, x.share, x.value)) return false; game.small = small; const int h = hand < 0 ? -1 : game.find(0, hand);
    // Large games need more rounds, most do not; and sometimes our own hand is not settled yet, though the whole is. With less effort than usual nothing is added: such a question comes again because its answer was late.
    for (int until = first;; until = std::min(2 * until, last)) {
      x.half.swap(x.value); game.learn(until - game.rounds); if (!game.answers(0, x.share, x.value)) return false; x.gap = game.missing(); if (until >= last) return true;
      double most = -1e30, mean = 0; if (h >= 0) { for (size_t i = size_t(h); i < x.value.size(); i += size_t(game.side[0].n)) { most = std::max(most, double(x.value[i])); mean += double(x.share[i]) * double(x.value[i]); } mean = most - mean; } if (x.gap <= tuning.gap && !(mean > tuning.gap)) return true;
    }
  }
  bool solve(Answer& out) {
    const int hand = T.combo[q.card[0]][q.card[1]]; RiverPlay x_; if (!river(x_, hand) || !(x_.gap <= tuning.rough)) return false; River& game = x_.game; const int h = game.find(0, hand); if (h < 0) return false;
    const auto& k = game.nodes[size_t(game.here)]; const size_t n = size_t(game.side[0].n), m = size_t(k.n); std::vector<double> x(out.choices.size(), 0.); double all = 0; const double factor = x_.pot / x_.per[0]; for (size_t a = 0; a < m; a++) if (!(std::abs(x_.value[a * n + size_t(h)]) < 1e30f)) return false;
    out.gap = x_.gap; out.deals = game.rounds; out.method = "solved";
    // the choices of the tree and those of the list are the same bets, or nearly: each one of the list gets the value of the nearest one of the tree, and the nearest one its share
    std::vector<int> at(out.choices.size(), -1); const auto far = [&](const Choice& y, int i) { return y.act <= CALL || k.act[i] <= CALL ? (y.act == k.act[i] ? 0. : 1e9) : std::abs(log2of(double(std::max(1, y.to - table.currentBet)) / std::max(1, k.to[i] - table.currentBet))); };
    for (size_t j = 0; j < out.choices.size(); j++) { double d = 1e8; for (int i = 0; i < k.n; i++) if (const double e = far(out.choices[j], i); e < d) { d = e; at[j] = i; } if (at[j] < 0) return false; out.choices[j].value = double(x_.value[size_t(at[j]) * n + size_t(h)]) * factor + x_.shift; }
    for (int i = 0; i < k.n; i++) { double d = 1e8; int to = -1; for (size_t j = 0; j < out.choices.size(); j++) if (!out.choices[j].also) if (const double e = far(out.choices[j], i); e < d) { d = e; to = int(j); } if (to < 0) return false; const double y = x_.share[size_t(i) * n + size_t(h)]; x[size_t(to)] += y; all += y; }
    if (all <= 0) return false; size_t best = out.choices.size(); for (size_t j = 0; j < out.choices.size(); j++) if (!out.choices[j].also && (best == out.choices.size() || out.choices[j].value > out.choices[best].value)) best = j;
    // How sure is a value? By how much it, and its distance to the best one, has changed since half of the rounds: for this hand, and for all hands on average, whichever is more. Half as much again, then
    // about 5 of 100 distances are more than twice this number away from what 3,000 more rounds find, as with an error of chance, and 3 more than three times, ten times as often as with one. So the app calls such a distance clear only from five times on. Never less than what is missing on average.
    std::vector<double> moved(m, 0.), apart(m, 0.); double mass = 0; const auto was = [&](size_t a, size_t i) { return double(x_.half[a * n + i]); }; const auto is = [&](size_t a, size_t i) { return double(x_.value[a * n + i]); };
    for (size_t i = 0; i < n; i++) { size_t b = 0; bool good = true; for (size_t a = 0; a < m; a++) { good = good && std::abs(is(a, i)) < 1e30 && std::abs(was(a, i)) < 1e30; if (is(a, i) > is(b, i)) b = a; } if (!good) continue; const double w = game.side[0].reach[i]; mass += w; for (size_t a = 0; a < m; a++) { moved[a] += w * std::abs(is(a, i) - was(a, i)); apart[a] += w * std::abs(is(b, i) - is(a, i) - was(b, i) + was(a, i)); } }
    const size_t top = size_t(at[best]); for (size_t j = 0; j < out.choices.size(); j++) {
      Choice& y = out.choices[j]; const size_t a = size_t(at[j]), i = size_t(h); double one = std::abs(is(a, i) - was(a, i)), two_ = std::abs(is(top, i) - is(a, i) - was(top, i) + was(a, i)); if (!(one < 1e30)) one = 1; if (!(two_ < 1e30)) two_ = 1;
      y.gap = out.choices[best].value - y.value; y.error = factor * std::max(x_.gap, 1.5 * std::max(one, mass > 0 ? moved[a] / mass : 0)); y.noise = j == best ? 0 : factor * std::max(x_.gap, 1.5 * std::max(two_, mass > 0 ? apart[a] / mass : 0));
    }
    // what the rounds have not finished: a choice that stays behind by its own value loses its share, as everywhere else
    x[best] = std::max(x[best], tuning.floor * all); all = 0; for (size_t j = 0; j < x.size(); j++) { if (x[j] > 0 && out.choices[j].gap > 0) x[j] *= expOf(-out.choices[j].gap / tau(out.choices[j].noise)); all += x[j]; } trim(tuning, x, all); out.chosen = draw(out.choices, x, q.roll); if (out.chosen < 0) return false;
    led(game); const int he = game.side[1].seat; out.assumed[he] = width(he); return true;
  }

  // ---------------------------------------------------------------- after the hand: what it says about how everybody plays

  /** Reads a finished hand. next: the statistics of all players, on the way in as they were, on the way out with this hand. Everything is done twice: with what is known about him, and
   *  as if he played the learned strategy (plain), because what is usual must not depend on what is believed about him. */
  bool read(Seen* next) {
    if (!open(true)) return false; for (int i = 0; i < SEATS; i++) if (table.in >> i & 1) next[i].hands++; Odd other;      // other: the last raise, as last, but without what is believed about the players
    const Model none = Model::of(Seen{}, Trust{}); std::vector<float> plain[SEATS]; for (int i = 0; i < SEATS; i++) plain[i] = range[i];
    for (const auto& step : q.steps) {
      if (!possible(step)) return false; const int p = table.actor, kind = kindOf(table); const Legal l = table.legal(); const bool forced = l.callAmount == 0 && !l.canRaise;
      if (!forced) {
        const int cap = l.canRaise ? highest(table, l) : l.maxRaiseTo, act = step.action < 2 ? step.action : step.to >= cap ? 3 : 2; Acts x, usual; study(p, step.action, step.to, model[p], x); Seen& s = next[p];
        const int later = table.street > 0; if (act == 2) for (int i = 0; i < LEANS; i++) usual.lean[i] = i ? LEAN[i] : s.lean(later); range[p].swap(plain[p]); std::swap(last, other); study(p, step.action, step.to, none, usual); if (step.action) note(p, usual); if (step.action == 2) raised(step.to, usual); std::swap(last, other); range[p].swap(plain[p]);
        const double z = log2of(double(std::max(1, step.to - table.currentBet))); const bool sized = act == 2 && usual.sized > .002;
        double of_size[LEANS] = { 1, 1, 1 }; if (sized) for (int i = 0; i < LEANS; i++) if (usual.leant[i] > 0) of_size[i] = exp2of(usual.lean[i] * z) * usual.sized / usual.leant[i];
        if (usual.met) s.note(kind, act, usual.base, x.now, of_size);      // where nothing was learned nothing is usual
        if (sized) { s.raises[later]++; s.size[later] += std::clamp(z - usual.size / usual.sized, -3., 3.); }
        if (q.shown[p][0] >= 0) {      // his cards were shown: does he do such things with good hands only, or with any?
          const int k = T.combo[q.shown[p][0]][q.shown[p][1]], g = table.street ? group[size_t(table.street - 1) * COMBOS + size_t(k)] : T.pre[k]; if (g == 255) return fail("shown cards");
          Model m = model[p]; m.use[kind] = m.on = true; const Hands his = handsOf(p, table.street); double like[5] = {}, all = 0;
          spot().each([&](int at, float w) {
            Options o = options(table, choices(at)); float y[ACTIONS], rate_[ACTS]; if (!ask(at, g, y)) return; rates(table, at, o, o.mask, cap, his, rate_); more(m, kind, l, cap, o); all += w;
            for (int i = 0; i < 5; i++) { float x_[ACTIONS]; std::copy(y, y + ACTIONS, x_); m.loose = float(i) / 4; m.apply(kind, rate_, his.place[g], o.mask, o.to, cap, x_); for (int a = 0; a < ACTIONS; a++) if ((o.mask >> a & 1) && actOf(a, o.to[a], cap) == act) like[i] += w * x_[a]; }
          });
          if (all > 0) for (int i = 0; i < 5; i++) s.cards[i] += log2of(std::max(1e-4, like[i] / all)) * .6931471805599453; s.shown += 1;
        }
        if (step.action) note(p, x); if (step.action == 2) raised(step.to, x);
      }
      advance(step);
    }
    return true;
  }
};

}   // namespace em541
