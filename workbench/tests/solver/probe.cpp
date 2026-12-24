// Lets the tests look into the table rules and the card evaluation of the live solver 5.40. Reads lines, answers lines.
//   E card*7                                                        -> strength
//   H seats button sb bb ante kind(0 each, 1 big blind) straddle chips*8 cards*16(-1) board*5 n (action to)*n
//        -> before each action: street actor pot currentBet canCheck callAmount canRaise minRaiseTo maxRaiseTo | chips and bets of all seats ; at the end: "end" and what each seat gets back
//   G boards seed  -> compares the fast grouping of single hands with the full ranking of a board: hands compared, differences
//   S hands seed   -> plays random hands and checks how their situations are described: decisions, errors, different situations, decisions with other choices than usual in their situation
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
  Rng r(seed); long decisions = 0, wrong = 0, other = 0; std::set<int> seen; std::map<int, std::array<int, 32>> masks;
  for (int i = 0; i < n; i++) {
    int chips[SEATS] = {}; const int seats = 2 + r.below(7); for (int s = 0; s < seats; s++) chips[s] = 1 + int(100 * std::pow(300., r.real()));
    Stakes k; const int x = r.below(4); k.ante = x == 0 ? 10 : x == 1 ? 0 : 100; k.bigBlindAnte = x > 1; k.straddle = x == 3 ? 200 : 0;
    Table t; if (!t.start(chips, r.below(seats), k)) { wrong++; continue; }
    const uint8_t texture[3] = { uint8_t(r.below(3)), uint8_t(r.below(3)), uint8_t(r.below(3)) };
    while (!t.over) {
      const Spot s = situation(t, texture); const Options o = options(t, s); const Legal l = t.legal(); double sum = 0; decisions++; masks[s.at[0]][options(t, shoves(s.at[0])).mask]++;
      const int from = t.street == 0 ? 0 : t.street == 1 ? PRE : t.street == 2 ? PRE + POST : PRE + POST * 3, to = t.street == 0 ? PRE : t.street == 1 ? PRE + POST : t.street == 2 ? PRE + POST * 3 : SITUATIONS;
      for (int j = 0; j < s.n; j++) { sum += s.share[j]; seen.insert(s.at[j]); if (s.at[j] < from || s.at[j] >= to || !(s.share[j] > 0)) wrong++; }
      if (s.n < 1 || std::abs(sum - 1) > 1e-5 || !((o.mask | o.rare) >> CALL & 1) || (o.mask >> FOLD & 1) == l.canCheck) wrong++;
      for (int a = SMALL; a <= ALLIN; a++) if (o.mask >> a & 1) { if (!l.canRaise || o.to[a] <= t.currentBet || o.to[a] > l.maxRaiseTo || (o.to[a] < l.minRaiseTo && o.to[a] != l.maxRaiseTo)) wrong++; if (a > SMALL && (o.mask >> (a - 1) & 1) && a - 1 >= SMALL && o.to[a] < o.to[a - 1]) wrong++; }
      if (l.canRaise && !(o.mask >> SMALL)) wrong++;
      int a; do a = r.below(ACTIONS); while (!(o.mask >> a & 1));
      if (a == FOLD && r.below(2)) a = CALL;
      t.act(Action(a), o.to[a]);
    }
    double won[SEATS]; uint32_t score[SEATS]; for (uint32_t& z : score) z = 1 + uint32_t(r.below(3)); t.settle(score, won);
    double paid = 0; int brought = 0, left = 0; for (int s = 0; s < SEATS; s++) { paid += won[s]; brought += chips[s]; left += t.stack[s]; if (t.stack[s] < 0) wrong++; }
    if (std::abs(paid + left - brought) > 1e-6) wrong++;
  }
  for (const auto& m : masks) { int all = 0, most = 0; for (int x : m.second) { all += x; most = std::max(most, x); } other += all - most; }
  std::cout << decisions << " " << wrong << " " << seen.size() << " " << other << "\n";
}

int main() {
  std::ios::sync_with_stdio(false); char kind;
  while (std::cin >> kind) {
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
