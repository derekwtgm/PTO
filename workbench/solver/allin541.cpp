// EightMax 5.41, measuring only: all-ins before the flop that one seat has to answer, against players of a known style. What does the rule for them (Live::guard) win or lose, and what would the learned strategy alone?
//   allin541 <live541.dat> <players 2..8> <big blinds> <seconds> <style> [style of all others]        one style: everybody plays it; two: one player has the first one, all others the second
// Our seat plays by heart until somebody goes all-in before the flop, or asks for all our chips. There the whole decision is calculated, and its shares with the rule, without it and by heart are compared by the true values of the choices: calculated with the hands that the
// others really can have and with the way they really play. The same cards count for all three, so little is left to chance, and only decisions that matter here take time: `gain541 run` meets a few of them in a minute, this program some thousands.
// Environment: THREADS, SEED, SPREAD (0.6: everybody has between 0.4 and 1.6 times the big blinds; with prizes always so), PRIZES="50 30 20", OLD=<live540.dat> for the style old, JSON=<file>: the result also as one line, added to this file; ROWS=<file>: every decision that the rule changes.
#include <map>
#include "learn541.hpp"
#include "players541.hpp"
using namespace em541;

struct Sum { long n = 0; double sum[2] = {}, square[2] = {}; void add(const double* g) { n++; for (int i = 0; i < 2; i++) { sum[i] += g[i]; square[i] += g[i] * g[i]; } } };      // 0 with the rule, 1 by heart; both compared with the calculation without the rule
static double env(const char* name, double d) { const char* e = std::getenv(name); return e ? std::atof(e) : d; }

int main(int n, char** a) {
  Policy policy; if (n < 6 || !policy.open(a[1])) { std::fprintf(stderr, "see the first lines of allin541.cpp\n"); return 2; }
  const int seats = std::atoi(a[2]), first = styleOf(a[5]), others = n > 6 ? styleOf(a[6]) : first; const double deep = std::atof(a[3]), limit = std::atof(a[4]); if (seats < 2 || seats > 8 || first < 0 || others < 0 || deep <= 0) return 2;
  em540::Policy past; if (first == S_OLD || others == S_OLD) { const char* o = std::getenv("OLD"); if (!o || !past.open(o)) { std::fprintf(stderr, "OLD=<live540.dat>\n"); return 2; } em540::flops(); }
  std::vector<double> prize; if (const char* p = std::getenv("PRIZES")) { std::istringstream in(p); double x; while (in >> x) prize.push_back(x); } const double spread = prize.empty() ? env("SPREAD", 0) : .6; const uint64_t seed = uint64_t(env("SEED", 1));
  const Tuning tune; const Stakes stakes{ 50, 100, 10, false, 0 }; std::map<std::string, Sum> all; std::mutex lock; std::atomic<long> hands{0}, changed{0}; std::atomic<bool> failed{false}; FILE* rows = nullptr; if (const char* r = std::getenv("ROWS")) rows = std::fopen(r, "a");
  const auto now = [] { return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count(); };
  const auto work = [&](int id) { const double end = now() + limit; for (long nth = 1; now() < end && !failed; nth++) {
    hands++; Rng r(seed * 1000003 + uint64_t(id) * 7919 + uint64_t(nth) * 0x9e3779b97f4a7c15ull); Question q; q.stakes = stakes; q.prize = prize; q.dealer = r.below(seats); for (int i = 0; i < SEATS; i++) q.chips[i] = i < seats ? int(deep * 100 * (1 - spread + 2 * spread * r.real())) : 0;
    uint8_t deck[52]; for (int i = 0; i < 52; i++) deck[i] = uint8_t(i); for (int i = 0; i < 21; i++) std::swap(deck[i], deck[i + r.below(52 - i)]);
    const int me = r.below(seats), special = (me + 1 + r.below(seats - 1)) % seats; int styles[SEATS] = {}; for (int i = 0; i < seats; i++) if (i != me) styles[i] = i == special ? first : others;
    Table t; if (!t.start(q.chips, q.dealer, stakes)) continue; Question whole = q; whole.n = 5; for (int i = 0; i < 5; i++) whole.board[i] = q.board[i] = deck[16 + i]; whole.seat = q.seat = me; for (int i = 0; i < 2; i++) whole.card[i] = q.card[i] = deck[2 * me + i];
    Truth w(policy, tune, whole, styles, past.data ? &past : nullptr); if (!w.open(false)) { failed = true; return; } w.ready(); Deal d; std::memset(static_cast<void*>(&d), 0, sizeof d); d.number = 1;
    for (int i = 0; i < seats; i++) for (int k = 0; k < 2; k++) d.card[i][k] = deck[2 * i + k]; for (int i = 0; i < 5; i++) d.board[i] = deck[16 + i]; for (int i = 0; i < SEATS; i++) { for (float& x : d.u[i]) x = float(r.next() >> 40) * 0x1p-24f; d.blur[i] = r.next(); }
    int used[SEATS] = {}; q.n = 0; while (!t.over && !t.street && !(t.folded >> me & 1)) {
      const int p = t.actor, he = t.aggressor, cost = t.legal().callAmount; if (p != me || he < 0 || !t.raises || cost <= 0 || (t.stack[he] && cost < t.stack[me])) { int act, to; w.play(t, d, p, used[p]++, act, to); q.steps.push_back({ act == ALLIN ? 2 : act, act == ALLIN ? to : 0 }); t.act(act, to); continue; }
      q.seed = r.next() >> 12; q.roll = 0; Live live(policy, tune, q); std::vector<Choice> plain; live.keep = &plain; if (!live.replay()) { std::fprintf(stderr, "refused: %s\n", live.wrong); failed = true; return; } const Answer x = live.decide(); const size_t m = plain.size(); if (x.chosen < 0 || !m) { failed = true; return; }
      std::vector<double> y; Live::weigh(live.tuning, live.place(x), plain, y); Live::draw(plain, y, 0); double sum = 0; for (const Choice& c : plain) if (!c.also) sum += c.learned; const auto part = [&](size_t k, int what) { const Choice& c = plain[k]; return what == 2 && sum > 0 ? c.also ? 0. : c.learned / sum : (what == 1 ? x.choices[k].share : c.share) / 1000.; };      // 0 without the rule, 1 with it, 2 by heart
      double g[2] = {}, off[2] = {}, v[2] = {}, fold[3] = {}; for (size_t k = 0; k < m; k++) for (int i = 0; i < 2; i++) off[i] += std::abs(part(k, i + 1) - part(k, 0));
      if (off[0] > .002 || off[1] > .002) {
        Truth z(policy, tune, q, styles, past.data ? &past : nullptr); if (!z.replayReally() || !z.prepare()) { std::fprintf(stderr, "the true values cannot be calculated\n"); failed = true; return; }
        std::vector<Table> after(m, z.table); for (size_t k = 0; k < m; k++) after[k].act(plain[k].act, plain[k].to); std::vector<double> worth(m, 0.); Rng u(r.next()); Deal e; int done = 0; for (; done < 400 && z.deal(e, u); done++) for (size_t k = 0; k < m; k++) if (!plain[k].also) worth[k] += z.finish(after[k], e, Live::LEARNED); if (!done) { failed = true; return; }
        for (size_t k = 0; k < m; k++) { worth[k] *= (z.money.on ? 100. : 1.) / done; for (int i = 0; i < 2; i++) g[i] += (part(k, i + 1) - part(k, 0)) * worth[k]; if (plain[k].act <= CALL) v[plain[k].act] = worth[k]; if (plain[k].act == FOLD) for (int i = 0; i < 3; i++) fold[i] = part(k, i); }
      }
      const int left = bits(t.live()); std::string kind = left == 2 ? "nobody else is left" : "others are still in the hand"; std::lock_guard<std::mutex> l(lock); all["all"].add(g); all[kind].add(g); changed += off[0] > .002;
      if (rows && off[0] > .002) { std::string acts, chips; char b[40]; for (const auto& s : q.steps) { std::snprintf(b, sizeof b, s.action == 2 ? "r%.4g " : s.action ? "c " : "f ", s.to / 100.); acts += b; } for (int i = 0; i < seats; i++) { std::snprintf(b, sizeof b, i ? ",%.4g" : "%.4g", q.chips[(q.dealer + i) % seats] / 100.); chips += b; }
        const char* N = "23456789TJQKA"; const int hi = std::max(q.card[0], q.card[1]) >> 2, lo = std::min(q.card[0], q.card[1]) >> 2; std::fprintf(rows, "%d players, chips from the button on %s, seat %d, %c%c%s after %s: folds %.3f without the rule, %.3f with it, %.3f by heart; a call is worth %.4g more than to fold\n", seats, chips.c_str(), (me - q.dealer + seats) % seats, N[hi], N[lo], hi == lo ? "" : (q.card[0] & 3) == (q.card[1] & 3) ? "s" : "o", acts.c_str(), fold[0], fold[1], fold[2], v[CALL] - v[FOLD]); }
      break;
    }
  } };
  std::vector<std::thread> t; for (int i = 0; i < std::max(1, int(env("THREADS", 4))); i++) t.emplace_back(work, i); for (auto& x : t) x.join(); if (rows) std::fclose(rows); if (failed || !hands) return 1;
  // a value of one hand in hundredths of a big blind (or of a percent of the prizes) is the same number in whole ones for a hundred hands
  const double h = double(hands.load()); std::string out = "{\"players\":" + std::to_string(seats) + ",\"bb\":" + a[3] + ",\"spread\":" + (spread > 0 ? "true" : "false") + ",\"prizes\":" + (prize.empty() ? "false" : "true") + ",\"styles\":[\"" + STYLE[first] + "\",\"" + STYLE[others] + "\"],\"hands\":" + std::to_string(hands.load()) + ",\"changed\":" + std::to_string(changed.load());
  std::printf("%ld hands, %ld all-ins to answer, %ld answers changed by the rule; %s for 100 hands more than without the rule: with it, and by heart\n", hands.load(), all["all"].n, changed.load(), prize.empty() ? "BB" : "% of the prizes");
  for (const auto& [name, s] : all) { double mean[2], error[2]; for (int i = 0; i < 2; i++) { mean[i] = s.sum[i] / h; error[i] = 1.96 * std::sqrt(std::max(0., s.square[i] / h - mean[i] * mean[i]) / h); } std::printf("  %-30s %7ld  %+8.3f +- %6.3f   %+8.3f +- %6.3f\n", name.c_str(), s.n, mean[0], error[0], mean[1], error[1]); char b[200]; std::snprintf(b, sizeof b, ",\"%s\":{\"allIns\":%ld,\"rule\":%.4f,\"error\":%.4f,\"byHeart\":%.4f,\"errorByHeart\":%.4f}", name == "all" ? "all" : name[0] == 'n' ? "alone" : "others", s.n, mean[0], error[0], mean[1], error[1]); out += b; }
  if (const char* f = std::getenv("JSON")) if (FILE* o = std::fopen(f, "a")) { std::fprintf(o, "%s}\n", out.c_str()); std::fclose(o); } return 0;
}
