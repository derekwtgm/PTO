// EightMax 5.41, measuring only: what the live calculation wins or loses compared with the learned strategy alone, against players of a known style.
//   gain541 run <live541.dat> <style> <players 2..8> <big blinds> <seconds> [seen file] [hands seen]     one seat plays live, all others play the style
//   gain541 watch <live541.dat> <style> <players> <big blinds> <sessions> <seen file>                    what the opponent model has learned after 10, 30, 100, 300 and 1000 hands
//   gain541 fast <live541.dat> <style> <players> <big blinds> <seconds>                                  what the learned strategy alone wins against the style
//   gain541 guess <live541.dat> <style> <players> <big blinds> <hands> <seen file> <hands seen>           how well the others are known then: their cards when it is our turn, and what they do next
// One seat plays live. At each of its decisions the shares of the live calculation and of the learned strategy are compared by the true values of the choices: calculated with the hands the others
// really can have and with the way they really play, our seat then going on after the learned strategy. The sum over a hand is exactly what live play wins more than the learned strategy
// alone (performance difference lemma, Kakade and Langford 2002), with far less noise than two matches.
// Environment: THREADS, SEED, ANTE (each, big, none), PRIZES="50 30 20", RECORD=<file> (all decisions, for tune541.py), OLD=<live540.dat>, ADAPT="z least" (z x 100), TRUE=<deals per choice, 400>, and the names in Tuning
// JSON=<file>: the result of run and fast also as one line of JSON, added to this file. HANDS: length of a session in watch (1000). SESSION=<hands>: run plays whole sessions of so many hands (with ADAPT): it begins
// without knowing anybody and learns from every hand, as at a table of the app.
#include <map>
#include "learn541.hpp"
#include "players541.hpp"
using namespace em541;

static double env(const char* n, double d) { const char* e = std::getenv(n); return e ? std::atof(e) : d; }
struct Sum { double n = 0, s = 0, q = 0; void add(double x) { n++; s += x; q += x * x; } void add(const Sum& o) { n += o.n; s += o.s; q += o.q; } double mean() const { return n ? s / n : 0; } double error() const { return n > 1 ? std::sqrt(std::max(0., q / n - mean() * mean()) / n) : 0; } };

int main(int n, char** a) {
  const std::string mode = n > 1 ? a[1] : ""; Policy policy; if (n < 7 || !policy.open(a[2])) { std::fprintf(stderr, "see the first lines of gain541.cpp\n"); return 2; }
  const int style = styleOf(a[3]), seats = std::atoi(a[4]); const double deep = std::atof(a[5]); if (style < 0 || seats < 2 || seats > 8) return 2; em540::Policy past; if (const char* o = std::getenv("OLD")) { if (!past.open(o)) return 2; em540::flops(); } else if (style == S_OLD) return 2;
  Tuning tune; tune.doubt = env("DOUBT", tune.doubt); tune.calm = env("CALM", tune.calm); tune.noise = env("NOISE", tune.noise); tune.small = env("SMALL", tune.small); tune.floor = env("FLOOR", tune.floor); tune.least = env("LEAST", tune.least); tune.early = env("EARLY", tune.early); tune.prized = env("PRIZED", tune.prized); tune.adapted = env("ADAPTED", tune.adapted); tune.unmet = env("UNMET", tune.unmet); tune.habit = env("HABIT", tune.habit); tune.path = env("PATHS", tune.path); tune.first = long(env("FIRST", double(tune.first))); tune.most = long(env("MOST", double(tune.most))); tune.work = env("WORK", tune.work); tune.solve = env("SOLVE", 1) > 0; tune.play = env("PLAY", 1) > 0; tune.sizes = int(env("SIZES", 1)); tune.seldom = env("SELDOM", tune.seldom); tune.others = env("OTHERS", tune.others); tune.much = env("MUCH", tune.much); tune.bluff = env("BLUFF", tune.bluff);
  tune.open = env("OPEN", tune.open); tune.sure = env("SURE", tune.sure); tune.guard = env("GUARD", tune.guard) != 0; tune.more = env("MORE", tune.more); tune.dear = env("DEAR", tune.dear); tune.lead = env("LEAD", tune.lead); tune.ruled = env("RULED", tune.ruled); tune.trash = env("TRASH", tune.trash); tune.light = env("LIGHT", tune.light); tune.fair = env("FAIR", tune.fair); tune.gains = env("GAINS", tune.gains); tune.longer = env("LONGER", tune.longer);
  const std::string ante = std::getenv("ANTE") ? std::getenv("ANTE") : "each"; Stakes stakes{ 50, 100, ante == "each" ? 10 : ante == "big" ? 100 : 0, ante == "big", 0 }; std::vector<double> prize; if (const char* p = std::getenv("PRIZES")) { std::istringstream in(p); double x; while (in >> x) prize.push_back(x); }
  const uint64_t seed = uint64_t(env("SEED", 1)); Trust trust; if (const char* e = std::getenv("ADAPT")) { double z; std::sscanf(e, "%lf %d", &z, &trust.least); trust.z = z / 100; trust.on = true; }
  const auto table = [&](Rng& r, Question& q, uint8_t* deck) { for (int i = 0; i < 52; i++) deck[i] = uint8_t(i); for (int i = 0; i < 21; i++) std::swap(deck[i], deck[i + r.below(52 - i)]); q.stakes = stakes; q.dealer = r.below(seats); for (int i = 0; i < SEATS; i++) q.chips[i] = i < seats ? int(deep * 100 * (prize.empty() ? 1 : .4 + 1.2 * r.real())) : 0; q.prize = prize; q.steps.clear(); };
  std::mutex lock; const auto told = [&](double mean, double chance, double hands, int after, long session = 0) {
    const char* f = std::getenv("JSON"); FILE* o = f ? std::fopen(f, "a") : nullptr; if (!o) return;
    std::fprintf(o, "{\"mode\":\"%s\",\"style\":\"%s\",\"players\":%d,\"stackBB\":%g,\"ante\":\"%s\",\"unit\":\"%s\",\"after\":%d,\"session\":%ld,\"per100Hands\":%.3f,\"plusMinus\":%.3f,\"hands\":%.0f}\n", mode.c_str(), a[3], seats, deep, ante.c_str(), prize.empty() ? "BB" : "% of the prizes", after, session, mean, chance, hands); std::fclose(o);
  };

  if (mode == "watch") {      // sessions: one seat of the style (seat 0) among players who play the learned strategy
    const int sessions = std::atoi(a[6]), length = int(env("HANDS", 1000)); static const int marks[5] = { 10, 30, 100, 300, 1000 }; std::vector<Seen> kept(size_t(sessions) * 5); std::atomic<int> todo{0}; const double began = seconds();
    parallel([&](int) {
      for (int s; (s = todo++) < sessions;) {
        Rng r(seed * 1000003 + uint64_t(s)); Seen seen[SEATS]; int styles[SEATS] = {}; styles[0] = style; uint8_t deck[52];
        for (int h = 1, k = 0; h <= length && k < 5; h++) {
          Question q; table(r, q, deck); Table t; t.start(q.chips, q.dealer, stakes); q.n = 5; for (int i = 0; i < 5; i++) q.board[i] = deck[16 + i]; q.seat = seats - 1; q.card[0] = deck[2 * seats - 2]; q.card[1] = deck[2 * seats - 1];
          Truth w(policy, tune, q, styles, past.data ? &past : nullptr); w.open(false); w.ready(); Deal d; std::memset(static_cast<void*>(&d), 0, sizeof d); d.number = 1; for (int i = 0; i < seats; i++) { d.card[i][0] = deck[2 * i]; d.card[i][1] = deck[2 * i + 1]; } for (int i = 0; i < 5; i++) d.board[i] = deck[16 + i]; for (int i = 0; i < SEATS; i++) { for (float& x : d.u[i]) x = float(r.next() >> 40) * 0x1p-24f; d.blur[i] = r.next(); } for (int i = 0; i < 3; i++) d.texture[i] = w.form[i];
          int used[SEATS] = {}; while (!t.over) { int act, to; const int p = t.actor; w.play(t, d, p, used[p]++, act, to); q.steps.push_back({ act == ALLIN ? 2 : act, act == ALLIN ? to : 0 }); t.act(act, to); }
          if (t.over == 2) for (int i = 0; i < seats; i++) if (t.live() >> i & 1) { q.shown[i][0] = d.card[i][0]; q.shown[i][1] = d.card[i][1]; }
          q.card[0] = q.card[1] = -1; q.n = t.over == 2 || t.street ? t.street + 2 : 0; if (t.over == 2) q.n = 5; for (int i = 0; i < SEATS; i++) q.seen[i] = seen[i]; q.trust.on = true; Live reader(policy, tune, q); if (!reader.read(seen)) { std::fprintf(stderr, "not read: %s\n", reader.wrong); std::exit(1); }
          if (h == marks[k]) kept[size_t(s * 5 + k++)] = seen[0];
        }
      }
    });
    FILE* f = std::fopen(a[7], "wb"); if (!f || std::fwrite(kept.data(), sizeof(Seen), kept.size(), f) != kept.size() || std::fclose(f)) return 1; std::printf("%s, %d players, %g BB: %d sessions of %d hands, %.1f s\n", a[3], seats, deep, sessions, length, seconds() - began);
    for (int k = 0; k < 5 && marks[k] <= length; k++) { std::printf("  after %4d hands:", marks[k]); static const char* kinds[KINDS] = { "unopened", "raise", "more", "no bet", "bet", "raise later" }; for (int c = 0; c < KINDS; c++) { double did[4] = {}, usual[4] = {}, use[4] = {}; for (int s = 0; s < sessions; s++) { const Seen& x = kept[size_t(s * 5 + k)]; const Model m = Model::of(x, Trust{ true, trust.z, trust.least }); for (int j = 0; j < 4; j++) { did[j] += x.did[c][j]; usual[j] += x.usual[c][j]; use[j] += log2of(m.factor[c][j]) / sessions; } } double all = did[0] + did[1] + did[2] + did[3]; if (all < 1) continue; std::printf("  %s", kinds[c]); for (int j = 0; j < 4; j++) std::printf(" %.0f/%.0f%s%+.1f", 100 * did[j] / all, 100 * usual[j] / all, "%", use[j]); } double loose = 0, size = 0; for (int s = 0; s < sessions; s++) { const Model m = Model::of(kept[size_t(s * 5 + k)], Trust{ true, trust.z, trust.least }); loose += m.loose / sessions; size += m.size[1] / sessions; } std::printf("  loose %.2f size %.2f\n", loose, size); }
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
    std::printf("learned strategy alone against %s, %d players, %g BB: %+.2f +- %.2f %s per 100 hands (%.0f hands)\n", a[3], seats, deep, all.mean(), 1.96 * all.error(), prize.empty() ? "BB" : "% of the prizes", all.n * 16); told(all.mean(), 1.96 * all.error(), all.n * 16, 0); return 0;
  }

  std::vector<Seen> seen; int mark = -1; if (n > 8) { FILE* f = std::fopen(a[7], "rb"); if (!f) return 2; Seen s; while (std::fread(&s, sizeof s, 1, f) == 1) seen.push_back(s); std::fclose(f); const int h = std::atoi(a[8]); mark = h >= 1000 ? 4 : h >= 300 ? 3 : h >= 100 ? 2 : h >= 30 ? 1 : 0; }
  if (mode == "guess") {      // in bits: how much more probability the model gives to the cards that somebody really holds, and to what he really does, than without knowing him; for the cards also the most that is possible
    struct Known { Sum model, truth; void add(const Known& o) { model.add(o.model); truth.add(o.truth); } }; Known cards[4][3]; Sum acts[KINDS]; std::atomic<long> todo{0}; const long want = long(limit);
    parallel([&](int id) {
      Known my[4][3]; Sum his[KINDS]; Rng r(seed * 1000003 + uint64_t(id) * 7919); uint8_t deck[52];
      while (todo++ < want) {
        Question q; table(r, q, deck); q.trust = trust; const int me = r.below(seats); if (mark >= 0) for (int i = 0; i < seats; i++) if (i != me) { q.known[i] = true; q.seen[i] = seen[size_t(r.below(int(seen.size() / 5)) * 5 + mark)]; }
        q.n = 5; for (int i = 0; i < 5; i++) q.board[i] = deck[16 + i]; q.seat = me; q.card[0] = deck[2 * me]; q.card[1] = deck[2 * me + 1]; Table t; t.start(q.chips, q.dealer, stakes);
        Truth w(policy, tune, q, styles, past.data ? &past : nullptr); if (!w.open(false)) std::exit(1); w.ready(); Deal d; std::memset(static_cast<void*>(&d), 0, sizeof d); d.number = 1; for (int i = 0; i < seats; i++) { d.card[i][0] = deck[2 * i]; d.card[i][1] = deck[2 * i + 1]; } for (int i = 0; i < 5; i++) d.board[i] = deck[16 + i]; for (int i = 0; i < SEATS; i++) { for (float& x : d.u[i]) x = float(r.next() >> 40) * 0x1p-24f; d.blur[i] = r.next(); } for (int i = 0; i < 3; i++) d.texture[i] = w.form[i];
        int used[SEATS] = {}; while (!t.over) { int act, to; const int p = t.actor; w.play(t, d, p, used[p]++, act, to); q.steps.push_back({ act == ALLIN ? 2 : act, act == ALLIN ? to : 0 }); t.act(act, to); }
        Question plain = q; plain.trust.on = false; Live A(policy, tune, q), B(policy, tune, plain); Truth Z(policy, tune, q, styles, past.data ? &past : nullptr); if (!A.open(false) || !B.open(false) || !Z.open(false)) std::exit(1); Z.ready(); int last[SEATS] = {};
        for (const auto& step : q.steps) {
          const Table& x = A.table; const int p = x.actor; const Legal l = x.legal();
          if (p == me) {
            const uint64_t gone = 1ull << q.card[0] | 1ull << q.card[1]; const auto part = [&](const Live& v, int i) { double all = 0; for (int h = 0; h < COMBOS; h++) if (!(gone >> T.first[h] & 1) && !(gone >> T.second[h] & 1)) all += v.range[i][size_t(h)]; return std::max(1e-7, v.range[i][size_t(T.combo[deck[2 * i]][deck[2 * i + 1]])] / std::max(1e-30, all)); };
            for (int i = 0; i < seats; i++) if (i != me && (x.live() >> i & 1) && !A.fresh[i]) { const double b = log2of(part(B, i)); Known& k = my[int(x.street)][last[i]]; k.model.add(log2of(part(A, i)) - b); k.truth.add(log2of(part(Z, i)) - b); }
          } else {
            const int cap = l.canRaise ? highest(x, l) : l.maxRaiseTo, act = step.action < 2 ? step.action : step.to >= cap ? 3 : 2, kind = kindOf(x);
            if (l.callAmount || l.canRaise) { Live::Acts u, v; A.study(p, step.action, step.to, A.model[p], u); B.study(p, step.action, step.to, B.model[p], v); if (v.met) his[kind].add(log2of(std::max(1e-3, u.now[act])) - log2of(std::max(1e-3, v.now[act]))); }
            if (step.action) { A.learn(p, step.action, step.to); B.learn(p, step.action, step.to); Z.really(p, step.action, step.to); } last[p] = std::max(0, act - 1);
          }
          A.advance(step); B.advance(step); Z.advance(step);
        }
      }
      std::lock_guard<std::mutex> g(lock); for (int i = 0; i < 4; i++) for (int j = 0; j < 3; j++) cards[i][j].add(my[i][j]); for (int i = 0; i < KINDS; i++) acts[i].add(his[i]);
    });
    Known all; Sum any; for (auto& c : cards) for (auto& k : c) all.add(k); for (auto& k : acts) any.add(k); std::printf("%s after %s hands, %d players, %g BB: cards %+.3f +- %.3f bits of %+.3f, actions %+.3f +- %.3f bits\n", a[3], a[8], seats, deep, all.model.mean(), 1.96 * all.model.error(), all.truth.mean(), any.mean(), 1.96 * any.error());
    static const char *streets[] = { "preflop", "flop", "turn", "river" }, *did[] = { "called", "raised", "all-in" }, *kinds[KINDS] = { "unopened", "raise", "more", "no bet", "bet", "raise later" }; std::printf("  cards:  "); for (int i = 0; i < 4; i++) for (int j = 0; j < 3; j++) if (cards[i][j].model.n > 9) std::printf(" %s %s %+.2f of %+.2f (%.0f)", streets[i], did[j], cards[i][j].model.mean(), cards[i][j].truth.mean(), cards[i][j].model.n); std::printf("\n  actions:"); for (int i = 0; i < KINDS; i++) if (acts[i].n > 9) std::printf(" %s %+.3f (%.0f)", kinds[i], acts[i].mean(), acts[i].n); std::printf("\n");
    if (const char* f = std::getenv("JSON")) if (FILE* o = std::fopen(f, "a")) { std::fprintf(o, "{\"mode\":\"guess\",\"style\":\"%s\",\"players\":%d,\"stackBB\":%g,\"after\":%s,\"cards\":%.4f,\"plusMinus\":%.4f,\"possible\":%.4f,\"actions\":%.4f,\"actionsPlusMinus\":%.4f,\"decisions\":%.0f}\n", a[3], seats, deep, a[8], all.model.mean(), 1.96 * all.model.error(), all.truth.mean(), any.mean(), 1.96 * any.error(), all.model.n); std::fclose(o); }
    return 0;
  }
  FILE* record = nullptr; if (const char* f = std::getenv("RECORD")) record = std::fopen(f, "a"); const int deals = int(env("TRUE", 400)); Sum total, street[4], method[4]; double ms = 0, slow = 0; long asked = 0, moved = 0;
  const long session = long(env("SESSION", 0));
  parallel([&](int id) {
    Seen met_[SEATS]; long played = 0; Sum mine, by[4], how[4]; Rng r(seed * 1000003 + uint64_t(id) * 7919); uint8_t deck[52]; const double end = seconds() + limit; double took = 0, longest = 0; long count = 0, changed = 0; std::string lines;
    while (seconds() < end) {
      Question q; table(r, q, deck); q.trust = trust; const int me = session ? 0 : r.below(seats); if (mark >= 0) for (int i = 0; i < seats; i++) if (i != me) { q.known[i] = true; q.seen[i] = seen[size_t(r.below(int(seen.size() / 5)) * 5 + mark)]; }
      if (session) { if (played++ % session == 0) for (auto& x : met_) x = Seen(); for (int i = 0; i < seats; i++) if (i != me) { q.known[i] = met_[i].hands > 0; q.seen[i] = met_[i]; } }
      Table t; t.start(q.chips, q.dealer, stakes); Question all = q; all.n = 5; for (int i = 0; i < 5; i++) all.board[i] = q.board[i] = deck[16 + i]; all.seat = me; all.card[0] = deck[2 * me]; all.card[1] = deck[2 * me + 1];
      Truth w(policy, tune, all, styles, past.data ? &past : nullptr); if (!w.open(false)) std::exit(1); w.ready(); Deal d; std::memset(static_cast<void*>(&d), 0, sizeof d); d.number = 1; for (int i = 0; i < seats; i++) { d.card[i][0] = deck[2 * i]; d.card[i][1] = deck[2 * i + 1]; } for (int i = 0; i < 5; i++) d.board[i] = deck[16 + i]; for (int i = 0; i < SEATS; i++) { for (float& x : d.u[i]) x = float(r.next() >> 40) * 0x1p-24f; d.blur[i] = r.next(); } for (int i = 0; i < 3; i++) d.texture[i] = w.form[i];
      int used[SEATS] = {}; double gain = 0, each[4] = {}, kinds[4] = {}; q.seat = me; q.card[0] = deck[2 * me]; q.card[1] = deck[2 * me + 1];
      while (!t.over && !(t.folded >> me & 1)) {
        const int p = t.actor; int act, to;
        if (p != me) w.play(t, d, p, used[p]++, act, to);
        else {
          q.id++; q.n = t.street ? t.street + 2 : 0; q.seed = r.next() >> 12; q.roll = r.below(1000); Live live(policy, tune, q); std::vector<Choice> kept; if (record) live.keep = &kept; if (!live.replay()) { std::fprintf(stderr, "refused: %s\n", live.wrong); std::exit(1); }
          Answer x = live.decide(); if (x.chosen < 0) std::exit(1); took += x.ms; longest = std::max(longest, x.ms); count++; const Choice& c = x.choices[size_t(x.chosen)]; act = c.act; to = c.to;
          // The strategy alone: its shares as they were learned, also against a raise that it hardly ever makes (Live::Odd is no part of it). What the calculation leaves out belongs to it all the same.
          float alone[ACTIONS] = {}; int size[ACTIONS] = {}; const Legal can = live.table.legal(); { const int h = T.combo[q.card[0]][q.card[1]], g = t.street ? live.group[size_t(t.street - 1) * COMBOS + size_t(h)] : T.pre[h]; situation(live.table, live.form, live.risky ? &live.risk : nullptr).each([&](int at, float s) { const uint8_t m = choices(at); const Options o = options(live.table, m); float y[ACTIONS]; if (!policy.shares(at, g, y)) return; for (int j = 0; j < ACTIONS; j++) if ((m >> j & 1) && y[j] > 0) { const int to_ = j > CALL && !can.canRaise ? int(CALL) : j; alone[to_] += s * y[j]; if (to_ > CALL) size[j] = o.to[j]; } }); }
          for (int j = R1; j <= ALLIN; j++) if (alone[j] > 0) { bool listed = false; for (const auto& k : x.choices) listed |= k.act == ALLIN && k.to == size[j]; if (!listed) { x.choices.push_back({ "raise", ALLIN, size[j], alone[j], true, false, int(x.choices.size()) }); if (record) kept.push_back(x.choices.back()); } }
          std::vector<double> plain(x.choices.size(), 0.); double sum = 0; std::vector<int> done_; for (size_t k = 0; k < plain.size(); k++) { double y = 0; if (x.choices[k].act <= CALL) y = alone[x.choices[k].act]; else if (std::find(done_.begin(), done_.end(), x.choices[k].to) == done_.end()) { done_.push_back(x.choices[k].to); for (int j = R1; j <= ALLIN; j++) if (alone[j] > 0 && size[j] == x.choices[k].to) y += alone[j]; } plain[k] = y; sum += y; }
          if (sum <= 0) { plain[t.legal().canCheck ? 0 : 0] = sum = 1; }
          double differ = 0; for (size_t k = 0; k < plain.size(); k++) { plain[k] /= sum; differ += std::abs(plain[k] - x.choices[k].share / 1000.); }
          if (differ > .002 || record) {
            changed++; Truth z(policy, tune, q, styles, past.data ? &past : nullptr); if (!z.replayReally() || !z.prepare()) { std::fprintf(stderr, "truth failed\n"); std::exit(1); }
            const size_t m = x.choices.size(); std::vector<double> v(m, 0.); std::vector<Table> after(m, z.table); for (size_t k = 0; k < m; k++) after[k].act(x.choices[k].act, x.choices[k].to); Rng y(r.next()); Deal e; int done = 0; for (; done < deals && z.deal(e, y); done++) for (size_t k = 0; k < m; k++) if (record || plain[k] > 0 || x.choices[k].share) v[k] += z.finish(after[k], e, Live::LEARNED);
            if (done) { double g = 0; for (size_t k = 0; k < m; k++) g += (x.choices[k].share / 1000. - plain[k]) * v[k] / done; g *= z.money.on ? 100 : 1; gain += g; each[t.street] += g; const int kind = x.method[0] == 'l' ? 0 : x.method[0] == 'e' ? 1 : x.method[0] == 'p' ? 2 : 3; kinds[kind] += g;
              if (record) {      // for tune541: one line for each decision, with the choices as they were before they were mixed
                char b[256]; std::snprintf(b, sizeof b, "D %ld %d %d %d %d %d %d %d %.6g %.6g %zu", long(mine.n), t.street, kind, bits(t.live()), int(live.met), int(live.adapted), int(z.money.on && live.risky), int(kind == 0), double(live.table.pot(me)) * live.unit * (z.money.on ? 100 : 1), double(live.table.bb) * live.unit * (z.money.on ? 100 : 1), m); lines += b;
                for (size_t k = 0; k < m; k++) { const Choice& h = kept.size() == m ? kept[k] : x.choices[k]; const double big = z.money.on ? 100 : 1; std::snprintf(b, sizeof b, "  %d %d %.5f %d %d %d %.5f %.6g %.4g %d %.6g %.4g %.4g %.4g", h.act, h.to, plain[k], h.kin, int(h.also) + 2 * int(h.fresh) + 4 * int(h.known), int(h.leads), h.learned, h.value * big, h.noise * big, x.choices[k].share, v[k] / done * big, h.use, double(h.mine), double(h.open)); lines += b; } lines += "\n"; } }
          }
        }
        q.steps.push_back({ act == ALLIN ? 2 : act, act == ALLIN ? to : 0 }); t.act(act, to);
      }
      if (session) {      // the others play on without us, and the hand is read as the app does it
        while (!t.over) { int act, to; const int p = t.actor; w.play(t, d, p, used[p]++, act, to); q.steps.push_back({ act == ALLIN ? 2 : act, act == ALLIN ? to : 0 }); t.act(act, to); }
        if (t.over == 2) for (int i = 0; i < seats; i++) if (t.live() >> i & 1) { q.shown[i][0] = d.card[i][0]; q.shown[i][1] = d.card[i][1]; }
        q.card[0] = q.card[1] = -1; q.n = t.over == 2 ? 5 : t.street ? t.street + 2 : 0; for (int i = 0; i < SEATS; i++) q.seen[i] = met_[i]; q.trust.on = true; Live reader(policy, tune, q); if (!reader.read(met_)) { std::fprintf(stderr, "not read: %s\n", reader.wrong); std::exit(1); }
      }
      mine.add(gain); for (int i = 0; i < 4; i++) { by[i].add(each[i]); how[i].add(kinds[i]); }
    }
    if (record) { char b[64]; std::snprintf(b, sizeof b, "N %ld\n", long(mine.n)); lines += b; }
    std::lock_guard<std::mutex> g(lock); total.add(mine); for (int i = 0; i < 4; i++) { street[i].add(by[i]); method[i].add(how[i]); } ms += took; slow = std::max(slow, longest); asked += count; moved += changed; if (record) std::fwrite(lines.data(), 1, lines.size(), record);
  });
  if (record) std::fclose(record);
  const std::string known = session ? " in sessions of " + std::to_string(session) + " hands" : mark >= 0 ? std::string(" after ") + a[8] + " hands" : ""; std::printf("live more than learned alone, against %s%s, %d players, %g BB: %+.2f +- %.2f %s per 100 hands (%.0f hands, %ld decisions of %.1f ms, longest %.0f, %.0f %% changed)", a[3], known.c_str(), seats, deep, total.mean(), 1.96 * total.error(), prize.empty() ? "BB" : "% of the prizes", total.n, asked, ms / double(asked), slow, 100. * double(moved) / double(asked));
  static const char *streets[] = { "preflop", "flop", "turn", "river" }, *methods[] = { "learned", "exact", "played", "solved" }; std::printf("\n   "); for (int i = 0; i < 4; i++) std::printf(" %s %+.2f +- %.2f", streets[i], street[i].mean(), 1.96 * street[i].error()); std::printf(" |"); for (int i = 0; i < 4; i++) std::printf(" %s %+.2f +- %.2f", methods[i], method[i].mean(), 1.96 * method[i].error()); std::printf("\n");
  told(total.mean(), 1.96 * total.error(), total.n, mark >= 0 ? std::atoi(a[8]) : 0, session);
}
