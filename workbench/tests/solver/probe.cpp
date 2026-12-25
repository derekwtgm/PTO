// Lets the tests look into the table rules and the card evaluation of the live solver 5.40. Reads lines, answers lines.
//   E card*7                                                        -> strength
//   H seats button sb bb ante kind(0 each, 1 big blind) straddle chips*8 cards*16(-1) board*5 n (action to)*n
//        -> before each action: street actor pot currentBet canCheck callAmount canRaise minRaiseTo maxRaiseTo | chips and bets of all seats ; at the end: "end" and what each seat gets back
//   G boards seed  -> compares the fast grouping of single hands with the full ranking of a board: hands compared, differences
//   S hands seed   -> plays random hands and checks how their situations are described: decisions, errors, different situations, decisions with other choices than usual in their situation, decisions with chips in the pot that the player to act cannot win
//   L hands seed straddle <live540.dat>   -> plays hands after the learned strategy: decisions before the flop, how many of them it has no answer for
//   C stack <live540.dat>                 -> the first of six players goes all-in, the second calls: the per mille of all hands that the third believes the caller can hold
//   V stack raise <live540.dat>           -> the last of six players raises to so many big blinds: percent of all hands with which the big blind goes all-in, and the share of all-in with seven two
//   P chips*8 prizes*8                    -> the expected prize of every seat, all asked from the same table of prizes
//   U chips*8 prizes*8 seat               -> what one chip more is worth to this seat
//   Q calm small                          -> shares of a choice that is worth 40 chips less and of the best one, with this strictness
//   W <live540.dat>                       -> an opponent who can hold every hand that the visible cards leave possible: per mille of all hands, before the flop, on flop, turn and river
//   N stack <live540.dat>                 -> the first of six players goes all-in: with how many of the 169 hands the second meets something never learned, and how often the best estimate then does not get the largest share
#include <iostream>
#include <map>
#include <set>
#include "../../solver/live540.hpp"
using namespace em540;

static void grouping(int n, uint64_t seed) {
  Rng r(seed); Scratch w; std::vector<uint8_t> g(COMBOS); long all = 0, wrong = 0; Ranker k;
  for (int i = 0; i < n; i++) for (int cards = 4; cards <= 5; cards++) {
    uint8_t c[5]; uint64_t used = 0; const int suits = i % 3 == 0 ? 2 : 4;      // every third board from two suits only: many flushes
    for (int j = 0; j < cards; j++) { int x; do x = r.below(13) * 4 + r.below(suits); while (used >> x & 1); used |= 1ull << x; c[j] = uint8_t(x); }
    Board b; b.set(c, cards); groups(b, w, g.data()); k.set(b);
    for (int h = 0; h < COMBOS; h++) if (g[h] != 255) { all++; wrong += k.group(b, T.first[h], T.second[h]) != g[h]; }
  }
  std::cout << all << " " << wrong << "\n";
}

static void situations(int n, uint64_t seed) {
  const std::vector<int32_t> nothing(SITUATIONS, -1); Policy blank; blank.index = nothing.data(); const Strategy rule(blank);      // what it does where nothing was learned
  Rng r(seed); long decisions = 0, wrong = 0, other = 0, beyond = 0; std::set<int> seen; std::map<int, std::array<int, 32>> masks;
  for (int i = 0; i < n; i++) {
    int chips[SEATS] = {}; const int seats = 2 + r.below(7); for (int s = 0; s < seats; s++) chips[s] = 1 + int(100 * std::pow(300., r.real()));
    Stakes k; const int x = r.below(4); k.ante = x == 0 ? 10 : x == 1 ? 0 : 100; k.bigBlindAnte = x > 1; k.straddle = x == 3 ? 200 : 0;
    Table t; if (!t.start(chips, r.below(seats), k)) { wrong++; continue; }
    const uint8_t texture[3] = { uint8_t(r.below(3)), uint8_t(r.below(3)), uint8_t(r.below(3)) };
    while (!t.over) {
      const Spot s = situation(t, texture); const Options o = options(t, s); const Legal l = t.legal(); double sum = 0; decisions++; masks[s.at[0]][options(t, shoves(s.at[0])).mask]++;
      Table u = t; u.act(CALL, 0); uint32_t best[SEATS]; double takes[SEATS]; for (int z = 0; z < SEATS; z++) best[z] = z == t.actor ? 2 : 1; u.settle(best, takes);      // calls and has the best hand: what it gets is its pot
      if (std::abs(takes[t.actor] - l.callAmount - t.pot(t.actor)) > 1e-6) wrong++; beyond += t.pot(t.actor) < t.pot();
      const int from = t.street == 0 ? 0 : t.street == 1 ? PRE : t.street == 2 ? PRE + POST : PRE + POST * 3, to = t.street == 0 ? PRE : t.street == 1 ? PRE + POST : t.street == 2 ? PRE + POST * 3 : SITUATIONS;
      for (int j = 0; j < s.n; j++) { sum += s.share[j]; seen.insert(s.at[j]); if (s.at[j] < from || s.at[j] >= to || !(s.share[j] > 0)) wrong++; }
      if (s.n < 1 || std::abs(sum - 1) > 1e-5 || !((o.mask | o.rare) >> CALL & 1) || (o.mask >> FOLD & 1) == l.canCheck) wrong++;
      for (int a = SMALL; a <= ALLIN; a++) if (o.mask >> a & 1) { if (!l.canRaise || o.to[a] <= t.currentBet || o.to[a] > l.maxRaiseTo || (o.to[a] < l.minRaiseTo && o.to[a] != l.maxRaiseTo)) wrong++; if (a > SMALL && (o.mask >> (a - 1) & 1) && a - 1 >= SMALL && o.to[a] < o.to[a - 1]) wrong++; }
      if (l.canRaise && !(o.mask >> SMALL)) wrong++;
      const Spot k = asked(t, texture); const Options live = options(t, k); float p[ACTIONS]; sum = 0;      // the same in the live mode, and what it does where nothing was learned
      for (int j = 0; j < k.n; j++) { sum += k.share[j]; if (k.at[j] < from || k.at[j] >= to) wrong++; }
      if (std::abs(sum - 1) > 1e-5 || rule.shares(k, live, r.below(handsIn(k.at[0])), double(l.callAmount) / (t.pot(t.actor) + l.callAmount), p)) wrong++;
      for (int a = 0; a < ACTIONS; a++) if (p[a] > 0 && !(live.mask >> a & 1)) wrong++;
      int a; do a = r.below(ACTIONS); while (!(o.mask >> a & 1));
      if (a == FOLD && r.below(2)) a = CALL;
      t.act(Action(a), o.to[a] && r.below(8) == 0 ? l.maxRaiseTo : o.to[a]);      // sometimes all chips, also more than anybody can match
    }
    double won[SEATS]; uint32_t score[SEATS]; for (uint32_t& z : score) z = 1 + uint32_t(r.below(3)); t.settle(score, won);
    double paid = 0; int brought = 0, left = 0; for (int s = 0; s < SEATS; s++) { paid += won[s]; brought += chips[s]; left += t.stack[s]; if (t.stack[s] < 0) wrong++; }
    if (std::abs(paid + left - brought) > 1e-6) wrong++;
  }
  for (const auto& m : masks) { int all = 0, most = 0; for (int x : m.second) { all += x; most = std::max(most, x); } other += all - most; }
  std::cout << decisions << " " << wrong << " " << seen.size() << " " << other << " " << beyond << "\n";
}

static void learned(int n, uint64_t seed, int straddle, const std::string& file) {
  Policy policy; if (!policy.open(file.c_str())) { std::cout << "no file\n"; return; }
  const Strategy strategy(policy); Rng r(seed); long decisions = 0, none = 0; const uint8_t texture[3] = {};
  for (int i = 0; i < n; i++) {
    int chips[SEATS] = {}, cards[52]; for (int c = 0; c < 52; c++) cards[c] = c; for (int c = 0; c < 16; c++) std::swap(cards[c], cards[c + r.below(52 - c)]);
    const int seats = 2 + r.below(7), stack = int(1000 * std::pow(20., r.real())); for (int s = 0; s < seats; s++) chips[s] = stack;
    Table t; t.start(chips, r.below(seats), Stakes{ 50, 100, 0, false, straddle });
    while (!t.over && t.street == 0) {
      const Spot s = asked(t, texture); const Options o = options(t, s); const Legal l = t.legal(); const int p = t.actor; float x[ACTIONS];
      decisions++; none += !strategy.shares(s, o, T.pre[T.combo[cards[2 * p]][cards[2 * p + 1]]], double(l.callAmount) / (t.pot() + l.callAmount), x);
      double u = r.real(); int a = CALL; for (int k = 0; k < ACTIONS; k++) if (o.mask >> k & 1) { a = k; if (u < x[k]) break; u -= x[k]; }
      t.act(Action(a), o.to[a]);
    }
  }
  std::cout << decisions << " " << none << "\n";
}

static void caller(int stack, const std::string& file) {
  Policy policy; if (!policy.open(file.c_str())) { std::cout << "no file\n"; return; }
  const Strategy strategy(policy); Question q; for (int i = 0; i < 6; i++) q.chips[i] = stack * 100; q.stakes.ante = 0; q.seat = 5; q.card[0] = 33; q.card[1] = 32; q.steps = { { 2, stack * 100 }, { 1, 0 } };
  Tuning plain; plain.rollouts = false; Live g(strategy, plain, q); if (!g.replay()) std::cout << g.wrong << "\n"; else std::cout << g.decide().assumed[4] << "\n";
}

static void prizes() {
  static Prizes p; int chips[SEATS]; double prize[SEATS]; for (int& c : chips) std::cin >> c;
  for (double& x : prize) std::cin >> x;
  if (std::memcmp(prize, p.prize, sizeof prize)) { p = Prizes{}; std::memcpy(p.prize, prize, sizeof prize); }      // the same prizes: what is remembered must fit the next table too
  for (int i = 0; i < SEATS; i++) if (p.prize[i] > 0) p.places = i + 1;
  for (int i = 0; i < SEATS; i++) std::cout << (chips[i] ? p.value(chips, chips, i) : 0) << (i < SEATS - 1 ? " " : "\n");
}

static void strict() {      // the best choice keeps its share however strict the setting is
  Tuning u; std::cin >> u.calm >> u.small; u.noise = 0; std::vector<Choice> c{ { "fold", 0, 0, 0, .5f, 0, false, 40, 0 }, { "call", 0, 40, 0, .5f, 0, false, 0, 0 } }; double x[2]; Live::weigh(u, c, 2, 500, 100, x); std::cout << x[0] << " " << x[1] << "\n";
}

static void chip() {
  const Policy policy; const Strategy rule(policy); Question q; for (int& c : q.chips) std::cin >> c;
  for (double& p : q.prize) std::cin >> p;
  std::cin >> q.seat; Live g(rule, Tuning{}, q); g.money = true; for (int i = 0; i < SEATS; i++) { g.prizes.prize[i] = q.prize[i]; if (q.prize[i] > 0) g.prizes.places = i + 1; }
  std::cout << std::setprecision(9) << g.worth() << "\n";
}

static void anything(const std::string& file) {
  Policy policy; if (!policy.open(file.c_str())) { std::cout << "no file\n"; return; }
  const Strategy rule(policy); const int board[5] = { 0, 5, 10, 15, 20 };
  for (int n : { 0, 3, 4, 5 }) {
    Question q; q.chips[0] = q.chips[1] = 2500; q.seat = 1; q.dealer = 0; q.card[0] = 51; q.card[1] = 46; q.n = n; std::copy(board, board + 5, q.board); q.steps = { { 1, 0 } };
    for (int street = 3; street <= n; street++) q.steps.insert(q.steps.end(), { { 1, 0 }, { 1, 0 } });
    if (n) q.steps.pop_back();      // after the flop the big blind acts first
    Live g(rule, Tuning{}, q); if (!g.replay()) { std::cout << g.wrong << "\n"; return; }
    for (int h = 0; h < COMBOS; h++) g.range[0][h] = g.dead & (1ull << T.first[h] | 1ull << T.second[h]) ? 0 : 1;
    std::cout << g.width(0) << (n < 5 ? " " : "\n");
  }
}

static void never(int stack, const std::string& file) {
  Policy policy; if (!policy.open(file.c_str())) { std::cout << "no file\n"; return; }
  const Strategy strategy(policy); Tuning quick; quick.first = quick.most = 1024; int hands = 0, wrong = 0; std::set<int> seen;
  for (int h = 0; h < COMBOS; h++) if (seen.insert(T.pre[h]).second) {
    Question q; for (int i = 0; i < 6; i++) q.chips[i] = stack * 100; q.stakes.ante = 0; q.seat = 4; q.card[0] = T.first[h]; q.card[1] = T.second[h]; q.steps = { { 2, stack * 100 } };
    Live g(strategy, quick, q); if (!g.replay()) { std::cout << g.wrong << "\n"; return; }
    const Answer a = g.decide(); if (a.learned) continue;
    const Choice *best = &a.choices[0], *most = best; for (const Choice& c : a.choices) { if (c.value > best->value) best = &c; if (c.share > most->share) most = &c; }
    hands++; wrong += best->share < most->share;
  }
  std::cout << hands << " " << wrong << "\n";
}

static void huge(int stack, int to, const std::string& file) {
  Policy policy; if (!policy.open(file.c_str())) { std::cout << "no file\n"; return; }
  const Strategy strategy(policy); Tuning quick; quick.first = quick.most = 1024; double all = 0, worst = 0; std::map<int, std::pair<int, int>> kinds;
  for (int h = 0; h < COMBOS; h++) { auto& k = kinds[T.pre[h]]; k.first = h; k.second++; }
  for (const auto& [kind, k] : kinds) {
    Question q; for (int i = 0; i < 6; i++) q.chips[i] = stack * 100; q.stakes.ante = 0; q.seat = 2; q.card[0] = T.first[k.first]; q.card[1] = T.second[k.first]; q.steps = { { 0, 0 }, { 0, 0 }, { 0, 0 }, { 2, to * 100 }, { 0, 0 } };
    Live g(strategy, quick, q); if (!g.replay()) { std::cout << g.wrong << "\n"; return; }
    const Answer a = g.decide(); double share = 0; for (const Choice& c : a.choices) if (c.amount == stack * 100) share += c.share / 10.;
    all += share * k.second / COMBOS; if (kind == 5) worst = share;      // 5: seven two of different suits
  }
  std::cout << all << " " << worst << "\n";
}

int main() {
  std::ios::sync_with_stdio(false); char kind;
  while (std::cin >> kind) {
    if (kind == 'L' || kind == 'C' || kind == 'V' || kind == 'N') {
      int n, more = 0; uint64_t seed = 0; std::string file; std::cin >> n; if (kind == 'L') std::cin >> seed; if (kind == 'L' || kind == 'V') std::cin >> more; std::getline(std::cin >> std::ws, file);
      kind == 'L' ? learned(n, seed, more, file) : kind == 'C' ? caller(n, file) : kind == 'V' ? huge(n, more, file) : never(n, file); continue;
    }
    if (kind == 'P') { prizes(); continue; }
    if (kind == 'U') { chip(); continue; }
    if (kind == 'Q') { strict(); continue; }
    if (kind == 'W') { std::string file; std::getline(std::cin >> std::ws, file); anything(file); continue; }
    if (kind == 'G' || kind == 'S') { int n; uint64_t seed; std::cin >> n >> seed; kind == 'G' ? grouping(n, seed) : situations(n, seed); continue; }
    if (kind == 'E') { Board b; int c[7]; for (int& x : c) std::cin >> x; uint8_t u[5]; for (int i = 0; i < 5; i++) u[i] = uint8_t(c[i + 2]); b.set(u, 5); std::cout << b.of(c[0], c[1]) << "\n"; continue; }
    int seats, button, anteKind, chips[8], card[16], board[5], n; Stakes k; std::cin >> seats >> button >> k.sb >> k.bb >> k.ante >> anteKind >> k.straddle; k.bigBlindAnte = anteKind == 1;
    for (int& x : chips) std::cin >> x;
    for (int& x : card) std::cin >> x;
    for (int& x : board) std::cin >> x;
    std::cin >> n; Table t; std::cout << (t.start(chips, button, k) ? "" : "refused ");
    for (int i = 0; i < n; i++) {
      int a, to; std::cin >> a >> to; if (t.over) { std::cout << "over-early "; continue; }
      const Legal l = t.legal();
      std::cout << int(t.street) << " " << int(t.actor) << " " << t.pot() << " " << t.currentBet << " " << l.canCheck << " " << l.callAmount << " " << l.canRaise << " " << l.minRaiseTo << " " << l.maxRaiseTo;
      for (int s = 0; s < 8; s++) std::cout << " " << t.stack[s] << " " << t.bet[s];
      std::cout << " | "; t.act(Action(a), to);
    }
    if (!t.over) std::cout << "still " << int(t.actor);
    else {
      uint32_t score[8] = {}; Board b; uint8_t u[5]; for (int i = 0; i < 5; i++) u[i] = uint8_t(board[i]); b.set(u, 5);
      for (int i = 0; i < seats; i++) if (card[2 * i] >= 0) score[i] = b.of(card[2 * i], card[2 * i + 1]);
      double won[8]; t.settle(score, won); std::cout << "end " << int(t.over); for (double x : won) std::cout << " " << x;
    }
    std::cout << "\n";
  }
}
