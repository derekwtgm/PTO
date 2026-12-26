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
  const char* type; int act, to; float learned = 0; bool also = false, leads = false; int kin = -1;      // kin: the learned choice it belongs to; leads: stands for this choice
  double value = 0, error = 0, gap = 0, noise = 0; int share = 0;                                          // gap: behind the best value; noise: standard error of that
};
struct Answer {
  std::vector<Choice> choices; int chosen = -1; const char* method = "learned"; long deals = 0; double error = 0, ms = 0, gap = 0, unknown = 0; bool money = false, met = true; int assumed[SEATS]; bool adapted[SEATS] = {}; double risk = 0;
};
/** doubt: how far everybody may play differently from the learned strategy. The others: see Live::weigh(). All of them were chosen by measuring (tune541.cpp). */
struct Tuning {
  double doubt = .08, calm = .02, noise = 1, small = .1, floor = .03, least = .05;      // calm: of the pot, small: big blinds
  double early = 10, prized = 2, adapted = 1, unmet = .5;                               // factors for the softness: before the flop, there with prize money, with a known opponent, without learned shares
  double habit = .85, path = .1, gap = .01;                                             // river: how much a known opponent is held to his habits; learned part of what has already happened; near enough to the solution (a part of the pot)
  long first = 1024, most = 16384; double work = 60000; bool solve = true, play = true, exact = true, sizes = true;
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
    const int s = table.street, left = bits(table.live()); table.act(step.action == 2 ? int(ALLIN) : step.action, step.to);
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

  /** Shares of all groups of hands for what the player to act does: base: the learned strategy, now: with what is known about him. like: how often each group does exactly this (action, to). */
  struct Acts { double base[ACTS] = {}, now[ACTS] = {}, size = 0, sized = 0, lean[LEANS] = {}, leant[LEANS] = {}; float like[CLASSES] = {}; bool met = false; };      // size: of the raises that are not all-in; leant: see Seen::lean
  void study(int p, int action, int to, const Model& m, Acts& out) {
    const Legal l = table.legal(); const int cap = l.canRaise ? highest(table, l) : l.maxRaiseTo, street = table.street, hands = street ? GROUPS : CLASSES, kind = kindOf(table); to = std::min(to, cap);
    const double by = m.size[street > 0]; int usual = to; if (action == 2 && by != 0 && to < cap) usual = std::max(l.minRaiseTo, int(table.currentBet + (to - table.currentBet) * exp2of(-by) + .5));
    double mass[CLASSES] = {}, all = 0; const uint8_t* g = street ? &group[size_t(street - 1) * COMBOS] : T.pre; const auto& r = range[p]; for (int h = 0; h < COMBOS; h++) if (r[size_t(h)] > 0) { mass[g[h]] += r[size_t(h)]; all += r[size_t(h)]; }
    double part[CLASSES] = {}, able = 0, total = 0; std::fill(rough, rough + hands, -1.f);
    // A size that the strategy has at one of the fixed points only: at the others it never makes this bet. Only when none has it, it stands for the nearest ones.
    bool real = false; if (action == 2) situation(table, form, risky ? &risk : nullptr).each([&](int at, float) { const Options o = options(table, choices(at)); for (int a = R1; a <= ALLIN; a++) real |= (o.mask >> a & 1) && o.to[a] == usual; });
    situation(table, form, risky ? &risk : nullptr).each([&](int at, float weight) {
      const uint8_t mask = choices(at); const Options o = options(table, mask); float w[ACTIONS] = {}; bool can = true;
      if (action != 2) w[action] = 1; else if (real) { for (int a = R1; a <= ALLIN; a++) w[a] = (o.mask >> a & 1) && o.to[a] == usual; } else { nearest(o, table, usual, w); can = false; for (int a = R1; a <= ALLIN; a++) can |= w[a] > 0; }
      total += weight; if (can) able += weight;
      for (int k = 0; k < hands; k++) if (mass[k] > 0) {
        float x[ACTIONS]; const bool seen = policy.shares(at, k, x); if (!seen) { if (l.canCheck) { for (float& y : x) y = 0; x[CALL] = 1; } else rule(table, mask, k, x); } out.met |= seen;
        const double y = weight * mass[k] / all; for (int a = 0; a < ACTIONS; a++) if (x[a] > 0) { out.base[actOf(a, o.to[a], cap)] += y * x[a]; if (a > CALL && o.to[a] < cap) { const double z = log2of(std::max(1, o.to[a] - table.currentBet)); out.size += y * x[a] * z; out.sized += y * x[a]; for (int i = 0; i < LEANS; i++) if (out.lean[i] != 0) out.leant[i] += y * x[a] * exp2of(out.lean[i] * z); } }
        if (m.on) m.apply(kind, street, k, mask, o.to, cap, x);
        for (int a = 0; a < ACTIONS; a++) if (x[a] > 0) out.now[actOf(a, o.to[a], cap)] += y * x[a];
        if (can && seen) { double s = 0; for (int a = 0; a < ACTIONS; a++) s += w[a] * x[a]; out.like[k] += float(weight * s); part[k] += weight; } else if (can && !l.canCheck) { double s = 0; for (int a = 0; a < ACTIONS; a++) s += w[a] * x[a]; rough[k] = float(s); }
      }
    });
    for (int k = 0; k < hands; k++) out.like[k] = part[k] > 0 ? float(out.like[k] / part[k]) : able > 0 && !out.met ? rough[k] : -1;
    if (action == 2) {      // perhaps far more than everything learned; an all-in that the strategy knows is not
      bool listed = false; if (to >= cap) situation(table, form, risky ? &risk : nullptr).each([&](int at, float) { listed |= choices(at) >> ALLIN & 1; });
      if (!listed) beyond(p, to >= cap ? to : usual, hands, out.like);
    }
  }
  float rough[CLASSES] = {};

  /** An action of a player: hands that act so more often become more likely. */
  void learn(int p, int action, int to) {
    Acts x; study(p, action, to, model[p], x); note(p, x);
  }
  void note(int p, const Acts& x) {
    const uint8_t* g = table.street ? &group[size_t(table.street - 1) * COMBOS] : T.pre; auto& r = range[p]; double sum = 0, mass = 0;
    for (int h = 0; h < COMBOS; h++) if (r[size_t(h)] > 0 && x.like[g[h]] >= 0) { sum += r[size_t(h)] * x.like[g[h]]; mass += r[size_t(h)]; }
    const float mean = mass > 0 ? float(sum / mass) : 0; if (mean <= 1e-5f) return;                 // the strategy never does this here: the action says nothing
    const float d = float(tuning.doubt) * mean; float top = 0;
    for (int h = 0; h < COMBOS; h++) if (r[size_t(h)] > 0) { r[size_t(h)] *= (x.like[g[h]] < 0 ? mean : x.like[g[h]] * (1 - float(tuning.doubt)) + d) / mean; top = std::max(top, r[size_t(h)]); }
    if (top > 0) for (float& y : r) y /= top;
    fresh[p] = false;
  }

  /** A raise far beyond the learned sizes, for example all-in with 200 big blinds: the strategy never does that, so its shares say little. Then those hands count more that would also have
   *  called a bet of this size: the player makes a usual raise, somebody goes that high, and it is his turn again. */
  void beyond(int p, int to, int hands, float* like) {
    int most = 0, small = 0; situation(table, form, risky ? &risk : nullptr).each([&](int at, float) { const uint8_t mask = choices(at); const Options o = options(table, mask); for (int a = R1; a <= ALLIN; a++) if (mask >> a & 1) { most = std::max(most, o.to[a]); small = small ? std::min(small, o.to[a]) : o.to[a]; } });
    if (!most || to <= most) return; const double s = std::min(1., log2of(double(to - table.currentBet) / (2.2 * std::max(1, most - table.currentBet))) / 2.3); if (s <= 0) return;      // up to 2.2 times is learned; the whole effect from 11 times on
    Table t = table; t.act(R1, small); int rich = -1; for (int i = 0; i < SEATS; i++) if (i != p && (t.able() >> i & 1) && (rich < 0 || t.stack[i] + t.bet[i] > t.stack[rich] + t.bet[rich])) rich = i;
    while (!t.over && t.street == table.street && t.actor != rich) { if (t.actor == p) return; t.act(FOLD, 0); }
    if (t.over || t.street != table.street) return;
    const Legal l = t.legal(); if (!l.canRaise) return;
    t.act(ALLIN, std::min(l.maxRaiseTo, std::max(l.minRaiseTo, to))); while (!t.over && t.street == table.street && t.actor != p) t.act(FOLD, 0);
    if (t.over || t.street != table.street) return;
    float folds[CLASSES] = {}, part[CLASSES] = {}; situation(t, form, risky ? &risk : nullptr).each([&](int at, float w) { for (int g = 0; g < hands; g++) { float x[ACTIONS]; if (policy.shares(at, g, x)) { folds[g] += w * x[FOLD]; part[g] += w; } } });
    for (int g = 0; g < hands; g++) if (like[g] > 0) like[g] *= float(1 - s + s * (.1 + .9 * (1 - (part[g] > 0 ? folds[g] / part[g] : .5f))));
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
    const int g = groupOf(d, t.street, p), at = situation(t, d.texture, risky ? &risk : nullptr).pick(d.draw(p, turn)); const uint8_t mask = choices(at); const Options o = options(t, mask); float x[ACTIONS]; asked++;
    if (!policy.shares(at, g, x)) { unknown++; rule(t, mask, g, x); }
    const Model& m = model[p]; if (m.on) { const int kind = kindOf(t); if (m.use[kind]) { const Legal l = t.legal(); m.apply(kind, t.street, g, mask, o.to, l.canRaise ? highest(t, l) : l.maxRaiseTo, x); } }
    float u = d.u[p][turn % DECISIONS]; a = CALL; for (int k = 0; k < ACTIONS; k++) if (mask >> k & 1) { a = k; if (u < x[k]) break; u -= x[k]; }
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

  float learned[ACTIONS] = {}; uint8_t mask = 0; bool met = false; int size[ACTIONS] = {};
  /** The learned choices with their shares, then the other sizes. Each of those belongs to the learned one that is most like it, or stands alone. */
  void list(Answer& out) {
    const Legal l = table.legal(); const int me = T.combo[q.card[0]][q.card[1]], g = table.street ? group[size_t(table.street - 1) * COMBOS + size_t(me)] : T.pre[me], cap = l.canRaise ? highest(table, l) : 0; double part = 0;
    situation(table, form, risky ? &risk : nullptr).each([&](int at, float w) { const uint8_t m = choices(at); const Options o = options(table, m); float x[ACTIONS]; mask |= m; for (int a = R1; a <= ALLIN; a++) if (m >> a & 1) size[a] = o.to[a]; if (!policy.shares(at, g, x)) return; part += w; for (int a = 0; a < ACTIONS; a++) learned[a] += w * x[a]; });
    met = part > 1e-3; for (float& x : learned) x = met ? float(x / part) : 0; if (l.canCheck) mask &= uint8_t(~(1 << FOLD)); if (!l.canRaise) mask &= 3;
    for (int a = 0; a < ACTIONS; a++) if (mask >> a & 1) {
      if (a > CALL) { bool twin = false; for (auto& c : out.choices) if (c.act == ALLIN && c.to == size[a]) { c.learned += learned[a]; twin = true; } if (twin) continue; }      // the same bet under another name
      out.choices.push_back({ a == FOLD ? "fold" : a == CALL ? (l.canCheck ? "check" : "call") : "raise", a <= CALL ? a : int(ALLIN), a > CALL ? size[a] : 0, learned[a], false, true, int(out.choices.size()) });
    }
    const size_t base = out.choices.size(); if (l.canRaise && tuning.sizes) {
      const int p = table.actor, unit = std::max(1, table.bb / 20); std::vector<int> to;
      if (table.street) { amounts(table, true, to); if (table.raises == 0) for (int& x : to) if (x < cap && x - table.bet[p] > .75 * (cap - table.bet[p])) x = cap; }
      else {
        const double bet = table.currentBet, n = table.callers * bet; const auto put = [&](double x) { const int y = std::max(int(x / unit + .5) * unit, l.minRaiseTo); if (y - table.bet[p] <= .6 * (cap - table.bet[p])) to.push_back(y); };
        if (table.raises == 0) for (double f : { 2., 2.5, 3., 3.5, 4., 5., 6. }) put(f * bet + n); else if (table.raises == 1) for (double f : { 2.2, 2.6, 3., 3.5, 4., 5. }) put(f * bet + n); else if (table.raises <= 3) for (double f : { 2., 2.3, 2.7, 3.2 }) put(f * bet + n * .5);
        to.push_back(cap);
      }
      std::sort(to.begin(), to.end());
      for (int x : to) {
        double least = 1e9; int kin = -1; for (size_t k = 0; k < out.choices.size(); k++) if (out.choices[k].act == ALLIN) { const double d = std::abs(log2of(double(std::max(1, x - table.currentBet)) / std::max(1, out.choices[k].to - table.currentBet))); if (k < base && d < least) { least = d; kin = int(k); } if (d < .11 || out.choices[k].to == x) { kin = -2; break; } }
        if (kin == -2) continue; const bool alone = kin < 0 || least > .8; out.choices.push_back({ "raise", ALLIN, x, 0, false, alone, alone ? int(out.choices.size()) : kin });
      }
    }
    for (int x : q.also) {
      if (x == 1 ? l.canCheck : (!l.canRaise || x <= table.currentBet || x > l.maxRaiseTo || (x < l.minRaiseTo && x != l.maxRaiseTo))) { wrong = "the choice to value too is impossible"; return; }
      bool listed = false; for (auto& c : out.choices) if (x == 1 ? c.act == CALL : c.act == ALLIN && c.to == std::min(x, cap)) { listed = true; if (x > 1 && x > cap) c.to = x; }      // more than anybody can match is the same bet as all they can match
      if (!listed) out.choices.push_back({ x == 1 ? "call" : "raise", x == 1 ? int(CALL) : int(ALLIN), x == 1 ? 0 : x, 0, true, false, -1 });
    }
  }

  /** How many hands a player has effectively left, in thousandths of all hands that the cards we see leave possible. */
  int width(int i) const {
    double a = 0, b = 0; int possible = 0; for (int h = 0; h < COMBOS; h++) if (!((dead | mine) & (1ull << T.first[h] | 1ull << T.second[h]))) { const double x = range[i][size_t(h)]; a += x; b += x * x; possible++; }
    return b > 0 ? std::min(1000, int(1000 * a * a / b / possible + .5)) : 0;
  }

  Answer decide() {
    const auto began = std::chrono::steady_clock::now(); Answer out; const int h = q.seat; list(out); if (wrong) return out;
    for (int i = 0; i < SEATS; i++) { const bool in = i != h && (table.live() >> i & 1); out.assumed[i] = in ? fresh[i] ? 1000 : width(i) : -1; if (in && model[i].on) { out.adapted[i] = true; adapted = true; } }
    out.money = money.on; out.met = met; out.unknown = 0; if (money.on) { double most = 0; for (int i = 0; i < SEATS; i++) if (i != h && (table.live() >> i & 1)) most = std::max(most, double(risk.of[h][i])); out.risk = exp2of(most); }
    unit = money.on ? (rate[h] > 0 ? 1 / rate[h] : 1e-12) : 1;
    if (out.choices.size() < 2) { out.chosen = 0; out.choices[0].share = 1000; out.ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - began).count(); return out; }
    if (!(tuning.solve && table.street == 3 && bits(table.live()) == 2 && solve(out))) {
      if (tuning.play && !(tuning.exact && ends(out)) && !tryOut(out)) { wrong = "no result"; return out; }
      mix(out);
    }
    out.error = out.choices[size_t(out.chosen)].error; out.unknown = asked ? double(unknown) / double(asked) : 0;
    out.ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - began).count(); return out;
  }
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

  /** Plays the choices to the end, all with the same cards and the same luck. First all of them, then only those that still can be taken. */
  bool tryOut(Answer& out) {
    if (!prepare()) return false; const size_t m = out.choices.size(); Rng r(q.seed * 2654435761u + 0x541); Deal d; std::vector<Table> after(m, table); for (size_t k = 0; k < m; k++) after[k].act(out.choices[k].act, out.choices[k].to);
    struct Line { size_t choice; Later way; bool on = true; std::vector<double> v; }; std::vector<Line> lines; const int h = q.seat;
    for (size_t k = 0; k < m; k++) { lines.push_back({ k, LEARNED, true, {} }); if (out.choices[k].act != FOLD && !after[k].over && after[k].stack[h] > 0) { lines.push_back({ k, QUIET, true, {} }); lines.push_back({ k, CALLING, true, {} }); } }
    // How do we play on ourselves? After the learned strategy, without one more chip (with a hand that the strategy never has here its bluffs only cost), or without folding again (against somebody
    // who bluffs too often). All ways are tried until it is clear which one is the best. So a check does not look worse than to fold at once.
    const auto compare = [](const Line& a, const Line& b, double& noise) { const size_t n = std::min(a.v.size(), b.v.size()); double s = 0, q2 = 0; for (size_t i = 0; i < n; i++) { const double x = a.v[i] - b.v[i]; s += x; q2 += x * x; } s /= double(n); noise = std::sqrt(std::max(0., q2 / double(n) - s * s) / double(n)); return s; };
    std::vector<size_t> top(m); const double level = tau(0) , scale = q.effort <= 0 ? .25 : q.effort == 1 ? .5 : q.effort == 2 ? 1 : q.effort == 3 ? 4 : 16; long most = long(double(tuning.most) * scale); const long first = std::min(long(double(tuning.first) * scale), most); double left = tuning.work * scale; size_t best = 0; long done = 0;
    for (long until = first;; until = std::min(most, 2 * until)) {
      for (; done < until; done++) { if (!deal(d, r)) { if (!done) return false; until = most = done; break; } for (auto& x : lines) if (x.on) x.v.push_back(!money.on && out.choices[x.choice].act == FOLD ? table.stack[h] : finish(after[x.choice], d, x.way)); }
      double noise; std::vector<char> live(m, 0);
      for (size_t k = 0; k < m; k++) { size_t b = lines.size(); for (size_t i = 0; i < lines.size(); i++) if (lines[i].choice == k && lines[i].on) { live[k] = 1; if (b == lines.size() || compare(lines[i], lines[b], noise) > 0) b = i; } if (live[k]) { top[k] = b; for (size_t i = 0; i < lines.size(); i++) if (i != b && lines[i].choice == k && lines[i].on && compare(lines[b], lines[i], noise) > 3 * noise) lines[i].on = false; } }
      bool any = false; for (size_t k = 0; k < m; k++) if (live[k] && !out.choices[k].also && (!any || compare(lines[top[k]], lines[top[best]], noise) > 0)) { best = k; any = true; }
      int open = 0; size_t running = 0; bool rough = false; for (size_t k = 0; k < m; k++) if (live[k] && k != best) { const double gap = compare(lines[top[best]], lines[top[k]], noise); if (gap > 3.5 * noise + 5 * level && !out.choices[k].also) { for (auto& x : lines) if (x.choice == k) x.on = false; continue; } open++; rough |= noise > .3 * level; }
      for (const auto& x : lines) running += x.on; left -= double(running) * double(done); if (!open || !rough || done >= most || left < double(running) * double(done)) break;
    }
    out.deals = done; out.method = "played"; const double base = money.on ? 0 : table.stack[h]; const auto& b = lines[top[best]].v; double mean = 0; for (double x : b) mean += x; mean /= double(b.size());
    for (size_t k = 0; k < m; k++) { Choice& c = out.choices[k]; const Line& x = lines[top[k]]; c.gap = k == best ? 0 : compare(lines[top[best]], x, c.noise); if (!money.on && c.act == FOLD && k != best) c.gap = mean - base; c.value = mean - c.gap - base; double s = 0, q2 = 0; for (double y : x.v) { s += y; q2 += y * y; } s /= double(x.v.size()); c.error = std::sqrt(std::max(0., q2 / double(x.v.size()) - s * s) / double(x.v.size())); if (chained) { c.error *= 1.25; c.noise *= 1.25; } }      // hands that follow from each other say less than new ones, by up to a fifth
    return true;
  }

  /** What may be missing at the best value before a choice becomes rare: a part of the pot, a part of the big blind, or the noise of the estimate. */
  struct Where { bool met = true, adapted = false, prize = false, plain = false; int street = 0; double pot = 0, bb = 0, unit = 1; };      // plain: nothing was calculated
  static double tau(const Tuning& u, const Where& w, double noise) {
    const double soft = !w.met ? u.unmet : w.adapted ? u.adapted : w.street ? 1 : w.prize ? u.prized : u.early; return std::max({ u.calm * w.pot * w.unit * soft, u.small * w.bb * w.unit * soft, u.noise * noise });
  }
  Where place(const Answer& out) const { return { met, adapted, money.on && risky, out.method[0] == 'l', table.street, double(table.pot(q.seat)), double(table.bb), unit }; }
  double tau(double noise) const { return tau(tuning, { met, adapted, money.on && risky, false, table.street, double(table.pot(q.seat)), double(table.bb), unit }, noise); }
  /** From values to shares. The learned shares are the start; a choice loses its share the more it stays behind the best one. */
  static void weigh(const Tuning& u, const Where& w, std::vector<Choice>& c, std::vector<double>& x) {
    const size_t m = c.size(); size_t best = 0; for (size_t k = 0; k < m; k++) if (!c[k].also && (c[best].also || c[k].value > c[best].value)) best = k;
    if (!w.plain) {
      for (auto& y : c) y.gap = c[best].value - y.value;
      for (size_t k = 0; k < m; k++) if (!c[k].leads && !c[k].also) { Choice& a = c[size_t(c[k].kin)]; size_t lead = size_t(c[k].kin); for (size_t j = 0; j < m; j++) if (c[j].kin == c[k].kin && c[j].leads) lead = j; if (c[k].value - c[lead].value > 1.5 * std::sqrt(c[k].noise * c[k].noise + c[lead].noise * c[lead].noise) + .5 * tau(u, w, 0)) { c[k].learned = a.learned; c[lead].leads = false; c[k].leads = true; } }
    }
    x.assign(m, 0.); double all = 0; for (size_t k = 0; k < m; k++) if (c[k].leads && !c[k].also) { x[k] = std::max<double>(c[k].learned, w.met && w.plain ? 0 : u.floor) * (c[k].gap > 0 ? expOf(-c[k].gap / tau(u, w, c[k].noise)) : 1); all += x[k]; }
    if (all <= 0) { x[best] = all = 1; } trim(u, x, all);
  }
  std::vector<Choice>* keep = nullptr;      // measuring only: the choices with their values as they were before the shares were made
  void mix(Answer& out) { if (keep) *keep = out.choices; std::vector<double> x; weigh(tuning, place(out), out.choices, x); out.chosen = draw(out.choices, x, q.roll); }
  static void trim(const Tuning& u, std::vector<double>& x, double all) { double left = 0; for (double& y : x) { y /= all; if (y < u.least) y = 0; left += y; } if (left > 0) for (double& y : x) y /= left; }
  /** The shares in thousandths, and the choice that the number of the app (0 to 999) picks among them. */
  static int draw(std::vector<Choice>& c, const std::vector<double>& x, int roll) {
    int left = 1000; size_t top = 0; for (size_t k = 0; k < c.size(); k++) { c[k].share = int(1000 * x[k] + .5); left -= c[k].share; if (x[k] > x[top]) top = k; }
    c[top].share += left; for (size_t k = 0; k < c.size(); k++) { if (roll < c[k].share) return int(k); roll -= c[k].share; } return -1;
  }

  // ---------------------------------------------------------------- the river between two players

  /** The shares of the learned strategy at a node of the river, for all hands of a player; with what is known about him when m is given. */
  void habits(const Table& t, const River::Node& k, const River::Side& s, const Model* m, std::vector<float>& out) {
    const size_t n = size_t(s.n); out.assign(n * size_t(k.n), 0.f); std::vector<float> row(size_t(GROUPS) * size_t(k.n), 0.f); const Legal l = t.legal(); const int cap = l.canRaise ? highest(t, l) : l.maxRaiseTo; const bool use = m && m->on;
    situation(t, form, risky ? &risk : nullptr).each([&](int at, float w) {
      const uint8_t mask_ = choices(at); const Options o = options(t, mask_); int to[ACTIONS]; for (int a = 0; a < ACTIONS; a++) { to[a] = -1; if (!(mask_ >> a & 1)) continue; if (a <= CALL) { for (int i = 0; i < k.n; i++) if (k.act[i] == a) to[a] = i; if (to[a] < 0) to[a] = a == FOLD ? 0 : k.n > 1 && k.act[0] == FOLD ? 1 : 0; continue; }
        const int x = use && m->size[1] != 0 && o.to[a] < cap ? resized(t, o.to[a], m->size[1]) : o.to[a]; double far = 1e9; for (int i = 0; i < k.n; i++) if (k.act[i] == ALLIN) { const double d = std::abs(log2of(double(std::max(1, x - t.currentBet)) / std::max(1, k.to[i] - t.currentBet))); if (d < far) { far = d; to[a] = i; } } if (to[a] < 0) for (int i = 0; i < k.n; i++) if (k.act[i] == CALL) to[a] = i; }
      for (int g = 0; g < GROUPS; g++) { float x[ACTIONS]; if (!policy.shares(at, g, x)) rule(t, mask_, g, x); if (use) m->apply(kindOf(t), 3, g, mask_, o.to, cap, x); for (int a = 0; a < ACTIONS; a++) if ((mask_ >> a & 1) && x[a] > 0) row[size_t(g * k.n + to[a])] += w * x[a]; }
    });
    const uint8_t* g = &group[2 * COMBOS]; for (size_t i = 0; i < n; i++) for (int a = 0; a < k.n; a++) out[size_t(a) * n + i] = row[size_t(g[s.combo[i]] * k.n + a)];
  }
  struct RiverPlay { River game; double base[2] = {}, per[2] = { 1, 1 }, pot = 1, shift = 0, gap = 0; std::vector<float> share, value, half; };      // per: chips for a unit of prize money; shift: from the start of the river to now; share, value: of all our hands at the decision (see River::answers); half: the values after half of the rounds
  /** Builds and solves the river between us (side 0) and the last other player (side 1). hand: ours, or -1. */
  bool river(RiverPlay& x, int hand) {
    const int me = q.seat, he = __builtin_ctz(table.live() & ~(1u << me)); const Table& start = custom ? table : before; const std::vector<std::pair<int, int>> none; const auto& way = custom ? none : path;
    std::vector<float> a = custom ? range[me] : early[me], b = custom ? range[he] : early[he]; if (thinned) for (int h = 0; h < COMBOS; h++) { a[size_t(h)] *= float(part(h)); b[size_t(h)] *= float(part(h)); } float top = 0; for (float y : a) top = std::max(top, y); if (hand >= 0) a[size_t(hand)] = std::max(a[size_t(hand)], .02f * top); const float* r[2] = { a.data(), b.data() }; const int seats[2] = { me, he };
    Board board; uint8_t c[5]; for (int i = 0; i < 5; i++) c[i] = uint8_t(q.board[i]); board.set(c, 5); x.pot = std::max(1, start.pot()); if (money.on) for (int k = 0; k < 2; k++) { int s[SEATS]; for (int i = 0; i < SEATS; i++) s[i] = q.chips[i]; x.base[k] = money.value(s, seats[k]); x.per[k] = std::max(rate[seats[k]], 1e-12); }
    const auto worth_ = [&](const Table& t, bool, float (*u)[3]) {
      for (int k = 0; k < 2; k++) for (int y = 0; y < 3; y++) {
        uint32_t s[SEATS] = {}; s[seats[k]] = uint32_t(1 + y); s[seats[1 - k]] = 2; double won[SEATS]; t.settle(s, won); const int p = seats[k];
        if (money.on) { int after[SEATS]; for (int i = 0; i < SEATS; i++) after[i] = t.stack[i] + int(won[i]); u[k][y] = float((money.value(after, p) - x.base[k]) * x.per[k] / x.pot); }
        else u[k][y] = float((t.stack[p] + won[p] - (q.rake ? raked(t, won, p) : 0) - start.stack[p]) / x.pot);
      }
    };
    River& game = x.game; const auto habit = [&](const Table& t, const River::Node& k, int who, std::vector<float>& y) {
      const bool his = who == 1; const Model& m = model[he]; double part = 0;
      if (his && m.on && m.use[kindOf(t)]) { const double n = q.seen[he].count(kindOf(t)); part = tuning.habit * n / (n + 8); }
      if (k.path >= 0) part = std::max(part, tuning.path); if (part <= 0) return 0.f; habits(t, k, game.side[who], his ? &m : nullptr, y);
      // Somebody has done this, however seldom the strategy does it: a tenth of the habit does it with every hand. Without that no hand might be left for it, and nobody would learn what comes after it.
      if (k.path >= 0) { const size_t n = size_t(game.side[who].n); for (float& x : y) x *= .9f; for (size_t i = 0; i < n; i++) y[size_t(k.path) * n + i] += .1f; } return float(part);
    };
    game.build(board, start, seats, r, way, worth_, habit, q.also); if (game.here < 0 || !game.side[0].n || !game.side[1].n) return false;
    const double size_ = double(game.nodes.size() + game.ends.size() / 2) * double(game.side[0].n + game.side[1].n), scale = q.effort <= 0 ? .4 : q.effort == 1 ? .7 : q.effort == 2 ? 1 : q.effort == 3 ? 3 : 10;
    x.shift = money.on ? x.base[0] : start.stack[me] - table.stack[me]; const int first = int(std::clamp(1.8e7 / size_, 60., 250.) * scale), last = std::max(first, std::min(4 * first, int(7.2e7 / size_ * scale))); game.learn(first / 2); if (!game.answers(0, x.share, x.value)) return false; const int h = hand < 0 ? -1 : game.find(0, hand);
    for (int until = first;; until = std::min(2 * until, last)) {      // large games need more rounds, most do not; and sometimes our own hand is not settled yet, though the whole is
      x.half.swap(x.value); game.learn(until - game.rounds); if (!game.answers(0, x.share, x.value)) return false; x.gap = game.missing(); if (until >= last) return true;
      double most = -1e30, mean = 0; if (h >= 0) { for (size_t i = size_t(h); i < x.value.size(); i += size_t(game.side[0].n)) { most = std::max(most, double(x.value[i])); mean += double(x.share[i]) * double(x.value[i]); } mean = most - mean; } if (x.gap <= tuning.gap && !(mean > tuning.gap)) return true;
    }
  }
  bool solve(Answer& out) {
    const int hand = T.combo[q.card[0]][q.card[1]]; RiverPlay x_; if (!river(x_, hand)) return false; River& game = x_.game; const int h = game.find(0, hand); if (h < 0) return false;
    const auto& k = game.nodes[size_t(game.here)]; const size_t n = size_t(game.side[0].n), m = size_t(k.n); std::vector<double> x(out.choices.size(), 0.); double all = 0; const double factor = x_.pot / x_.per[0]; for (size_t a = 0; a < m; a++) if (!(std::abs(x_.value[a * n + size_t(h)]) < 1e30f)) return false;
    out.gap = x_.gap; out.deals = game.rounds; out.method = "solved";
    // the choices of the tree and those of the list are the same bets, or nearly: each one of the list gets the value of the nearest one of the tree, and the nearest one its share
    std::vector<int> at(out.choices.size(), -1); const auto far = [&](const Choice& y, int i) { return y.act <= CALL || k.act[i] <= CALL ? (y.act == k.act[i] ? 0. : 1e9) : std::abs(log2of(double(std::max(1, y.to - table.currentBet)) / std::max(1, k.to[i] - table.currentBet))); };
    for (size_t j = 0; j < out.choices.size(); j++) { double d = 1e8; for (int i = 0; i < k.n; i++) if (const double e = far(out.choices[j], i); e < d) { d = e; at[j] = i; } if (at[j] < 0) return false; out.choices[j].value = double(x_.value[size_t(at[j]) * n + size_t(h)]) * factor + x_.shift; }
    for (int i = 0; i < k.n; i++) { double d = 1e8; int to = -1; for (size_t j = 0; j < out.choices.size(); j++) if (!out.choices[j].also) if (const double e = far(out.choices[j], i); e < d) { d = e; to = int(j); } if (to < 0) return false; const double y = x_.share[size_t(i) * n + size_t(h)]; x[size_t(to)] += y; all += y; }
    if (all <= 0) return false; size_t best = out.choices.size(); for (size_t j = 0; j < out.choices.size(); j++) if (!out.choices[j].also && (best == out.choices.size() || out.choices[j].value > out.choices[best].value)) best = j;
    // How sure is a value? By how much it, and its distance to the best one, has changed since half of the rounds: for this hand, and for all hands on average, whichever is more. Half as much again, then
    // about 6 of 100 distances are more than twice this number away from what 3,000 more rounds find, and 4 more than three times: measured, a little more often than with an error of chance. Never less than what is missing on average.
    std::vector<double> moved(m, 0.), apart(m, 0.); double mass = 0; const auto was = [&](size_t a, size_t i) { return double(x_.half[a * n + i]); }; const auto is = [&](size_t a, size_t i) { return double(x_.value[a * n + i]); };
    for (size_t i = 0; i < n; i++) { size_t b = 0; bool good = true; for (size_t a = 0; a < m; a++) { good = good && std::abs(is(a, i)) < 1e30 && std::abs(was(a, i)) < 1e30; if (is(a, i) > is(b, i)) b = a; } if (!good) continue; const double w = game.side[0].reach[i]; mass += w; for (size_t a = 0; a < m; a++) { moved[a] += w * std::abs(is(a, i) - was(a, i)); apart[a] += w * std::abs(is(b, i) - is(a, i) - was(b, i) + was(a, i)); } }
    const size_t top = size_t(at[best]); for (size_t j = 0; j < out.choices.size(); j++) {
      Choice& y = out.choices[j]; const size_t a = size_t(at[j]), i = size_t(h); double one = std::abs(is(a, i) - was(a, i)), two_ = std::abs(is(top, i) - is(a, i) - was(top, i) + was(a, i)); if (!(one < 1e30)) one = 1; if (!(two_ < 1e30)) two_ = 1;
      y.gap = out.choices[best].value - y.value; y.error = factor * std::max(x_.gap, 1.5 * std::max(one, mass > 0 ? moved[a] / mass : 0)); y.noise = j == best ? 0 : factor * std::max(x_.gap, 1.5 * std::max(two_, mass > 0 ? apart[a] / mass : 0));
    }
    // what the rounds have not finished: a choice that stays behind by its own value loses its share, as everywhere else
    x[best] = std::max(x[best], tuning.floor * all); all = 0; for (size_t j = 0; j < x.size(); j++) { if (x[j] > 0 && out.choices[j].gap > 0) x[j] *= expOf(-out.choices[j].gap / tau(out.choices[j].noise)); all += x[j]; } trim(tuning, x, all); out.chosen = draw(out.choices, x, q.roll); return out.chosen >= 0;
  }

  // ---------------------------------------------------------------- after the hand: what it says about how everybody plays

  /** Reads a finished hand. next: the statistics of all players, on the way in as they were, on the way out with this hand. Everything is done twice: with what is known about him, and
   *  as if he played the learned strategy (plain), because what is usual must not depend on what is believed about him. */
  bool read(Seen* next) {
    if (!open(true)) return false; for (int i = 0; i < SEATS; i++) if (table.in >> i & 1) next[i].hands++;
    const Model none = Model::of(Seen{}, Trust{}); std::vector<float> plain[SEATS]; for (int i = 0; i < SEATS; i++) plain[i] = range[i];
    for (const auto& step : q.steps) {
      if (!possible(step)) return false; const int p = table.actor, kind = kindOf(table); const Legal l = table.legal(); const bool forced = l.callAmount == 0 && !l.canRaise;
      if (!forced) {
        const int cap = l.canRaise ? highest(table, l) : l.maxRaiseTo, act = step.action < 2 ? step.action : step.to >= cap ? 3 : 2; Acts x, usual; study(p, step.action, step.to, model[p], x); Seen& s = next[p];
        const int later = table.street > 0; if (act == 2) for (int i = 0; i < LEANS; i++) usual.lean[i] = i ? LEAN[i] : s.lean(later); range[p].swap(plain[p]); study(p, step.action, step.to, none, usual); if (step.action) note(p, usual); range[p].swap(plain[p]);
        const double z = log2of(double(std::max(1, step.to - table.currentBet))); const bool sized = act == 2 && usual.sized > .002;
        double of_size[LEANS] = { 1, 1, 1 }; if (sized) for (int i = 0; i < LEANS; i++) if (usual.leant[i] > 0) of_size[i] = exp2of(usual.lean[i] * z) * usual.sized / usual.leant[i];
        if (usual.met) s.note(kind, act, usual.base, x.now, of_size);      // where nothing was learned nothing is usual
        if (sized) { s.raises[later]++; s.size[later] += std::clamp(z - usual.size / usual.sized, -3., 3.); }
        if (q.shown[p][0] >= 0) {      // his cards were shown: does he do such things with good hands only, or with any?
          const int k = T.combo[q.shown[p][0]][q.shown[p][1]], g = table.street ? group[size_t(table.street - 1) * COMBOS + size_t(k)] : T.pre[k]; if (g == 255) return fail("shown cards"); bool some = false;
          for (int i = 0; i < 5; i++) { Model m = model[p]; m.loose = float(i) / 4; for (int a = 0; a < ACTS; a++) some |= m.factor[kind][a] != 1; m.use[kind] = m.on = true; double like = 0, all = 0; situation(table, form, risky ? &risk : nullptr).each([&](int at, float w) { const uint8_t mask_ = choices(at); const Options o = options(table, mask_); float y[ACTIONS]; if (!policy.shares(at, g, y)) return; m.apply(kind, table.street, g, mask_, o.to, cap, y); all += w; for (int a = 0; a < ACTIONS; a++) if ((mask_ >> a & 1) && actOf(a, o.to[a], cap) == act) like += w * y[a]; }); if (all > 0) s.cards[i] += log2of(std::max(1e-4, like / all)) * .6931471805599453; }
          s.shown += 1; (void)some;
        }
        if (step.action) note(p, x);
      }
      advance(step);
    }
    return true;
  }
};

}   // namespace em541
