// EightMax 5.41, live solver: how a situation is described and which choices the strategy knows there.
// Cards, strengths and the rules of the table are those of 5.40 (game540.hpp), unchanged. Shared by learning (learn541.hpp) and playing (live541.hpp).
#pragma once
#include "game540.hpp"
namespace em541 {
using em540::SEATS; using em540::COMBOS; using em540::T; using em540::Rng; using em540::bits; using em540::Stakes; using em540::Legal; using em540::Board; using em540::log2of;

constexpr int ACTIONS = 6;
enum Action : uint8_t { FOLD = 0, CALL = 1, R1 = 2, R2 = 3, R3 = 4, ALLIN = 5 };      // CALL is also "check"; R1 < R2 < R3: three sizes of a bet or raise

/** The table of 5.40, which also remembers who bet last before the round that has just ended, and how much was in the middle when the flop came. */
struct Table : em540::Table {
  int8_t older = -1; int atFlop = 0;
  bool start(const int* chips, int button, const Stakes& k) { older = -1; atFlop = 0; return em540::Table::start(chips, button, k); }
  void act(int a, int to) {
    const int s = street, last = lastAggressor; em540::Table::act(a == FOLD ? em540::FOLD : a == CALL ? em540::CALL : em540::SMALL, to);
    if (street != s) { if (last >= 0) older = int8_t(last); if (s == 0) { atFlop = 0; for (int x : total) atFlop += x; } }
  }
  /** How many times as much as at the flop was in the middle when this round began. */
  double grown() const { int x = 0; for (int i = 0; i < SEATS; i++) x += total[i] - bet[i]; return atFlop > 0 ? double(x) / atFlop : 1; }
};

// ---------------------------------------------------------------- groups of hands and kinds of boards

constexpr int CLASSES = 169, GROUPS = 64, LEVELS = 16, RIVER_LEVELS = 48, TEXTURES = 12;
constexpr float ABOVE[LEVELS] = { .004f, .010f, .020f, .035f, .055f, .080f, .110f, .145f, .185f, .235f, .295f, .37f, .46f, .58f, .75f, 2.f };                 // flop and turn: share of better hands
constexpr float ABOVE_RIVER[RIVER_LEVELS] = { .001f, .0025f, .0045f, .007f, .010f, .014f, .018f, .023f, .029f, .036f, .044f, .053f, .063f, .074f, .086f, .099f, .113f, .128f, .144f, .161f, .179f, .198f, .218f, .239f,
  .261f, .284f, .308f, .333f, .359f, .386f, .414f, .443f, .473f, .504f, .536f, .569f, .603f, .638f, .674f, .710f, .746f, .782f, .818f, .853f, .887f, .92f, .955f, 2.f };
constexpr float ABOVE_BLOCK[16] = { .22f, .26f, .30f, .34f, .39f, .44f, .49f, .55f, .61f, .67f, .73f, .79f, .85f, .90f, .95f, 2.f };                         // the same for hands that hold a high card of the suit of a possible flush
inline int level(float better) { int l = 0; while (better > ABOVE[l]) l++; return l; }
inline int levelRiver(float better, bool block) { int l = 0; if (block && better > .179f) { while (better > ABOVE_BLOCK[l]) l++; return RIVER_LEVELS + l; } while (better > ABOVE_RIVER[l]) l++; return l; }

/** On the river: the suit of which three cards lie on the board, or -1. */
inline int flushSuit(const Board& b) { for (int k = 0; k < 4; k++) if (bits(b.suit[k]) == 3) return k; return -1; }
/** The hand has no flush, but one card that the best flushes need: the best or the second best card of the suit that is not on the board. */
inline bool blocks(const Board& b, int suit, int x, int y) {
  if (suit < 0) return false; const bool a = (x & 3) == suit, c = (y & 3) == suit; if (a == c) return false;
  int higher = 0; for (int i = ((a ? x : y) >> 2) + 1; i < 13; i++) higher += !(b.suit[suit] >> i & 1); return higher < 2;
}
/** 0..11: highest card (ace, king or queen, lower) x form (dry, a pair, some draws, many draws or a flush with one card). */
inline int texture(const Board& b) {
  unsigned any = 0, pair = 0; int most = 0; for (int k = 0; k < 4; k++) { pair |= any & b.suit[k]; any |= b.suit[k]; most = std::max(most, bits(b.suit[k])); }
  const unsigned w = any << 1 | (any >> 12 & 1); int run = 0; for (int i = 0; i <= 9; i++) run = std::max(run, bits(w >> i & 31));
  const int top = 31 - __builtin_clz(any), hi = top == 12 ? 0 : top >= 10 ? 1 : 2; int form;
  if (b.n == 3) form = most == 3 ? 3 : pair ? 1 : most == 2 && run == 3 ? 3 : most == 2 || run == 3 ? 2 : 0;
  else form = most >= 4 ? 3 : most == 3 || run >= 4 ? 2 : pair ? 1 : 0;
  return hi * 4 + form;
}

/** Flop and turn: strength that also counts how the hand develops (mean of the squared strength over all cards that can still come). That takes too long during play,
 *  so it is calculated once for all 1,755 kinds of flop and 16,432 kinds of turn and stored: 4 bits for each hand. Kinds: boards that differ only in the names of the suits. */
constexpr int FLOPS = 1755, TURNS = 16432, FLOP_SETS = 22100, TURN_SETS = 270725, LINE = 663;
struct Shape { const uint8_t* line = nullptr; const uint8_t* suit = nullptr; };                    // the stored line, and which change of suits leads there
struct Strengths {
  const uint16_t* flopRow = nullptr; const uint16_t* turnRow = nullptr; const uint8_t* flop = nullptr; const uint8_t* turn = nullptr;
  static int moved(int c, const uint8_t* s) { return (c & ~3) | s[c & 3]; }
  /** Number of a set of 3 or 4 cards. */
  static int index(const uint8_t* card, int n) {
    int a = card[0], b = card[1], c = card[2], d = n > 3 ? card[3] : -1;
    if (a < b) std::swap(a, b); if (n > 3 && c < d) std::swap(c, d); if (a < c) std::swap(a, c); if (n > 3 && b < d) std::swap(b, d); if (b < c) std::swap(b, c);
    if (n == 3) { return a * (a - 1) * (a - 2) / 6 + b * (b - 1) / 2 + c; }
    return a * (a - 1) * (a - 2) / 6 * (a - 3) / 4 + b * (b - 1) * (b - 2) / 6 + c * (c - 1) / 2 + d;
  }
  /** The smallest number among the 24 ways to rename the suits, and the way. */
  static int smallest(const uint8_t* card, int n, const uint8_t*& way) {
    int best = 1 << 30; const auto* s = em540::Flops::suits();
    for (int p = 0; p < 24; p++) { uint8_t c[4]; for (int i = 0; i < n; i++) c[i] = uint8_t(moved(card[i], s[p])); const int k = index(c, n); if (k < best) { best = k; way = s[p]; } }
    return best;
  }
  Shape shape(const uint8_t* card, int n) const { Shape s; const int k = smallest(card, n, s.suit); s.line = n == 3 ? flop + size_t(flopRow[k]) * LINE : turn + size_t(turnRow[k]) * LINE; return s; }
  static int levelOf(const Shape& s, int x, int y) { const int c = T.combo[moved(x, s.suit)][moved(y, s.suit)]; return s.line[c >> 1] >> (c & 1 ? 4 : 0) & 15; }
};

// ---------------------------------------------------------------- situations: many similar ones share one strategy

// How deep the stacks are decides nearly everything, and a strategy that is the average of several depths fits none of them: learned for 1 to 320 big blinds together, the best answer to it won 41 big blinds
// per 100 hands with two players and 25 big blinds; learned near that depth only, 10. So each depth of this list is learned by itself, and a depth between two of them is mixed from both.
constexpr int DEPTHS = 19, OPENS = 5, ROOMS = 12, ANTES = 3;
constexpr double DEPTH[DEPTHS] = { 1, 1.6, 2.4, 3.4, 4.7, 6.3, 8, 10, 12.5, 16, 20, 25, 32, 40, 50, 70, 100, 160, 300 };      // chips of the smaller stack when the hand began, in big blinds; the first one: too few to raise
constexpr int DEEPS = 14, MORE_DEEPS = 4;                                                                                       // after the flop: the same depths, the smallest ones together; more coarsely with several players
constexpr int8_t DEEP[DEPTHS] = { 0, 0, 0, 0, 0, 1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13 }, MORE_DEEP[DEPTHS] = { 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 3 };
constexpr double ANTE[ANTES] = { 0, .2, .9 };                                                                                    // all antes together, in big blinds
constexpr double OPEN[OPENS] = { 2.1, 3, 4.5, 7, 12 };                                                                          // size of the first raise, in big blinds
constexpr double PRICE2[4] = { .25, .315, .375, .44 }, PRICE3[3] = { .25, .31, .40 };                                          // price of a call after the second and third raise: call / (pot + call)
constexpr double ROOM[ROOMS] = { 0, .25, .6, 1.1, 1.8, 3, 5, 9, 13, 18, 26, 40 };                                               // chips behind in relation to the pot
constexpr double BET[4] = { .2, .3, .375, .44 }, RAISE[2] = { .28, .36 };                                                       // after the flop: price of a bet (a third, three quarters, one and a half, more than three pots) and of a raise
constexpr int LIMP = 48, ONCE = 6 * 3 * 5 * 3 * 2 * (OPENS + 2), TWICE = 3 * 2 * 2 * 3 * 5 * 6, THRICE = 3 * 2 * 2 * 2 * 4 * 5, LATER = 3 * 2 * 2 * 2 * 3 * 4;
constexpr int PRE_SPOTS = LIMP + ONCE + TWICE + THRICE + LATER, PRE_CHIPS = PRE_SPOTS * DEPTHS * ANTES, PRE_RISKS = 7, PRE = PRE_CHIPS * PRE_RISKS;
// After the flop: two players left (most of the hands, described finely) and several (coarsely).
constexpr int FACING = 8, TWO_PARTS = 12, TWO_PLACES = 2, TWO_LEADS = 5, TWO_POTS = 15, MORE_PARTS = 6, MORE_PLACES = 12, MORE_LEADS = 3, MORE_POTS = 4, FORMS = TEXTURES * ROOMS, RIVER_TWO = 5, RIVER_MORE = 3;      // from these parts on it is the river
constexpr int TWO_KIND = TWO_PARTS * TWO_PLACES * FACING * TWO_LEADS * TWO_POTS * FORMS, POST_TWO = TWO_KIND * DEEPS, MORE_KIND = MORE_PARTS * MORE_PLACES * FACING * MORE_LEADS * MORE_POTS * FORMS, POST_MORE = MORE_KIND * MORE_DEEPS;
constexpr int POST_CHIPS = POST_TWO + POST_MORE, POST_RISKS = 3, POST = POST_CHIPS * POST_RISKS;
constexpr int SITUATIONS = PRE + POST;
constexpr int groupsIn(int s) { return s < PRE ? CLASSES : GROUPS; }

/** With prize money a lost chip costs more than a won chip brings. Risk: base-2 logarithm of that relation (the bubble factor) for each player against each other one, when they play for all
 *  the chips of the smaller stack. 0 means that only chips count. The strategy for chips (risk class 0) and the one for prize money are learned apart. */
struct Risk { float of[SEATS][SEATS] = {}; };
constexpr double OWN[3] = { .1375, .678, 1.585 }, RIVAL[2] = { .1375, 1 }, OWN_POST[2] = { .263, 1.1375 };                    // factors 1.1, 1.6, 3; 1.1, 2; 1.2, 2.2

/** A situation lies between fixed points in up to five directions (size, chips behind or antes, depth, own risk, risk of the other): base is the lower end, each direction has a step and the share of its upper end. */
struct Spot {
  int base = 0, n = 0, deep = -1; struct { int step; float part; } way[5];      // deep: the direction of the depth
  void add(int step, double part) { if (part > 0) way[n++] = { step, float(part) }; }
  void depth(int step, double part) { if (part > 0) { deep = n; add(step, part); } }
  /** Only the nearer one of the two depths. After the flop it is learned like this and played as a mixture; before the flop both are a mixture (the trials stand in docs/records/6.14.md). */
  void nearer() { if (deep >= 0) way[deep].part = way[deep].part > .5f; }
  int pick(uint64_t z) const { int s = base; for (int i = 0; i < n; i++, z >>= 12) if (float(z & 4095) < way[i].part * 4096.f) s += way[i].step; return s; }
  template <class F> void each(F f) const { for (int m = 0; m < 1 << n; m++) { float x = 1; int s = base; for (int i = 0; i < n; i++) if (m >> i & 1) { x *= way[i].part; s += way[i].step; } else x *= 1 - way[i].part; f(s, x); } }
};

struct Points { int low = 0; double part = 0; };      // between two fixed points: the lower one, and the share of the upper one
inline Points points(double x, const double* p, int n) {      // on a logarithmic scale
  if (x <= p[0]) return { 0, 0 }; if (x >= p[n - 1]) return { n - 1, 0 };
  int low = 0; while (x >= p[low + 1]) low++;
  return { low, p[low] <= 0 ? x / p[low + 1] : std::min(1., std::max(0., (log2of(x) - log2of(p[low])) / (log2of(p[low + 1]) - log2of(p[low])))) };
}
/** The two nearest depths. Close to one of them (after an ante, for example) only that one counts. */
inline Points depthOf(double bb) { Points d = points(bb, DEPTH, DEPTHS); if (d.part > .96) d = { d.low + 1, 0 }; else if (d.part < .04) d.part = 0; return d; }
inline Points linear(double x, const double* p, int n) { if (x <= p[0]) return { 0, 0 }; if (x >= p[n - 1]) return { n - 1, 0 }; int low = 0; while (x >= p[low + 1]) low++; return { low, (x - p[low]) / (p[low + 1] - p[low]) }; }

inline Spot situation(const Table& t, const uint8_t* texture, const Risk* risk = nullptr) {      // texture[street - 1]
  const int p = t.actor; const unsigned me = 1u << p, l = t.live(), others = l & ~me; Spot s; const Legal g = t.legal();
  const bool pair = bits(t.in) == 2;      // Only two were dealt in: another game than the two blinds at a full table, who fight for a pot that all the others have left. The two are not mixed before the flop and on the flop (later the number does not say who raised before the flop).
  const int waiting = bits(t.pending & ~me), role = t.raised & me ? 2 : t.called & me ? 1 : 0; Points own, rival;
  const auto after = [&](int i) { return t.next(t.dealer, me | 1u << i) == i; };                 // seat i acts before us from the flop on
  if (risk) {      // against the one who has bet; when nobody has, the mean over all who are still in
    double a = 0, b = 0; int n = 0; const bool one = t.aggressor >= 0 && t.aggressor != p && (l >> t.aggressor & 1);
    for (int i = 0; i < SEATS; i++) if (one ? i == t.aggressor : others >> i & 1) { a += risk->of[p][i]; b += risk->of[i][p]; n++; }
    if (n) { a /= n; b /= n; } own = t.street ? linear(a, OWN_POST, 2) : linear(a, OWN, 3); rival = linear(b, RIVAL, 2);
  }
  if (t.street == 0) {
    int richest = 0; for (int i = 0; i < SEATS; i++) if (others >> i & 1) richest = std::max(richest, t.stack[i] + t.total[i]);
    const int eff = std::min(t.stack[p] + t.total[p], t.raises ? t.stack[t.aggressor] + t.total[t.aggressor] : richest);
    const int closed = !t.raises ? 0 : !g.canRaise ? 2 : t.stack[t.aggressor] == 0 ? 1 : 0;      // 1: the raiser is all-in, 2: only call or fold is left
    const double price = double(g.callAmount) / (t.pot(p) + g.callAmount); int spot; Points size;
    if (t.raises == 0) {
      bool last = true; for (int i = 0; i < SEATS; i++) if (others >> i & 1) last &= after(i);
      spot = ((g.canCheck ? 0 : std::clamp(waiting, 1, 7)) * 3 + (g.canCheck && pair ? 0 : std::min<int>(t.callers, 2))) * 2 + last;      // 0: the big blind may check. With two players the small blind acts last after the flop, with more it acts first
    } else if (t.raises == 1) {
      const int open = t.opened <= 3 ? t.opened : t.opened <= 5 ? 4 : 5, wait = waiting <= 2 ? waiting : waiting <= 4 ? 3 : 4, put = t.bet[p];
      const int seat = open <= 1 ? (pair ? 0 : after(t.aggressor) ? 2 : 1) : role ? 0 : put >= t.unit ? 2 : put > 0 ? 1 : 0;      // nothing paid, a small blind, a big blind; against a raise of a blind: whether we act after it
      if (closed) size = { OPENS + closed - 1, 0 }; else size = points(double(t.currentBet) / t.unit, OPEN, OPENS);
      spot = LIMP + (((((open * 3 + std::min<int>(t.callers, 2)) * 5 + wait) * 3 + seat) * 2 + (role != 0)) * (OPENS + 2)) + size.low;
    } else if (t.raises == 2) {
      if (closed) size = { 4 + closed - 1, 0 }; else size = points(price, PRICE2, 4);
      spot = LIMP + ONCE + ((((role * 2 + after(t.aggressor)) * 2 + (t.callers > 0)) * 3 + std::min(waiting, 2)) * 5 + (t.opened <= 2 ? t.opened : t.opened <= 4 ? 3 : 4)) * 6 + size.low;
    } else if (t.raises == 3) {
      if (closed) size = { 3 + closed - 1, 0 }; else size = points(price, PRICE3, 3);
      spot = LIMP + ONCE + TWICE + ((((role * 2 + after(t.aggressor)) * 2 + (t.callers > 0)) * 2 + (waiting > 0)) * 4 + (t.opened <= 1 ? t.opened : t.opened <= 3 ? 2 : 3)) * 5 + size.low;
    } else spot = LIMP + ONCE + TWICE + THRICE + ((((role * 2 + after(t.aggressor)) * 2 + (t.callers > 0)) * 2 + (waiting > 0)) * 3 + closed) * 4 + (t.opened <= 1) * 2 + (t.raises > 4);
    Points d = depthOf(double(eff) / t.unit); const Points ante = linear(double(t.extra) / t.unit, ANTE, ANTES); if (!t.raises && !g.canRaise) d = { 0, 0 }; else if (g.canRaise && d.low == 0) d = { 1, 0 };
    s.base = (spot * DEPTHS + d.low) * ANTES + ante.low; s.add(DEPTHS * ANTES, size.part); s.depth(ANTES, d.part); s.add(1, ante.part);
    if (risk) { s.base += (1 + own.low * 2 + rival.low) * PRE_CHIPS; s.add(2 * PRE_CHIPS, own.part); s.add(PRE_CHIPS, rival.part); }
    return s;
  }
  const int rivals = std::min(bits(others), 3) - 1, pot = t.pot(p), need = std::min(t.stack[p], std::max(0, t.currentBet - t.bet[p]));
  int behind = 0, most = 0; const unsigned can = t.able() & ~me;
  for (int i = t.next(t.dealer, 0xff), k = 0, passed = 0; k < SEATS; k++, i = (i + 1) % SEATS) { if (i == p) passed = 1; else if (can >> i & 1) behind += passed; }
  for (int i = 0; i < SEATS; i++) if (others >> i & 1) most = std::max(most, t.stack[i] + t.bet[i]);
  const int place = rivals == 0 ? std::min(behind, 1) : ((rivals - 1) * 3 + std::min(behind, 2)) * 2 + (need > 0 && t.callers > 0);
  const double price = double(need) / (pot + need), room = std::max(0, std::min(t.stack[p] - need, most - t.currentBet)) / double(pot + need);
  Points face; if (need) { if (t.raises <= 1) { face = points(price, BET, 4); face.low += 1; } else if (t.raises == 2) { face = points(price, RAISE, 2); face.low += 5; } else face.low = 7; }
  const int L = t.lastAggressor, O = t.older; const auto in = [&](int i) { return i >= 0 && (l >> i & 1); };
  const int lead = L == p ? 0 : in(L) ? 1 : L >= 0 || t.street == 1 ? 4 : O == p ? 2 : in(O) ? 3 : 4;      // who bet last in the round before: we, somebody who is still in; nobody, but before that we, or somebody; nobody
  // What happened before the flop says most about the hands that are still in: how often it was raised, and how many players were behind the first raiser (few: he raises with many hands).
  const int small = bits(t.in) == 2 ? t.dealer : t.next(t.dealer, t.in); const bool blinds = l == (1u << small | 1u << t.next(small, t.in));
  const int made = t.preRaises == 0 ? (pair ? 0 : blinds ? 1 : 2) : t.preRaises == 1 ? (t.opened <= 2 ? 3 + t.opened : t.opened <= 4 ? 6 : 7) : t.preRaises == 2 ? (t.opened <= 1 ? 8 + t.opened : t.opened <= 3 ? 10 : 11) : t.opened <= 1 ? 12 : t.opened <= 3 ? 13 : 14;
  int richest = 0; for (int i = 0; i < SEATS; i++) if (others >> i & 1) richest = std::max(richest, t.stack[i] + t.total[i]);
  const Points d = depthOf(double(std::min(t.stack[p] + t.total[p], richest)) / t.unit); const int next = std::min(DEPTHS - 1, d.low + 1); int deeper;      // deeper: the step to the next class of depth
  // The street, and how much was bet on the streets before: a call of small bets keeps other hands in than a call of big ones.
  const double g_ = t.grown(); const int part = t.street == 1 ? 0 : t.street == 2 ? (t.betRounds < 1 ? 1 : g_ < 2.05 ? 2 : g_ < 3.2 ? 3 : 4) : t.betRounds < 1 ? 5 : t.betRounds < 2 ? (g_ < 2.05 ? 6 : g_ < 3.2 ? 7 : 8) : g_ < 3.3 ? 9 : g_ < 7 ? 10 : 11;
  static constexpr int8_t FEW_PARTS[TWO_PARTS] = { 0, 1, 2, 2, 2, 3, 4, 4, 4, 5, 5, 5 }, FEW_LEADS[TWO_LEADS] = { 0, 1, 2, 1, 2 }, FEW_POTS[TWO_POTS] = { 0, 0, 0, 1, 1, 1, 2, 2, 3, 3, 3, 3, 3, 3, 3 };
  Points r = points(room, ROOM, ROOMS); if (room < .05 || !g.canRaise) r = { 0, 0 }; else if (r.low == 0) r = { 1, 0 };      // "nothing behind", or no raise is allowed: a situation of its own
  const int form = texture[t.street - 1] * ROOMS + r.low; int step;
  if (rivals == 0) { step = TWO_LEADS * TWO_POTS * FORMS; s.base = PRE + DEEP[d.low] * TWO_KIND + ((((part * TWO_PLACES + place) * FACING + face.low) * TWO_LEADS + lead) * TWO_POTS + made) * FORMS + form; deeper = (DEEP[next] - DEEP[d.low]) * TWO_KIND; }
  else { step = MORE_LEADS * MORE_POTS * FORMS; s.base = PRE + POST_TWO + MORE_DEEP[d.low] * MORE_KIND + ((((FEW_PARTS[part] * MORE_PLACES + place) * FACING + face.low) * MORE_LEADS + FEW_LEADS[lead]) * MORE_POTS + FEW_POTS[made]) * FORMS + form; deeper = (MORE_DEEP[next] - MORE_DEEP[d.low]) * MORE_KIND; }
  s.add(step, face.part); s.add(1, r.part); if (deeper) s.depth(deeper, d.part);
  if (risk) { s.base += (1 + own.low) * POST_CHIPS; s.add(POST_CHIPS, own.part); }
  return s;
}

// ---------------------------------------------------------------- the choices the strategy knows

/** The choices of a situation: one bit each. All hands and all tables of one situation have the same choices, or the strategy would learn a mixture that fits none of them. */
inline uint8_t choices(int s) {
  constexpr int F = 1 << FOLD, C = 1 << CALL, X = 1 << R1, Y = 1 << R2, Z = 1 << R3, A = 1 << ALLIN;
  if (s < PRE) {
    s %= PRE_CHIPS; int spot = s / ANTES / DEPTHS; const int depth = s / ANTES % DEPTHS; const double d = DEPTH[depth];
    if (spot < LIMP) { const int first = spot / 6 == 0 ? 0 : F; if (depth == 0) return uint8_t(first | C);
      return uint8_t(first | C | (d >= 4.7 ? X : 0) | (d >= 10 ? Y : 0) | (d >= 25 ? Z : 0) | (d <= 50 ? A : 0)); }
    spot -= LIMP; if (spot < ONCE) { const int size = spot % (OPENS + 2); if (size == OPENS + 1) return F | C; if (size == OPENS) return F | C | A;
      return uint8_t(F | C | (d >= 12.5 && size < 4 ? X : 0) | (d >= 32 && size < 4 ? Y : 0) | (d <= 100 || size >= 3 ? A : 0)); }
    spot -= ONCE; if (spot < TWICE) { const int size = spot % 6; if (size == 5) return F | C; if (size == 4) return F | C | A; return uint8_t(F | C | (d >= 32 ? X : 0) | (d >= 70 ? Y : 0) | A); }
    spot -= TWICE; if (spot < THRICE) { const int size = spot % 5; if (size == 4) return F | C; if (size == 3) return F | C | A; return uint8_t(F | C | (d >= 100 ? X : 0) | A); }
    spot -= THRICE; return spot / 4 % 3 == 2 ? F | C : F | C | A;
  }
  const int y = (s - PRE) % POST_CHIPS, k = y % ROOMS; const bool two = y < POST_TWO; const int x = two ? y % TWO_KIND : (y - POST_TWO) % MORE_KIND, step = two ? TWO_LEADS * TWO_POTS * FORMS : MORE_LEADS * MORE_POTS * FORMS;
  const int face = x / step % FACING, part = x / step / FACING / (two ? TWO_PLACES : MORE_PLACES); const bool river = part >= (two ? RIVER_TWO : RIVER_MORE);
  if (face == 0) return uint8_t(C | (k == 0 ? 0 : (k >= 2 ? X : 0) | (k >= 4 ? Y : 0) | (k >= 5 ? Z : 0) | (k <= 6 || (river && k == 7) ? A : 0)));
  if (k == 0) return F | C;
  if (face <= 4) return uint8_t(F | C | (k >= 4 ? X : 0) | (k >= 5 ? Y : 0) | (k <= 6 || (river && k == 7) ? A : 0));
  if (face <= 6) return uint8_t(F | C | (k >= 5 ? X : 0) | (k <= 7 ? A : 0));
  return F | C | A;
}

struct Options { uint8_t mask = 0; int to[ACTIONS] = {}; };      // to: the whole bet after a raise

/** The highest bet of the player to act that somebody can still match. */
inline int highest(const Table& t, const Legal& l) {
  int richest = 0; const unsigned others = t.able() & ~(1u << t.actor);
  for (int i = 0; i < SEATS; i++) if (others >> i & 1) richest = std::max(richest, t.stack[i] + t.bet[i]);
  return std::min(l.maxRaiseTo, std::max(l.minRaiseTo, richest));
}

/** The sizes at this table. A raise that takes most of the chips does not disappear, it becomes all-in: two choices can then be the same bet. */
inline Options options(const Table& t, uint8_t mask) {
  Options o; o.mask = mask; if (!(mask >> R1)) return o;
  const Legal l = t.legal(); const int p = t.actor, cap = highest(t, l), unit = std::max(1, t.bb / 20), pot = t.pot(p) + l.callAmount;
  const auto put = [&](int a, double to) { if (!(mask >> a & 1)) return; int x = to >= cap ? cap : std::max(int(to / unit + .5) * unit, l.minRaiseTo); if (x - t.bet[p] > .6 * (cap - t.bet[p])) x = cap; o.to[a] = x; };
  if (t.street == 0) {
    const double u = t.unit, bet = t.currentBet, n = t.callers; const bool late = t.raises && t.next(t.dealer, 1u << p | 1u << t.aggressor) != p;      // late: we act after the raiser from the flop on
    if (t.raises == 0) { const double more = t.bet[p] > 0 && t.bet[p] < t.unit && bits(t.in) > 2 ? .4 : 0, b = std::max(1., bet / u); put(R1, u * (2.1 * b + n + more)); put(R2, u * (3 * b + n + more)); put(R3, u * (4.5 * b + 1.5 * n)); }
    else if (t.raises == 1) { put(R1, bet * (late ? 2.6 : 3.2) + n * bet); put(R2, bet * (late ? 3.6 : 4.5) + n * bet); }
    else if (t.raises == 2) { put(R1, bet * 2.15 + n * bet * .5); put(R2, bet * 2.7 + n * bet * .5); }
    else put(R1, bet * 2.15 + n * bet * .5);
  } else if (t.currentBet == 0) { put(R1, pot * .33); put(R2, pot * .75); put(R3, pot * 1.5); }
  else { put(R1, t.currentBet + pot * .65); put(R2, t.currentBet + pot * 1.2); }
  if (mask >> ALLIN & 1) o.to[ALLIN] = cap;
  return o;
}

}   // namespace em541
