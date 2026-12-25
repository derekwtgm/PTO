// EightMax 5.40: how strictly should the live mode follow its own estimates? The same deals are played with several settings and with the learned
// strategy alone, and the differences are counted. Because the cards are the same, far fewer deals show who is better than in a plain match.
//   tune540 <live540.dat> <seconds> <players> <big blinds> <opponent> <first seed> <processes> [setting ...]
// Opponents: the kinds of match540.cpp. A setting is calm,small[,early[,floor]] (Live::weigh and Live::soft in live540.hpp; with prizes the third is prized); without one the shipped setting is measured.
// PRIZES, JSON=<file>: as in match540.cpp. Result: big blinds per 100 hands of one player, +- 1.96 standard errors.
#define main match540_main
#include "match540.cpp"
#undef main
#include <unordered_map>

struct Setting { std::string name; int kind; Tuning u; };

/** The estimates of a question do not depend on the setting, so each question is calculated only once for all of them. */
struct Series : Match {
  struct Known { Answer a; double pot, bb; int street; }; std::unordered_map<std::string, Known> live; std::unordered_map<std::string, std::pair<int, int>> old; int turn = 0; const int* side = nullptr;
  std::string key(const Question& q) const { std::string k = std::to_string(turn) + ' ' + std::to_string(q.seat); for (const auto& s : q.steps) k += ',' + std::to_string(s.action) + ':' + std::to_string(s.to); return k; }

  void choose(const Question& q, const Table& t, int kind, const Strategy& own, Rng& r, Stats& s, int& action, int& to) override {
    if (kind == OLD) {
      const std::string k = key(q); if (const auto i = old.find(k); i != old.end()) { action = i->second.first; to = i->second.second; return; }
      Match::choose(q, t, kind, own, r, s, action, to); old[k] = { action, to }; return;
    }
    if (kind != LIVE) return Match::choose(q, t, kind, own, r, s, action, to);
    const std::string k = key(q); auto i = live.find(k);
    if (i == live.end()) { Live g(own, tuning, q); if (!g.replay()) { std::fprintf(stderr, "refused: %s\n", g.wrong); std::exit(1); } Known x; x.a = g.decide(); x.pot = g.table.pot(g.q.seat) * g.unit; x.bb = g.table.bb * g.unit; x.street = g.table.street; i = live.emplace(k, std::move(x)).first; }
    const Tuning u = side[q.seat] ? Tuning{} : tuning;      // the setting is measured against 5.40 as shipped, not against itself
    std::vector<Choice> c = i->second.a.choices; std::vector<double> x(c.size()); const double soft = Live::soft(u, i->second.a.learned, i->second.street, money); Live::weigh(u, c, c.size(), i->second.pot * soft, i->second.bb * soft, x.data());
    const Choice& z = c[size_t(Live::draw(c, x, c.size(), q.roll))]; action = !std::strcmp(z.type, "fold") ? 0 : !std::strcmp(z.type, "raise") ? 2 : 1; to = action == 2 ? z.amount : 0;
  }
};

int main(int n, char** a) {
  Series m; const int seats = n > 3 ? std::atoi(a[3]) : 0, against = n > 5 ? kindOf(a[5]) : -1, processes = n > 7 ? std::atoi(a[7]) : 0;
  if (seats < 2 || seats > SEATS || against < 0 || processes < 1 || !m.policy.open(a[1])) { std::fprintf(stderr, "see the first lines of tune540.cpp\n"); return 2; }
  const double limit = std::atof(a[2]), stack = std::atof(a[4]); const uint64_t first = std::strtoull(a[6], nullptr, 10); Stakes k; k.ante = 10;
  if (const char* e = std::getenv("PRIZES")) { std::istringstream in(e); for (int i = 0; i < SEATS && in >> m.prize[i]; i++) m.money = true; }
  std::vector<Setting> list{ { "learned", LEARNED, Tuning{} } }; if (n == 8) list.push_back({ "shipped", LIVE, Tuning{} });
  for (int i = 8; i < n; i++) { Setting s{ a[i], LIVE, Tuning{} }; double* to[] = { &s.u.calm, &s.u.small, m.money ? &s.u.prized : &s.u.early, &s.u.floor }; std::istringstream in(a[i]); std::string x; for (double* t : to) if (std::getline(in, x, ',')) *t = std::atof(x.c_str()); list.push_back(s); }
  const size_t N = list.size(); std::vector<double> total(4 * N + 1); std::vector<int> pipes; bool child = false; int me = 0, end[2];
  for (int i = 0; i < processes && !child; i++) { if (pipe(end)) return 1; const pid_t p = fork(); if (p < 0) return 1; if (!p) { child = true; me = i; close(end[0]); } else { close(end[1]); pipes.push_back(end[0]); } }
  const size_t size = total.size() * sizeof(double);
  if (child) {
    const auto began = std::chrono::steady_clock::now(); std::vector<double> x(N);
    for (uint64_t d = 0; std::chrono::duration<double>(std::chrono::steady_clock::now() - began).count() < limit; d++) {
      const uint64_t seed = first * 1000003 + uint64_t(me) * 100000007 + d; Rng r(seed); uint8_t deck[52], cards[SEATS][2]; int chips[SEATS] = {}, kinds[2] = {}, side[SEATS] = {}, order[SEATS];
      for (int i = 0; i < 52; i++) deck[i] = uint8_t(i);
      for (int i = 0; i < 21; i++) std::swap(deck[i], deck[i + r.below(52 - i)]);
      for (int i = 0; i < seats; i++) { cards[i][0] = deck[2 * i]; cards[i][1] = deck[2 * i + 1]; order[i] = i; chips[i] = int(stack * 100 * (m.money ? .4 + 1.2 * r.real() : 1)); }
      for (int i = seats - 1; i > 0; i--) std::swap(order[i], order[r.below(i + 1)]);
      for (int i = 0; i < seats; i++) side[order[i]] = i % 2;
      const int dealer = r.below(seats); m.live.clear(); m.old.clear(); m.side = side;
      for (size_t s = 0; s < N; s++) {
        m.tuning = list[s].u; kinds[0] = list[s].kind; kinds[1] = against; double sum = 0;
        for (m.turn = 0; m.turn < 2; m.turn++) { double got[SEATS] = {}; m.hand(chips, dealer, k, cards, deck + 16, side, kinds, seed * 2 + uint64_t(m.turn), got); for (int i = 0; i < seats; i++) { if (!side[i]) sum += got[i]; side[i] ^= 1; } }
        x[s] = sum / seats / k.bb * 100;
      }
      for (size_t s = 0; s < N; s++) { const double more = x[s] - x[0]; total[4 * s] += x[s]; total[4 * s + 1] += x[s] * x[s]; total[4 * s + 2] += more; total[4 * s + 3] += more * more; }
      total[4 * N]++;
    }
    return write(end[1], total.data(), size) == ssize_t(size) ? 0 : 1;
  }
  int ok = 0; std::vector<double> part(total.size());
  for (int p : pipes) { size_t got = 0; ssize_t x; while (got < size && (x = read(p, reinterpret_cast<char*>(part.data()) + got, size - got)) > 0) got += size_t(x); if (got != size) continue; ok++; for (size_t i = 0; i < part.size(); i++) total[i] += part[i]; }
  while (wait(nullptr) > 0) {}
  if (ok != processes) { std::fprintf(stderr, "%d of %d processes failed\n", processes - ok, processes); return 1; }
  const double deals = total[4 * N]; const auto error = [&](double sum, double square) { const double x = sum / deals; return 1.96 * std::sqrt(std::max(0., square / deals - x * x) / deals); }; const char* unit = m.money ? "% of the prizes" : "BB";
  std::printf("against %s, %d players, %s BB, %.0f deals, each played twice by everybody, %s per 100 hands\n", a[5], seats, a[4], deals, unit);
  for (size_t s = 0; s < N; s++) { const double* x = &total[4 * s]; std::printf("  %-14s %+7.1f +- %5.1f", list[s].name.c_str(), x[0] / deals, error(x[0], x[1])); if (s) std::printf("    better than the learned strategy alone by %+6.1f +- %5.1f", x[2] / deals, error(x[2], x[3])); std::printf("\n"); }
  if (const char* e = std::getenv("JSON")) {
    FILE* f = std::fopen(e, "a"); if (!f) return 1;
    std::fprintf(f, "{\"against\":\"%s\",\"players\":%d,\"stackBB\":%s,\"unit\":\"%s\",\"deals\":%.0f,\"settings\":[", a[5], seats, a[4], m.money ? "percent of the prizes" : "BB", deals);
    for (size_t s = 0; s < N; s++) { const double* x = &total[4 * s]; std::fprintf(f, "%s{\"setting\":\"%s\",\"per100Hands\":%.2f,\"plusMinus\":%.2f,\"more\":%.2f,\"morePlusMinus\":%.2f}", s ? "," : "", list[s].name.c_str(), x[0] / deals, error(x[0], x[1]), x[2] / deals, error(x[2], x[3])); }
    std::fprintf(f, "]}\n"); if (std::fclose(f)) return 1;
  }
}
