// EightMax 5.41: what chips are worth in prize money (Malmuth-Harville, "ICM"): the chance to finish first is the share of the chips, and so on for the next places.
#pragma once
#include "game541.hpp"
namespace em541 {

/** Expected prize of player me among n players who all have chips (at most 9 players). The last places beyond n are not paid out here. */
inline double equity(const double* chips, int n, int me, const double* prize, int places) {
  double sum = 0, s[9]; int k = 0; for (int i = 0; i < n; i++) { sum += chips[i]; if (i != me) s[k++] = chips[i]; }
  places = std::min(places, n); double after[256], left[256], v = 0; left[0] = sum; after[0] = 1 / sum; v = prize[0] * after[0];      // after[m]: chance that the players of m take the first places, divided by the chips that are left then
  for (int m = 1, end = 1 << k; m < end; m++) {
    const int c = bits(unsigned(m)); if (c >= places) continue; const int low = __builtin_ctz(unsigned(m)); left[m] = left[m & (m - 1)] - s[low];
    double f = 0; for (int x = m; x; x &= x - 1) { const int j = __builtin_ctz(unsigned(x)); f += after[m & ~(1 << j)] * s[j]; }
    after[m] = f / left[m]; v += prize[c] * after[m];
  }
  return v * chips[me];
}

/** The same at a table where some players may have lost their last chips in this hand: they are placed by the chips they had before it, equal ones share. */
inline double worth(const double* chips, const int* before, int seat, const double* prize, int places) {
  double s[SEATS]; int n = 0, me = -1; for (int i = 0; i < SEATS; i++) if (chips[i] > 1e-9) { if (i == seat) me = n; s[n++] = chips[i]; }
  if (me >= 0) return equity(s, n, me, prize, places);
  int place = n, same = 0; double v = 0; for (int i = 0; i < SEATS; i++) if (i != seat && chips[i] <= 1e-9 && before[i] > 0) { if (before[i] > before[seat]) place++; else if (before[i] == before[seat]) same++; }
  for (int k = 0; k <= same; k++) if (place + k < places) v += prize[place + k] / (same + 1);
  return v;
}

/** The risk of each player against each other one (see Risk), and how many chips are worth one unit of prize money to each player. */
inline void risks(const int* chips, const double* prize, int places, Risk& risk, double* rate) {
  double s[SEATS]; for (int i = 0; i < SEATS; i++) s[i] = chips[i];
  for (int p = 0; p < SEATS; p++) {
    rate[p] = 0; double per = 0; int n = 0; if (chips[p] <= 0) continue; const double now = worth(s, chips, p, prize, places);
    for (int r = 0; r < SEATS; r++) if (r != p && chips[r] > 0) {
      const int e = std::min(chips[p], chips[r]); s[p] += e; s[r] -= e; const double gain = worth(s, chips, p, prize, places) - now; s[p] -= 2 * e; s[r] += 2 * e; const double loss = now - worth(s, chips, p, prize, places); s[p] += e; s[r] -= e;
      risk.of[p][r] = gain > 1e-12 ? float(std::clamp(log2of(loss / gain), 0., 4.)) : 4; per += (gain + loss) / (2. * e); n++;
    }
    rate[p] = per > 1e-15 ? n / per : 0;
  }
}

}   // namespace em541
