// Two players, fold or all-in, nothing else: this small game can be solved exactly. The check lets the trainer of 5.40 learn it and measures
// how much a perfect opponent could still win against the learned strategy. known <seconds of learning> [big blinds: one of the fixed depths]
#include "../../solver/learn540.hpp"
int main(int n, char** a) {
  const double limit = n > 1 ? std::atof(a[1]) : 20, bb = n > 2 ? std::atof(a[2]) : 11;
  // chances of all 169 x 169 pairings, from random boards: every pair of hands without a common card on every board
  constexpr int BOARDS = 24000; std::vector<std::vector<double>> win(size_t(threads()), std::vector<double>(169 * 169)), cnt = win; std::atomic<int> todo{0};
  parallel([&](int id) {
    std::vector<uint32_t> s(COMBOS); auto &w = win[size_t(id)], &c = cnt[size_t(id)];
    for (int b; (b = todo++) < BOARDS;) {
      Rng r(uint64_t(b) * 31 + 7); uint8_t card[5]; uint64_t used = 0; for (int i = 0; i < 5; i++) { int x; do x = r.below(52); while (used >> x & 1); used |= 1ull << x; card[i] = uint8_t(x); }
      Board board; board.set(card, 5); for (int k = 0; k < COMBOS; k++) s[size_t(k)] = (used >> T.first[k] & 1) || (used >> T.second[k] & 1) ? 0 : 1 + board.of(T.first[k], T.second[k]);
      for (int k = 0; k < COMBOS; k++) if (s[size_t(k)]) for (int j = 0; j < k; j++) if (s[size_t(j)] && T.first[k] != T.first[j] && T.first[k] != T.second[j] && T.second[k] != T.first[j] && T.second[k] != T.second[j]) {
        const size_t x = size_t(T.pre[k]) * 169 + T.pre[j], y = size_t(T.pre[j]) * 169 + T.pre[k]; const double v = s[size_t(k)] > s[size_t(j)] ? 1 : s[size_t(k)] == s[size_t(j)] ? .5 : 0;
        w[x] += v; c[x]++; w[y] += 1 - v; c[y]++;
      }
    }
  });
  for (size_t t = 1; t < win.size(); t++) for (size_t i = 0; i < 169 * 169; i++) { win[0][i] += win[t][i]; cnt[0][i] += cnt[t][i]; }
  std::vector<double> eq(169 * 169), pair(169 * 169); for (size_t i = 0; i < 169 * 169; i++) eq[i] = win[0][i] / cnt[0][i];
  double all = 0; for (int k = 0; k < COMBOS; k++) for (int j = 0; j < COMBOS; j++) if (T.first[k] != T.first[j] && T.first[k] != T.second[j] && T.second[k] != T.first[j] && T.second[k] != T.second[j]) { pair[size_t(T.pre[k]) * 169 + T.pre[j]]++; all++; }
  for (double& p : pair) p /= all;

  // chips of the small blind, in big blinds: it folds -0.5; all-in and fold +1; all-in and call: stack x (2 x chance - 1). x = share all-in, y = share call
  const auto value = [&](const std::vector<double>& x, const std::vector<double>& y) { double v = 0; for (size_t i = 0; i < 169; i++) for (size_t j = 0; j < 169; j++) { const double p = pair[i * 169 + j]; v += p * (x[i] * (y[j] * bb * (2 * eq[i * 169 + j] - 1) + (1 - y[j])) - (1 - x[i]) * .5); } return v; };
  const auto bestSmall = [&](const std::vector<double>& y) { std::vector<double> x(169); for (size_t i = 0; i < 169; i++) { double d = 0; for (size_t j = 0; j < 169; j++) d += pair[i * 169 + j] * (y[j] * bb * (2 * eq[i * 169 + j] - 1) + (1 - y[j]) + .5); x[i] = d > 0; } return x; };
  const auto bestBig = [&](const std::vector<double>& x) { std::vector<double> y(169); for (size_t j = 0; j < 169; j++) { double d = 0; for (size_t i = 0; i < 169; i++) d += pair[i * 169 + j] * x[i] * (bb * (2 * eq[i * 169 + j] - 1) - 1); y[j] = d < 0; } return y; };
  const auto share = [&](const std::vector<double>& x) { double s = 0; for (int k = 0; k < COMBOS; k++) s += x[T.pre[k]]; return 100 * s / COMBOS; };

  // the exact solution by an independent method: fictitious play
  std::vector<double> x(169, .5), y(169, .5); for (int t = 1; t <= 20000; t++) { const auto u = bestSmall(y), v = bestBig(x); for (size_t i = 0; i < 169; i++) { x[i] += (u[i] - x[i]) / (t + 1); y[i] += (v[i] - y[i]) / (t + 1); } }
  const double exact = value(x, y); std::printf("exact:   small blind all-in with %.1f %%, big blind calls with %.1f %%, value %.4f BB, can still be beaten by %.2f BB per 100 hands\n", share(x), share(y), exact, 50 * (value(bestSmall(y), y) - value(x, bestBig(x))));

  // the same game learned by the trainer of 5.40
  static Memory m; std::vector<uint8_t> flop(1755 * 663); const Boards boards(200000, flop.data(), 99); std::atomic<uint64_t> deals{0}; const double start = seconds();
  parallel([&](int id) { Learner l(m, boards, 77 + uint64_t(id)); l.onlyAllIn = true; for (uint64_t d = 0;; d++) { if (d % 256 == 0) { const double t = seconds() - start; if (t > limit) break; l.weight = float(.02 + t); deals += 256; } Setup s{}; s.seats = 2; s.dealer = int(d & 1); s.chips[0] = s.chips[1] = int(bb * 100); s.stakes = Stakes{ 50, 100, 0, false, 0 }; l.deal(s); } });
  const auto learned = [&](int raises) { Setup s{}; s.chips[0] = s.chips[1] = int(bb * 100); Table t; t.start(s.chips, 0, Stakes{ 50, 100, 0, false, 0 }); if (raises) t.act(ALLIN, int(bb * 100)); const Spot q = situation(t, nullptr); std::vector<double> z(169);
    for (int h = 0; h < 169; h++) { const Node& k = m.node[m.at[size_t(q.at[0])] + size_t(h)]; double sum = 0; for (float f : k.used) sum += f; z[size_t(h)] = sum > 0 ? 1 - k.used[FOLD] / sum : 0; } return z; };
  const auto lx = learned(0), ly = learned(1); const double lost = 50 * (value(bestSmall(ly), ly) - value(lx, bestBig(lx)));
  std::printf("learned: small blind all-in with %.1f %%, big blind calls with %.1f %%, value %.4f BB, can still be beaten by %.2f BB per 100 hands (%.1f million deals)\n", share(lx), share(ly), value(lx, ly), lost, double(deals) / 1e6);
  return lost < 1 && std::abs(value(lx, ly) - exact) < .01 ? 0 : 1;
}
