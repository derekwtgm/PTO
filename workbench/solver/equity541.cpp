// EightMax 5.41: who wins before the flop, exact. For each of the 169 kinds of hands against each of the 1,326 hands: all 1,712,304 boards.
//   equity <out.bin>    169 x 1,326 numbers of 16 bits "wins" (65535 = always), then the same for "shares the pot"
#include <atomic>
#include <chrono>
#include <cstdio>
#include <memory>
#include <thread>
#include "game541.hpp"
using namespace em541;
int main(int n, char** a) {
  if (n < 2) return 2;
  static uint8_t hero[CLASSES][2]; for (int k = COMBOS - 1; k >= 0; k--) { hero[T.pre[k]][0] = T.first[k]; hero[T.pre[k]][1] = T.second[k]; }      // the hand of each kind with the smallest number
  std::vector<std::array<uint8_t, 5>> boards; boards.reserve(2598960);
  for (int c0 = 4; c0 < 52; c0++) for (int c1 = 3; c1 < c0; c1++) for (int c2 = 2; c2 < c1; c2++) for (int c3 = 1; c3 < c2; c3++) for (int c4 = 0; c4 < c3; c4++) boards.push_back({ uint8_t(c0), uint8_t(c1), uint8_t(c2), uint8_t(c3), uint8_t(c4) });
  std::atomic<size_t> todo{0}; const int threads = int(std::thread::hardware_concurrency()); using Sums = std::vector<int32_t>; std::vector<Sums> win(size_t(threads), Sums(CLASSES * COMBOS)), tie = win; std::vector<std::thread> v;
  for (int me = 0; me < threads; me++) v.emplace_back([&, me] {
    alignas(64) int32_t s[COMBOS]; int32_t *W = win[size_t(me)].data(), *E = tie[size_t(me)].data();
    for (size_t i; (i = todo.fetch_add(256)) < boards.size();) for (size_t j = i; j < std::min(boards.size(), i + 256); j++) {
      Board b; b.set(boards[j].data(), 5); for (int k = 0; k < COMBOS; k++) s[k] = (b.used >> T.first[k] & 1) || (b.used >> T.second[k] & 1) ? 0x7fffffff : int32_t(b.of(T.first[k], T.second[k]));
      for (int h = 0; h < CLASSES; h++) {
        if ((b.used >> hero[h][0] & 1) || (b.used >> hero[h][1] & 1)) continue; const int32_t x = s[T.combo[hero[h][0]][hero[h][1]]]; int32_t *w = W + h * COMBOS, *e = E + h * COMBOS;
        for (int k = 0; k < COMBOS; k++) { w[k] += x > s[k]; e[k] += x == s[k]; }
      }
    }
  });
  for (auto& t : v) t.join();
  std::vector<uint16_t> out(2 * CLASSES * COMBOS); constexpr double ALL = 1712304; int64_t wrong = 0;
  for (int h = 0; h < CLASSES; h++) for (int k = 0; k < COMBOS; k++) {
    const int x = T.first[k], y = T.second[k]; const bool clash = x == hero[h][0] || x == hero[h][1] || y == hero[h][0] || y == hero[h][1]; int64_t w = 0, e = 0; for (int t = 0; t < threads; t++) { w += win[size_t(t)][size_t(h * COMBOS + k)]; e += tie[size_t(t)][size_t(h * COMBOS + k)]; }
    if (clash) continue; wrong += w + e > int64_t(ALL); out[size_t(h * COMBOS + k)] = uint16_t(std::lround(double(w) / ALL * 65535)); out[size_t((CLASSES + h) * COMBOS + k)] = uint16_t(std::lround(double(e) / ALL * 65535));
  }
  FILE* f = std::fopen(a[1], "wb"); if (!f || std::fwrite(out.data(), 2, out.size(), f) != out.size() || std::fclose(f)) return 1;
  const auto of = [&](int h, int x, int y) { const int k = T.combo[x][y]; return (out[size_t(h * COMBOS + k)] + .5 * out[size_t((CLASSES + h) * COMBOS + k)]) / 65535; };
  const int aces = T.pre[T.combo[51][50]]; std::printf("impossible sums %ld; aces %d,%d against two kings of other suits %.6f, of the same suits %.6f\n", long(wrong), hero[aces][0], hero[aces][1], of(aces, 47, 46), of(aces, 45, 44));
  return wrong != 0;
}
