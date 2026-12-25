// EightMax 5.41, check: two players, fold or all-in, nothing else. This small game can be solved exactly (with the exact chances of equity541.cpp). The learner of 5.41 learns the same game,
// and the exact numbers say how much somebody could still win against what it has learned.
//   known541 <equity file> [big blinds, 10] [million deals, 3] [ante of each player in big blinds, 0]
#include "learn541.hpp"
using namespace em541;
int main(int n, char** a) {
  const double bb = n > 2 ? std::atof(a[2]) : 10, budget = n > 3 ? std::atof(a[3]) : 3, ante = n > 4 ? std::atof(a[4]) : 0; const size_t N = CLASSES;
  std::vector<uint16_t> raw(2 * N * COMBOS); FILE* f = n > 1 ? std::fopen(a[1], "rb") : nullptr; if (!f || std::fread(raw.data(), 2, raw.size(), f) != raw.size()) { std::fprintf(stderr, "see the first lines of known541.cpp\n"); return 2; } std::fclose(f);
  // chance of each kind of hand against each other kind, and how often the two meet
  std::vector<double> eq(N * N), pair(N * N); std::vector<int> size(N); for (int k = 0; k < COMBOS; k++) size[T.pre[k]]++;
  for (size_t h = 0; h < N; h++) for (int k = 0; k < COMBOS; k++) { const uint16_t w = raw[h * COMBOS + size_t(k)], e = raw[(N + h) * COMBOS + size_t(k)]; if (!w && !e) { int x = -1; for (int j = COMBOS - 1; j >= 0; j--) if (T.pre[j] == int(h)) x = j; if (T.first[x] == T.first[k] || T.first[x] == T.second[k] || T.second[x] == T.first[k] || T.second[x] == T.second[k]) continue; }
    const size_t j = T.pre[k]; pair[h * N + j] += size[h]; eq[h * N + j] += size[h] * (w + .5 * e) / 65535; }
  double all = 0; for (size_t i = 0; i < N * N; i++) { if (pair[i] > 0) eq[i] /= pair[i]; all += pair[i]; } for (double& p : pair) p /= all;
  // won by the small blind, in big blinds, with the antes: folds -.5 - ante; all-in and fold 1 + ante; all-in and call: stack x (2 x chance - 1)
  const double lose = -.5 - ante, steal = 1 + ante; using V = std::vector<double>;
  const auto value = [&](const V& x, const V& y) { double v = 0; for (size_t i = 0; i < N; i++) for (size_t j = 0; j < N; j++) v += pair[i * N + j] * (x[i] * (y[j] * bb * (2 * eq[i * N + j] - 1) + (1 - y[j]) * steal) + (1 - x[i]) * lose); return v; };
  const auto small = [&](const V& y) { V x(N); for (size_t i = 0; i < N; i++) { double d = 0; for (size_t j = 0; j < N; j++) d += pair[i * N + j] * (y[j] * bb * (2 * eq[i * N + j] - 1) + (1 - y[j]) * steal - lose); x[i] = d > 0; } return x; };
  const auto big = [&](const V& x) { V y(N); for (size_t j = 0; j < N; j++) { double d = 0; for (size_t i = 0; i < N; i++) d += pair[i * N + j] * x[i] * (bb * (2 * eq[i * N + j] - 1) - steal); y[j] = d < 0; } return y; };
  const auto share = [&](const V& x) { double s = 0; for (size_t i = 0; i < N; i++) s += x[i] * size[i]; return 100 * s / COMBOS; };
  V x(N, .5), y(N, .5); for (int t = 1; t <= 6000; t++) { const V u = small(y), v = big(x); for (size_t i = 0; i < N; i++) { x[i] += 2 * (u[i] - x[i]) / (t + 2); y[i] += 2 * (v[i] - y[i]) / (t + 2); } }      // an independent method: fictitious play, later rounds count more
  const double exact = value(x, y); std::printf("%g big blinds, ante %g\n  exact:   small blind all-in with %.2f %%, big blind calls with %.2f %%, value %+.4f BB (can still be beaten by %.3f BB per 100 hands)\n", bb, ante, share(x), share(y), exact, 50 * (value(small(y), y) - value(x, big(x))));

  Equity equity; if (!equity.load(a[1])) return 2; Memory m(1); Tables none; const Boards boards(60000, none.view(), 99); std::atomic<uint64_t> spent{0}; const double start = seconds();
  Setup s; s.seats = 2; s.chips[0] = s.chips[1] = int(bb * 100 + .5); s.stakes = Stakes{ 50, 100, int(ante * 100 + .5), false, 0 };
  parallel([&](int id) { Learner l(m, &boards, &equity, 77 + uint64_t(id)); l.onlyAllIn = true; l.sit(s); for (uint64_t d = 0;; d++) { if (d % 256 == 0) { if (d && (spent += 256) >= uint64_t(budget * 1e6)) break; l.weight = float(.02 + double(spent) / budget / 1e6); } l.deal(s, int(d & 1)); } });
  const auto learned = [&](bool facing) { Table t; t.start(s.chips, 0, s.stakes); if (facing) t.act(ALLIN, s.chips[0] - s.stakes.ante); V z(N); situation(t, nullptr).each([&](int at, float w) { const Block k = m.find(at); for (size_t h = 0; h < N; h++) { double sum = 0; if (k) for (int i = 0; i < ACTIONS; i++) sum += k.used(int(h))[i]; z[h] += w * (sum > 0 ? 1 - k.used(int(h))[FOLD] / sum : 0); } }); return z; };
  const V p = learned(false), c = learned(true); const double lost = 50 * (value(small(c), c) - value(p, big(p)));
  std::printf("  learned: small blind all-in with %.2f %%, big blind calls with %.2f %%, value %+.4f BB, can still be beaten by %.3f BB per 100 hands (%.1f million deals, %.0f s)\n", share(p), share(c), value(p, c), lost, double(spent) / 1e6, seconds() - start);
  return lost < .5 && std::abs(value(p, c) - exact) < .005 ? 0 : 1;
}
