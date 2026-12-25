// EightMax 5.40, live solver. One question in, one answer out:
//   1. replays the hand by the rules of the table; every step must be possible,
//   2. works out from the actions of each opponent which hands they can hold (the learned strategy says how often each hand acts so),
//   3. for every choice plays the hand to its end some thousand times, everybody after the learned strategy,
//   4. mixes the choices: learned shares, corrected by the estimated values.
// Everything is an estimate. The same question always gets the same answer.
//
// Question (whole numbers, prizes may have decimals):
//   id roll seed  sb bb ante kind straddle  rake cap  dealer seat  chips*8  card card  n board*n  prizes*8  also  m (action to)*m
//   roll 0..999 picks among the shares; kind 0: everybody pays the ante, 1: only the big blind; rake: per mille of the pot, cap in chips
//   (0: no cap); chips: before the hand, 0 = no player; prizes all 0: chips count; also: a choice that is valued too, but never chosen (0: none, 1: to call, else a raise);
//   action 0 fold, 1 check or call, 2 raise to (the whole bet of this round)
#pragma once
#include <chrono>
#include <iostream>
#include <memory>
#include <unordered_map>
#include "policy540.hpp"
namespace em540 {

// ---------------------------------------------------------------- how strong single hands are on turn and river, fast

/** Gives exactly the shares of better hands that ranked() gives, but from about 100 kinds of hands and not from all 1,326. */
struct Ranker {
  uint32_t value[1326]; int32_t ways[1326]; int n = 0, total = 0;
  void add(uint32_t v, int w) { if (w > 0) { value[n] = v; ways[n++] = w; total += w; } }
  void set(const Board& b) {
    n = total = 0; int f = -1; for (int k = 0; k < 4; k++) if (bits(b.suit[k]) >= 3) f = k;
    const int have = f < 0 ? 0 : bits(b.suit[f]);
    if (have == 5) { for (int k = 0; k < COMBOS; k++) if (!(b.used >> T.first[k] & 1) && !(b.used >> T.second[k] & 1)) add(b.of(T.first[k], T.second[k]), 1); return; }
    const uint32_t x = b.suit[0] & b.suit[1], y = b.suit[2] & b.suit[3], o = b.suit[0] | b.suit[1], p = b.suit[2] | b.suit[3];
    const uint32_t any = o | p, two = x | y | (o & p), three = (x & p) | (y & o), four = x & y; int left[13]; bool suited[13];
    for (int r = 0; r < 13; r++) { left[r] = 4; for (int k = 0; k < 4; k++) left[r] -= b.suit[k] >> r & 1; suited[r] = f >= 0 && !(b.suit[f] >> r & 1); }
    for (int r = 0; r < 13; r++) {
      const uint32_t R = 1u << r, a1 = any | R, b1 = two | (any & R), c1 = three | (two & R), d1 = four | (three & R);
      for (int q = 0; q <= r; q++) {
        const uint32_t Q = 1u << q; int w = q == r ? left[r] * (left[r] - 1) / 2 : left[r] * left[q];
        if (have == 3 && q != r && suited[r] && suited[q]) w--;
        if (have == 4) w -= q == r ? (suited[r] ? left[r] - 1 : 0) : (suited[r] ? left[q] : 0) + (suited[q] ? left[r] : 0) - (suited[r] && suited[q]);
        if (w > 0) add(plain(a1 | Q, b1 | (a1 & Q), c1 | (b1 & Q), d1 | (c1 & Q)), w);
      }
    }
    if (have >= 3) {      // the flushes
      const uint32_t s = b.suit[f]; int free = 0; for (int r = 0; r < 13; r++) free += suited[r];
      for (int r = 0; r < 13; r++) if (suited[r]) {
        for (int q = 0; q < r; q++) if (suited[q]) add(flush(s | 1u << r | 1u << q), 1);
        if (have == 4) add(flush(s | 1u << r), 52 - b.n - free);
      }
    }
  }
  static uint32_t flush(uint32_t s) { return T.straight[s] ? 8u << 26 | T.straight[s] : 5u << 26 | T.top[5][s]; }
  static uint32_t plain(uint32_t any, uint32_t two, uint32_t three, uint32_t four) {      // strength() for hands without a flush
    if (four) { const uint32_t q = T.top[1][four]; return 7u << 26 | q << 13 | T.top[1][any & ~q]; }
    if (three) { const uint32_t t = T.top[1][three], rest = two & ~t; if (rest) return 6u << 26 | t << 13 | T.top[1][rest]; }
    if (T.straight[any]) return 4u << 26 | T.straight[any];
    if (three) { const uint32_t t = T.top[1][three]; return 3u << 26 | t << 13 | T.top[2][any & ~t]; }
    if (two) { const uint32_t q = T.top[2][two]; if (bits(q) == 2) return 2u << 26 | q << 13 | T.top[1][any & ~q]; return 1u << 26 | q << 13 | T.top[3][any & ~q]; }
    return T.top[5][any];
  }
  float better(uint32_t mine) const {
    int more = 0, same = 0; for (int i = 0; i < n; i++) { more += value[i] > mine ? ways[i] : 0; same += value[i] == mine ? ways[i] : 0; }
    return float((double(more) + .5 * double(same)) / double(total));
  }
  int group(const Board& b, int x, int y) const { const uint32_t s = b.of(x, y); return b.n == 5 ? levelRiver(better(s)) : level(better(s)) * 4 + b.draw(x, y, s); }
};

// ---------------------------------------------------------------- the learned strategy at the table

/** Which situation the strategy is asked for. Before the flop it knows two blinds and the usual sizes of raises; what is far from that counts as what is most like it:
 *  - A first raise to 20 big blinds is as large as a usual third raise, and who has put in so much gives up as rarely as after one. So the size counts too, not only the
 *    number of raises. If it takes most of the chips it counts as all-in, as in options().
 *  - With a straddle a third player has paid before the cards, so that the button and the small blind have more players behind them than they ever had while it was
 *    learned. They count as the seat that has as many players behind it, and against a raise as the small blind it knows. */
inline Spot asked(const Table& t, const uint8_t* texture) {
  if (t.street) return situation(t, texture);
  Table u = t; const int p = t.actor; int limpers = 0; for (int i = 0; i < SEATS; i++) limpers += t.called >> i & 1 && t.bet[i] == t.unit;
  if (t.raises) {
    // The number of the raise that mostly has this size: up to about 4 big blinds the first, up to about 12 the second. With few chips the sizes are smaller, and with very few
    // there is no second or third raise that is not all-in. A later raise is large because the one before was, and offers the usual price.
    const auto usual = [&](int x) {
      const double bet = double(t.bet[x]) / t.unit; if (bet <= 1) return 0; if (t.raises - (x != t.aggressor) > 1) return bet <= 6.5 ? 1 : bet <= 17 ? 2 : 3;
      int other = 0; for (int i = 0; i < SEATS; i++) if (i != x && t.live() >> i & 1) other = std::max(other, t.stack[i] + t.bet[i]);
      const double deep = double(std::min(other, t.stack[x] + t.bet[x])) / t.unit;
      return deep < 14 || bet <= std::clamp(3.4 + (deep - 45) * .02, 3.4, 4.2) + limpers ? 1 : deep < 30 || bet <= std::clamp(.24 * deep, 8.4, 12.5) + 3.6 * limpers ? 2 : 3;
    };
    const int a = t.aggressor, mine = t.stack[p] + t.bet[p], size = usual(a), own = (t.raised | t.called) >> p & 1 ? usual(p) + 1 : 0;
    u.raises = int8_t(std::max<int>(t.raises, own));
    if (size > t.raises && mine > t.currentBet && t.stack[a]) {
      if (t.currentBet > .6 * std::min(mine, t.stack[a] + t.bet[a])) { u.stack[a] = 0; u.funded &= uint8_t(~(1u << a)); }
      else { u.raises = int8_t(std::max<int>(u.raises, size)); u.pending |= uint8_t(1u << a); }      // after a second raise there is always somebody who has to answer
    }
  }
  Spot s = situation(u, texture);
  if (u.raises == 1 && !limpers) {      // to 3 or 4 big blinds: the usual first raise. The second size of situation() was learned after somebody had only called, and from the small blind with many chips.
    const bool small = t.opened <= 1 && bits(t.in) > 2 && std::min(t.stack[p] + t.bet[p], t.stack[t.aggressor] + t.bet[t.aggressor]) > 40. * t.unit;
    if (!small) for (int i = 0; i < s.n; i++) if ((s.at[i] / 2 / DEPTHS - ONE) % 4 == 1) s.at[i] -= DEPTHS * 2;
  }
  if (t.unit <= t.bb) return s;
  for (int i = 0; i < s.n; i++) {
    const int spot = s.at[i] / 2 / DEPTHS, x = spot - ONE, waiting = x < 0 ? spot / 6 : x / 16 % 4; int by = 0;
    if (x < 0) by = waiting == 3 && spot % 2 ? -1 : waiting == 2 && spot % 2 == 0 ? 1 : 0;      // nobody has raised: the last digit says who acts last after the flop
    else if (spot < TWO && waiting == 2 && x / 8 % 2 && x >= 192) by = -16;                     // the small blind against a raise: one player behind it
    s.at[i] += by * DEPTHS * 2;
  }
  return s;
}

struct Strategy {
  const Policy& policy; mutable uint64_t asked = 0, unknown = 0;
  explicit Strategy(const Policy& p) : policy(p) {}
  /** Shares of the choices in o for a hand of this group. False: never learned, p then holds a cautious rule. */
  bool shares(const Spot& s, const Options& o, int group, double price, float* p) const {
    float sum = 0; asked++; for (int a = 0; a < ACTIONS; a++) p[a] = 0;
    for (int i = 0; i < s.n; i++) { float q[ACTIONS]; if (!policy.shares(s.at[i], group, o.mask, q)) continue; sum += s.share[i]; for (int a = 0; a < ACTIONS; a++) p[a] += s.share[i] * q[a]; }
    if (sum > .01f) { for (int a = 0; a < ACTIONS; a++) p[a] /= sum; return true; }
    unknown++;
    if (!(o.mask >> FOLD & 1)) { p[CALL] = 1; return false; }
    const int hands = handsIn(s.at[0]); double good;                                  // rough share of worse hands
    if (hands == 169) { const int hi = std::max(group / 13, group % 13), lo = std::min(group / 13, group % 13); good = hi == lo ? .55 + hi * .035 : std::min(.8, hi * .045 + lo * .02 + (group / 13 > group % 13 ? .05 : 0)); }
    else good = 1 - (hands == RIVER ? ABOVE_RIVER[group] : ABOVE[group / 4] - .06 * (group % 4));
    p[good <= .35 + price ? FOLD : o.mask >> CALL & 1 ? CALL : SMALL] = 1; return false;
  }
};

/** Shares of the learned choices for a raise "to" that lies between two of them. */
inline void nearest(const Options& o, const Table& t, int to, float* w) {
  int low = -1, high = -1; for (int a = 0; a < ACTIONS; a++) w[a] = 0;
  for (int a = SMALL; a <= ALLIN; a++) if (o.mask >> a & 1) { if (o.to[a] <= to) low = a; else if (high < 0) high = a; }
  if (low < 0 && high < 0) return;
  double part = low < 0 ? 0 : 1;      // of the lower one
  if (low >= 0 && high >= 0) { const double pot = t.pot() + t.legal().toCall, x = (to - t.currentBet) / pot, a = (o.to[low] - t.currentBet) / pot, b = (o.to[high] - t.currentBet) / pot; part = (b - x) * (1 + a) / ((b - a) * (1 + x)); }
  for (int a = SMALL; a <= ALLIN; a++) if (o.mask >> a & 1) w[a] = float(low >= 0 && o.to[a] == o.to[low] ? part : high >= 0 && o.to[a] == o.to[high] ? 1 - part : 0);      // two choices can be the same bet
}

// ---------------------------------------------------------------- prize money

/** Expected prize of one seat (Malmuth-Harville): the chance to finish first is the share of the chips, and so on for the next places. */
struct Prizes {
  double prize[SEATS] = {}; int places = 0; std::unordered_map<uint64_t, double> known;
  double value(const int* chips, const int* before, int seat) {
    uint64_t key = (1469598103934665603ull ^ uint64_t(seat + 1)) * 1099511628211ull; for (int i = 0; i < SEATS; i++) key = (key ^ uint64_t(uint32_t(chips[i]))) * 1099511628211ull;
    const auto hit = known.find(key); if (hit != known.end()) return hit->second;
    int at[SEATS], n = 0, out = 0, place = 0; double sum = 0, v = 0;
    for (int i = 0; i < SEATS; i++) { if (chips[i] > 0) { at[n++] = i; sum += chips[i]; } else if (before[i] > 0) out++; }
    if (chips[seat] <= 0) {      // players who lose their last chips in the same hand are placed by the chips they had before it
      int same = 0; place = n; for (int i = 0; i < SEATS; i++) if (i != seat && chips[i] <= 0 && before[i] > 0) { if (before[i] > before[seat]) place++; else if (before[i] == before[seat]) same++; }
      for (int k = 0; k <= same; k++) if (place + k < SEATS) v += prize[place + k] / (same + 1);
    } else {
      const int deep = std::min(places, n); std::array<double, 256> p{}; p[0] = 1; int me = 0; while (at[me] != seat) me++;
      std::array<uint8_t, 256> now{}, then{}; int count = 1; now[0] = 0; std::array<bool, 256> listed{};
      for (int k = 0; k < deep; k++) {
        int next = 0;
        for (int c = 0; c < count; c++) {
          const int m = now[size_t(c)]; double rest = sum; for (int i = 0; i < n; i++) if (m >> i & 1) rest -= chips[at[i]];
          const double q = p[size_t(m)] / rest; v += q * chips[seat] * prize[k];
          if (k + 1 < deep) for (int i = 0; i < n; i++) if (i != me && !(m >> i & 1)) { const size_t to = size_t(m | 1 << i); if (!listed[to]) { listed[to] = true; then[size_t(next++)] = uint8_t(to); } p[to] += q * chips[at[i]]; }
        }
        std::swap(now, then); count = next;
      }
    }
    (void)out; if (known.size() < 200000) known.emplace(key, v);
    return v;
  }
};

// ---------------------------------------------------------------- question and answer

struct Question {
  int id = 0, roll = 0; uint64_t seed = 0; Stakes stakes; int rake = 0, cap = 0, dealer = 0, seat = 0, chips[SEATS] = {}, card[2] = {}, n = 0, board[5] = {}, also = 0; double prize[SEATS] = {};
  struct Step { int action, to; }; std::vector<Step> steps;
};
struct Choice { const char* type; int amount; double value, error; float learned; int share; bool also; double gap = 0, noise = 0; };      // gap: behind the best value; noise: standard error of that
struct Answer {      // extended: more deals were calculated; close: they were, because the two best choices were close together
  std::vector<Choice> choices; int chosen = -1; long deals = 0; double error = 0, ms = 0; bool prizes = false, extended = false, close = false, learned = true; int assumed[SEATS]; double unknown = 0;
};
/** first, most: deals per decision. doubt: how far an opponent may play differently from the learned strategy. The others: see Live::weigh() and Live::soft(); prized takes
 *  the place of early when prize money counts, because the strategy was learned for chips. All of them were chosen by matches (tune540.cpp). The estimates expect everybody to
 *  play like us: when they decide nearly alone, that wins against ourselves and loses against everybody who plays differently, above all before the flop. */
struct Tuning { long first = 4096, most = 16384; double doubt = .08, calm = .02, noise = 1, floor = .03, small = .1, least = .05, early = 10, prized = 2, unmet = .5; bool rollouts = true; };

constexpr int DECISIONS = 10;
struct Deal { uint8_t card[SEATS][2], board[5], group[3][SEATS], have[3], texture[3]; bool scored; uint32_t score[SEATS]; float u[SEATS][DECISIONS]; long number; };

/** The whole calculation for one decision. */
struct Live {
  const Strategy& strategy; const Tuning tuning; Question q; Table table; const char* wrong = nullptr;
  uint8_t texture[3] = {}; uint64_t dead = 0; Scratch scratch;
  std::vector<uint8_t> group;                    // 3 x 1,326: groups on the known streets
  std::vector<float> range[SEATS]; bool fresh[SEATS]; Prizes prizes; bool money = false;
  std::vector<std::unique_ptr<Ranker>> cache;    // rankings of the boards that can still come
  std::vector<int16_t> where; Ranker own[2]; long drawn[2] = { -1, -1 }, number = 0;

  Live(const Strategy& s, const Tuning& t, const Question& question) : strategy(s), tuning(t), q(question) {}

  bool fail(const char* why) { wrong = why; return false; }

  /** Replays the hand. Then table is the state before the decision, and range[] says what the opponents can hold. */
  bool replay() {
    const auto card = [&](int c) { if (c < 0 || c > 51 || (dead >> c & 1)) return false; dead |= 1ull << c; return true; };
    if (q.seat < 0 || q.seat >= SEATS || q.dealer < 0 || q.dealer >= SEATS || q.roll < 0 || q.roll > 999) return fail("seat, dealer or roll");
    if (q.n != 0 && q.n != 3 && q.n != 4 && q.n != 5) return fail("number of board cards");
    if (!card(q.card[0]) || !card(q.card[1])) return fail("own cards");
    for (int i = 0; i < q.n; i++) if (!card(q.board[i])) return fail("board cards");
    const Stakes& k = q.stakes; if (k.bb < 1 || k.bb > 10000000 || k.sb < 0 || k.sb > k.bb || k.ante < 0 || k.ante > 4 * k.bb || k.straddle < 0 || (k.straddle && k.straddle < k.bb)) return fail("blinds");
    if (q.rake < 0 || q.rake > 500 || q.cap < 0) return fail("rake");
    double sum = 0; for (int c : q.chips) { if (c < 0) return fail("chips"); sum += c; }
    if (sum > 1e9) return fail("chips");
    for (int i = 0; i < SEATS; i++) { if (!(q.prize[i] >= 0) || q.prize[i] > 1e9 || (i && q.prize[i] > q.prize[i - 1])) return fail("prizes"); prizes.prize[i] = q.prize[i]; if (q.prize[i] > 0) { money = true; prizes.places = i + 1; } }
    if (!table.start(q.chips, q.dealer, k)) return fail("players");
    group.assign(3 * COMBOS, 255); Board b; uint8_t c[5]; for (int i = 0; i < q.n; i++) c[i] = uint8_t(q.board[i]);
    for (int s = 0; s < 3; s++) if (q.n >= s + 3) { b.set(c, s + 3); texture[s] = uint8_t(b.texture()); if (s) groups(b, scratch, &group[size_t(s) * COMBOS]); else groupsFlop(b, strategy.policy.flop, &group[0]); }
    for (int i = 0; i < SEATS; i++) { fresh[i] = true; if ((table.in >> i & 1) && i != q.seat) { range[i].assign(COMBOS, 1.f); for (int h = 0; h < COMBOS; h++) if ((dead >> T.first[h] & 1) || (dead >> T.second[h] & 1)) range[i][h] = 0; } }
    for (const auto& step : q.steps) {
      if (table.over) return fail("an action after the end of the hand");
      if (table.street > 0 && q.n < table.street + 2) return fail("the board is missing");
      const Legal l = table.legal(); const int p = table.actor; Action a = Action(step.action); int to = step.to;
      if (step.action < 0 || step.action > 2) return fail("unknown action");
      if (step.action == 2) { if (!l.canRaise || to <= table.currentBet || to > l.maxRaiseTo || (to < l.minRaiseTo && to != l.maxRaiseTo)) return fail("an impossible raise"); a = SMALL; }
      if (p != q.seat && a != FOLD) learn(p, a, to);
      table.act(a, to);
    }
    if (table.over || table.actor != q.seat) return fail("it is not the turn of this seat");
    if (q.n != (table.street ? table.street + 2 : 0)) return fail("board and actions do not match");
    return true;
  }

  /** An action of an opponent: hands that act so more often become more likely. */
  void learn(int p, Action a, int to) {
    const Spot s = asked(table, texture); const Options o = options(table, s); const Legal l = table.legal(); to = std::min(to, highest(table, l));      // more than anybody can match is the same bet
    float w[ACTIONS] = {}; if (a == CALL) w[CALL] = 1; else nearest(o, table, to, w);
    const int hands = table.street == 0 ? 169 : table.street == 3 ? RIVER : GROUPS; const double price = double(l.callAmount) / (table.pot(p) + l.callAmount);
    float like[169], rule[169]; double sum = 0, mass = 0; bool met = false;
    for (int g = 0; g < hands; g++) { float x[ACTIONS]; const bool seen = strategy.shares(s, o, g, price, x); met |= seen; rule[g] = 0; for (int k = 0; k < ACTIONS; k++) rule[g] += w[k] * x[k]; like[g] = seen ? rule[g] : -1; }
    if (!met && !l.canCheck) std::copy(rule, rule + hands, like);      // never learned, for example a call of all-in with 100 big blinds: then the cautious rule says who calls
    if (a != CALL && !(o.mask >> ALLIN & 1)) beyond(p, to, o.to[o.mask >> BIG & 1 ? BIG : SMALL], o.to[SMALL], hands, like);
    const uint8_t* g = table.street ? &group[size_t(table.street - 1) * COMBOS] : T.pre; auto& r = range[p];
    for (int h = 0; h < COMBOS; h++) if (r[h] > 0 && like[g[h]] >= 0) { sum += r[h] * like[g[h]]; mass += r[h]; }
    const float mean = mass > 0 ? float(sum / mass) : 0; if (mean <= 1e-4f) return;                 // the strategy never does this here: the action says nothing
    const float d = float(tuning.doubt) * mean; float top = 0;
    for (int h = 0; h < COMBOS; h++) if (r[h] > 0) { r[h] *= (like[g[h]] < 0 ? mean : like[g[h]] * (1 - float(tuning.doubt)) + d) / mean; top = std::max(top, r[h]); }
    for (float& x : r) x /= top;
    fresh[p] = false;
  }

  /** A raise far beyond the usual sizes, for example all-in with 100 big blinds: the strategy never does that, so its shares say little. Then those hands count
   *  more that would also have called a bet of this size: the opponent makes the usual raise, somebody goes that high, and it is his turn again. */
  void beyond(int p, int to, int usual, int small, int hands, float* like) {
    const double s = std::min(1., log2of(double(to - table.currentBet) / (2.2 * std::max(1, usual - table.currentBet))) / 2.3); if (s <= 0) return;      // up to 2.2 times is learned; the whole effect from 11 times on
    Table t = table; t.act(SMALL, small); int rich = -1; for (int i = 0; i < SEATS; i++) if (i != p && (t.able() >> i & 1) && (rich < 0 || t.stack[i] + t.bet[i] > t.stack[rich] + t.bet[rich])) rich = i;
    while (!t.over && t.street == table.street && t.actor != rich) { if (t.actor == p) return; t.act(FOLD, 0); }
    if (t.over || t.street != table.street) return;
    const Legal l = t.legal(); if (!l.canRaise) return;
    t.act(ALLIN, std::min(l.maxRaiseTo, std::max(l.minRaiseTo, to))); while (!t.over && t.street == table.street && t.actor != p) t.act(FOLD, 0);
    if (t.over || t.street != table.street) return;
    const Spot spot = asked(t, texture); const Options o = options(t, spot); const Legal k = t.legal();
    for (int g = 0; g < hands; g++) if (like[g] > 0) { float x[ACTIONS]; strategy.shares(spot, o, g, double(k.callAmount) / (t.pot(p) + k.callAmount), x); like[g] *= float(1 - s + s * (.1 + .9 * (1 - x[FOLD]))); }
  }

  /** The ranking of a turn or river board (street 2 or 3) of this deal. After the flop few boards are possible: they are kept. */
  const Ranker& ranker(const Deal& d, int street) {
    Board b; const auto make = [&](Ranker& r) -> const Ranker& { b.set(d.board, street + 2); r.set(b); return r; };
    if (q.n == 0) { if (drawn[street - 2] == d.number) return own[street - 2]; drawn[street - 2] = d.number; return make(own[street - 2]); }
    const int key = street == 2 ? d.board[3] : 52 + (q.n == 3 ? T.combo[d.board[3]][d.board[4]] : d.board[4]);
    if (where.empty()) where.assign(52 + COMBOS, -1);
    if (where[size_t(key)] >= 0) return *cache[size_t(where[size_t(key)])];
    where[size_t(key)] = int16_t(cache.size()); cache.push_back(std::make_unique<Ranker>()); return make(*cache.back());
  }

  int groupOf(Deal& d, int street, int p) {
    if (street == 0) return T.pre[T.combo[d.card[p][0]][d.card[p][1]]];
    const int s = street - 1;
    if (d.have[s] == 0) { Board b; b.set(d.board, street + 2); d.texture[s] = uint8_t(b.texture()); d.have[s] = 1; std::memset(d.group[s], 254, SEATS); }
    if (d.group[s][p] == 254) {
      if (q.n >= street + 2) d.group[s][p] = group[size_t(s) * COMBOS + T.combo[d.card[p][0]][d.card[p][1]]];
      else {
        Board b; b.set(d.board, street + 2); const int x = d.card[p][0], y = d.card[p][1];
        if (street == 1) {
          const int me = Flops::index(b.card[0], b.card[1], b.card[2]); const auto* m = Flops::suits()[flops().turn[me]]; const int c = T.combo[Flops::moved(x, m)][Flops::moved(y, m)];
          const int l = strategy.policy.flop[size_t(flops().row[me]) * 663 + (c >> 1)] >> (c & 1 ? 4 : 0) & 15; d.group[s][p] = uint8_t(l * 4 + b.draw(x, y, b.of(x, y)));
        } else d.group[s][p] = uint8_t(ranker(d, street).group(b, x, y));
      }
    }
    return d.group[s][p];
  }

  /** Plays the hand to its end; everybody follows the learned strategy. quiet: our seat puts in no more chips, it checks or folds. Gives the chips or the prize money of our seat. */
  double finish(Table t, Deal& d, bool quiet) {
    int used[SEATS] = {};
    while (!t.over) {
      if (!money && t.folded >> q.seat & 1) return t.stack[q.seat];
      const int p = t.actor; if (quiet && p == q.seat) { t.act(t.legal().canCheck ? CALL : FOLD, 0); continue; }
      const int g = groupOf(d, t.street, p); const Spot s = asked(t, d.texture); const Options o = options(t, s); const Legal l = t.legal();
      float x[ACTIONS]; strategy.shares(s, o, g, double(l.callAmount) / (t.pot(p) + l.callAmount), x);
      float u = d.u[p][used[p] % DECISIONS]; used[p]++; int a = CALL;
      static constexpr int order[ACTIONS] = { FOLD, CALL, SMALL, BIG, ALLIN };
      for (int k : order) if (o.mask >> k & 1) { a = k; if (u < x[k]) break; u -= x[k]; }
      t.act(Action(a), o.to[a]);
    }
    double won[SEATS];
    if (t.over == 2 && !d.scored) { Board b; b.set(d.board, 5); for (int i = 0; i < SEATS; i++) if (table.live() >> i & 1) d.score[i] = b.of(d.card[i][0], d.card[i][1]); d.scored = true; }
    if (!money) { if (t.folded >> q.seat & 1) return t.stack[q.seat]; t.settle(d.score, won); return t.stack[q.seat] + won[q.seat] - (q.rake && (t.over == 2 || t.street) ? raked(t, won) : 0); }
    t.settle(d.score, won); int after[SEATS]; for (int i = 0; i < SEATS; i++) after[i] = t.stack[i] + int(won[i]);
    return prizes.value(after, q.chips, q.seat);
  }

  /** Our part of the rake: it is taken from what more than one player has paid for, once a flop was dealt. */
  double raked(const Table& t, const double* won) const {
    int most = 0, second = 0, who = 0; for (int i = 0; i < SEATS; i++) if (t.total[i] > most) { second = most; most = t.total[i]; who = i; } else second = std::max(second, t.total[i]);
    const double back = t.folded >> who & 1 ? 0 : most - second, pot = t.pot() - back, mine = won[q.seat] - (who == q.seat ? back : 0); double r = std::floor(pot * q.rake / 1000);
    if (q.cap) r = std::min<double>(r, q.cap);
    return pot > 0 ? r * mine / pot : 0;
  }

  /** Draws hands for the opponents and the rest of the board. */
  struct Sampler { int seat; std::vector<int> hand; std::vector<double> until; };
  std::vector<Sampler> known; std::vector<int> open;
  void prepare() {
    for (int i = 0; i < SEATS; i++) if (i != q.seat && (table.live() >> i & 1)) {
      if (fresh[i]) { open.push_back(i); continue; }
      Sampler s; s.seat = i; double sum = 0; for (int h = 0; h < COMBOS; h++) if (range[i][h] > 0) { sum += range[i][h]; s.hand.push_back(h); s.until.push_back(sum); }
      known.push_back(std::move(s));
    }
  }
  bool deal(Deal& d, Rng& r) {
    uint64_t used = 0;
    for (int tries = 0;; tries++) {
      if (tries > 20000) return false;
      used = dead; bool ok = true;
      for (const auto& s : known) {      // independent draws; a clash of cards discards all of them, so the joint chances stay right
        const double x = r.real() * s.until.back(); const int h = s.hand[size_t(std::upper_bound(s.until.begin(), s.until.end() - 1, x) - s.until.begin())];
        const uint64_t two = 1ull << T.first[h] | 1ull << T.second[h]; if (used & two) { ok = false; break; }
        used |= two; d.card[s.seat][0] = T.first[h]; d.card[s.seat][1] = T.second[h];
      }
      if (ok) break;
    }
    const auto draw = [&] { int c; do c = r.below(52); while (used >> c & 1); used |= 1ull << c; return uint8_t(c); };
    for (int i : open) { d.card[i][0] = draw(); d.card[i][1] = draw(); }
    d.card[q.seat][0] = uint8_t(q.card[0]); d.card[q.seat][1] = uint8_t(q.card[1]);
    for (int i = 0; i < 5; i++) d.board[i] = i < q.n ? uint8_t(q.board[i]) : draw();
    std::memset(d.have, 0, 3); d.scored = false; d.number = number++;
    for (auto& a : d.u) for (float& x : a) x = float(r.next() >> 40) * 0x1p-24f;
    return true;
  }

  /** How many hands an opponent has effectively left, in tenths of a percent of all hands that the cards we see leave possible. */
  int width(int i) const {
    double a = 0, b = 0; int possible = 0; for (int h = 0; h < COMBOS; h++) { const double x = range[i][h]; a += x; b += x * x; possible += !(dead & (1ull << T.first[h] | 1ull << T.second[h])); }
    return b > 0 ? std::min(1000, int(std::lround(1000 * a * a / b / possible))) : 0;
  }

  Answer decide() {
    const auto began = std::chrono::steady_clock::now(); Answer out; const int h = q.seat; const Legal l = table.legal(); const Spot s = asked(table, texture); const Options o = options(table, s);
    for (int i = 0; i < SEATS; i++) out.assumed[i] = i != h && (table.live() >> i & 1) ? fresh[i] ? 1000 : width(i) : -1;
    out.prizes = money; 
    const int mine = T.combo[q.card[0]][q.card[1]], g = table.street ? group[size_t(table.street - 1) * COMBOS + size_t(mine)] : T.pre[mine];
    float learned[ACTIONS]; out.learned = strategy.shares(s, o, g, double(l.callAmount) / (table.pot(h) + l.callAmount), learned);
    if (!out.learned) std::fill(learned, learned + ACTIONS, 0.f);      // never met: the estimates alone decide, not the cautious rule
    if (q.also == 1 ? l.canCheck : q.also && (!l.canRaise || q.also <= table.currentBet || q.also > l.maxRaiseTo || (q.also < l.minRaiseTo && q.also != l.maxRaiseTo))) { wrong = "the choice to value too is impossible"; return out; }
    struct Way { Action a; int to; }; std::vector<Way> ways;
    for (int a = 0; a < ACTIONS; a++) if (o.mask >> a & 1) {
      if (a > CALL && !ways.empty() && ways.back().a > CALL && ways.back().to == o.to[a]) { out.choices.back().learned += learned[a]; continue; }      // the same bet under another name
      ways.push_back({ Action(a), o.to[a] });
      out.choices.push_back({ a == FOLD ? "fold" : a == CALL ? (l.canCheck ? "check" : "call") : "raise", a > CALL ? o.to[a] : 0, 0, 0, learned[a], 0, false });
    }
    size_t extra = ways.size(); if (q.also) {
      const bool calls = q.also == 1; bool listed = false; const int cap = highest(table, l);      // more than anybody can match is the same bet as all they can match
      for (size_t k = 0; k < ways.size(); k++) if (calls ? ways[k].a == CALL : ways[k].a > CALL && ways[k].to == std::min(q.also, cap)) { listed = true; if (!calls) out.choices[k].amount = q.also; }
      if (!listed) { ways.push_back({ calls ? CALL : SMALL, calls ? 0 : q.also }); out.choices.push_back({ calls ? "call" : "raise", calls ? 0 : q.also, 0, 0, 0, 0, true }); }
    }
    const size_t m = ways.size(); std::vector<double> sum(m), cross(m * m), square(m); long done = 0;
    if (tuning.rollouts && m > 1) {
      prepare(); Rng r(q.seed * 2654435761u + 0x540); const Table after0 = table; std::vector<Table> after(m, after0); for (size_t k = 0; k < m; k++) after[k].act(ways[k].a, ways[k].to);
      const uint64_t asked = strategy.asked, unknown = strategy.unknown; Deal d;
      // How do we play on ourselves? After the learned strategy, or without one more chip: with a hand that the strategy never has here, its bluffs only cost. Both ways are tried until
      // it is clear which one is better, and the better one counts. So a check does not look worse than to fold at once. With very many chips the learned way can lose a fortune
      // in one deal of thousands, so nothing is clear there before the end.
      const auto play = [&](size_t k, bool quiet) { return !money && ways[k].a == FOLD ? table.stack[h] : finish(after[k], d, quiet); };
      const bool deep = table.stack[h] > 200 * table.bb; std::vector<char> both(m), quiet(m); for (size_t k = 0; k < m; k++) both[k] = ways[k].a != FOLD && !after[k].over && after[k].stack[h] > 0;
      std::vector<double> tried;      // for each deal and choice: the result of the one way and of the other; the same twice when only one way is played
      for (long until = std::min(tuning.first, 1024L), most = tuning.first;; until = std::min(most, 2 * until)) {
        for (; done < until && deal(d, r); done++) for (size_t k = 0; k < m; k++) { const double x = play(k, !both[k] && quiet[k]); tried.push_back(x); tried.push_back(both[k] ? play(k, true) : x); }
        for (size_t k = 0; k < m; k++) if (both[k]) {
          double more = 0, all = 0; for (size_t i = 2 * k; i < tried.size(); i += 2 * m) { const double x = tried[i + 1] - tried[i]; more += x; all += x * x; }
          quiet[k] = more > 0; both[k] = (deep && !quiet[k]) || more * more < 9 * (all - more * more / double(std::max(1L, done)));      // clear: more than three standard errors
        }
        for (std::vector<double>* x : { &sum, &square, &cross }) std::fill(x->begin(), x->end(), 0.);
        for (size_t i = 0; i < tried.size(); i += 2 * m) for (size_t k = 0; k < m; k++) {
          const double x = tried[i + 2 * k + size_t(quiet[k])]; sum[k] += x; square[k] += x * x; for (size_t j = 0; j < k; j++) { const double y = x - tried[i + 2 * j + size_t(quiet[j])]; cross[k * m + j] += y * y; }
        }
        if (done == tuning.first && most < tuning.most && extra > 1) {      // two choices close together, or the best one is not what the strategy mostly does: look longer
          size_t a = 0, b = 1; if (sum[b] > sum[a]) std::swap(a, b);
          for (size_t k = 2; k < extra; k++) if (sum[k] > sum[a]) { b = a; a = k; } else if (sum[k] > sum[b]) b = k;
          const double gap = (sum[a] - sum[b]) / double(done), noise = std::sqrt(std::max(0., cross[std::max(a, b) * m + std::min(a, b)] / double(done) - gap * gap) / double(done));
          out.close = gap <= 3 * noise + 1e-9 * std::abs(sum[a] / double(done)); if (out.close || out.choices[a].learned < .5f) { most = tuning.most; out.extended = true; }
        }
        if (done < until || done >= most) break;
      }
      out.unknown = strategy.asked > asked ? double(strategy.unknown - unknown) / double(strategy.asked - asked) : 0;
    }
    out.deals = done; mix(out, sum, cross, square, m, extra);
    out.ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - began).count();
    return out;
  }

  /** How often each choice is taken: the learned share, made smaller the more its value is behind the best. What is behind by less than chance, a tenth of a big blind or a fiftieth of the pot is not punished much. */
  static void weigh(const Tuning& u, const std::vector<Choice>& c, size_t own, double pot, double bb, double* x) {
    double all = 0;
    for (size_t k = 0; k < c.size(); k++) { x[k] = k < own ? std::max<double>(c[k].learned, u.floor) * (c[k].gap > 0 ? std::exp(-c[k].gap / std::max({ u.calm * pot, u.noise * c[k].noise, u.small * bb })) : 1) : 0; all += x[k]; }
    double left = 0; for (size_t k = 0; k < c.size(); k++) { x[k] /= all; if (x[k] < u.least) x[k] = 0; left += x[k]; }
    for (size_t k = 0; k < c.size(); k++) x[k] /= left;
  }
  /** Before the flop the strategy knows every single hand, later only groups of hands: there the estimates count less. Where it learned nothing, only they count, and strictly. */
  static double soft(const Tuning& u, bool learned, int street, bool money) { return !learned ? u.unmet : street ? 1 : money ? u.prized : u.early; }
  void mix(Answer& out, const std::vector<double>& sum, const std::vector<double>& cross, const std::vector<double>& square, size_t m, size_t own) {
    const double n = double(std::max(1L, out.deals)), base = money ? 0 : table.stack[q.seat]; size_t best = 0;
    if (out.deals) for (size_t k = 0; k < own; k++) if (sum[k] > sum[best]) best = k;
    unit = worth();
    for (size_t k = 0; k < m; k++) if (Choice& c = out.choices[k]; out.deals) {
      const double mean = sum[k] / n; c.gap = (sum[best] - sum[k]) / n;
      c.noise = k == best ? 0 : std::sqrt(std::max(0., cross[std::max(k, best) * m + std::min(k, best)] / n - c.gap * c.gap) / n);
      c.value = mean - base; c.error = std::sqrt(std::max(0., square[k] / n - mean * mean) / n);
    }
    std::vector<double> x(m); const double s = unit * soft(tuning, out.learned, table.street, money); weigh(tuning, out.choices, own, table.pot(q.seat) * s, table.bb * s, x.data());
    out.chosen = draw(out.choices, x, m, q.roll); out.error = out.choices[size_t(out.chosen)].error;
  }
  /** The shares in thousandths, and the choice that the number of the app (0 to 999) picks among them. */
  static int draw(std::vector<Choice>& c, const std::vector<double>& x, size_t m, int roll) {
    int left = 1000; size_t top = 0; for (size_t k = 0; k < m; k++) { c[k].share = int(std::lround(1000 * x[k])); left -= c[k].share; if (x[k] > x[top]) top = k; }
    c[top].share += left;
    for (size_t k = 0; k < m; k++) { if (roll < c[k].share) return int(k); roll -= c[k].share; }
    return -1;
  }
  double unit = 1;
  /** What one chip is worth to us: 1, or with prizes how much our expected prize rises for each chip that comes from the others. What everybody left has already won does not count. */
  double worth() {
    if (!money) return 1;
    double all = 0; for (int c : q.chips) all += c; const double many = std::max(1., std::floor(1e9 / all)), mine = q.chips[q.seat] * many, rest = all * many - mine, step = std::min({ all * many / 1000, mine / 2, rest / 2 });
    const auto with = [&](double move) { int c[SEATS]; for (int i = 0; i < SEATS; i++) c[i] = int(std::lround(i == q.seat ? mine + move : q.chips[i] * many * (1 - move / rest))); return prizes.value(c, c, q.seat); };
    return std::max((with(step) - with(-step)) / (2 * step) * many, 1e-6 * prizes.prize[0] / all);      // never quite 0, also when all places left win the same
  }
};

// ---------------------------------------------------------------- one question from the program

inline bool ask(std::istream& in, Question& q) {
  double seed; int kind, m; if (!(in >> q.id >> q.roll >> seed >> q.stakes.sb >> q.stakes.bb >> q.stakes.ante >> kind >> q.stakes.straddle >> q.rake >> q.cap >> q.dealer >> q.seat)) return false;
  if (q.id <= 0 || seed < 0 || seed > 9007199254740991. || kind < 0 || kind > 1) return false;
  q.seed = uint64_t(seed); q.stakes.bigBlindAnte = kind == 1;
  for (int& c : q.chips) if (!(in >> c)) return false;
  if (!(in >> q.card[0] >> q.card[1] >> q.n) || q.n < 0 || q.n > 5) return false;
  for (int i = 0; i < q.n; i++) if (!(in >> q.board[i])) return false;
  for (double& p : q.prize) if (!(in >> p)) return false;
  if (!(in >> q.also >> m) || q.also < 0 || m < 0 || m > 400) return false;
  q.steps.resize(size_t(m)); for (auto& s : q.steps) if (!(in >> s.action >> s.to)) return false;
  std::string more; return !(in >> more);
}

inline void print(const Question& q, const Answer& a, const char* build) {
  const Choice& c = a.choices[size_t(a.chosen)];
  std::printf("{\"build\":\"%s\",\"mode\":\"5.40\",\"id\":%d,\"type\":\"%s\",\"amount\":%d,\"roll\":%d,\"samples\":%ld,\"se\":%.12g,\"ms\":%.5f,\"extended\":%s,\"close\":%s,\"learned\":%s,\"utility\":\"%s\",\"choices\":[",
    build, q.id, c.type, c.amount, q.roll, a.deals, a.error, a.ms, a.extended ? "true" : "false", a.close ? "true" : "false", a.learned ? "true" : "false", a.prizes ? "ICM" : "chips");
  for (size_t k = 0; k < a.choices.size(); k++) { const Choice& x = a.choices[k]; std::printf("%s{\"type\":\"%s\",\"amount\":%d,\"value\":%.12g,\"share\":%d%s}", k ? "," : "", x.type, x.amount, x.value, x.share, x.also ? ",\"also\":true" : ""); }
  std::printf("],\"assumed\":["); for (int i = 0; i < SEATS; i++) std::printf("%s%d", i ? "," : "", a.assumed[i]); std::printf("]}");
}

/** The live mode of mwcli. The file with the learned strategy lies beside the program. Exit: 2 bad question, 3 no result, 4 no strategy. */
inline int live(const char* build) {
  Question q; if (!ask(std::cin, q)) { std::fprintf(stderr, "bad question\n"); return 2; }
  Policy policy; if (!policy.beside("live540.dat")) { std::fprintf(stderr, "live540.dat is missing or damaged\n"); return 4; }
  const Strategy strategy(policy); Live game(strategy, Tuning{}, q);
  if (!game.replay()) { std::fprintf(stderr, "%s\n", game.wrong); return 2; }
  const Answer a = game.decide(); if (a.chosen < 0) { std::fprintf(stderr, "%s\n", game.wrong ? game.wrong : "no result"); return game.wrong ? 2 : 3; }
  print(q, a, build); return 0;
}

}   // namespace em540
