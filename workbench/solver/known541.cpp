// EightMax 5.41, check: small blind against big blind, fold or all-in, nothing else; everybody else has folded. This small game can be solved exactly (with the exact chances of equity541.cpp),
// for chips and for prize money. The learner of 5.41 learns the same game, and the exact numbers say how much somebody could still win against what it has learned.
//   known541 <equity file> [big blinds, 10] [million deals, 3] [ante of each player in big blinds, 0]
// PRIZES="50 30 20" CHIPS="10 10 4 4": prize money for the first places, and the big blinds of the small blind, the big blind and the others (they have folded). Without PRIZES only chips count.
// JSON=<file>: the result also as one line of JSON, added to this file.
#include <functional>
#include <sstream>
#include "learn541.hpp"
using namespace em541; using V = std::vector<double>;

/** What chips are worth in prize money, written once more in the plainest way (all orders in which the players can finish), so that the check does not rest on prizes541.hpp. */
static double plainly(const V& chips, const V& prize, size_t me) {
  std::function<double(std::vector<bool>, size_t)> from = [&](std::vector<bool> out, size_t place) -> double {
    if (place >= prize.size()) return 0; double sum = 0, v = 0; for (size_t i = 0; i < chips.size(); i++) if (!out[i]) sum += chips[i]; if (sum <= 0) return 0;
    for (size_t i = 0; i < chips.size(); i++) if (!out[i] && chips[i] > 0) { if (i == me) { v += chips[i] / sum * prize[place]; continue; } std::vector<bool> next = out; next[i] = true; v += chips[i] / sum * from(next, place + 1); }
    return v;
  };
  if (chips[me] > 0) return from(std::vector<bool>(chips.size()), 0);
  size_t left = 0; for (double c : chips) left += c > 0; return left < prize.size() ? prize[left] : 0;      // out: the place behind all who still have chips
}

int main(int n, char** a) {
  double bb = n > 2 ? std::atof(a[2]) : 10; const double budget = n > 3 ? std::atof(a[3]) : 3, ante = n > 4 ? std::atof(a[4]) : 0; const size_t N = CLASSES;
  V chips = { bb, bb }, prize; if (const char* e = std::getenv("PRIZES")) { std::istringstream in(e); double x, sum = 0; while (in >> x) { prize.push_back(x); sum += x; } for (double& p : prize) p /= sum; }
  if (const char* e = std::getenv("CHIPS")) { std::istringstream in(e); double x; chips.clear(); while (in >> x) chips.push_back(x); } const bool money = !prize.empty(); const size_t players = chips.size();
  std::vector<uint16_t> raw(2 * N * COMBOS); FILE* f = n > 1 ? std::fopen(a[1], "rb") : nullptr; if (!f || std::fread(raw.data(), 2, raw.size(), f) != raw.size() || players < 2 || players > SEATS) { std::fprintf(stderr, "see the first lines of known541.cpp\n"); return 2; } std::fclose(f);

  // Chance of each kind of hand to win and to share against each other kind, and how often the two meet.
  V win(N * N), tie(N * N), pair(N * N); std::vector<int> size(N); for (int k = 0; k < COMBOS; k++) size[T.pre[k]]++;
  for (size_t h = 0; h < N; h++) for (int k = 0; k < COMBOS; k++) { const uint16_t w = raw[h * COMBOS + size_t(k)], e = raw[(N + h) * COMBOS + size_t(k)]; if (!w && !e) { int x = -1; for (int j = COMBOS - 1; j >= 0; j--) if (T.pre[j] == int(h)) x = j; if (T.first[x] == T.first[k] || T.first[x] == T.second[k] || T.second[x] == T.first[k] || T.second[x] == T.second[k]) continue; }
    const size_t j = T.pre[k]; pair[h * N + j] += size[h]; win[h * N + j] += size[h] * double(w) / 65535; tie[h * N + j] += size[h] * double(e) / 65535; }
  double all = 0; for (size_t i = 0; i < N * N; i++) { if (pair[i] > 0) { win[i] /= pair[i]; tie[i] /= pair[i]; } all += pair[i]; } for (double& p : pair) p /= all;

  // What the two have in the end, for each way the hand can go. In big blinds, or in percent of the prizes.
  double dead = 0; for (double& c : chips) { const double x = std::min(c, ante); c -= x; dead += x; } const V behind = chips; const double e = std::min(chips[0], chips[1]);
  struct Ends { double fold, steal, win, lose, tie; } of[2];
  const auto worthOf = [&](double x, double y, size_t who) { V c = behind; c[0] = x; c[1] = y; return money ? 100 * plainly(c, prize, who) : c[who]; };
  for (size_t who = 0; who < 2; who++) { const double s = behind[0], b = behind[1]; of[who] = { worthOf(s - .5, b + .5 + dead, who), worthOf(s + 1 + dead, b - 1, who), worthOf(s + e + dead, b - e, who), worthOf(s - e, b + e + dead, who), worthOf(s + dead / 2, b + dead / 2, who) }; }      // win, lose: the small blind wins, loses
  // What the two gain by an all-in that is called instead of the all-in that is not, for each pair of hands, times how often the pair comes up.
  V more[2] = { V(N * N), V(N * N) }, met(N); for (size_t i = 0; i < N; i++) for (size_t j = 0; j < N; j++) { const size_t k = i * N + j; met[i] += pair[k]; for (size_t who = 0; who < 2; who++) { const Ends& o = of[who]; more[who][k] = pair[k] * (win[k] * o.win + tie[k] * o.tie + (1 - win[k] - tie[k]) * o.lose - o.steal); } }
  const auto value = [&](size_t who, const V& x, const V& y) { double v = 0; for (size_t i = 0; i < N; i++) { double d = 0; for (size_t j = 0; j < N; j++) d += more[who][i * N + j] * y[j]; v += x[i] * (d + met[i] * of[who].steal) + (1 - x[i]) * met[i] * of[who].fold; } return v; };
  const auto small = [&](const V& y) { V x(N); for (size_t i = 0; i < N; i++) { double d = met[i] * (of[0].steal - of[0].fold); for (size_t j = 0; j < N; j++) d += more[0][i * N + j] * y[j]; x[i] = d > 0; } return x; };
  const auto big = [&](const V& x) { V d(N), y(N); for (size_t i = 0; i < N; i++) for (size_t j = 0; j < N; j++) d[j] += more[1][i * N + j] * x[i]; for (size_t j = 0; j < N; j++) y[j] = d[j] > 0; return y; };
  const auto share = [&](const V& x) { double s = 0; for (size_t i = 0; i < N; i++) s += x[i] * size[i]; return 100 * s / COMBOS; };
  const auto open = [&](const V& x, const V& y) { return 50 * (value(0, small(y), y) - value(0, x, y) + value(1, x, big(x)) - value(1, x, y)); };      // what the two could still win with the best answers, mean of both, in 100 hands
  V x(N, .5), y(N, .5); for (int t = 1; t <= 6000; t++) { const V u = small(y), v = big(x); for (size_t i = 0; i < N; i++) { x[i] += 2 * (u[i] - x[i]) / (t + 2); y[i] += 2 * (v[i] - y[i]) / (t + 2); } }      // an independent method: fictitious play, later rounds count more
  const char* unit = money ? "% of the prizes" : "BB"; const double start0 = money ? [&] { V c = behind; for (size_t i = 0; i < players; i++) c[i] += std::min(ante, c[i] + ante); return 100 * plainly(c, prize, 0); }() : behind[0] + std::min(ante, bb), exact = value(0, x, y) - start0, rest = open(x, y);
  if (money) { std::printf("prizes"); for (double p : prize) std::printf(" %g", 100 * p); std::printf(", big blinds"); for (double c : behind) std::printf(" %g", c + ante); } else std::printf("%g big blinds", bb);
  std::printf(", ante %g\n  exact:   small blind all-in with %.2f %%, big blind calls with %.2f %%, value %+.4f %s (can still be beaten by %.4f %s per 100 hands)\n", ante, share(x), share(y), exact, unit, rest, unit); std::fflush(stdout);

  Equity equity; if (!equity.load(a[1])) return 2; Memory m(1); Tables none; const Boards boards(60000, none.view(), 99); std::atomic<uint64_t> spent{0}; const double start = seconds();
  Setup s; s.seats = int(players); for (size_t i = 0; i < players; i++) s.chips[i] = int((behind[i] + ante) * 100 + .5); s.stakes = Stakes{ 50, 100, int(ante * 100 + .5), false, 0 }; s.places = int(prize.size()); for (size_t i = 0; i < prize.size(); i++) s.prize[i] = prize[i];
  // The seats: 0 small blind, 1 big blind, then the others. With two players the dealer is the small blind.
  const int dealer = players == 2 ? 0 : int(players) - 1; const auto begin = [&](Table& t) { t.start(s.chips, dealer, s.stakes); while (t.actor != 0) t.act(FOLD, 0); };
  Risk risk; double rate[SEATS]; if (money) risks(s.chips, s.prize, s.places, risk, rate);
  parallel([&](int id) {
    Learner l(m, &boards, &equity, 77 + uint64_t(id)); l.onlyAllIn = true; l.sit(s);
    for (uint64_t d = 0;; d++) { if (d % 256 == 0) { if (d && (spent += 256) >= uint64_t(budget * 1e6)) break; l.weight = float(.02 + double(spent) / budget / 1e6); } l.cards(s); Table t; begin(t); for (int i = 0; i < s.seats; i++) l.hands(i); l.learn(t, 0); l.learn(t, 1); }
  });
  const auto learned = [&](bool facing) { Table t; begin(t); if (facing) t.act(ALLIN, t.legal().maxRaiseTo); V z(N); situation(t, nullptr, money ? &risk : nullptr).each([&](int at, float w) { const Block k = m.find(at); for (size_t h = 0; h < N; h++) { double sum = 0; if (k) for (int i = 0; i < k.wide; i++) sum += k.used(int(h))[i]; z[h] += w * (sum > 0 ? 1 - k.of(k.used(int(h)), FOLD) / sum : 0); } }); return z; };
  const V p = learned(false), c = learned(true); const double lost = open(p, c), got = value(0, p, c) - start0;
  std::printf("  learned: small blind all-in with %.2f %%, big blind calls with %.2f %%, value %+.4f %s, can still be beaten by %.4f %s per 100 hands (%.1f million deals, %.0f s)\n", share(p), share(c), got, unit, lost, unit, double(spent) / 1e6, seconds() - start);
  if (const char* name = std::getenv("JSON")) {
    FILE* o = std::fopen(name, "a"); if (!o) return 2; const auto list = [&](const V& v, double times) { std::string t = "["; char b[32]; for (size_t i = 0; i < v.size(); i++) { std::snprintf(b, sizeof b, "%s%g", i ? "," : "", v[i] * times); t += b; } return t + "]"; }; V full = behind; for (double& z : full) z += ante;
    std::fprintf(o, "{\"bigBlinds\":%s,\"ante\":%g,\"prizes\":%s,\"unit\":\"%s\",\"exact\":{\"allInPercent\":%.3f,\"callPercent\":%.3f,\"value\":%.5f,\"stillToWinPer100\":%.5f},\"learned\":{\"allInPercent\":%.3f,\"callPercent\":%.3f,\"value\":%.5f,\"stillToWinPer100\":%.5f},\"millionDeals\":%.2f}\n",
      list(full, 1).c_str(), ante, money ? list(prize, 100).c_str() : "null", unit, share(x), share(y), exact, rest, share(p), share(c), got, lost, double(spent) / 1e6); if (std::fclose(o)) return 2;
  }
  double total = 0; for (double x : chips) total += x; const double near = money ? .005 * 100 / total : .005;      // the value of the game: five thousandths of a big blind, with prizes the same part of all chips
  return lost < (money ? .2 : .5) && std::abs(got - exact) < near ? 0 : 1;
}
