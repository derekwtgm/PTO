// EightMax 5.41, measuring only: what the live calculation wins or loses compared with the learned strategy alone, against players of a known style.
//   gain541 run <live541.dat> <style> <players 2..8> <big blinds> <seconds> [seen file] [hands seen]     one seat plays live, all others play the style
//   gain541 watch <live541.dat> <style> <players> <big blinds> <sessions> <seen file>                    what the opponent model has learned after 10, 30, 100, 300 and 1000 hands
//   gain541 fast <live541.dat> <style> <players> <big blinds> <seconds>                                  what the learned strategy alone wins against the style
// One seat plays live. At each of its decisions the shares of the live calculation and of the learned strategy are compared by the true values of the choices: calculated with the hands the others
// really can have and with the way they really play, our seat then going on after the learned strategy. The sum over a hand is exactly what live play wins more than the learned strategy
// alone (performance difference lemma, Kakade and Langford 2002), with far less noise than two matches.
// Environment: THREADS, SEED, ANTE (each, big, none), PRIZES="50 30 20", RECORD=<file> (all decisions, for tune541.py), OLD=<live540.dat>, ADAPT="z least" (z x 100), TRUE=<deals per choice, 400>, and the names in Tuning
#include <map>
#include "learn541.hpp"
#include "players541.hpp"
using namespace em541;

static double env(const char* n, double d) { const char* e = std::getenv(n); return e ? std::atof(e) : d; }
struct Sum { double n = 0, s = 0, q = 0; void add(double x) { n++; s += x; q += x * x; } void add(const Sum& o) { n += o.n; s += o.s; q += o.q; } double mean() const { return n ? s / n : 0; } double error() const { return n > 1 ? std::sqrt(std::max(0., q / n - mean() * mean()) / n) : 0; } };

int main(int n, char** a) {
  const std::string mode = n > 1 ? a[1] : ""; Policy policy; if (n < 7 || !policy.open(a[2])) { std::fprintf(stderr, "see the first lines of gain541.cpp\n"); return 2; }
  const int style = styleOf(a[3]), seats = std::atoi(a[4]); const double deep = std::atof(a[5]); if (style < 0 || seats < 2 || seats > 8) return 2; em540::Policy past; if (const char* o = std::getenv("OLD")) { if (!past.open(o)) return 2; em540::flops(); } else if (style == S_OLD) return 2;
  Tuning tune; tune.doubt = env("DOUBT", tune.doubt); tune.calm = env("CALM", tune.calm); tune.noise = env("NOISE", tune.noise); tune.small = env("SMALL", tune.small); tune.floor = env("FLOOR", tune.floor); tune.least = env("LEAST", tune.least); tune.early = env("EARLY", tune.early); tune.prized = env("PRIZED", tune.prized); tune.adapted = env("ADAPTED", tune.adapted); tune.unmet = env("UNMET", tune.unmet); tune.habit = env("HABIT", tune.habit); tune.path = env("PATHS", tune.path); tune.first = long(env("FIRST", double(tune.first))); tune.most = long(env("MOST", double(tune.most))); tune.work = env("WORK", tune.work); tune.solve = env("SOLVE", 1) > 0; tune.play = env("PLAY", 1) > 0; tune.sizes = env("SIZES", 1) > 0;
  const std::string ante = std::getenv("ANTE") ? std::getenv("ANTE") : "each"; Stakes stakes{ 50, 100, ante == "each" ? 10 : ante == "big" ? 100 : 0, ante == "big", 0 }; std::vector<double> prize; if (const char* p = std::getenv("PRIZES")) { std::istringstream in(p); double x; while (in >> x) prize.push_back(x); }
  const uint64_t seed = uint64_t(env("SEED", 1)); Trust trust; if (const char* e = std::getenv("ADAPT")) { double z; std::sscanf(e, "%lf %d", &z, &trust.least); trust.z = z / 100; trust.on = true; }
  const auto table = [&](Rng& r, Question& q, uint8_t* deck) { for (int i = 0; i < 52; i++) deck[i] = uint8_t(i); for (int i = 0; i < 21; i++) std::swap(deck[i], deck[i + r.below(52 - i)]); q.stakes = stakes; q.dealer = r.below(seats); for (int i = 0; i < SEATS; i++) q.chips[i] = i < seats ? int(deep * 100 * (prize.empty() ? 1 : .4 + 1.2 * r.real())) : 0; q.prize = prize; q.steps.clear(); };
  std::mutex lock;

  if (mode == "watch") {      // sessions: one seat of the style (seat 0) among players who play the learned strategy
    const int sessions = std::atoi(a[6]); static const int marks[5] = { 10, 30, 100, 300, 1000 }; std::vector<Seen> kept(size_t(sessions) * 5); std::atomic<int> todo{0}; const double began = seconds();
    parallel([&](int) {
      for (int s; (s = todo++) < sessions;) {
        Rng r(seed * 1000003 + uint64_t(s)); Seen seen[SEATS]; int styles[SEATS] = {}; styles[0] = style; uint8_t deck[52];
        for (int h = 1, k = 0; h <= marks[4]; h++) {
          Question q; table(r, q, deck); Table t; t.start(q.chips, q.dealer, stakes); q.n = 5; for (int i = 0; i < 5; i++) q.board[i] = deck[16 + i]; q.seat = seats - 1; q.card[0] = deck[2 * seats - 2]; q.card[1] = deck[2 * seats - 1];
          Truth w(policy, tune, q, styles, past.data ? &past : nullptr); w.open(false); w.ready(); Deal d; std::memset(static_cast<void*>(&d), 0, sizeof d); d.number = 1; for (int i = 0; i < seats; i++) { d.card[i][0] = deck[2 * i]; d.card[i][1] = deck[2 * i + 1]; } for (int i = 0; i < 5; i++) d.board[i] = deck[16 + i]; for (int i = 0; i < SEATS; i++) { for (float& x : d.u[i]) x = float(r.next() >> 40) * 0x1p-24f; for (auto& x : d.blur[i]) x = r.next(); } for (int i = 0; i < 3; i++) d.texture[i] = w.form[i];
          int used[SEATS] = {}; while (!t.over) { int act, to; const int p = t.actor; w.play(t, d, p, used[p]++, act, to); q.steps.push_back({ act == ALLIN ? 2 : act, act == ALLIN ? to : 0 }); t.act(act, to); }
          if (t.over == 2) for (int i = 0; i < seats; i++) if (t.live() >> i & 1) { q.shown[i][0] = d.card[i][0]; q.shown[i][1] = d.card[i][1]; }
          q.card[0] = q.card[1] = -1; q.n = t.over == 2 || t.street ? t.street + 2 : 0; if (t.over == 2) q.n = 5; for (int i = 0; i < SEATS; i++) q.seen[i] = seen[i]; q.trust.on = true; Live reader(policy, tune, q); if (!reader.read(seen)) { std::fprintf(stderr, "not read: %s\n", reader.wrong); std::exit(1); }
          if (h == marks[k]) kept[size_t(s * 5 + k++)] = seen[0];
        }
      }
    });
    FILE* f = std::fopen(a[7], "wb"); if (!f || std::fwrite(kept.data(), sizeof(Seen), kept.size(), f) != kept.size() || std::fclose(f)) return 1; std::printf("%s, %d players, %g BB: %d sessions of %d hands, %.1f s\n", a[3], seats, deep, sessions, marks[4], seconds() - began);
    for (int k = 0; k < 5; k++) { std::printf("  after %4d hands:", marks[k]); static const char* kinds[KINDS] = { "unopened", "raise", "more", "no bet", "bet", "raise later" }; for (int c = 0; c < KINDS; c++) { double did[4] = {}, usual[4] = {}, use[4] = {}; for (int s = 0; s < sessions; s++) { const Seen& x = kept[size_t(s * 5 + k)]; const Model m = Model::of(x, Trust{ true, trust.z, trust.least }); for (int j = 0; j < 4; j++) { did[j] += x.did[c][j]; usual[j] += x.usual[c][j]; use[j] += log2of(m.factor[c][j]) / sessions; } } double all = did[0] + did[1] + did[2] + did[3]; if (all < 1) continue; std::printf("  %s", kinds[c]); for (int j = 0; j < 4; j++) std::printf(" %.0f/%.0f%s%+.1f", 100 * did[j] / all, 100 * usual[j] / all, "%", use[j]); } double loose = 0, size = 0; for (int s = 0; s < sessions; s++) { const Model m = Model::of(kept[size_t(s * 5 + k)], Trust{ true, trust.z, trust.least }); loose += m.loose / sessions; size += m.size[1] / sessions; } std::printf("  loose %.2f size %.2f\n", loose, size); }
    return 0;
  }

  const double limit = std::atof(a[6]); int styles[SEATS]; for (int& s : styles) s = style;
  if (mode == "fast") {
    Sum all; parallel([&](int id) {
      Sum mine; Rng r(seed * 1000003 + uint64_t(id) * 7919); uint8_t deck[52]; const double end = seconds() + limit;
      for (long k = 0; k % 64 || seconds() < end; k++) {
        Question q; table(r, q, deck); q.seat = r.below(seats); q.card[0] = deck[2 * q.seat]; q.card[1] = deck[2 * q.seat + 1]; q.n = 0; Truth w(policy, tune, q, styles, past.data ? &past : nullptr); if (!w.open(false)) std::exit(1); w.ready(); w.prepare(); Deal d; double x = 0; Rng y(r.next()); for (int i = 0; i < 16; i++) { w.deal(d, y); x += w.finish(w.table, d, Live::LEARNED); } double before = q.chips[q.seat]; if (w.money.on) { int c[SEATS]; for (int i = 0; i < SEATS; i++) c[i] = q.chips[i]; before = w.money.value(c, q.seat); }
        mine.add((x / 16 - before) * (w.money.on ? 100 : 1));
      }
      std::lock_guard<std::mutex> g(lock); all.add(mine);
    });
    std::printf("learned strategy alone against %s, %d players, %g BB: %+.2f +- %.2f %s per 100 hands (%.0f hands)\n", a[3], seats, deep, all.mean(), 1.96 * all.error(), prize.empty() ? "BB" : "% of the prizes", all.n * 16); return 0;
  }

  std::vector<Seen> seen; int mark = -1; if (n > 8) { FILE* f = std::fopen(a[7], "rb"); if (!f) return 2; Seen s; while (std::fread(&s, sizeof s, 1, f) == 1) seen.push_back(s); std::fclose(f); const int h = std::atoi(a[8]); mark = h >= 1000 ? 4 : h >= 300 ? 3 : h >= 100 ? 2 : h >= 30 ? 1 : 0; }
  FILE* record = nullptr; if (const char* f = std::getenv("RECORD")) record = std::fopen(f, "a"); const int deals = int(env("TRUE", 400)); Sum total, street[4], method[4]; double ms = 0, slow = 0; long asked = 0, moved = 0;
  parallel([&](int id) {
    Sum mine, by[4], how[4]; Rng r(seed * 1000003 + uint64_t(id) * 7919); uint8_t deck[52]; const double end = seconds() + limit; double took = 0, longest = 0; long count = 0, changed = 0; std::string lines;
    while (seconds() < end) {
      Question q; table(r, q, deck); q.trust = trust; const int me = r.below(seats); if (mark >= 0) for (int i = 0; i < seats; i++) if (i != me) { q.known[i] = true; q.seen[i] = seen[size_t(r.below(int(seen.size() / 5)) * 5 + mark)]; }
      Table t; t.start(q.chips, q.dealer, stakes); Question all = q; all.n = 5; for (int i = 0; i < 5; i++) all.board[i] = q.board[i] = deck[16 + i]; all.seat = me; all.card[0] = deck[2 * me]; all.card[1] = deck[2 * me + 1];
      Truth w(policy, tune, all, styles, past.data ? &past : nullptr); if (!w.open(false)) std::exit(1); w.ready(); Deal d; std::memset(static_cast<void*>(&d), 0, sizeof d); d.number = 1; for (int i = 0; i < seats; i++) { d.card[i][0] = deck[2 * i]; d.card[i][1] = deck[2 * i + 1]; } for (int i = 0; i < 5; i++) d.board[i] = deck[16 + i]; for (int i = 0; i < SEATS; i++) { for (float& x : d.u[i]) x = float(r.next() >> 40) * 0x1p-24f; for (auto& x : d.blur[i]) x = r.next(); } for (int i = 0; i < 3; i++) d.texture[i] = w.form[i];
      int used[SEATS] = {}; double gain = 0, each[4] = {}, kinds[4] = {}; q.seat = me; q.card[0] = deck[2 * me]; q.card[1] = deck[2 * me + 1];
      while (!t.over && !(t.folded >> me & 1)) {
        const int p = t.actor; int act, to;
        if (p != me) w.play(t, d, p, used[p]++, act, to);
        else {
          q.id++; q.n = t.street ? t.street + 2 : 0; q.seed = r.next() >> 12; q.roll = r.below(1000); Live live(policy, tune, q); std::vector<Choice> kept; if (record) live.keep = &kept; if (!live.replay()) { std::fprintf(stderr, "refused: %s\n", live.wrong); std::exit(1); }
          const Answer x = live.decide(); if (x.chosen < 0) std::exit(1); took += x.ms; longest = std::max(longest, x.ms); count++; const Choice& c = x.choices[size_t(x.chosen)]; act = c.act; to = c.to;
          std::vector<double> plain(x.choices.size(), 0.); double sum = 0; for (size_t k = 0; k < plain.size(); k++) if (x.choices[k].act <= CALL || k == size_t(x.choices[k].kin)) { double y = 0; if (x.choices[k].act <= CALL) y = live.learned[x.choices[k].act]; else for (int j = R1; j <= ALLIN; j++) if ((live.mask >> j & 1) && live.size[j] == x.choices[k].to) y += live.learned[j]; plain[k] = y; sum += y; }
          if (sum <= 0) { plain[t.legal().canCheck ? 0 : 0] = sum = 1; }
          double differ = 0; for (size_t k = 0; k < plain.size(); k++) { plain[k] /= sum; differ += std::abs(plain[k] - x.choices[k].share / 1000.); }
          if (differ > .002 || record) {
            changed++; Truth z(policy, tune, q, styles, past.data ? &past : nullptr); if (!z.replayReally() || !z.prepare()) { std::fprintf(stderr, "truth failed\n"); std::exit(1); }
            const size_t m = x.choices.size(); std::vector<double> v(m, 0.); std::vector<Table> after(m, z.table); for (size_t k = 0; k < m; k++) after[k].act(x.choices[k].act, x.choices[k].to); Rng y(r.next()); Deal e; int done = 0; for (; done < deals && z.deal(e, y); done++) for (size_t k = 0; k < m; k++) if (record || plain[k] > 0 || x.choices[k].share) v[k] += z.finish(after[k], e, Live::LEARNED);
            if (done) { double g = 0; for (size_t k = 0; k < m; k++) g += (x.choices[k].share / 1000. - plain[k]) * v[k] / done; g *= z.money.on ? 100 : 1; gain += g; each[t.street] += g; const int kind = x.method[0] == 'l' ? 0 : x.method[0] == 'e' ? 1 : x.method[0] == 'p' ? 2 : 3; kinds[kind] += g;
              if (record) {      // for tune541: one line for each decision, with the choices as they were before they were mixed
                char b[256]; std::snprintf(b, sizeof b, "D %ld %d %d %d %d %d %d %d %.6g %.6g %zu", long(mine.n), t.street, kind, bits(t.live()), int(live.met), int(live.adapted), int(z.money.on && live.risky), int(kind == 0), double(live.table.pot(me)) * live.unit * (z.money.on ? 100 : 1), double(live.table.bb) * live.unit * (z.money.on ? 100 : 1), m); lines += b;
                for (size_t k = 0; k < m; k++) { const Choice& h = kept.size() == m ? kept[k] : x.choices[k]; const double big = z.money.on ? 100 : 1; std::snprintf(b, sizeof b, "  %d %d %.5f %d %d %d %.5f %.6g %.4g %d %.6g", h.act, h.to, plain[k], h.kin, int(h.also), int(h.leads), h.learned, h.value * big, h.noise * big, x.choices[k].share, v[k] / done * big); lines += b; } lines += "\n"; } }
          }
        }
        q.steps.push_back({ act == ALLIN ? 2 : act, act == ALLIN ? to : 0 }); t.act(act, to);
      }
      mine.add(gain); for (int i = 0; i < 4; i++) { by[i].add(each[i]); how[i].add(kinds[i]); }
    }
    if (record) { char b[64]; std::snprintf(b, sizeof b, "N %ld\n", long(mine.n)); lines += b; }
    std::lock_guard<std::mutex> g(lock); total.add(mine); for (int i = 0; i < 4; i++) { street[i].add(by[i]); method[i].add(how[i]); } ms += took; slow = std::max(slow, longest); asked += count; moved += changed; if (record) std::fwrite(lines.data(), 1, lines.size(), record);
  });
  if (record) std::fclose(record);
  std::printf("live more than learned alone, against %s%s, %d players, %g BB: %+.2f +- %.2f %s per 100 hands (%.0f hands, %ld decisions of %.1f ms, longest %.0f, %.0f %% changed)", a[3], mark >= 0 ? (std::string(" after ") + a[8] + " hands").c_str() : "", seats, deep, total.mean(), 1.96 * total.error(), prize.empty() ? "BB" : "% of the prizes", total.n, asked, ms / double(asked), slow, 100. * double(moved) / double(asked));
  static const char *streets[] = { "preflop", "flop", "turn", "river" }, *methods[] = { "learned", "exact", "played", "solved" }; std::printf("\n   "); for (int i = 0; i < 4; i++) std::printf(" %s %+.2f +- %.2f", streets[i], street[i].mean(), 1.96 * street[i].error()); std::printf(" |"); for (int i = 0; i < 4; i++) std::printf(" %s %+.2f +- %.2f", methods[i], method[i].mean(), 1.96 * method[i].error()); std::printf("\n");
}
