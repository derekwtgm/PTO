// Are the beliefs of the live mode about the hands of the others right? Everybody plays after the learned strategy, and what it believes about an
// opponent after his actions is compared with what he really holds.   beliefs <live540.dat> <hands> <players> <big blinds> [doubt]
// For each round of betting one line: opponents looked at, then for six kinds of hands percent believed and percent real, then how much more likely than
// at the start (as a logarithm) it holds the real hand to be. Kinds before the flop: big pairs, small pairs, ace with jack or better, both ten or better,
// connected, the rest; later six classes of strength from strong to weak.
#include <cstdlib>
#include "../../solver/live540.hpp"
using namespace em540;
int main(int n, char** a) {
  Policy policy; if (n < 5 || !policy.open(a[1])) return 2; const Strategy strategy(policy); const long limit = std::atol(a[2]); const int seats = std::atoi(a[3]); const int bbs = std::atoi(a[4]);
  constexpr int KINDS = 6; double want[4][KINDS] = {}, got[4][KINDS] = {}; long count[4] = {}; double gain[4] = {}; Rng r(5);
  Tuning plain; plain.rollouts = false; if (n > 5) plain.doubt = std::atof(a[5]);
  for (long hands = 0; hands < limit; hands++) {
    uint8_t deck[52]; for (int i = 0; i < 52; i++) deck[i] = uint8_t(i); for (int i = 0; i < 21; i++) std::swap(deck[i], deck[i + r.below(52 - i)]);
    Question q; q.stakes = Stakes{50, 100, 10, false, 0}; q.dealer = r.below(seats); for (int i = 0; i < seats; i++) q.chips[i] = bbs * 100;
    Table t; if (!t.start(q.chips, q.dealer, q.stakes)) continue; int k = 0;
    while (!t.over) {
      const int me = t.actor; q.id = ++k; q.seat = me; q.card[0] = deck[2 * me]; q.card[1] = deck[2 * me + 1]; q.n = t.street ? t.street + 2 : 0; for (int i = 0; i < q.n; i++) q.board[i] = deck[16 + i]; q.seed = 1; q.roll = r.below(1000);
      Live g(strategy, plain, q); if (!g.replay()) { std::fprintf(stderr, "%s\n", g.wrong); return 1; }
      for (int i = 0; i < seats; i++) if (i != me && (t.live() >> i & 1) && !g.fresh[i]) {
        const auto kind = [&](int h) { if (!t.street) { const int p = T.pre[h], x = p / 13, y = p % 13, hi = std::max(x, y), lo = std::min(x, y); return x == y ? (x >= 8 ? 0 : 1) : hi == 12 && lo >= 9 ? 2 : lo >= 8 ? 3 : hi - lo <= 2 ? 4 : 5; }
          const int c = g.group[size_t(t.street - 1) * COMBOS + size_t(h)]; if (t.street == 3) return c < 5 ? 0 : c < 10 ? 1 : c < 15 ? 2 : c < 20 ? 3 : c < 25 ? 4 : 5; const int l = c / 4; return l < 3 ? 0 : l < 6 ? 1 : l < 8 ? 2 : l < 10 ? 3 : l < 12 ? 4 : 5; };
        double p[KINDS] = {}, sum = 0; for (int h = 0; h < COMBOS; h++) if (g.range[i][size_t(h)] > 0) { p[kind(h)] += g.range[i][size_t(h)]; sum += g.range[i][size_t(h)]; }
        const int real = T.combo[deck[2 * i]][deck[2 * i + 1]]; for (int c = 0; c < KINDS; c++) { p[c] /= sum; want[t.street][c] += p[c]; } got[t.street][kind(real)]++; count[t.street]++;
        gain[t.street] += std::log(std::max(1e-12, double(g.range[i][size_t(real)]) / sum * COMBOS));
      }
      const Answer x = g.decide(); const Choice& c = x.choices[size_t(x.chosen)]; const int act = c.type[0] == 'f' ? 0 : c.type[0] == 'r' ? 2 : 1; q.steps.push_back({ act, c.amount }); t.act(act == 2 ? SMALL : Action(act), c.amount);
    }
  }
  for (int s = 0; s < 4; s++) { std::printf("%ld", count[s]); for (int c = 0; c < KINDS; c++) std::printf(" %.2f %.2f", 100 * want[s][c] / double(count[s]), 100 * got[s][c] / double(count[s])); std::printf(" %.3f\n", gain[s] / double(count[s])); }
}
