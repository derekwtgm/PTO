// EightMax 5.41: matches between players of two kinds, for measuring only.
//   match541 <live541.dat> <seconds> <players 2..8> <big blinds> <ante each|big|none> <kind A> <kind B> [first seed] [processes]
// Kinds: live     5.41 as shipped, without looking at how the others play
//        adapt    5.41 as shipped, it also uses what has been learned about the others in this session (see SESSION)
//        learned  the learned strategy of 5.41 alone
//        live540, learned540   the same of 5.40 (OLD=<live540.dat>)        old   5.39
//        calls, tight, wild, random, shoves   simple players, the same as in match540.cpp
//        every    like live, but it also takes raises that the learned strategy hardly ever makes (Live::rare)
//        other    like live, but with the numbers in OTHER="early=5 much=9" (names as in Tuning)
// The cards are those of match540.cpp with the same seed. Every deal is played twice with the same cards; the second time the two kinds have exchanged their seats, so most luck cancels out.
// The chips at the start are the same for all players. Result: big blinds won by kind A per 100 hands of one player, +- 1.96 standard errors.
// SESSION=300: after so many deals (each played twice) new players sit down, about whom nothing is known.
// PRIZES="5000 3000 2000": prize money counts (10000 = all of it), and each player starts with 0.4 to 1.6 times the big blinds. Result: percent of the prizes.
// JSON=<file>: the result also as one line of JSON, added to this file. ADAPT="z least": other thresholds. The names in Tuning: other settings.
#include <cstdarg>
#include <cstdlib>
#include <map>
#include <numeric>
#include <random>
#include <sstream>
#include <sys/wait.h>
#include "live541.hpp"

// ---- 5.39 in the same process: its question and its answer go through two strings
namespace std { static istringstream em_in; static string em_out; static int em_put(const char* f, ...) { char b[65536]; va_list v; va_start(v, f); const int n = vsnprintf(b, sizeof b, f, v); va_end(v); em_out += b; return n; } }
#ifdef OLD_SOLVER
#define EM_BUILD_ID "5.39"
#define cin em_in
#define printf em_put
#include "live538.hpp"
#include "live539.hpp"
#undef cin
#undef printf
int liveScore538(const int* board, int a, int b) { em540::Board x; uint8_t c[5]; for (int i = 0; i < 5; i++) c[i] = uint8_t(board[i]); x.set(c, 5); return int(x.of(a, b)); }
#endif
using namespace em541;

enum Kind { LIVE, ADAPT, LEARNED, LIVE540, LEARNED540, OLD, CALLS, TIGHT, WILD, RANDOM, SHOVES, EVERY_SIZE, OTHER, KINDS_ };
static int kindOf(const std::string& s) { static const char* n[] = { "live", "adapt", "learned", "live540", "learned540", "old", "calls", "tight", "wild", "random", "shoves", "every", "other" }; for (int i = 0; i < KINDS_; i++) if (s == n[i]) return i; return -1; }

struct Stats { double hands = 0, plays = 0, raises = 0, allin = 0, shown = 0, decisions = 0, ms = 0, slow = 0, sum = 0, square = 0, deals = 0, extended = 0, unknown = 0, adapted = 0, part[4] = {}, partSquare[4] = {}, partDeals[4] = {}; };
constexpr int FIELDS = sizeof(Stats) / sizeof(double); static const int MARK[4] = { 30, 100, 300, 1 << 30 };

struct Match {
  Policy policy; em540::Policy past; em540::Strategy strategy{ past }; Stats stats[2]; Tuning tuning, other; Trust trust; double prize[SEATS] = {}; bool money = false; Seen seen[2][SEATS];

  void choose(const Question& q, const Table& t, int kind, Rng& r, Stats& s, int& action, int& to) {
    const Legal l = t.legal(); const auto say = [&](int a, int x) { action = a; to = a == 2 ? x : 0; };
    if (kind <= LEARNED || kind >= EVERY_SIZE) {
      Tuning u = tuning; if (kind == LEARNED) { u.solve = u.play = u.exact = u.guard = false; u.sizes = 0; u.floor = 1e-9; } if (kind == EVERY_SIZE) u.sizes = 2; if (kind == OTHER) u = other;
      Question x = q; if (kind != ADAPT) { x.trust.on = false; for (bool& k : x.known) k = false; }
      Live g(policy, u, x); if (!g.replay()) { std::fprintf(stderr, "refused: %s\n", g.wrong); std::exit(1); }
      const Answer a = g.decide(); const Choice& c = a.choices[size_t(a.chosen)]; s.decisions++; s.ms += a.ms; s.slow = std::max(s.slow, a.ms); s.extended += a.method[0] != 'l'; s.unknown += !a.met; bool any = false; for (bool k : a.adapted) any |= k; s.adapted += any;
      return say(c.act == FOLD ? 0 : c.act == CALL ? 1 : 2, c.to);
    }
    if (kind <= LEARNED540) {
      em540::Question x; x.id = q.id; x.roll = q.roll; x.seed = q.seed; x.stakes = q.stakes; x.dealer = q.dealer; x.seat = q.seat; x.n = q.n; for (int i = 0; i < SEATS; i++) { x.chips[i] = q.chips[i]; x.prize[i] = prize[i]; } for (int i = 0; i < 2; i++) x.card[i] = q.card[i]; for (int i = 0; i < 5; i++) x.board[i] = q.board[i]; for (const auto& k : q.steps) x.steps.push_back({ k.action, k.to });
      em540::Tuning u; if (kind == LEARNED540) { u.rollouts = false; u.floor = 1e-9; }
      em540::Live g(strategy, u, x); if (!g.replay()) { std::fprintf(stderr, "5.40 refused: %s\n", g.wrong); std::exit(1); }
      const em540::Answer a = g.decide(); const em540::Choice& c = a.choices[size_t(a.chosen)]; s.decisions++; s.ms += a.ms; s.slow = std::max(s.slow, a.ms); s.extended += a.extended; s.unknown += !a.learned;
      return say(!std::strcmp(c.type, "fold") ? 0 : !std::strcmp(c.type, "raise") ? 2 : 1, c.amount);
    }
    if (kind == OLD) {
#ifdef OLD_SOLVER
      std::ostringstream o; o << "1 " << q.seat << ' ' << q.n << ' ' << t.currentBet << ' ' << (l.canRaise ? l.minRaiseTo : 0) << ' ' << q.card[0] << ' ' << q.card[1];
      for (int i = 0; i < q.n; i++) o << ' ' << q.board[i];
      for (int i = 0; i < SEATS; i++) o << ' ' << t.stack[i] << ' ' << t.bet[i] << ' ' << t.total[i] << ' ' << !(t.live() >> i & 1);
      o << " 1"; for (double p : prize) o << ' ' << p;
      for (int i = 0; i < SEATS; i++) o << " 100 85 65 40";
      std::em_in.clear(); std::em_in.str(o.str()); std::em_out.clear(); const auto b = std::chrono::steady_clock::now();
      if (live539()) { std::fprintf(stderr, "5.39 refused %s\n", o.str().c_str()); std::exit(1); }
      const double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - b).count(); s.decisions++; s.ms += ms; s.slow = std::max(s.slow, ms);
      const char* e = std::em_out.c_str(); const char type = std::strstr(e, "\"type\":\"")[8]; const int amount = std::atoi(std::strstr(e, "\"amount\":") + 9);
      return say(type == 'f' ? 0 : type == 'r' ? 2 : 1, amount);
#else
      std::fprintf(stderr, "built without 5.39\n"); std::exit(1);
#endif
    }
    if (kind == CALLS) return say(1, 0);
    if (kind == RANDOM) { const int x = r.below(3); return x == 0 && !l.canCheck ? say(0, 0) : x == 2 && l.canRaise ? say(2, std::min(l.maxRaiseTo, l.minRaiseTo + r.below(2 * t.pot() + 1))) : say(1, 0); }
    if (kind == WILD) return l.canRaise && r.real() < .5 ? say(2, r.real() < .3 ? l.maxRaiseTo : std::min(l.maxRaiseTo, std::max(l.minRaiseTo, t.currentBet + t.pot()))) : r.real() < .75 || l.canCheck ? say(1, 0) : say(0, 0);
    // tight: a simple careful player. Plays good hands for a raise, later bets good hands and calls with decent ones.
    double good;
    if (t.street == 0) { const int k = T.pre[T.combo[q.card[0]][q.card[1]]], hi = std::max(k / 13, k % 13), lo = std::min(k / 13, k % 13); good = hi == lo ? .62 + hi * .03 : hi * .045 + lo * .025 + (k / 13 > k % 13 ? .04 : 0); }      // about .84 for ace king
    else { Board b; uint8_t c[5]; for (int i = 0; i < q.n; i++) c[i] = uint8_t(q.board[i]); b.set(c, q.n); Ranker k; k.set(b); const uint32_t v = b.of(q.card[0], q.card[1]); good = 1 - k.better(v) + (b.draw(q.card[0], q.card[1], v) >= 2 ? .1 : 0); }
    if (kind == SHOVES) return good <= (t.street ? .6 : .53) ? say(l.canCheck ? 1 : 0, 0) : l.canRaise ? say(2, l.maxRaiseTo) : say(1, 0);      // all-in with nearly every second hand, as 5.39 does, but at once
    const double price = double(l.callAmount) / (t.pot(t.actor) + l.callAmount);
    if (t.street == 0) return good > (t.raises > 1 ? .9 : t.raises ? .82 : .70) && l.canRaise ? say(2, std::min(l.maxRaiseTo, std::max(l.minRaiseTo, 3 * t.currentBet))) : good > .7 || l.canCheck ? say(1, 0) : say(0, 0);
    return good > .85 && l.canRaise && t.raises < 2 ? say(2, std::min(l.maxRaiseTo, std::max(l.minRaiseTo, t.currentBet + (t.pot() + l.toCall) * 2 / 3))) : l.canCheck || good > .55 + price ? say(1, 0) : say(0, 0);
  }

  /** One hand. side[i]: which of the two kinds sits in seat i, name[i]: which of its players. Returns what each seat won. */
  void hand(const int* chips, int dealer, const Stakes& k, const uint8_t (*cards)[2], const uint8_t* board, const int* side, const int* name, const int* kinds, bool watch, uint64_t seed, double* result) {
    Table t; Question q; q.stakes = k; q.dealer = dealer; q.trust = trust; q.trust.on = true; for (int i = 0; i < SEATS; i++) q.chips[i] = chips[i]; if (money) for (double p : prize) if (p > 0) q.prize.push_back(p);
    if (!t.start(chips, dealer, k)) return; if (watch) for (int i = 0; i < SEATS; i++) if (chips[i]) { q.known[i] = true; q.seen[i] = seen[side[i]][name[i]]; }
    unsigned plays = 0, raises = 0, all = 0; int n = 0; Rng r(seed);
    while (!t.over) {
      const int p = t.actor, s = side[p]; q.id = ++n; q.seat = p; q.card[0] = cards[p][0]; q.card[1] = cards[p][1]; q.n = t.street ? t.street + 2 : 0; for (int i = 0; i < q.n; i++) q.board[i] = board[i];
      q.seed = seed * 1000 + uint64_t(n); Rng x(q.seed * 77 + 5); q.roll = x.below(1000);
      int a, to; choose(q, t, kinds[s], r, stats[s], a, to);
      if (t.street == 0) { if (a && !t.legal().canCheck) plays |= 1u << p; if (a == 2) { plays |= 1u << p; raises |= 1u << p; } }
      q.steps.push_back({ a, to }); t.act(a == 2 ? ALLIN : a, to); if (a && !t.stack[p]) all |= 1u << p;
    }
    if (watch) {      // the finished hand is read as the app reads it: all actions, and the cards that were shown
      Question x = q; x.seat = 0; x.card[0] = x.card[1] = -1; x.n = t.over == 2 ? 5 : t.street ? t.street + 2 : 0; for (int i = 0; i < x.n; i++) x.board[i] = board[i];
      if (t.over == 2) for (int i = 0; i < SEATS; i++) if (t.live() >> i & 1) { x.shown[i][0] = cards[i][0]; x.shown[i][1] = cards[i][1]; }
      Seen next[SEATS]; for (int i = 0; i < SEATS; i++) next[i] = x.seen[i]; Live g(policy, tuning, x); if (!g.read(next)) { std::fprintf(stderr, "not read: %s\n", g.wrong); std::exit(1); } for (int i = 0; i < SEATS; i++) if (chips[i]) seen[side[i]][name[i]] = next[i];
    }
    // Nobody can act any more before the last card: then the mean over many ways to deal the rest counts, which takes much of the luck out of the result.
    double mean[SEATS] = {}; em540::Prizes worth_; if (money) for (int i = 0; i < SEATS; i++) { worth_.prize[i] = prize[i]; if (prize[i] > 0) worth_.places = i + 1; }
    const int known = q.n, deals = t.over == 2 && known < 5 ? 60 : 1; uint8_t full[5], rest[52]; int left = 0; std::memcpy(full, board, 5);
    if (deals > 1) { uint64_t used = 0; for (int i = 0; i < SEATS; i++) if (chips[i]) used |= 1ull << cards[i][0] | 1ull << cards[i][1]; for (int i = 0; i < known; i++) used |= 1ull << board[i]; for (int c = 0; c < 52; c++) if (!(used >> c & 1)) rest[left++] = uint8_t(c); }
    Rng y(seed / 2 * 31 + 9); for (int d = 0; d < deals; d++) {
      if (deals > 1) for (int i = known; i < 5; i++) { const int j = i - known; std::swap(rest[j], rest[j + y.below(left - j)]); full[i] = rest[j]; }
      uint32_t score[SEATS] = {}; if (t.over == 2) { Board b; b.set(full, 5); for (int i = 0; i < SEATS; i++) if (t.live() >> i & 1) score[i] = b.of(cards[i][0], cards[i][1]); }
      double won[SEATS]; t.settle(score, won); int after[SEATS]; for (int i = 0; i < SEATS; i++) after[i] = t.stack[i] + int(won[i]);
      for (int i = 0; i < SEATS; i++) if (chips[i]) mean[i] += (money ? worth_.value(after, chips, i) - worth_.value(chips, chips, i) : t.stack[i] + won[i] - chips[i]) / deals;
    }
    for (int i = 0; i < SEATS; i++) if (chips[i]) { Stats& s = stats[side[i]]; result[i] = mean[i]; s.hands++; s.plays += plays >> i & 1; s.raises += raises >> i & 1; s.allin += all >> i & 1; s.shown += t.over == 2 && (t.live() >> i & 1); }
  }
};

int main(int n, char** a) {
  static Match m; if (n < 8 || !m.policy.open(a[1])) { std::fprintf(stderr, "see the first lines of match541.cpp\n"); return 2; }
  const double limit = std::atof(a[2]); const int seats = std::atoi(a[3]), kinds[2] = { kindOf(a[6]), kindOf(a[7]) }, processes = n > 9 ? std::atoi(a[9]) : 4; const uint64_t first = n > 8 ? std::strtoull(a[8], nullptr, 10) : 1;
  if (seats < 2 || seats > 8 || kinds[0] < 0 || kinds[1] < 0) return 2;
  for (int k : kinds) if (k == LIVE540 || k == LEARNED540) { const char* o = std::getenv("OLD"); if (!m.past.data && (!o || !m.past.open(o))) { std::fprintf(stderr, "OLD=<live540.dat>\n"); return 2; } em540::flops(); }
  Stakes k; const std::string ante = a[5]; k.ante = ante == "each" ? 10 : ante == "big" ? 100 : 0; k.bigBlindAnte = ante == "big"; int chips[SEATS] = {}; for (int i = 0; i < seats; i++) chips[i] = int(std::atof(a[4]) * 100);
  const std::vector<std::pair<std::string, double Tuning::*>> names{ { "calm", &Tuning::calm }, { "noise", &Tuning::noise }, { "doubt", &Tuning::doubt }, { "least", &Tuning::least }, { "floor", &Tuning::floor }, { "small", &Tuning::small }, { "early", &Tuning::early }, { "prized", &Tuning::prized },
    { "adapted", &Tuning::adapted }, { "unmet", &Tuning::unmet }, { "seldom", &Tuning::seldom }, { "much", &Tuning::much }, { "bluff", &Tuning::bluff }, { "habit", &Tuning::habit }, { "work", &Tuning::work },
    { "open", &Tuning::open }, { "sure", &Tuning::sure }, { "lead", &Tuning::lead }, { "ruled", &Tuning::ruled }, { "trash", &Tuning::trash }, { "light", &Tuning::light }, { "fair", &Tuning::fair }, { "gains", &Tuning::gains }, { "longer", &Tuning::longer }, { "more", &Tuning::more }, { "dear", &Tuning::dear } };
  for (const auto& x : names) { std::string big = x.first; for (char& c : big) c = char(std::toupper(c)); if (const char* e = std::getenv(big.c_str())) m.tuning.*x.second = std::atof(e); } m.other = m.tuning;
  if (const char* e = std::getenv("OTHER")) { std::istringstream in(e); std::string w; while (in >> w) { const size_t cut = w.find('='); bool known = false; for (const auto& x : names) if (cut != std::string::npos && x.first == w.substr(0, cut)) { m.other.*x.second = std::atof(w.c_str() + cut + 1); known = true; } if (!known) { std::fprintf(stderr, "unknown: %s\n", w.c_str()); return 2; } } }
  if (const char* e = std::getenv("ADAPT")) std::sscanf(e, "%lf %d", &m.trust.z, &m.trust.least);
  if (const char* e = std::getenv("PRIZES")) { std::istringstream in(e); for (int i = 0; i < SEATS && in >> m.prize[i]; i++) m.money = true; }
  const int session = std::getenv("SESSION") ? std::max(1, std::atoi(std::getenv("SESSION"))) : 300; const bool watch = kinds[0] == ADAPT || kinds[1] == ADAPT;
  std::vector<int> pipes; bool child = false; int me = 0, end[2];
  for (int i = 0; i < processes && !child; i++) { if (pipe(end)) return 1; const pid_t p = fork(); if (p < 0) return 1; if (!p) { child = true; me = i; close(end[0]); } else { close(end[1]); pipes.push_back(end[0]); } }
  if (child) {
    const auto began = std::chrono::steady_clock::now();
    for (uint64_t d = 0; std::chrono::duration<double>(std::chrono::steady_clock::now() - began).count() < limit; d++) {
      const uint64_t seed = first * 1000003 + uint64_t(me) * 100000007 + d; Rng r(seed); uint8_t deck[52]; for (int i = 0; i < 52; i++) deck[i] = uint8_t(i);
      for (int i = 0; i < 21; i++) std::swap(deck[i], deck[i + r.below(52 - i)]);
      uint8_t cards[SEATS][2]; for (int i = 0; i < seats; i++) { cards[i][0] = deck[2 * i]; cards[i][1] = deck[2 * i + 1]; }
      int side[SEATS] = {}, order[SEATS]; for (int i = 0; i < seats; i++) order[i] = i; for (int i = seats - 1; i > 0; i--) std::swap(order[i], order[r.below(i + 1)]);
      for (int i = 0; i < seats; i++) side[order[i]] = i % 2;
      if (m.money) for (int i = 0; i < seats; i++) chips[i] = int(std::atof(a[4]) * 100 * (.4 + 1.2 * r.real()));
      const int dealer = r.below(seats), age = int(d % uint64_t(session)); if (watch && !age) for (auto& x : m.seen) for (Seen& y : x) y = Seen();
      double sum = 0; for (int turn = 0; turn < 2; turn++) { double got[SEATS] = {}; int name[SEATS] = {}, c[2] = {}; for (int i = 0; i < seats; i++) name[order[i]] = c[side[order[i]]]++;
        m.hand(chips, dealer, k, cards, deck + 16, side, name, kinds, watch, seed * 2 + uint64_t(turn), got); for (int i = 0; i < seats; i++) { if (side[i] == 0) sum += got[i]; side[i] ^= 1; } }
      const double x = sum / seats / k.bb * 100;      // 10000 prize units are 100 percent, 100 chips are one big blind: the same factor
      int p = 0; while (age >= MARK[p]) p++; Stats& s = m.stats[0]; s.sum += x; s.square += x * x; s.deals++; s.part[p] += x; s.partSquare[p] += x * x; s.partDeals[p]++;
    }
    if (write(end[1], m.stats, sizeof m.stats) != ssize_t(sizeof m.stats)) return 1;
    return 0;
  }
  Stats all[2]; int ok = 0;
  for (int p : pipes) { Stats s[2]; size_t got = 0; ssize_t x; while (got < sizeof s && (x = read(p, reinterpret_cast<char*>(s) + got, sizeof s - got)) > 0) got += size_t(x); if (got != sizeof s) continue; ok++;
    for (int i = 0; i < 2; i++) { double *to = reinterpret_cast<double*>(&all[i]), *from = reinterpret_cast<double*>(&s[i]); const double slow = std::max(all[i].slow, s[i].slow); for (int f = 0; f < FIELDS; f++) to[f] += from[f]; all[i].slow = slow; } }
  while (wait(nullptr) > 0) {}
  if (ok != processes) { std::fprintf(stderr, "%d of %d processes failed\n", processes - ok, processes); return 1; }
  const auto result = [](double sum, double square, double count, double& mean, double& error) { mean = sum / count; error = 1.96 * std::sqrt(std::max(0., square / count - mean * mean) / count); };
  const Stats& s = all[0]; double mean, error; result(s.sum, s.square, s.deals, mean, error);
  std::printf("%s against %s, %d players, %s BB, ante %s: %+.1f +- %.1f %s per 100 hands (%.0f deals, each played twice)\n", a[6], a[7], seats, a[4], a[5], mean, error, m.money ? "% of the prizes" : "BB", s.deals);
  if (watch) { std::printf("  by deals since the players sat down:"); for (int p = 0; p < 4; p++) if (s.partDeals[p] > 1) { double x, e; result(s.part[p], s.partSquare[p], s.partDeals[p], x, e); std::printf("  %s%d: %+.1f +- %.1f", p < 3 ? "to " : "after ", p < 3 ? MARK[p] : MARK[2], x, e); } std::printf("\n"); }
  for (int i = 0; i < 2; i++) { const Stats& x = all[i]; std::printf("  %-10s plays %4.1f %%  raises %4.1f %%  all-in %4.1f %%  showdown %4.1f %%", a[6 + i], 100 * x.plays / x.hands, 100 * x.raises / x.hands, 100 * x.allin / x.hands, 100 * x.shown / x.hands);
    if (x.decisions) std::printf("  %.0f decisions, %.1f ms, slowest %.0f ms, calculated %.0f %%, not learned %.2f %%, adjusted %.0f %%", x.decisions, x.ms / x.decisions, x.slow, 100 * x.extended / x.decisions, 100 * x.unknown / x.decisions, 100 * x.adapted / x.decisions);
    std::printf("\n"); }
  if (const char* e = std::getenv("JSON")) {
    FILE* f = std::fopen(e, "a"); if (!f) return 1;
    std::fprintf(f, "{\"a\":\"%s\",\"b\":\"%s\",\"players\":%d,\"stackBB\":%s,\"ante\":\"%s\",\"unit\":\"%s\",\"per100Hands\":%.2f,\"plusMinus\":%.2f,\"deals\":%.0f,", a[6], a[7], seats, a[4], a[5], m.money ? "percent of the prizes" : "BB", mean, error, s.deals);
    if (watch) { std::fprintf(f, "\"session\":%d,\"since\":[", session); bool comma = false; for (int p = 0; p < 4; p++) if (s.partDeals[p] > 1) { double x, y; result(s.part[p], s.partSquare[p], s.partDeals[p], x, y); std::fprintf(f, "%s{\"toDeal\":%d,\"per100Hands\":%.2f,\"plusMinus\":%.2f}", comma ? "," : "", p < 3 ? std::min(MARK[p], session) : session, x, y); comma = true; } std::fprintf(f, "],"); }
    std::fprintf(f, "\"play\":["); for (int i = 0; i < 2; i++) { const Stats& x = all[i]; std::fprintf(f, "%s{\"hands\":%.0f,\"playsPercent\":%.1f,\"raisesPercent\":%.1f,\"allInPercent\":%.1f,\"decisions\":%.0f,\"meanMs\":%.1f,\"notLearnedPercent\":%.2f,\"adjustedPercent\":%.1f}", i ? "," : "", x.hands, 100 * x.plays / x.hands, 100 * x.raises / x.hands, 100 * x.allin / x.hands, x.decisions, x.decisions ? x.ms / x.decisions : 0, x.decisions ? 100 * x.unknown / x.decisions : 0, x.decisions ? 100 * x.adapted / x.decisions : 0); }
    std::fprintf(f, "]}\n"); if (std::fclose(f)) return 1;
  }
  return 0;
}
