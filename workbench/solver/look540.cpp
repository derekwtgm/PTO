// EightMax 5.40: shows what the learned strategy does in one situation before the flop, as a table of all 169 hands.
//   look540 <live540.dat> <players> <big blinds> <ante: each|big|none> [fold|call|small|big|allin ...]
// The actions are those of the players in turn, starting with the first player after the blinds. The table shows the next player.
#include <cstdlib>
#include "policy540.hpp"
using namespace em540;
int main(int n, char** a) {
  Policy policy; if (n < 5 || !policy.open(a[1])) { std::fprintf(stderr, "see the first lines of look540.cpp\n"); return 2; }
  const int seats = std::atoi(a[2]); const std::string ante = a[4]; Stakes k; k.ante = ante == "each" ? 10 : ante == "big" ? 100 : 0; k.bigBlindAnte = ante == "big";
  int chips[SEATS] = {}; for (int i = 0; i < seats; i++) chips[i] = int(std::atof(a[3]) * 100);
  Table t; if (!t.start(chips, seats - 1, k)) return 2;
  const char* names[ACTIONS] = { "fold", "call", "small", "big", "allin" };
  for (int i = 5; i < n; i++) {
    const Options o = options(t, situation(t, nullptr)); int x = -1; for (int q = 0; q < ACTIONS; q++) if (std::string(a[i]) == names[q]) x = q;
    if (t.over || x < 0 || !(o.mask >> x & 1)) { std::fprintf(stderr, "%s is not possible here\n", a[i]); return 2; }
    t.act(Action(x), o.to[x]);
  }
  if (t.over || t.street) { std::fprintf(stderr, "no decision before the flop is left\n"); return 2; }
  const Spot s = situation(t, nullptr); const Options o = options(t, s); double all[ACTIONS] = {}, total = 0; float p[169][ACTIONS]; bool known[169];
  for (int h = 0; h < 169; h++) {
    float sum = 0; for (float& x : p[h]) x = 0;
    for (int i = 0; i < s.n; i++) { float q[ACTIONS]; if (!policy.shares(s.at[i], h, o.mask, q)) continue; sum += s.share[i]; for (int x = 0; x < ACTIONS; x++) p[h][x] += s.share[i] * q[x]; }
    known[h] = sum > 0; if (known[h]) for (float& x : p[h]) x /= sum;
    const int hi = h / 13, lo = h % 13, ways = hi == lo ? 6 : hi > lo ? 4 : 12; total += ways; for (int x = 0; x < ACTIONS; x++) all[x] += ways * p[h][x];
  }
  std::printf("seat %d to act, pot %.2f BB, to call %.2f BB:", t.actor, t.pot() / 100., t.legal().toCall / 100.);
  for (int x = 0; x < ACTIONS; x++) if (o.mask >> x & 1) { std::printf("  %s", names[x]); if (x > CALL) std::printf(" to %.2f", o.to[x] / 100.); std::printf(" %.1f %%", 100 * all[x] / total); }
  std::printf("\n(rows: first card, columns: second card; suited above the pairs. Each field: percent fold / call / raise / all-in, F C R A when 95 %% or more)\n     ");
  const char* rank = "23456789TJQKA"; for (int c = 12; c >= 0; c--) std::printf("%-12c", rank[c]); std::printf("\n");
  for (int r = 12; r >= 0; r--) {
    std::printf("%c  ", rank[r]);
    for (int c = 12; c >= 0; c--) {
      const int hi = std::max(r, c), lo = std::min(r, c), h = r == c ? r * 14 : c < r ? hi * 13 + lo : lo * 13 + hi;      // above the pairs: suited
      const double f = p[h][FOLD], l = p[h][CALL], e = p[h][SMALL] + p[h][BIG], z = p[h][ALLIN]; char b[32];
      if (!known[h]) std::snprintf(b, sizeof b, "?"); else if (f >= .95) std::snprintf(b, sizeof b, "F"); else if (l >= .95) std::snprintf(b, sizeof b, "C"); else if (e >= .95) std::snprintf(b, sizeof b, "R"); else if (z >= .95) std::snprintf(b, sizeof b, "A");
      else std::snprintf(b, sizeof b, "%.0f/%.0f/%.0f/%.0f", 100 * f, 100 * l, 100 * e, 100 * z);
      std::printf("%-12s", b);
    }
    std::printf("\n");
  }
}
