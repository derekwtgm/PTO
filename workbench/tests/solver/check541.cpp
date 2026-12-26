// Checks of solver 5.41 from the inside. Each prints one line of JSON; 541.test.js says what must come out.
//   check541 situations <hands>             random hands: every choice of a situation must be possible at every table that falls into it
//   check541 prizes                         prize money against the plain definition, and in large tournaments against exact results
//   check541 river                          a river with a known solution, and how fast the solver gets close for a normal river
//   check541 play <live541.dat> <hands>     random hands played by the live calculation: every answer must be possible
//   check541 chances <live541.dat> <pairs>  who wins before the flop, counted again over all 1,712,304 boards with a second, plain way to compare hands
//   check541 calls <live541.dat> <calls>    calls that end the betting: the value from hands played to their end against the exact one
//   check541 clashes <live541.dat> <deals>  hands of others who can hold only a few cards: how often each comes up, against a count over all combinations
//   check541 memory <file>                 the memory of the learning: saved and loaded again, tidied, what a situation without room borrows (writes and removes the file)
#include <cstdio>
#include <map>
#include "../../solver/learn541.hpp"
#include "../../solver/live541.hpp"
using namespace em541;

static int situations(int hands) {
  Rng r(5); long n = 0, bad = 0, many = 0; std::vector<bool> seen(SITUATIONS); std::string first; const auto fault = [&](const char* what, const Table& t, int a, int b) { if (!bad++) { char s[200]; std::snprintf(s, sizeof s, "%s: street %d, raises %d, %d, %d", what, t.street, t.raises, a, b); first = s; } };
  for (int h = 0; h < hands; h++) {
    const int seats = 2 + r.below(7); int chips[SEATS] = {}; for (int i = 0; i < seats; i++) chips[i] = std::max(20, int(100 * .5 * std::pow(700., r.real()))); const double a = r.real();
    Stakes k{ 50, 100, a < .5 ? 10 : a < .8 ? 0 : 100, a >= .8, r.real() < .1 ? 200 : 0 }; Table t; if (!t.start(chips, r.below(seats), k)) continue;
    uint8_t x[3] = { uint8_t(r.below(TEXTURES)), uint8_t(r.below(TEXTURES)), uint8_t(r.below(TEXTURES)) }; Risk risk; for (auto& q : risk.of) for (float& z : q) z = float(r.real() * 2.2); const bool prized = h % 3 == 0;
    while (!t.over) {
      const Spot s = situation(t, x, prized ? &risk : nullptr); n++; float sum = 0; const Legal l = t.legal(); std::vector<int> at;
      s.each([&](int i, float share) {
        sum += share; many++; at.push_back(i); if (i < 0 || i >= SITUATIONS || (t.street ? i < PRE : i >= PRE)) return fault("outside", t, i, 0); seen[size_t(i)] = true;
        const uint8_t m = choices(i); if ((m >> FOLD & 1) == l.canCheck) fault("fold", t, l.canCheck, m); if (m >> R1 && !l.canRaise) fault("raise not possible", t, m, t.stack[t.actor]);
        const Options o = options(t, m); int last = 0; for (int a = R1; a <= ALLIN; a++) if (o.mask >> a & 1) { if (o.to[a] < last || o.to[a] > l.maxRaiseTo || (o.to[a] < l.minRaiseTo && o.to[a] != l.maxRaiseTo) || o.to[a] <= t.currentBet) fault("size", t, a, o.to[a]); last = o.to[a]; } });
      if (std::abs(sum - 1) > 1e-5) fault("the shares of the fixed points", t, int(1e6 * sum), 0);
      const int one = s.pick(r.next()); if (std::find(at.begin(), at.end(), one) == at.end()) fault("picked", t, one, 0);
      const Options o = options(t, choices(one)); int c; do c = r.below(ACTIONS); while (!(o.mask >> c & 1)); if (c == FOLD && r.real() < .6) c = CALL; int to = o.to[c];
      if (c >= R1 && r.real() < .3) to = std::min(l.maxRaiseTo, std::max(l.minRaiseTo, int(to * (.6 + 2 * r.real())))); t.act(c, to);
    }
  }
  long pre = 0, post = 0; for (int i = 0; i < SITUATIONS; i++) (i < PRE ? pre : post) += seen[size_t(i)];
  std::printf("{\"decisions\":%ld,\"faults\":%ld,\"first\":\"%s\",\"before\":%ld,\"after\":%ld}\n", n, bad, first.c_str(), pre, post); return 0;
}

/** The memory of the learning. What is saved comes back, also from the older form; forgetting takes the rarest, keeps the rest as it was and leaves zeros; what is borrowed comes from one step away and has the same choices. */
static int memory(const std::string& file) {
  // the properties of a situation, written down a second time
  const auto properties = [](int s) {
    std::vector<int> v; const auto cut = [&](int x, std::initializer_list<int> radix) { for (int n : radix) { v.push_back(x % n); x /= n; } v.push_back(x); };
    if (s < PRE) { const int risk = s / PRE_CHIPS; v = { 0, risk ? 1 : 0, risk ? (risk - 1) / 2 : 0, risk ? (risk - 1) % 2 : 0 }; cut(s % PRE_CHIPS, { ANTES, DEPTHS }); return v; }
    const int y = (s - PRE) % POST_CHIPS; v = { y < POST_TWO ? 1 : 2, (s - PRE) / POST_CHIPS }; if (y < POST_TWO) cut(y, { ROOMS, TEXTURES, TWO_POTS, TWO_LEADS, FACING, TWO_PLACES, TWO_PARTS }); else cut(y - POST_TWO, { ROOMS, TEXTURES, MORE_POTS, MORE_LEADS, FACING, MORE_PLACES, MORE_PARTS }); return v; };
  const auto river = [](const std::vector<int>& v) { return v[0] == 1 ? v[8] >= RIVER_TWO : v[0] == 2 && v[8] >= RIVER_MORE; };
  long wrong = 0, borrowed = 0, forgotten = 0; uint64_t bare = 0; std::string first; const auto fault = [&](const char* what, double a = 0, double b = 0) { if (!wrong++) { char t[160]; std::snprintf(t, sizeof t, "%s %g %g", what, a, b); first = t; } };
  Rng r(77); Memory m(.02); m.minutes = 10; m.deals = 123; m.visits = 456; m.start = 0; std::vector<int> all; std::unique_ptr<float[]> nothing(new float[Memory::LARGEST]);
  const auto rest = [&](const Memory& x) { for (int64_t i = x.count * Memory::UNIT; i < std::min(x.most, m.count + 300000) * Memory::UNIT; i++) if (x.cell[i] != 0) { fault("not zero", double(i)); break; } };
  while (double(m.count) < .85 * double(m.most)) {      // random situations with random numbers, some of them hardly ever met
    const int s = r.real() < .1 ? r.below(PRE) : PRE + r.below(POST); if (m.find(s)) continue; const Block b = m.block(s); const float often = float(m.minutes) * float(std::exp2(-10 * r.real())); all.push_back(s);
    for (int i = 0; i < b.groups * b.wide; i++) { b.regret(0)[i] = float(r.real() - .5); b.used(0)[i] = often / float(b.wide) * float(.5 + r.real()); }
  }
  const auto same = [&](const Memory& a, const Memory& b, const char* what) { for (int s : all) { const Block x = a.find(s), y = b.find(s); if (!x != !y || (x && std::memcmp(x.x, y.x, size_t(2 * x.groups * x.wide) * sizeof(float)))) return fault(what, s); } if (a.minutes != b.minutes || a.deals != b.deals || a.visits != b.visits) fault(what); };
  if (!m.save(file)) fault("cannot save"); Memory n(.02); if (!n.load(file)) fault("cannot load"); same(m, n, "saved and loaded"); rest(n);
  {      // the older form: six numbers for every group, whatever choices there are
    FILE* f = std::fopen(file.c_str(), "wb"); std::vector<int32_t> at(SITUATIONS, -1), order(all.begin(), all.end()); std::sort(order.begin(), order.end(), [&](int a, int b) { return m.at[size_t(a)] < m.at[size_t(b)]; }); int32_t groups = 0; for (int s : order) { at[size_t(s)] = groups; groups += groupsIn(s); }
    const double head[5] = { m.minutes, m.deals, m.visits, double(groups), double(SITUATIONS) }; bool ok = f && std::fwrite("EM541M3\n", 1, 8, f) == 8 && std::fwrite(head, 8, 5, f) == 5 && std::fwrite(at.data(), 4, at.size(), f) == at.size();
    for (int s : order) { const Block b = m.find(s); for (int g = 0; g < 2 * b.groups; g++) { float row[ACTIONS]; for (int a = 0; a < ACTIONS; a++) row[a] = b.of(b.x + g * b.wide, a); ok = ok && std::fwrite(row, 4, ACTIONS, f) == ACTIONS; } }
    if (!f || std::fclose(f) || !ok) fault("cannot write the older form"); Memory o(.02); if (!o.load(file)) fault("cannot load the older form"); same(m, o, "older form"); rest(o); std::remove(file.c_str());
  }
  std::map<std::vector<int>, int> known; for (int s : all) known[properties(s)] = s;
  for (int i = 0; i < 200000; i++) {      // borrowing: near situations that are there, or it would hardly ever find one
    int s = -1; for (int k = 0; k < 40 && s < 0; k++) { const int x = r.real() < .1 ? r.below(PRE) : PRE + r.below(POST); if (!m.find(x)) s = x; }
    if (i % 4) { const int base = all[size_t(r.below(int(all.size())))]; static const int step[] = { 1, ROOMS, FORMS, POST_CHIPS, ANTES, DEPTHS * ANTES, PRE_CHIPS, 2 * PRE_CHIPS, TWO_KIND, MORE_KIND, FORMS * TWO_POTS, FORMS * MORE_POTS }; const int x = base + (r.below(2) ? 1 : -1) * step[r.below(12)]; if (x < 0 || x >= SITUATIONS || (x < PRE) != (base < PRE) || m.find(x)) continue; s = x; }
    if (s < 0) continue; const uint8_t mask = choices(s); const Block y = m.similar(s, mask); if (!y) continue; borrowed++;
    const std::vector<int> a = properties(s), b = properties(y.number); int differ = 0; for (size_t k = 0; k < a.size(); k++) differ += a[k] != b[k]; if (a.size() != b.size() || differ != 1) fault("more than one step", s, y.number); if (choices(y.number) != mask) fault("other choices", s, y.number); if (river(a) != river(b)) fault("groups of another street", s, y.number);
    m.patience = 1 << 20; const uint64_t was = bare; const Block z = m.block(s, nothing.get(), 1, bare); m.patience = 0; if (bare != was + 1) fault("not counted", s); if (z.x != nothing.get() || std::memcmp(z.x, y.x, size_t(y.groups * y.wide) * sizeof(float))) fault("not what the similar one has learned", s); for (int k = 0; k < z.groups * z.wide; k++) if (z.used(0)[k] != 0) { fault("sums are borrowed", s); break; }
  }
  // tidied: the rarest go first, and only those that would not be shipped
  std::vector<std::pair<double, int>> often; std::map<int, std::vector<float>> before; for (int s : all) { const Block b = m.find(s); double sum = 0; for (int i = 0; i < b.groups * b.wide; i++) sum += b.used(0)[i]; often.push_back({ sum / b.groups / m.minutes, s }); before[s] = std::vector<float>(b.x, b.x + 2 * b.groups * b.wide); }
  std::sort(often.begin(), often.end()); forgotten = long(m.tidy(.6, .1)); long gone = 0; bool stays = false; for (const auto& x : often) { const Block b = m.find(x.second); if (!b) { gone++; if (stays) fault("a more frequent one is gone", x.second, x.first); if (x.first >= .1) fault("one is gone that would be shipped", x.second, x.first); } else { stays = true; if (std::memcmp(b.x, before[x.second].data(), before[x.second].size() * sizeof(float))) fault("changed by tidying", x.second); } }
  if (gone != forgotten || !gone) fault("number forgotten", double(gone), double(forgotten)); if (double(m.count) > .61 * double(m.most)) fault("still too full", double(m.count) / double(m.most)); int64_t pieces = 0; for (const auto& x : often) if (m.find(x.second)) pieces += Memory::size(x.second); if (pieces != m.count) fault("holes", double(pieces), double(m.count)); rest(m);
  { const int s = often[0].second; m.start = .5; const Block b = m.block(s, nothing.get(), 2, bare); const Block y = m.find(s); if (!y || b.x != y.x) fault("no room after tidying"); for (int g = 0; g < b.groups; g++) { float sum = 0; for (int k = 0; k < b.wide; k++) { sum += std::max(0.f, b.regret(g)[k]); if (b.used(g)[k] != 0) fault("sums at the start", s); } if (sum > 0 && std::abs(sum - 1) > 1e-4) fault("size of the start", s, sum); } }
  std::printf("{\"situations\":%zu,\"borrowed\":%ld,\"forgotten\":%ld,\"wrong\":%ld,\"first\":\"%s\"}\n", all.size(), borrowed, forgotten, wrong, first.c_str()); return 0;
}

/** The plain definition of the chances of all places: everybody can be first, with his share of the chips, then the same for the others. All orders (memory: one number for each set). */
static std::vector<double> plain(const std::vector<double>& s, const std::vector<double>& prize) {
  const int n = int(s.size()); std::vector<double> p(size_t(1) << n, 0.), v(size_t(n), 0.); p[0] = 1; double all = 0; for (double x : s) all += x;
  for (size_t m = 0; m < p.size(); m++) { const int k = __builtin_popcountll(m); if (k >= int(prize.size()) || p[m] == 0) continue; double left = all; for (int i = 0; i < n; i++) if (m >> i & 1) left -= s[size_t(i)];
    for (int i = 0; i < n; i++) if (!(m >> i & 1)) { const double q = p[m] * s[size_t(i)] / left; v[size_t(i)] += q * prize[size_t(k)]; p[m | size_t(1) << i] += q; } }
  return v;
}
static int prizes() {
  Rng r(3); double table = 0, others = 0, sums = 0;
  for (int i = 0; i < 3000; i++) {      // one table: also with players who lose everything in this hand
    const Setup s = prizeTable(r); double c[SEATS]; int after[SEATS]; for (int k = 0; k < SEATS; k++) after[k] = s.chips[k]; const int a = r.below(s.seats), b = (a + 1 + r.below(s.seats - 1)) % s.seats, e = std::min(after[a], after[b]); if (i % 2) { after[a] += e; after[b] -= e; } for (int k = 0; k < SEATS; k++) c[k] = after[k];
    std::vector<double> v; std::vector<int> who; for (int j = 0; j < s.seats; j++) if (after[j] > 0) { v.push_back(after[j]); who.push_back(j); } const std::vector<double> exact = plain(v, std::vector<double>(s.prize, s.prize + s.places)); double sum = 0, paid = 0;
    for (int k = 0; k < s.seats; k++) sum += worth(c, s.chips, k, s.prize, s.places); for (size_t j = 0; j < who.size(); j++) table = std::max(table, std::abs(worth(c, s.chips, who[j], s.prize, s.places) - exact[j])); for (int k = 0; k < std::min(s.places, s.seats); k++) paid += s.prize[k]; sums = std::max(sums, std::abs(sum - paid));
  }
  for (int c = 0; c < 60; c++) {      // with players at other tables
    const int here = 2 + r.below(7), other = 1 + r.below(9); int chips[SEATS] = {}; std::vector<double> s; std::vector<std::pair<double, int>> field;
    for (int i = 0; i < here; i++) { chips[i] = r.real() < .2 ? 20 + r.below(200) : 100 + r.below(9900); s.push_back(chips[i]); }
    for (int i = 0; i < other;) { const int k = std::min(other - i, 1 + r.below(3)); const double x = 100 + r.below(9900); field.push_back({ x, k }); for (int j = 0; j < k; j++) s.push_back(x); i += k; }
    std::vector<double> prize; double sum = 0, x = 1; const double step = r.real() < .3 ? 1 : .4 + .6 * r.real(); const int places = 1 + r.below(int(s.size())); for (int i = 0; i < places; i++) { prize.push_back(x); sum += x; x *= step; } for (double& p : prize) p /= sum;
    const auto exact = plain(s, prize); Money m; m.set(prize, field, chips); for (int i = 0; i < here; i++) others = std::max(others, std::abs(m.value(chips, i) - exact[size_t(i)]));
  }
  int same[SEATS]; for (int& x : same) x = 5000; std::vector<double> prize; double x = 1, sum = 0; for (int i = 0; i < 150; i++) { prize.push_back(x); sum += x; x *= .96; } for (double& p : prize) p /= sum;
  Money m; m.set(prize, { { 5000, 992 } }, same); const double equal = m.value(same, 3); m.set(std::vector<double>(100, .01), { { 5000, 93 } }, same); const double bubble = m.value(same, 0); m.set(std::vector<double>(500, .002), { { 5000, 4992 } }, same); const double large = m.value(same, 0);
  double total = 0; const std::vector<std::pair<double, int>> groups = { { 2000, 200 }, { 5000, 392 }, { 9000, 300 }, { 30000, 100 } }; for (size_t g = 0; g < groups.size(); g++) { auto f = groups; f[g].second -= 8; int c[SEATS]; for (int& y : c) y = int(groups[g].first); Money n; n.set(prize, f, c); total += n.value(c, 0) * groups[g].second; }
  std::printf("{\"table\":%.3e,\"sums\":%.3e,\"others\":%.3e,\"thousandEqual\":%.9f,\"mixedSum\":%.9f,\"bubble\":%.9f,\"fiveThousand\":%.9f}\n", table, sums, others, equal, total, bubble, large); return 0;
}

/** Two players, 10 big blinds in the middle, 10 behind, board 2 2 3 4 9. The first has aces or queens (six hands each), the second kings. The known solution: the first bets everything with aces and, as a
 *  bluff, with half as many queens (the call is worth nothing then: 1/3 of the bets are bluffs); the second calls half the time. */
static int river() {
  std::string out;
  for (int stack : { 1000, 4500 }) {
    int chips[SEATS] = { 500 + stack, 500 + stack }; Table t; t.start(chips, 0, Stakes{ 50, 100, 0, false, 0 }); t.act(ALLIN, 500); t.act(CALL, 0); while (t.street < 3) { t.act(CALL, 0); t.act(CALL, 0); }
    const uint8_t c[5] = { 0, 1, 4 + 2, 8 + 3, 28 + 0 }; Board b; b.set(c, 5); std::vector<float> r[2] = { std::vector<float>(COMBOS, 0.f), std::vector<float>(COMBOS, 0.f) }; const int first = t.actor;
    if (stack == 1000) { for (int s = 0; s < 4; s++) for (int q = 0; q < s; q++) { r[0][T.combo[48 + s][48 + q]] = 1; r[0][T.combo[40 + s][40 + q]] = 1; r[1][T.combo[44 + s][44 + q]] = 1; } }
    else for (auto& x : r) for (int h = 0; h < COMBOS; h++) if (!(b.used >> T.first[h] & 1) && !(b.used >> T.second[h] & 1)) x[size_t(h)] = 1;
    const int seats[2] = { first, 1 - first }; const float* range[2] = { r[0].data(), r[1].data() }; const double pot = t.pot(); const Table root = t;
    const auto pays = [&](const Table& e, bool, float (*u)[3]) { for (int k = 0; k < 2; k++) for (int x = 0; x < 3; x++) { uint32_t s[SEATS] = {}; s[seats[k]] = uint32_t(1 + x); s[seats[1 - k]] = 2; double w[SEATS]; e.settle(s, w); u[k][x] = float((e.stack[seats[k]] + w[seats[k]] - root.stack[seats[k]]) / pot); } };
    River g; g.build(b, t, seats, range, {}, pays, [](const Table&, const River::Node&, int, std::vector<float>&) { return 0.f; }); std::vector<double> s, v; char line[400];
    if (stack == 1000) {
      g.learn(400); double bets[2] = {}, value[2] = {}; for (int k = 0; k < 2; k++) if (g.answer(0, g.find(0, k ? T.combo[43][42] : T.combo[51][50]), s, v)) for (size_t a = 0; a < s.size(); a++) { if (g.nodes[0].act[a] != CALL) bets[k] += s[a]; value[k] += s[a] * v[a]; }
      std::snprintf(line, sizeof line, "{\"aces\":%.5f,\"queens\":%.5f,\"valueAces\":%.5f,\"valueQueens\":%.5f,\"gap\":%.6f", bets[0], bets[1], value[0], value[1], g.missing()); out = line;
    } else { g.learn(100); const double early = g.missing(); g.learn(300); std::snprintf(line, sizeof line, ",\"wideGap100\":%.6f,\"wideGap400\":%.6f,\"decisions\":%zu}", early, g.missing(), g.nodes.size()); out += line; }
  }
  std::printf("%s\n", out.c_str()); return 0;
}

static int play(const char* file, int hands) {
  Policy policy; if (!policy.open(file)) { std::fprintf(stderr, "no strategy\n"); return 2; } Rng r(5); long wrong = 0, decisions = 0, street[4] = {}, kinds[4] = {}; double most = 0; std::string first; static const char* names[] = { "learned", "exact", "played", "solved" };
  for (int k = 0; k < hands; k++) {
    const Setup s = anyTable(r); uint8_t deck[52]; for (int i = 0; i < 52; i++) deck[i] = uint8_t(i); for (int i = 0; i < 21; i++) std::swap(deck[i], deck[i + r.below(52 - i)]);
    Table t; if (!t.start(s.chips, s.dealer, s.stakes)) continue; Question q; q.stakes = s.stakes; q.dealer = s.dealer; for (int i = 0; i < SEATS; i++) q.chips[i] = s.chips[i]; if (r.real() < .3 && s.seats > 2) q.prize = { 50, 30, 20 };
    while (!t.over) {
      q.id++; q.seat = t.actor; q.card[0] = deck[2 * t.actor]; q.card[1] = deck[2 * t.actor + 1]; q.n = t.street ? t.street + 2 : 0; for (int i = 0; i < q.n; i++) q.board[i] = deck[16 + i]; q.seed = r.next() >> 12; q.roll = r.below(1000);
      Live live(policy, Tuning{}, q); if (!live.replay()) { std::fprintf(stderr, "refused: %s\n", live.wrong); return 1; } const Answer x = live.decide(); if (x.chosen < 0) { std::fprintf(stderr, "no result: %s\n", live.wrong ? live.wrong : ""); return 1; }
      decisions++; street[int(t.street)]++; for (int i = 0; i < 4; i++) kinds[i] += !std::strcmp(x.method, names[i]); most = std::max(most, x.ms);
      int sum = 0; for (const auto& c : x.choices) sum += c.share; const Choice& c = x.choices[size_t(x.chosen)]; const Legal l = t.legal();
      if (sum != 1000 || c.also || c.share <= 0 || !(std::abs(c.value) < 1e9) || (c.act == ALLIN && (!l.canRaise || c.to > l.maxRaiseTo || (c.to < l.minRaiseTo && c.to != l.maxRaiseTo))) || (c.act == FOLD && l.canCheck)) { if (!wrong++) first = std::string(c.type) + " " + std::to_string(c.to) + ", street " + std::to_string(int(t.street)) + ", hand " + std::to_string(k); }
      q.steps.push_back({ c.act == ALLIN ? 2 : c.act, c.to }); t.act(c.act, c.to);
    }
  }
  std::printf("{\"decisions\":%ld,\"wrong\":%ld,\"first\":\"%s\",\"street\":[%ld,%ld,%ld,%ld],\"learned\":%ld,\"exact\":%ld,\"played\":%ld,\"solved\":%ld,\"longestMs\":%.0f}\n", decisions, wrong, first.c_str(), street[0], street[1], street[2], street[3], kinds[0], kinds[1], kinds[2], kinds[3], most); return 0;
}

/** What five cards are worth, in the plainest way: the kind of the hand, then its ranks, the most frequent and highest first. */
static int five(const int* c) {
  int count[13] = {}, suit = 1 << (c[0] & 3), any = 0; for (int i = 0; i < 5; i++) { count[c[i] >> 2]++; suit |= 1 << (c[i] & 3); any |= 1 << (c[i] >> 2); }
  int run = -1; for (int top = 12; top >= 3 && run < 0; top--) { const int need = top == 3 ? 1 << 12 | 15 : 31 << (top - 4); if (any == need) run = top; }      // 5 4 3 2 A: the five is the highest
  int groups[5] = {}, n = 0, value = 0; for (int k = 4; k > 0; k--) for (int x = 12; x >= 0; x--) if (count[x] == k) { groups[n++] = k; value = value * 13 + x; }
  const bool flush = !(suit & (suit - 1)); int kind; if (run >= 0) { kind = flush ? 8 : 4; value = run; } else kind = groups[0] == 4 ? 7 : groups[0] == 3 && groups[1] == 2 ? 6 : flush ? 5 : groups[0] == 3 ? 3 : groups[0] == 2 ? (groups[1] == 2 ? 2 : 1) : 0;
  return kind * 1000000 + value;
}
static int seven(const int* c) { int best = 0; for (int i = 0; i < 7; i++) for (int j = 0; j < i; j++) { int x[5], n = 0; for (int k = 0; k < 7; k++) if (k != i && k != j) x[n++] = c[k]; best = std::max(best, five(x)); } return best; }
static int chances(const char* file, int pairs) {
  Policy policy; if (!policy.open(file)) { std::fprintf(stderr, "no strategy\n"); return 2; } Rng r(11); double most = 0; long order = 0, compared = 0; std::string list;
  for (int i = 0; i < 300000; i++) {      // random boards: both ways must find the same winner
    int c[9]; uint64_t used = 0; for (int& x : c) { do x = r.below(52); while (used >> x & 1); used |= 1ull << x; } int one[7], two[7]; for (int k = 0; k < 5; k++) one[k] = two[k] = c[k]; one[5] = c[5]; one[6] = c[6]; two[5] = c[7]; two[6] = c[8];
    uint8_t b5[5]; for (int k = 0; k < 5; k++) b5[k] = uint8_t(c[k]); Board b; b.set(b5, 5); const uint32_t x = b.of(c[5], c[6]), y = b.of(c[7], c[8]); const int u = seven(one), v = seven(two); order += (x > y) != (u > v) || (x == y) != (u == v); compared++;
  }
  for (int i = 0; i < pairs; i++) {
    int h[4]; uint64_t used = 0; for (int& x : h) { do x = r.below(52); while (used >> x & 1); used |= 1ull << x; } std::vector<int> left; for (int x = 0; x < 52; x++) if (!(used >> x & 1)) left.push_back(x);
    std::atomic<int> next{0}; std::atomic<int64_t> win{0}, tie{0}, all{0};
    parallel([&](int) { int64_t w = 0, e = 0, n = 0; for (int a; (a = next++) < 48;) for (int b = 0; b < a; b++) for (int c = 0; c < b; c++) for (int d = 0; d < c; d++) for (int f = 0; f < d; f++) { int one[7] = { left[size_t(a)], left[size_t(b)], left[size_t(c)], left[size_t(d)], left[size_t(f)], h[0], h[1] }, two[7]; std::memcpy(two, one, sizeof two); two[5] = h[2]; two[6] = h[3]; const int u = seven(one), v = seven(two); w += u > v; e += u == v; n++; } win += w; tie += e; all += n; });
    std::vector<std::array<float, 2>> odds(COMBOS); if (!policy.chances(h[0], h[1], reinterpret_cast<float(*)[2]>(odds.data()))) return 2; const auto& o = odds[size_t(T.combo[h[2]][h[3]])]; const double w = double(win) / double(all), e = double(tie) / double(all); most = std::max({ most, std::abs(w - o[0]), std::abs(e - o[1]) });
    char line[160]; std::snprintf(line, sizeof line, "%s{\"cards\":[%d,%d,%d,%d],\"boards\":%lld,\"win\":%.6f,\"share\":%.6f}", i ? "," : "", h[0], h[1], h[2], h[3], static_cast<long long>(all), w, e); list += line;
  }
  std::printf("{\"compared\":%ld,\"otherWinner\":%ld,\"largestDifference\":%.7f,\"pairs\":[%s]}\n", compared, order, most, list.c_str()); return 0;
}

/** Somebody is all-in and nobody else is left: the value of a call can be counted exactly, and it can be estimated like all other values, by playing hands to their end. Both must agree within the error that the estimate gives itself. */
static int calls(const char* file, int count) {
  Policy policy; if (!policy.open(file)) { std::fprintf(stderr, "no strategy\n"); return 2; } Rng r(21); long within = 0, two = 0, done = 0, street[4] = {}, prized = 0; double sum = 0, square = 0, most = 0;
  while (done < count) {
    Setup s = anyTable(r); const bool money = r.real() < .3; if (money) s = prizeTable(r); uint8_t deck[52]; for (int i = 0; i < 52; i++) deck[i] = uint8_t(i); for (int i = 0; i < 21; i++) std::swap(deck[i], deck[i + r.below(52 - i)]);
    Table t; if (!t.start(s.chips, s.dealer, s.stakes)) continue; Question q; q.stakes = s.stakes; q.dealer = s.dealer; for (int i = 0; i < SEATS; i++) q.chips[i] = s.chips[i]; if (money) q.prize.assign(s.prize, s.prize + s.places); const int when = r.below(4);
    while (!t.over && bits(t.live()) > 2) { t.act(FOLD, 0); q.steps.push_back({ 0, 0 }); } while (!t.over && t.street < when) { t.act(CALL, 0); q.steps.push_back({ 1, 0 }); }      // the last two play on to one of the four streets without a bet
    if (t.over || !t.legal().canRaise) continue; const int to = highest(t, t.legal()); t.act(ALLIN, to); q.steps.push_back({ 2, to }); if (t.over) continue; Table u = t; u.act(CALL, 0); if (u.over != 2) continue;
    q.id = 1; q.seat = t.actor; q.card[0] = deck[2 * t.actor]; q.card[1] = deck[2 * t.actor + 1]; q.n = t.street ? t.street + 2 : 0; for (int i = 0; i < q.n; i++) q.board[i] = deck[16 + i]; q.seed = r.next() >> 12; double v[2], e = 0; bool usable = true;
    for (int k = 0; k < 2 && usable; k++) { Tuning g; g.solve = false; g.exact = !k; Live live(policy, g, q); if (!live.replay()) { std::fprintf(stderr, "refused: %s\n", live.wrong); return 1; } const Answer x = live.decide(); usable = !std::strcmp(x.method, k ? "played" : "exact"); for (const auto& c : x.choices) if (c.act == CALL) { v[k] = c.value / live.unit; if (k) e = c.error / live.unit; } }
    if (!usable || !(e > 1e-6 * std::abs(v[1]))) continue;      // 0 (with prize money: 0 but for rounding): every hand that was played ended in the same way, so there is no error to compare with
    const double z = (v[1] - v[0]) / e; done++; street[int(t.street)]++; prized += money; within += std::abs(z) <= 1.96; two += std::abs(z) <= 3.5; sum += z; square += z * z; most = std::max(most, std::abs(z));
  }
  std::printf("{\"calls\":%ld,\"withPrizes\":%ld,\"street\":[%ld,%ld,%ld,%ld],\"within196\":%.4f,\"within350\":%.4f,\"mean\":%.4f,\"spread\":%.4f,\"most\":%.2f}\n", done, prized, street[0], street[1], street[2], street[3], double(within) / double(done), double(two) / double(done), sum / double(done), std::sqrt(square / double(done)), most); return 0;
}

/** Players who can hold only the eight aces and kings, each with other weights: how often each hand should come up is counted over all combinations, and the dealt hands must agree. Three players:
 *  independent draws, and the way for hands that nearly always clash; four players, who need all eight cards together: only that second way gets anywhere. */
static int clashes(const char* file, int deals) {
  Policy policy; if (!policy.open(file)) { std::fprintf(stderr, "no strategy\n"); return 2; } Rng r(33); std::printf("{\"deals\":%d,\"ways\":[", deals);
  for (int way = 0; way < 3; way++) {
    const int others = way == 2 ? 4 : 3; Question q; q.stakes.sb = 50; q.stakes.bb = 100; for (int i = 0; i <= others; i++) q.chips[i] = 10000; q.dealer = 0; q.seat = 2; q.card[0] = 0; q.card[1] = 5; for (int i = 0; i < others; i++) q.steps.push_back({ 1, 0 });
    Live live(policy, Tuning{}, q); if (!live.replay()) { std::fprintf(stderr, "refused: %s\n", live.wrong); return 1; } std::vector<int> seat, hand; for (int h = 0; h < COMBOS; h++) if (T.first[h] >= 44 && T.second[h] >= 44) hand.push_back(h); const size_t m = hand.size();
    for (int i = 0; i <= others; i++) if (i != q.seat) { seat.push_back(i); live.fresh[i] = false; for (float& x : live.range[i]) x = 0; for (int h : hand) live.range[i][size_t(h)] = float(.05 + .95 * r.real()); }
    std::vector<std::vector<double>> should(seat.size(), std::vector<double>(m, 0)), did = should; double all = 0; std::vector<size_t> at(seat.size());
    const auto count = [&](auto&& self, size_t k, uint64_t used, double w) -> void { if (k == seat.size()) { all += w; for (size_t j = 0; j < k; j++) should[j][at[j]] += w; return; } for (size_t i = 0; i < m; i++) if (!(used & Live::two(hand[i]))) { at[k] = i; self(self, k + 1, used | Live::two(hand[i]), w * double(live.range[seat[k]][size_t(hand[i])])); } };
    count(count, 0, 0, 1); if (!live.prepare()) return 1; live.chained = way == 1; Rng u(44); long clash = 0;
    for (int d = 0; d < deals; d++) { Deal x; if (!live.deal(x, u)) { std::fprintf(stderr, "no deal\n"); return 1; } uint64_t used = 0; for (size_t k = 0; k < seat.size(); k++) { const int h = T.combo[x.card[seat[k]][0]][x.card[seat[k]][1]]; clash += (used & Live::two(h)) != 0; used |= Live::two(h); did[k][size_t(std::find(hand.begin(), hand.end(), h) - hand.begin())]++; } }
    double most = 0, square = 0; for (size_t k = 0; k < seat.size(); k++) for (size_t i = 0; i < m; i++) { const double p = should[k][i] / all, f = did[k][i] / deals; most = std::max(most, std::abs(f - p)); square += (f - p) * (f - p) / (p * (1 - p) / deals); }
    std::printf("%s{\"players\":%d,\"oneAfterTheOther\":%s,\"clashes\":%ld,\"largestDifference\":%.6f,\"spread\":%.4f}", way ? "," : "", others, live.chained ? "true" : "false", clash, most, square / double(seat.size() * m));
  }
  std::printf("]}\n"); return 0;
}

int main(int n, char** a) {
  const std::string what = n > 1 ? a[1] : "";
  if (what == "chances" && n == 4) return chances(a[2], std::atoi(a[3]));
  if (what == "calls" && n == 4) return calls(a[2], std::atoi(a[3]));
  if (what == "clashes" && n == 4) return clashes(a[2], std::atoi(a[3]));
  if (what == "situations" && n == 3) return situations(std::atoi(a[2]));
  if (what == "memory" && n == 3) return memory(a[2]);
  if (what == "prizes") return prizes();
  if (what == "river") return river();
  if (what == "play" && n == 4) return play(a[2], std::atoi(a[3]));
  std::fprintf(stderr, "see the first lines of check541.cpp\n"); return 2;
}
