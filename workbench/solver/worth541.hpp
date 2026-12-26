// EightMax 5.41, live solver: prize money with players at other tables too (Malmuth-Harville for fields of any size).
// The order of finishing is the same as if every player finished after a random time, the sooner the more chips he has. So the chance of a place is an integral over time, and at any moment the
// players are independent of each other. The players of the other tables are the same for all results of a hand: what they do to the prizes is calculated once.
#pragma once
#include <unordered_map>
#include "model541.hpp"
namespace em541 {

struct Money {
  // Moments of time: three for each doubling, so that e^(-chips x time) at one moment is the square of what it was three moments earlier. Between them the prizes can jump (the bubble), so they
  // are summed up on a finer grid, and what belongs to each moment is found by interpolation with six points.
  static constexpr int STEPS = 3, MOMENTS = 114, LAST = MOMENTS - 4;      // summed up until LAST; the moments after it are there for the interpolation
  bool on = false; std::vector<double> prize; int places = 0, others = 0; const int* before = nullptr;      // others: players at other tables
  double first = 0, scale = 1; std::vector<double> table; std::unordered_map<uint64_t, double> known;       // table[j][moment]: expected prize of somebody who finishes then, when j players of his table have finished
  struct Late { double mine, of[SEATS]; }; std::vector<Late> late; std::vector<std::pair<double, int>> away;  // the same for somebody who has not finished at the moment LAST, a tiny stack: it depends on his chips (mine); away: the players at other tables

  /** prizes: of the places still to be won, the first one first; field: players at other tables (chips, how many of them). */
  void set(const std::vector<double>& prizes, const std::vector<std::pair<double, int>>& field, const int* chips) {
    prize = prizes; while (!prize.empty() && prize.back() <= 0) prize.pop_back(); places = int(prize.size()); on = places > 0; before = chips; others = 0; known.clear(); late.clear(); away = field; if (!on) return;
    for (const auto& f : field) if (f.first > 0 && f.second > 0) others += f.second;
    if (!others) return;
    double all = 0; int n = others; for (int i = 0; i < SEATS; i++) if (chips[i] > 0) { all += chips[i]; n++; } for (const auto& f : field) if (f.first > 0 && f.second > 0) all += f.first * f.second;
    scale = double(n) / all; first = -23; table.assign(size_t(SEATS) * MOMENTS, 0.);      // chips in units of the mean stack; time from 2^-23 to 2^13.7
    const int fine = std::clamp(int(1.2 * std::sqrt(double(places))) + 1, 3, 40); std::vector<double> many(size_t(places), 0.), at(SEATS, 0.);
    const auto finished = [&](double t) { gone(t, 0, many); };
    const auto prize_ = [&](int j) { double v = 0; for (int i = 0; i + j < places; i++) v += many[size_t(i)] * prize[size_t(i + j)]; return v; };
    for (int q = 0; q < LAST * fine; q++) {
      const double y = (q + .5) / fine, t = exp2of(first + y / STEPS), width = t * .6931471805599453 / STEPS / fine; finished(t);
      double some = 0; for (int j = 0; j < SEATS; j++) { const double v = prize_(j); at[size_t(j)] = v * width; some += v; } if (some < 1e-16 * prize[0]) continue;
      const int low = std::clamp(int(y) - 2, 0, MOMENTS - 6);
      for (int a = 0; a < 6; a++) { double l = 1; for (int b = 0; b < 6; b++) if (b != a) l *= (y - low - b) / (a - b); for (int j = 0; j < SEATS; j++) table[size_t(j * MOMENTS + low + a)] += l * at[size_t(j)]; }
    }
  }

  /** How many players of the other tables have finished at this moment: chances for 0, 1 ... places - 1. mine: chips of somebody who is still in; then those count too who will finish after this moment, but before him. */
  void gone(double t, double mine, std::vector<double>& many) const {
    std::vector<double> next, chance; std::fill(many.begin(), many.end(), 0.); many[0] = 1;
    for (const auto& f : away) if (f.first > 0 && f.second > 0) {
      const double rate = f.first * scale * t; double stay = expOf(-rate), go = rate < 1e-5 ? rate * (1 - rate / 2) : 1 - stay, both = 1.4426950408889634 * rate; if (mine > 0) { const double x = f.first / (f.first + mine); go += stay * x; stay *= 1 - x; both = -logOf(stay + 1e-300); } if (go * f.second < 1e-17) continue;
      if (f.second <= 6) { for (int k = 0; k < f.second; k++) { for (int i = places - 1; i > 0; i--) many[size_t(i)] = many[size_t(i)] * stay + many[size_t(i - 1)] * go; many[0] *= stay; } continue; }
      const int most = std::min(places - 1, f.second); chance.assign(size_t(most) + 1, 0.); const double odds = logOf(go) + both; double c = -both * f.second;      // many equal players: the binomial distribution
      for (int k = 0; k <= most; k++) { chance[size_t(k)] = c < -200 ? 0 : exp2of(c); c += logOf(double(f.second - k) / (k + 1) + 1e-300) + odds; }
      next.assign(many.size(), 0.); for (int k = 0; k <= most; k++) if (chance[size_t(k)] > 0) for (int i = 0; i + k < places; i++) next[size_t(i + k)] += many[size_t(i)] * chance[size_t(k)];
      many.swap(next);
    }
  }
  /** Expected prize of a tiny stack that is still in at the moment LAST, when j players of his table finish before him. Of two who are left the one with fewer chips finishes sooner in proportion to the chips. */
  const Late& rest(double mine) {
    for (const auto& x : late) if (x.mine == mine) return x;
    std::vector<double> many(size_t(places), 0.); gone(exp2of(first + double(LAST) / STEPS), mine, many); Late x; x.mine = mine; for (int j = 0; j < SEATS; j++) { x.of[j] = 0; for (int i = 0; i + j < places; i++) x.of[j] += many[size_t(i)] * prize[size_t(i + j)]; }
    if (late.size() >= 64) late.clear(); late.push_back(x); return late.back();
  }

  /** The chance that somebody with these chips has not finished yet, at all moments: each one is the square of what it was three moments earlier. A square doubles every error, so as long as nearly nobody has finished it is worked out directly. */
  void stays(double chips, double* __restrict e) const {
    double x[STEPS]; int m = 0; for (int i = 0; i < STEPS; i++) x[i] = chips * exp2of(first + double(i) / STEPS);
    for (; m < MOMENTS && x[m % STEPS] < .004; m++) { double& y = x[m % STEPS]; e[m] = 1 - y * (1 - y / 2 * (1 - y / 3 * (1 - y / 4))); y *= 2; }
    for (; m < MOMENTS; m++) e[m] = m < STEPS ? expOf(-x[m]) : e[m - STEPS] * e[m - STEPS];
  }
  /** Expected prize of a seat with these chips. Who has lost everything in this hand is placed by the chips he had before it. */
  double value(const double* chips, int seat) {
    if (!others) return worth(chips, before, seat, prize.data(), places);
    if (chips[seat] <= 1e-9) {
      int place = others, same = 0; double v = 0; for (int i = 0; i < SEATS; i++) if (i != seat) { if (chips[i] > 1e-9) place++; else if (before[i] > before[seat]) place++; else if (before[i] == before[seat] && before[i] > 0) same++; }
      for (int k = 0; k <= same; k++) if (place + k < places) v += prize[size_t(place + k)] / (same + 1); return v;
    }
    alignas(64) double p[SEATS][MOMENTS], e[MOMENTS], sum[MOMENTS]; int n = 0; for (double& x : p[0]) x = 1;
    for (int i = 0; i < SEATS; i++) if (i != seat && chips[i] > 1e-9) {
      stays(chips[i] * scale, e); double* top = p[n + 1]; const double* last = p[n]; for (int m = 0; m < MOMENTS; m++) top[m] = last[m] * (1 - e[m]);
      for (int j = n; j > 0; j--) { double* x = p[j]; const double* y = p[j - 1]; for (int m = 0; m < MOMENTS; m++) x[m] = x[m] * e[m] + y[m] * (1 - e[m]); }
      for (int m = 0; m < MOMENTS; m++) p[0][m] *= e[m]; n++;
    }
    for (double& x : sum) x = 0; for (int j = 0; j <= n; j++) { const double *x = p[j], *y = &table[size_t(j) * MOMENTS]; for (int m = 0; m < MOMENTS; m++) sum[m] += x[m] * y[m]; }
    const double mine = chips[seat] * scale; stays(mine, e); double v = 0; for (int m = 0; m < MOMENTS; m++) v += e[m] * sum[m]; double end = 0;
    if (e[LAST] > 1e-12) {      // who of his table is still in then finishes before him with a chance in proportion to the chips
      double c[SEATS] = { 1 }; int k = 0; for (int i = 0; i < SEATS; i++) if (i != seat && chips[i] > 1e-9) { const double stay = expOf(-chips[i] * scale * exp2of(first + double(LAST) / STEPS)) * chips[seat] / (chips[i] + chips[seat]); for (int j = ++k; j > 0; j--) c[j] = c[j] * stay + c[j - 1] * (1 - stay); c[0] *= stay; }
      const Late& x = rest(chips[seat]); for (int j = 0; j <= k && j < SEATS; j++) end += c[j] * x.of[j];
    }
    return (v + prize[0] * exp2of(first)) * mine + e[LAST] * end;      // before the first moment; the time in between; after the last one
  }
  /** The same for whole chips, remembered: most results of a hand come up again and again. */
  double value(const int* chips, int seat) {
    uint64_t key = (1469598103934665603ull ^ uint64_t(seat + 1)) * 1099511628211ull; for (int i = 0; i < SEATS; i++) { key = (key ^ uint64_t(uint32_t(chips[i]))) * 1099511628211ull; key ^= key >> 29; }
    const auto hit = known.find(key); if (hit != known.end()) return hit->second;
    double c[SEATS]; for (int i = 0; i < SEATS; i++) c[i] = chips[i]; const double v = value(c, seat); if (known.size() < 100000) known.emplace(key, v); return v;
  }
  /** The risk of each player against each other one, and how many chips are worth one unit of prize money to him (see risks()). */
  void risk(Risk& r, double* rate) {
    double s[SEATS]; for (int i = 0; i < SEATS; i++) s[i] = before[i];
    for (int p = 0; p < SEATS; p++) {
      rate[p] = 0; double per = 0; int n = 0; if (before[p] <= 0) continue; const double now = value(s, p);
      for (int q = 0; q < SEATS; q++) if (q != p && before[q] > 0) {
        const int e = std::min(before[p], before[q]); s[p] += e; s[q] -= e; const double gain = value(s, p) - now; s[p] -= 2 * e; s[q] += 2 * e; const double loss = now - value(s, p); s[p] += e; s[q] -= e;
        r.of[p][q] = gain > 1e-12 * prize[0] ? float(std::clamp(log2of(std::max(1e-9, loss / gain)), 0., 4.)) : 4; per += (gain + loss) / (2. * e); n++;
      }
      rate[p] = per > 1e-15 * prize[0] ? n / per : 0;
    }
  }
};

}   // namespace em541
