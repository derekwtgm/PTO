// EightMax 5.40, live solver: cards, table rules, and how a situation is described.
// Shared by the training program (train540.cpp) and the live mode (live540.hpp).
// Cards 0..51 = rank * 4 + suit, ranks 2..A = 0..12. Chips are whole numbers.
#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <vector>
namespace em540 {

constexpr int SEATS = 8, COMBOS = 1326, ACTIONS = 5;
enum Action : uint8_t { FOLD = 0, CALL = 1, SMALL = 2, BIG = 3, ALLIN = 4 };      // CALL is also "check"
inline int bits(unsigned x) { return __builtin_popcount(x); }

// ---------------------------------------------------------------- random numbers

struct Rng {      // xoroshiro128+, started with splitmix64
  uint64_t a, b;
  static uint64_t mix(uint64_t& x) { uint64_t z = (x += 0x9e3779b97f4a7c15ull); z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9ull; z = (z ^ (z >> 27)) * 0x94d049bb133111ebull; return z ^ (z >> 31); }
  explicit Rng(uint64_t seed = 1) { a = mix(seed); b = mix(seed); }
  uint64_t next() { const uint64_t s = a, t = a ^ b, r = a + b; a = ((s << 55) | (s >> 9)) ^ t ^ (t << 14); b = (t << 36) | (t >> 28); return r; }
  double real() { return double(next() >> 11) * 0x1p-53; }
  int below(int n) { return int((next() >> 32) * uint64_t(n) >> 32); }
};

// ---------------------------------------------------------------- cards

struct CardTables {
  uint8_t straight[8192];        // 0, or rank of the highest card of the best straight + 1
  uint16_t top[6][8192];         // the n highest ranks of a set of ranks
  uint16_t outs[8192];           // ranks that would complete a straight
  uint8_t first[COMBOS], second[COMBOS], pre[COMBOS];
  uint16_t combo[52][52];
  CardTables() {
    for (int m = 0; m < 8192; m++) {
      int best = 0;
      const int wheel = m << 1 | (m >> 12 & 1);                                    // bit 0: the ace as a one
      for (int i = 0; i <= 9; i++) if ((wheel >> i & 31) == 31) best = i + 4;      // cards i..i+4 of the shifted set; the highest is rank i+3
      straight[m] = uint8_t(best);
      for (int n = 0; n <= 5; n++) { int left = n, r = 0; for (int i = 12; i >= 0 && left; i--) if (m >> i & 1) { r |= 1 << i; left--; } top[n][m] = uint16_t(r); }
    }
    for (int m = 0; m < 8192; m++) { int r = 0; for (int i = 0; i < 13; i++) if (!(m >> i & 1) && straight[m | 1 << i] > straight[m]) r |= 1 << i; outs[m] = uint16_t(r); }
    for (int x = 1, k = 0; x < 52; x++) for (int y = 0; y < x; y++, k++) {
      first[k] = uint8_t(x); second[k] = uint8_t(y); combo[x][y] = combo[y][x] = uint16_t(k);
      const int hi = x / 4, lo = y / 4;                                            // hi >= lo, because x > y
      pre[k] = uint8_t(x % 4 == y % 4 ? hi * 13 + lo : lo * 13 + hi);              // pairs on the diagonal, suited hands on one side of it
    }
    for (int i = 0; i < 52; i++) combo[i][i] = 0xffff;
  }
};
inline const CardTables T;

/** Strength of the best five cards of 5 to 7 cards, given as a set of ranks for each suit. A larger number wins, equal numbers share. */
inline uint32_t strength(const uint16_t s[4]) {
  uint32_t flush = 0;
  for (int k = 0; k < 4; k++) if (bits(s[k]) >= 5) { if (T.straight[s[k]]) return 8u << 26 | T.straight[s[k]]; flush = T.top[5][s[k]]; break; }
  const uint32_t x = s[0] & s[1], y = s[2] & s[3], o = s[0] | s[1], p = s[2] | s[3], any = o | p, two = x | y | (o & p), three = (x & p) | (y & o), four = x & y;
  if (four) { const uint32_t q = T.top[1][four]; return 7u << 26 | q << 13 | T.top[1][any & ~q]; }
  if (three) { const uint32_t t = T.top[1][three], rest = two & ~t; if (rest) return 6u << 26 | t << 13 | T.top[1][rest]; }
  if (flush) return 5u << 26 | flush;
  if (T.straight[any]) return 4u << 26 | T.straight[any];
  if (three) { const uint32_t t = T.top[1][three]; return 3u << 26 | t << 13 | T.top[2][any & ~t]; }
  if (two) {
    const uint32_t q = T.top[2][two];
    if (bits(q) == 2) return 2u << 26 | q << 13 | T.top[1][any & ~q];
    return 1u << 26 | q << 13 | T.top[3][any & ~q];
  }
  return T.top[5][any];
}

/** One board: how strong every possible hand is on it now, and in which group the strategy puts it. */
constexpr int LEVELS = 14, GROUPS = LEVELS * 4, RIVER = 30;                         // groups on flop and turn: strength x kind of draw
constexpr float ABOVE[LEVELS] = { .006f, .015f, .03f, .05f, .08f, .12f, .17f, .23f, .30f, .39f, .50f, .63f, .79f, 2.f };
constexpr float ABOVE_RIVER[RIVER] = { .0025f, .005f, .01f, .016f, .024f, .034f, .046f, .06f, .076f, .095f, .116f, .14f, .166f, .195f, .227f, .262f, .30f, .34f, .385f, .433f, .485f, .54f, .60f, .66f, .72f, .78f, .84f, .90f, .95f, 2.f };

struct Board {
  uint8_t card[5]; int n = 0; uint16_t suit[4] = {}; uint64_t used = 0;
  void set(const uint8_t* c, int count) { n = count; used = 0; std::memset(suit, 0, sizeof suit); for (int i = 0; i < n; i++) { card[i] = c[i]; used |= 1ull << c[i]; suit[c[i] & 3] |= uint16_t(1 << (c[i] >> 2)); } }
  uint32_t of(int a, int b) const { uint16_t s[4] = { suit[0], suit[1], suit[2], suit[3] }; s[a & 3] |= uint16_t(1 << (a >> 2)); s[b & 3] |= uint16_t(1 << (b >> 2)); return strength(s); }
  /** 0 nothing special, 1 a pair on the board, 2 a flush or a straight is within reach of two cards. */
  int texture() const {
    unsigned any = 0, pair = 0; bool wet = false;
    for (int k = 0; k < 4; k++) { pair |= any & suit[k]; any |= suit[k]; wet |= bits(suit[k]) >= (n == 3 ? 2 : 3); }
    const unsigned w = any << 1 | (any >> 12 & 1);
    for (int i = 0; i <= 9; i++) wet |= bits(w >> i & 31) >= 4;
    if (n == 3) for (int i = 0; i <= 9; i++) wet |= bits(w >> i & 31) == 3;
    return wet ? 2 : pair ? 1 : 0;
  }
  /** 0 no draw, 1 four cards help, 2 a flush draw or an open straight draw, 3 both. Only before the river. */
  int draw(int a, int b, uint32_t made) const {
    if (n >= 5 || made >= 4u << 26) return 0;
    const unsigned own = 1u << (a >> 2) | 1u << (b >> 2), table = suit[0] | suit[1] | suit[2] | suit[3];
    const int ways = bits(T.outs[own | table] & ~T.outs[table]);
    bool flush = false;
    for (int k = 0; k < 4; k++) if ((a & 3) == k || (b & 3) == k) flush |= bits(suit[k]) + ((a & 3) == k) + ((b & 3) == k) == 4;
    return flush ? (ways ? 3 : 2) : ways > 1 ? 2 : ways;
  }
};

struct Scratch { std::vector<std::pair<uint32_t, int>> order; };
/** Calls out(combo, strength, share of hands that are better) for every hand that is possible on this board. */
template <class Out> void ranked(const Board& b, Scratch& w, Out out) {
  auto& v = w.order; v.clear();
  for (int k = 0; k < COMBOS; k++) if (!(b.used >> T.first[k] & 1) && !(b.used >> T.second[k] & 1)) v.push_back({ b.of(T.first[k], T.second[k]), k });
  std::sort(v.begin(), v.end());
  const size_t n = v.size();
  for (size_t i = 0; i < n;) {
    size_t j = i; while (j < n && v[j].first == v[i].first) j++;
    const float better = float((double(n - j) + .5 * double(j - i)) / double(n));
    for (size_t k = i; k < j; k++) out(v[k].second, v[k].first, better);
    i = j;
  }
}
inline int level(float better) { int l = 0; while (better > ABOVE[l]) l++; return l; }
inline int levelRiver(float better) { int l = 0; while (better > ABOVE_RIVER[l]) l++; return l; }

/** Turn and river: from the cards alone. Fills group[1326]. */
inline void groups(const Board& b, Scratch& w, uint8_t* group) {
  std::memset(group, 255, COMBOS);
  if (b.n == 5) ranked(b, w, [&](int k, uint32_t, float x) { group[k] = uint8_t(levelRiver(x)); });
  else ranked(b, w, [&](int k, uint32_t s, float x) { group[k] = uint8_t(level(x) * 4 + b.draw(T.first[k], T.second[k], s)); });
}

/**
 * The flop: strength also counts how the hand develops (mean of the squared strength over all 1,081 turns and rivers). That takes
 * too long during play, so it is calculated once for all 1,755 kinds of flop and stored: 4 bits per hand.
 */
struct Flops {
  uint16_t row[22100]; uint8_t turn[22100];      // flop -> kind of flop, and which change of suits leads there
  static int index(int a, int b, int c) { if (a < b) std::swap(a, b); if (b < c) std::swap(b, c); if (a < b) std::swap(a, b); return a * (a - 1) * (a - 2) / 6 + b * (b - 1) / 2 + c; }
  struct Suits { uint8_t p[24][4]; Suits() { int n = 0; for (int a = 0; a < 4; a++) for (int b = 0; b < 4; b++) for (int c = 0; c < 4; c++) if (a != b && a != c && b != c) { p[n][0] = uint8_t(a); p[n][1] = uint8_t(b); p[n][2] = uint8_t(c); p[n++][3] = uint8_t(6 - a - b - c); } } };
  static const uint8_t (*suits())[4] { static const Suits s; return s.p; }                // all 24 ways to rename the suits
  static int moved(int c, const uint8_t* s) { return (c & ~3) | s[c & 3]; }
  int kinds = 0; uint8_t example[1755][3];
  Flops() {
    std::vector<int> seen(22100, -1);
    for (int a = 2; a < 52; a++) for (int b = 1; b < a; b++) for (int c = 0; c < b; c++) {
      int best = 1 << 30, how = 0;
      for (int p = 0; p < 24; p++) { const auto* s = suits()[p]; const int k = index(moved(a, s), moved(b, s), moved(c, s)); if (k < best) { best = k; how = p; } }
      const int me = index(a, b, c);
      if (best == me) { example[kinds][0] = uint8_t(a); example[kinds][1] = uint8_t(b); example[kinds][2] = uint8_t(c); seen[me] = kinds++; }
      turn[me] = uint8_t(how); row[me] = uint16_t(best == me ? seen[me] : 0xffff);
    }
    for (int a = 2; a < 52; a++) for (int b = 1; b < a; b++) for (int c = 0; c < b; c++) {
      const int me = index(a, b, c); if (row[me] != 0xffff) continue;
      const auto* s = suits()[turn[me]]; row[me] = uint16_t(seen[index(moved(a, s), moved(b, s), moved(c, s))]);
    }
  }
};
inline const Flops& flops() { static const Flops f; return f; }

/** Groups on a flop. table: 1,755 x 663 bytes with two levels each. */
inline void groupsFlop(const Board& b, const uint8_t* table, uint8_t* group) {
  std::memset(group, 255, COMBOS);
  const int me = Flops::index(b.card[0], b.card[1], b.card[2]); const uint8_t* line = table + size_t(flops().row[me]) * 663; const auto* s = Flops::suits()[flops().turn[me]];
  for (int k = 0; k < COMBOS; k++) {
    const int x = T.first[k], y = T.second[k]; if ((b.used >> x & 1) || (b.used >> y & 1)) continue;
    const int c = T.combo[Flops::moved(x, s)][Flops::moved(y, s)], l = line[c >> 1] >> (c & 1 ? 4 : 0) & 15;
    group[k] = uint8_t(l * 4 + b.draw(x, y, b.of(x, y)));
  }
}

// ---------------------------------------------------------------- the rules of the table (the same as engine.js and sim-cash.js)

struct Stakes { int sb = 50, bb = 100, ante = 10; bool bigBlindAnte = false; int straddle = 0; };
struct Legal { bool canCheck, canRaise; int toCall, callAmount, minRaiseTo, maxRaiseTo; };

struct Table {
  int stack[SEATS], bet[SEATS], total[SEATS], seen[SEATS];                            // seen: the bet a player answered last in this round, -1 = not yet
  int currentBet, lastRaise, sb, bb, dead;                                            // dead: a big blind ante, belongs to the first pot
  int unit, extra;                                                                    // unit: big blind or straddle; extra: chips in the pot at the start beyond the usual 1.5 units
  uint8_t in, folded, pending, called, raised, funded;                               // one bit per seat; called, raised: what they did in this round; funded: has chips left
  int8_t street, actor, dealer, over, deadSeat;                                      // over: 1 = all others folded, 2 = the cards decide
  int8_t raises, callers, aggressor, lastAggressor, opened, preRaises, betRounds;    // what the strategy looks at

  /** The next seat after "from" (clockwise) that is in the set, or -1. */
  static int next(int from, unsigned who) { const unsigned w = (who | who << 8) >> (from + 1) & 0xff; return w ? (from + 1 + __builtin_ctz(w)) & 7 : -1; }
  int pay(int i, int amount, bool street_) { const int n = std::min(amount, stack[i]); stack[i] -= n; total[i] += n; if (street_) bet[i] += n; if (!stack[i]) funded &= uint8_t(~(1u << i)); return n; }
  int pot() const { int n = 0; for (int x : total) n += x; return n; }
  /** The part of the pot that seat p can win: from each player at most as much as p can put in. What somebody bets beyond that comes back to him or is for the others. */
  int pot(int p) const { const int most = total[p] + stack[p] - (p == deadSeat ? dead : 0); int n = dead; for (int i = 0; i < SEATS; i++) n += std::min(total[i] - (i == deadSeat ? dead : 0), most); return n; }
  unsigned live() const { return in & ~folded; }
  unsigned able() const { return in & ~folded & funded; }

  /** Everybody with chips is dealt in. button: seat of the dealer. Returns false when fewer than two can play. */
  bool start(const int* chips, int button, const Stakes& k) {
    *this = Table{}; sb = k.sb; unit = bb = k.bb; street = 0; deadSeat = -1; aggressor = lastAggressor = -1; opened = 0;
    for (int i = 0; i < SEATS; i++) { stack[i] = chips[i]; seen[i] = -1; if (chips[i] > 0) in |= uint8_t(1u << i); }
    funded = in;
    if (bits(in) < 2 || !(in >> button & 1)) return false;
    dealer = int8_t(button); currentBet = lastRaise = k.bb;
    if (!k.bigBlindAnte) for (int i = 0; i < SEATS; i++) if (in >> i & 1) pay(i, k.ante, false);
    const int small = bits(in) == 2 ? button : next(button, in), big = next(small, in);
    pay(small, k.sb, true); pay(big, k.bb, true);
    if (k.bigBlindAnte && k.ante > 0) { deadSeat = int8_t(big); dead = pay(big, k.ante, false); }
    int last = big;
    if (k.straddle && bits(in) >= 4) { const int s = next(big, in); if (stack[s] > k.straddle) { pay(s, k.straddle, true); unit = currentBet = lastRaise = k.straddle; last = s; } }
    extra = int(std::max<int64_t>(0, pot() - int64_t(unit) * 3 / 2));
    pending = uint8_t(able()); actor = int8_t(next(last, pending)); advance(last);
    return true;
  }

  Legal legal() const {
    const int p = actor, to = std::max(0, currentBet - bet[p]), most = bet[p] + stack[p];
    const bool reopened = seen[p] < 0 || currentBet - seen[p] >= lastRaise, answer = (able() & ~(1u << p)) != 0;
    return { to == 0, reopened && answer && most > currentBet, to, std::min(to, stack[p]), currentBet + lastRaise, most };
  }

  /** to: the whole bet of a raise. The action must be legal. */
  void act(Action a, int to) {
    const int p = actor; const uint8_t me = uint8_t(1u << p);
    pending &= uint8_t(~me);
    if (a == FOLD) folded |= me;
    else if (a == CALL) { const int need = currentBet - bet[p]; if (need > 0) { pay(p, need, true); callers++; } called |= me; raised &= uint8_t(~me); }
    else {
      const int old = currentBet, waiting = bits(pending);
      pay(p, to - bet[p], true); currentBet = to;
      if (raises == 0 && street == 0) opened = int8_t(waiting);
      if (to - old >= lastRaise) { lastRaise = to - old; pending = uint8_t(able() & ~me); }
      else for (int j = 0; j < SEATS; j++) if (j != p && (live() >> j & 1) && stack[j] > 0 && bet[j] < currentBet) pending |= uint8_t(1u << j);
      raises++; callers = 0; aggressor = int8_t(p); raised |= me; called &= uint8_t(~me);
    }
    seen[p] = currentBet;
    advance(p);
  }

  void advance(int after) {
    for (;;) {
      const unsigned l = live();
      if (bits(l) == 1) { over = 1; actor = -1; pending = 0; return; }
      const unsigned a = able(); pending &= uint8_t(a);
      if (bits(a) <= 1) { bool settled = true; for (int i = 0; i < SEATS; i++) if ((a >> i & 1) && bet[i] < currentBet) settled = false; if (settled) pending = 0; }
      if (pending) { actor = int8_t(next(after, pending)); return; }
      if (street == 3) { over = 2; actor = -1; return; }
      if (street == 0) preRaises = raises; else if (raises) betRounds++;
      lastAggressor = aggressor; aggressor = -1; raises = callers = 0; called = raised = 0;
      for (int i = 0; i < SEATS; i++) { bet[i] = 0; seen[i] = -1; }
      currentBet = 0; lastRaise = bb; street++;
      pending = bits(a) <= 1 ? uint8_t(0) : uint8_t(a); after = dealer;
    }
  }

  /** Pays out the pot. score: strength of each seat (only needed when the cards decide). won: chips each seat gets back. */
  void settle(const uint32_t* score, double* won) const {
    int put[SEATS], order[SEATS], n = 0; const unsigned l = live();
    for (int i = 0; i < SEATS; i++) { won[i] = 0; put[i] = total[i] - (i == deadSeat ? dead : 0); if (put[i] > 0) order[n++] = put[i]; }
    std::sort(order, order + n);
    struct Pot { double chips; unsigned who; } pots[SEATS]; int count = 0, prev = 0; double carry = dead;
    for (int k = 0; k < n; k++) if (order[k] > prev) {
      int payers = 0; unsigned who = 0;
      for (int i = 0; i < SEATS; i++) if (put[i] >= order[k]) { payers++; who |= (1u << i) & l; }
      const double chips = double(order[k] - prev) * payers; prev = order[k];
      if (who) pots[count++] = { chips, who }; else if (count) pots[count - 1].chips += chips; else carry += chips;
    }
    if (count) pots[0].chips += carry;
    for (int k = 0; k < count; k++) {
      unsigned win = pots[k].who;
      if (bits(win) > 1) { uint32_t best = 0; unsigned w = 0; for (int i = 0; i < SEATS; i++) if (win >> i & 1) { if (score[i] > best) { best = score[i]; w = 0; } if (score[i] == best) w |= 1u << i; } win = w; }
      const double each = pots[k].chips / bits(win);
      for (int i = 0; i < SEATS; i++) if (win >> i & 1) won[i] += each;
    }
  }
};

// ---------------------------------------------------------------- the choices the strategy knows

struct Options { uint8_t mask = 0, rare = 0; int to[ACTIONS] = {}; };      // to: the whole bet after SMALL, BIG, ALLIN; rare: what the strategy never does, but others may

/** All hands of one situation must have the same choices, or the strategy would learn a mixture that fits none of them. So a raise that takes most of the
 *  stack does not disappear, it becomes all-in (two choices can then be the same bet), and whether all-in is offered beside it depends on the situation. */
/** The highest bet of the player to act that somebody can still match. */
inline int highest(const Table& t, const Legal& l) {
  int richest = 0; const unsigned others = t.able() & ~(1u << t.actor);
  for (int i = 0; i < SEATS; i++) if (others >> i & 1) richest = std::max(richest, t.stack[i] + t.bet[i]);
  return std::min(l.maxRaiseTo, std::max(l.minRaiseTo, richest));
}

inline Options options(const Table& t, bool shove) {
  const Legal l = t.legal(); const int p = t.actor; Options o;
  o.mask = l.canCheck ? 1 << CALL : 1 << FOLD | 1 << CALL;
  if (!l.canRaise) return o;
  const int cap = highest(t, l), unit = std::max(1, t.bb / 20), pot = t.pot() + l.toCall;
  const auto add = [&](Action a, double to) {
    int x = to >= cap ? cap : std::max({ int(to / unit + .5) * unit, l.minRaiseTo, o.to[SMALL] });
    if (x - t.bet[p] > .6 * (cap - t.bet[p])) x = cap;
    o.mask |= uint8_t(1u << a); o.to[a] = x;
  };
  if (t.street == 0) {
    const bool small = t.next(t.dealer, t.in) == p && bits(t.in) > 2;
    if (t.raises == 0) { const double base = std::max(t.currentBet, t.unit); add(SMALL, base * (double(cap) / t.unit <= 40 ? 2.2 : 2.5) + t.callers * base + (small ? .5 * base : 0)); }
    else if (t.raises == 1) { const bool late = t.dealer == p || ((t.next(t.dealer, 1u << p | 1u << t.aggressor)) == t.aggressor); add(SMALL, t.currentBet * (late ? 3.0 : 3.6) + t.callers * t.currentBet); }
    else if (t.raises == 2) add(SMALL, t.currentBet * 2.25 + t.callers * t.currentBet * .5);
  } else if (t.raises == 0) { add(SMALL, pot * .33); add(BIG, pot * .75); }
  else add(SMALL, t.currentBet + pot * .65);
  if (shove) { o.mask |= 1 << ALLIN; o.to[ALLIN] = cap; }
  if (t.street == 0 && t.raises == 0 && t.callers == 0 && bits(t.pending) > 2 && !l.canCheck) { o.mask &= ~(1 << CALL); o.rare = 1 << CALL; }      // first in with two or more players behind: raise or fold
  return o;
}

// ---------------------------------------------------------------- situations: many similar ones share one strategy

constexpr int DEPTHS = 16, PRICES = 9;
constexpr double DEPTH[DEPTHS] = { 2, 3.5, 5, 7, 9, 11, 13.5, 16.5, 20, 25, 32, 42, 60, 90, 150, 250 };      // chips of the smaller stack, in big blinds
constexpr double ROOM[PRICES] = { 0, .25, .6, 1.1, 1.8, 3, 5, 9, 18 };                                        // chips behind in relation to the pot
constexpr int ONE = 48, TWO = ONE + 768, MORE = TWO + 216, PRE_SPOTS = MORE + 72, PRE = PRE_SPOTS * DEPTHS * 2,      // before the flop: no raise, one, two, more
   POTS = 6, POST_SPOTS = 8 * 7 * 3 * POTS * 3 * 2, POST = POST_SPOTS * PRICES;
constexpr int SITUATIONS = PRE + POST * 6;                                                                    // flop, 2 x turn, 3 x river
constexpr int handsIn(int s) { return s < PRE ? 169 : s < PRE + POST * 3 ? GROUPS : RIVER; }

/** A situation lies between fixed points (chips, antes): up to four of them, with their share. */
struct Spot { int n = 0; int at[4]; float share[4]; };

/** Base-2 logarithm, exact enough here (error below 0.0001) and with the same result on every system. */
inline double log2of(double x) {
  uint64_t b; std::memcpy(&b, &x, 8); const int e = int(b >> 52) - 1023; b = (b & 0xfffffffffffffull) | 0x3ff0000000000000ull; double m; std::memcpy(&m, &b, 8);
  const double z = (m - 1.4142135623730951) / (m + 1.4142135623730951), q = z * z;
  return e + .5 + z * (2.8853904 + q * (.9618 + q * .5958));
}
inline void between(double x, const double* p, int n, int& low, double& part) {      // on a logarithmic scale
  if (x <= p[0]) { low = 0; part = 0; return; }
  if (x >= p[n - 1]) { low = n - 2; part = 1; return; }
  low = 0; while (x >= p[low + 1]) low++;
  part = p[low] <= 0 ? x / p[low + 1] : std::min(1., std::max(0., (log2of(x) - log2of(p[low])) / (log2of(p[low + 1]) - log2of(p[low]))));
}

inline Spot situation(const Table& t, const uint8_t* texture) {      // texture[street - 1]
  const int p = t.actor; const unsigned me = 1u << p, l = t.live(), others = l & ~me; Spot s;
  const auto add = [&](int at, double share) { if (share > 0) { s.at[s.n] = at; s.share[s.n++] = float(share); } };
  const int waiting = bits(t.pending & ~me), role = t.raised & me ? 2 : t.called & me ? 1 : 0;
  if (t.street == 0) {
    int richest = 0; for (int i = 0; i < SEATS; i++) if (others >> i & 1) richest = std::max(richest, t.stack[i] + t.bet[i]);
    const int mine = t.stack[p] + t.bet[p], rival = t.raises ? t.stack[t.aggressor] + t.bet[t.aggressor] : richest, eff = std::min(mine, rival);
    const int closed = !t.raises ? 0 : !t.legal().canRaise ? 2 : t.stack[t.aggressor] == 0 || t.stack[p] <= t.currentBet - t.bet[p] ? 1 : 0;      // 1: the raiser is all-in, 2: only call or fold is left
    const auto after = [&](int i) { return t.next(t.dealer, me | 1u << i) == i; };        // seat i acts before us from the flop on
    int spot;
    if (t.raises == 0) {
      bool last = true; for (int i = 0; i < SEATS; i++) if (others >> i & 1) last &= after(i);
      spot = (std::min(waiting, 7) * 3 + std::min<int>(t.callers, 2)) * 2 + last;         // with two players the small blind acts last after the flop, with more it acts first
    } else if (t.raises == 1) {
      const int open = t.opened <= 1 ? 0 : t.opened == 2 ? 1 : t.opened <= 4 ? 2 : 3, size = closed ? 1 + closed : t.currentBet > 2.7 * t.unit ? 1 : 0;
      const bool blind = open == 0 ? after(t.aggressor) : t.bet[p] > 0 && role == 0;      // against a raise of a blind: whether we act after it
      spot = ONE + ((((open * 3 + std::min<int>(t.callers, 2)) * 4 + std::min(waiting, 3)) * 2 + blind) * 2 + (role != 0)) * 4 + size;
    } else if (t.raises == 2) spot = TWO + ((((role * 2 + after(t.aggressor)) * 2 + (t.callers > 0)) * 3 + std::min(waiting, 2)) * 3 + closed) * 2 + (t.opened > 3);
    else spot = MORE + (((role * 2 + (t.callers > 0)) * 2 + (waiting > 0)) * 3 + closed) * 2 + (t.raises > 3);
    int low; double part; between(double(eff) / t.unit, DEPTH, DEPTHS, low, part);
    const double extra = std::min(1., double(t.extra) / t.unit / .9);
    for (int d = 0; d < 2; d++) for (int a = 0; a < 2; a++) add((spot * DEPTHS + low + d) * 2 + a, (d ? part : 1 - part) * (a ? extra : 1 - extra));
    return s;
  }
  const int rivals = std::min(bits(others), 3) - 1, pot = t.pot(p), need = std::min(t.stack[p], std::max(0, t.currentBet - t.bet[p]));
  int after = 0, most = 0; const unsigned can = t.able() & ~me;
  for (int i = t.next(t.dealer, 0xff), k = 0, passed = 0; k < SEATS; k++, i = (i + 1) % SEATS) { if (i == p) passed = 1; else if (can >> i & 1) after += passed; }
  for (int i = 0; i < SEATS; i++) if (others >> i & 1) most = std::max(most, t.stack[i] + t.bet[i]);
  const int place = rivals == 0 ? std::min(after, 1) : 2 + (rivals - 1) * 3 + std::min(after, 2);
  const double price = double(need) / (pot + need), room = std::max(0, std::min(t.stack[p] - need, most - t.currentBet)) / double(pot + need);
  const int facing = need == 0 ? 0 : t.raises <= 1 ? (price <= .225 ? 1 : price <= .31 ? 2 : 3) : t.raises == 2 ? (price <= .31 ? 4 : 5) : 6;
  const int lead = t.lastAggressor == p ? 0 : t.lastAggressor >= 0 && (l >> t.lastAggressor & 1) ? 1 : 2;
  const int made = t.preRaises == 0 ? 0 : t.preRaises == 1 ? (t.opened <= 2 ? 1 : t.opened <= 4 ? 2 : 3) : t.opened <= 3 ? 4 : 5;      // a raise with few players behind means more hands
  const int spot = ((((place * 7 + facing) * 3 + lead) * POTS + made) * 3 + texture[t.street - 1]) * 2 + (rivals > 0 && t.callers > 0);
  const int part = t.street == 1 ? 0 : t.street == 2 ? 1 + std::min<int>(t.betRounds, 1) : 3 + std::min<int>(t.betRounds, 2);
  int low; double x; between(room, ROOM, PRICES, low, x);
  if (room < .05) { low = 0; x = 0; } else if (low == 0) { low = 1; x = 0; }              // "nothing behind" is a situation of its own
  const int base = PRE + part * POST + spot * PRICES;
  add(base + low, 1 - x); if (x > 0) add(base + low + 1, x);
  return s;
}

/** Whether all-in is among the choices of a situation. With deep stacks it is only in answer to a second raise. */
inline bool shoves(int s) {
  if (s < PRE) { const int spot = s / 2 / DEPTHS, deep = s / 2 % DEPTHS; return deep <= (spot < ONE ? 11 : spot < TWO ? 13 : DEPTHS); }      // up to 42, 90 big blinds
  const int x = (s - PRE) % POST; return x % PRICES <= 5 || x / PRICES / (3 * POTS * 3 * 2) % 7 > 3;                                           // up to three pots
}
inline Options options(const Table& t, const Spot& s) { bool shove = false; for (int i = 0; i < s.n; i++) shove |= shoves(s.at[i]); return options(t, shove); }

}   // namespace em540
