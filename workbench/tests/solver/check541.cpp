// Checks of solver 5.41 from the inside. Each prints one line of JSON; 541.test.js says what must come out.
//   check541 situations <hands>             random hands: every choice of a situation must be possible at every table that falls into it
//   check541 prizes                         prize money against the plain definition, and in large tournaments against exact results
//   check541 river                          a river with a known solution, and how fast the solver gets close for a normal river
//   check541 play <live541.dat> <hands>     random hands played by the live calculation: every answer must be possible
//   check541 chances <live541.dat> <pairs>  who wins before the flop, counted again over all 1,712,304 boards with a second, plain way to compare hands
//   check541 calls <live541.dat> <calls>    calls that end the betting: the value from hands played to their end against the exact one
//   check541 clashes <live541.dat> <deals>  hands of others who can hold only a few cards: how often each comes up, against a count over all combinations
//   check541 memory <file>                 the memory of the learning: saved and loaded again, tidied, what a situation without room borrows (writes and removes the file)
//   check541 files <all.dat> <small.dat>   two strategy files from the same learning, the second with little room: nothing that was learned may be without an answer, and every answer must be a learned one
//   check541 ranges <live541.dat> <million deals>   the hands that somebody can hold after what he did, against a count over played hands; stacks and bets that lie between the learned ones
//   check541 folded <live541.dat> <million deals>   the cards of players who have folded: which cards the others and the board get then, against a count
//   check541 values <live541.dat> <million deals>   the value of every choice in eleven situations with up to six players still in the hand, calculated in another way: hands are drawn for everybody after a second reading of the strategy, as often as they would have acted as they did
//   check541 rivers <live541.dat> <rivers> <effort> solved rivers, also after unusual bets: do the shares fit the values, and how sure are the values (against 3,000 more rounds)
//   check541 deep <live541.dat> <rivers> <big blinds> <effort>   rivers with very deep stacks: what an answer gives away, judged in the whole game with all chips, with the usual limit of the depth and without it
//   check541 long <live541.dat>             very many raises in one hand: every answer possible, and none that takes long
//   check541 unlearned <live541.dat> <hands> situations that were never learned: a check that costs nothing must say nothing about the hand
//   check541 errors <live541.dat> <seeds>   the same question with other random cards: do the values differ as much as the errors say, also when the hands of the others are drawn one after the other
//   check541 doubts <live541.dat> <hands> <seeds> <effort>   ordinary decisions, each with many other random cards of the calculation: when an answer says that a choice is clearly behind, is it?
//   check541 aces <live541.dat> <hands>     raise wars before the flop between players who act at random: how often does the learned strategy fold aces, which is a mistake against such players when only chips count
//   check541 sizes <live541.dat> <bb> ...    raises of every size before the flop: all 169 hands in the big blind, as at the table. The larger the raise, the more is folded; no all-in for more than three pots that was never learned; some hands always raise again
//   check541 answers <live541.dat> [bb ...]  every kind of raise before the flop, at tables of two to eight: do all who still have to answer it give up together more often than the price of the raise allows, and is a smaller raise given up more often than the all-in?
//   check541 allins <live541.dat>           an all-in before the flop, answered with all 169 hands: by somebody who does not know the raiser, and by somebody who knows that he raises less often or more often than usual (Live::guard)
//   check541 bettors <live541.dat>          somebody whose raises are smaller or larger than usual: his all-in stays an all-in, the rest changes its size and nothing else
#include <cstdio>
#include <ctime>
#include <map>
#include <mutex>
#include <set>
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
  // tidied: the rarest go first, and only those that would not be shipped. Before the flop all stay: the rarest there are the raise wars
  std::vector<std::pair<double, int>> often; std::map<int, std::vector<float>> before; for (int s : all) { const Block b = m.find(s); double sum = 0; for (int i = 0; i < b.groups * b.wide; i++) sum += b.used(0)[i]; often.push_back({ sum / b.groups / m.minutes, s }); before[s] = std::vector<float>(b.x, b.x + 2 * b.groups * b.wide); }
  std::sort(often.begin(), often.end()); forgotten = long(m.tidy(.6, .1)); long gone = 0; bool stays = false; for (const auto& x : often) { const Block b = m.find(x.second); if (!b) { gone++; if (x.second < PRE) fault("one before the flop is gone", x.second, x.first); if (stays) fault("a more frequent one is gone", x.second, x.first); if (x.first >= .1) fault("one is gone that would be shipped", x.second, x.first); } else { stays |= x.second >= PRE; if (std::memcmp(b.x, before[x.second].data(), before[x.second].size() * sizeof(float))) fault("changed by tidying", x.second); } }
  if (gone != forgotten || !gone) fault("number forgotten", double(gone), double(forgotten)); if (double(m.count) > .61 * double(m.most)) fault("still too full", double(m.count) / double(m.most)); int64_t pieces = 0; for (const auto& x : often) if (m.find(x.second)) pieces += Memory::size(x.second); if (pieces != m.count) fault("holes", double(pieces), double(m.count)); rest(m);
  { size_t k0 = 0; while (k0 + 1 < often.size() && m.find(often[k0].second)) k0++; const int s = often[k0].second; m.start = .5; const Block b = m.block(s, nothing.get(), 2, bare); const Block y = m.find(s); if (!y || b.x != y.x) fault("no room after tidying"); for (int g = 0; g < b.groups; g++) { float sum = 0; for (int k = 0; k < b.wide; k++) { sum += std::max(0.f, b.regret(g)[k]); if (b.used(g)[k] != 0) fault("sums at the start", s); } if (sum > 0 && std::abs(sum - 1) > 1e-4) fault("size of the start", s, sum); } }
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
  double tiny = 0; { const std::vector<double> s = { 1, 5200, 700, 9000, 3100, 3100, 6400 }, prize_ = { .3, .2, .15, .12, .1, .08, .05 }; const auto exact = plain(s, prize_); const int c[SEATS] = { 1, 5200, 700 }; Money k; k.set(prize_, { { 9000, 1 }, { 3100, 2 }, { 6400, 1 } }, c); for (int i = 0; i < 3; i++) tiny = std::max(tiny, std::abs(k.value(c, i) - exact[size_t(i)]) / exact[size_t(i)]); }
  double total = 0; const std::vector<std::pair<double, int>> groups = { { 2000, 200 }, { 5000, 392 }, { 9000, 300 }, { 30000, 100 } }; for (size_t g = 0; g < groups.size(); g++) { auto f = groups; f[g].second -= 8; int c[SEATS]; for (int& y : c) y = int(groups[g].first); Money n; n.set(prize, f, c); total += n.value(c, 0) * groups[g].second; }
  std::printf("{\"table\":%.3e,\"sums\":%.3e,\"others\":%.3e,\"thousandEqual\":%.9f,\"mixedSum\":%.9f,\"bubble\":%.9f,\"fiveThousand\":%.9f,\"tiny\":%.6f}\n", table, sums, others, equal, total, bubble, large, tiny); return 0;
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
      int sum = 0; double before = 0; bool copied = false; for (const auto& c : x.choices) { sum += c.share; before += c.learned; copied |= c.learned > 0 && (c.fresh || !x.met); } const Choice& c = x.choices[size_t(x.chosen)]; const Legal l = t.legal();      // before: what the learned strategy does by itself; less than 1 when a raise of it was left out, never more
      if (sum != 1000 || before > 1.002 || copied || c.also || c.share <= 0 || !(std::abs(c.value) < 1e9) || (c.act == ALLIN && (!l.canRaise || c.to > l.maxRaiseTo || (c.to < l.minRaiseTo && c.to != l.maxRaiseTo))) || (c.act == FOLD && l.canCheck)) { if (!wrong++) first = std::string(c.type) + " " + std::to_string(c.to) + ", street " + std::to_string(int(t.street)) + ", hand " + std::to_string(k); }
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

/** What a player who follows the learned strategy does with a group of hands, written down a second time: the mixture of all fixed points around his table. Returns the number of different moves. */
struct Plain { int act, to; double share; };
static int plainly(const Policy& p, const Table& t, const uint8_t* form, const Risk* risk, int group, Plain* m) {
  int n = 0; situation(t, form, risk).each([&](int at, float w) {
    const uint8_t mask = choices(at); const Options o = options(t, mask); float x[ACTIONS]; if (!p.shares(at, group, x)) Live::rule(t, mask, group, x);
    for (int a = 0; a < ACTIONS; a++) if ((mask >> a & 1) && x[a] > 0) { const int act = a <= CALL ? a : int(ALLIN), to = a <= CALL ? 0 : o.to[a]; int k = 0; while (k < n && (m[k].act != act || m[k].to != to)) k++; if (k == n) m[n++] = { act, to, 0 }; m[k].share += double(w) * double(x[a]); } });
  return n;
}
/** Cards for a whole hand, and what is known about them on each street. */
struct Dealt {
  uint8_t card[SEATS][2], board[5], form[3]; Board on[3]; Shape shape[2]; Ranker rank; bool ranked;
  void look(const Policy& p) { for (int k = 0; k < 3; k++) { on[k].set(board, k + 3); form[k] = uint8_t(texture(on[k])); if (k < 2) shape[k] = p.strength.shape(board, k + 3); } ranked = false; }
  int group(int s, int street) {
    const int x = card[s][0], y = card[s][1]; if (!street) return T.pre[T.combo[x][y]]; const uint32_t v = on[street - 1].of(x, y); if (street < 3) return Strengths::levelOf(shape[street - 1], x, y) * 4 + on[street - 1].draw(x, y, v);
    if (!ranked) { rank.set(on[2]); ranked = true; } return levelRiver(rank.better(v), blocks(on[2], flushSuit(on[2]), x, y));
  }
};
static int cardOf(const char* s) { return int(std::strchr("23456789TJQKA", s[0]) - "23456789TJQKA") * 4 + int(std::strchr("cdhs", s[1]) - "cdhs"); }
static Question asked(std::vector<double> chips, int dealer, const char* hero, const char* board, const char* actions, int ante = 10, bool big = false, int straddle = 0, std::vector<double> prize = {}, int rake = 0, int cap = 0) {
  Question q; q.id = 1; for (size_t i = 0; i < chips.size(); i++) q.chips[i] = int(chips[i] * 100 + .5); q.dealer = dealer; for (int i = 0; hero[0] && i < 2; i++) q.card[i] = cardOf(hero + 2 * i); for (const char* b = board; *b; b += 2) q.board[q.n++] = cardOf(b); q.stakes = Stakes{ 50, 100, ante, big, straddle }; q.prize = prize; q.rake = rake; q.cap = cap;
  for (const char* a = actions; *a;) { while (*a == ' ') a++; if (!*a) break; char* end; if (*a == 'r') { q.steps.push_back({ 2, int(std::strtod(a + 1, &end) * 100 + .5) }); a = end; } else q.steps.push_back({ *a++ == 'c', 0 }); }
  Table t; t.start(q.chips, q.dealer, q.stakes); for (const auto& s : q.steps) t.act(s.action == 2 ? int(ALLIN) : s.action, s.to); q.seat = t.actor; return q;
}

static int ranges(const char* file, double millions) {
  Policy policy; if (!policy.open(file)) { std::fprintf(stderr, "no strategy\n"); return 2; } std::string out; double worst = 0; long all = 0;
  for (const double bb : { 22.3, 45., 140. }) {
    const Question base = asked({ bb, bb }, 0, "", "Jh7h2c5s9d", ""); Dealt d; for (int i = 0; i < 5; i++) d.board[i] = uint8_t(base.board[i]); d.look(policy); struct Seen_ { long n = 0; std::vector<float> count[2]; }; std::map<std::string, Seen_> met; const long deals = long(millions * 1e6 / 3);
    for (int pass = 0; pass < 2; pass++) {
      if (pass) { std::vector<std::pair<long, std::string>> v; for (const auto& x : met) v.push_back({ x.second.n, x.first }); std::sort(v.rbegin(), v.rend()); std::map<std::string, Seen_> next; int per[4] = {}; for (const auto& x : v) if (x.first * 8 >= 15000 && per[x.second[0] - '0']++ < 12) next[x.second]; met.swap(next); for (auto& x : met) for (auto& c : x.second.count) c.assign(COMBOS, 0.f); }
      Rng r(uint64_t(99 + pass)); uint64_t dead = 0; for (int i = 0; i < 5; i++) dead |= 1ull << d.board[i];
      for (long i = 0; i < (pass ? deals : deals / 8); i++) {
        uint64_t used = dead; for (int s = 0; s < 2; s++) for (int k = 0; k < 2; k++) { int c; do c = r.below(52); while (used >> c & 1); used |= 1ull << c; d.card[s][k] = uint8_t(c); }
        Table t; t.start(base.chips, 0, base.stakes); std::string key;
        while (!t.over) {
          if (!key.empty()) { const std::string k = std::to_string(int(t.street)) + key; if (!pass) { if (key.size() < 50) met[k].n++; } else if (const auto it = met.find(k); it != met.end()) { it->second.n++; for (int s = 0; s < 2; s++) it->second.count[s][size_t(T.combo[d.card[s][0]][d.card[s][1]])]++; } }
          Plain m[24]; const int n = plainly(policy, t, d.form, nullptr, d.group(t.actor, t.street), m); double u = r.real(); int k = 0; while (k + 1 < n && u >= m[k].share) u -= m[k++].share; key += m[k].act == FOLD ? " f" : m[k].act == CALL ? " c" : " r" + std::to_string(m[k].to / 100.).substr(0, std::to_string(m[k].to / 100.).find('.') + 3); t.act(m[k].act, m[k].to);
        }
      }
    }
    for (const auto& x : met) {
      if (x.second.n < 10000) continue; const int street = x.first[0] - '0'; const char* boards[4] = { "", "Jh7h2c", "Jh7h2c5s", "Jh7h2c5s9d" }; const Question q = asked({ bb, bb }, 0, "", boards[street], x.first.c_str() + 1); Tuning z; z.doubt = z.seldom = 0; Live live(policy, z, q); if (!live.replay(true)) { std::fprintf(stderr, "refused: %s\n", live.wrong); return 1; } uint64_t dead = 0; for (int i = 0; i < 5; i++) dead |= 1ull << d.board[i];
      for (int s = 0; s < 2; s++) {
        const auto &mine = live.range[s], &his = live.range[1 - s]; double full = 0, card[52] = {}; const auto free = [&](int h) { return !(dead & Live::two(h)); }; for (int h = 0; h < COMBOS; h++) if (free(h)) { full += double(his[size_t(h)]); card[T.first[h]] += double(his[size_t(h)]); card[T.second[h]] += double(his[size_t(h)]); }
        double should[CLASSES] = {}, did[CLASSES] = {}, sum = 0, n = 0, chi = 0; for (int h = 0; h < COMBOS; h++) if (free(h)) { const double e = double(mine[size_t(h)]) * (full - card[T.first[h]] - card[T.second[h]] + double(his[size_t(h)])); should[T.pre[h]] += e; sum += e; did[T.pre[h]] += double(x.second.count[s][size_t(h)]); n += double(x.second.count[s][size_t(h)]); }
        int parts = 0; double restShould = 0, restDid = 0; const auto add = [&](double e, double g) { chi += (g - e) * (g - e) / e; parts++; }; for (int c = 0; c < CLASSES; c++) { const double e = should[c] / sum * n; if (e >= 8) add(e, did[c]); else { restShould += e; restDid += did[c]; } } if (restShould >= 8) add(restShould, restDid); if (parts < 8) continue;
        const double far = (chi - (parts - 1)) / std::sqrt(2. * (parts - 1)); all++; char line[200]; if (far > worst) worst = far; if (far > 4) { std::snprintf(line, sizeof line, "%s{\"bb\":%.1f,\"after\":\"%s\",\"seat\":%d,\"hands\":%.0f,\"off\":%.1f}", out.empty() ? "" : ",", bb, x.first.c_str(), s, n, far); out += line; }
      }
    }
  }
  std::printf("{\"ranges\":%ld,\"worst\":%.2f,\"off\":[%s]}\n", all, worst, out.c_str()); return 0;
}

static int folded(const char* file, double millions) {
  Policy policy; if (!policy.open(file)) { std::fprintf(stderr, "no strategy\n"); return 2; } std::printf("{\"cases\":[");
  for (int which = 0; which < 2; which++) {
    const Question q = which ? asked({ 26, 26, 26, 26, 26, 26 }, 0, "9s8s", "", "f f r2.1 f c") : asked({ 20, 20, 20, 20, 20, 20, 20, 20 }, 0, "KsTd", "", "f f f f f f"); const int me = q.seat; Table now; now.start(q.chips, q.dealer, q.stakes); std::vector<std::pair<Table, Question::Step>> before; for (const auto& s : q.steps) { before.push_back({ now, s }); now.act(s.action == 2 ? int(ALLIN) : s.action, s.to); }
    const uint8_t form[3] = {}; double chance[8][CLASSES]; for (size_t k = 0; k < before.size(); k++) for (int c = 0; c < CLASSES; c++) { Plain m[24]; const int n = plainly(policy, before[k].first, form, nullptr, c, m); chance[k][c] = 0; for (int i = 0; i < n; i++) if (before[k].second.action == 2 ? m[i].act == ALLIN && m[i].to == before[k].second.to : m[i].act == before[k].second.action) chance[k][c] += m[i].share; }
    // counted: cards for everybody who has acted, each deal weighed by the chance of all these actions; then the board
    double should[13] = {}, did[13] = {}, plain_[13] = {}, weight = 0, square = 0, none = 0; Rng r(uint64_t(5 + which)); const long deals = long(millions * 1e6); const uint64_t own = 1ull << q.card[0] | 1ull << q.card[1];
    for (long i = 0; i < deals; i++) { uint64_t used = own; const auto draw = [&] { int c; do c = r.below(52); while (used >> c & 1); used |= 1ull << c; return c; }; double w = 1; for (size_t k = 0; k < before.size() && w > 0; k++) { const int x = draw(), y = draw(); w *= chance[k][T.pre[T.combo[x][y]]]; } if (w <= 0) continue; weight += w; square += w * w; for (int k = 0; k < 5; k++) should[draw() >> 2] += w / 5; }
    Tuning z; z.doubt = z.seldom = 0; Live live(policy, z, q); if (!live.replay() || !live.prepare()) { std::fprintf(stderr, "refused\n"); return 1; } Rng u(uint64_t(44 + which)); const long mine = 400000; auto d = std::make_unique<Deal>(); for (long i = 0; i < mine; i++) { if (!live.deal(*d, u)) return 1; for (int k = 0; k < 5; k++) did[d->board[k] >> 2] += .2; }
    double most = 0, simple = 0; for (int c = 0; c < 52; c++) if (!(own >> c & 1)) { plain_[c >> 2] += 1 / 50.; none++; } std::string text; for (int c = 0; c < 13; c++) { const double a = should[c] / weight, b = did[c] / double(mine); most = std::max(most, std::abs(a - b)); simple = std::max(simple, std::abs(a - plain_[c])); char s[80]; std::snprintf(s, sizeof s, "%s[%.5f,%.5f]", c ? "," : "", a, b); text += s; }
    std::printf("%s{\"seat\":%d,\"players\":%zu,\"deals\":%.0f,\"largestDifference\":%.5f,\"withoutTheFoldedCards\":%.5f,\"ranks\":[%s]}", which ? "," : "", me, which ? size_t(6) : size_t(8), weight * weight / square, most, simple, text.c_str());
  }
  std::printf("]}\n"); return 0;
}

/** An own way to settle a pot: layer by layer, with what comes back uncalled, and with rake. */
static double settled(const Table& t, const uint32_t* score, int me, int rake, int cap) {
  double c[SEATS]; for (int i = 0; i < SEATS; i++) c[i] = t.total[i] - (i == t.deadSeat ? t.dead : 0); if (t.folded >> me & 1) return t.stack[me];
  std::vector<double> level; for (int i = 0; i < SEATS; i++) if (t.live() >> i & 1) level.push_back(c[i]); std::sort(level.begin(), level.end()); level.erase(std::unique(level.begin(), level.end()), level.end()); double before = 0, got = 0, over = 0; for (int i = 0; i < SEATS; i++) over += std::max(0., c[i] - level.back());
  for (size_t k = 0; k < level.size(); k++) {
    double pot = k ? 0 : t.dead; for (int i = 0; i < SEATS; i++) pot += std::min(c[i], level[k]) - std::min(c[i], before); before = level[k]; if (k + 1 == level.size()) pot += over; uint32_t best = 0; int n = 0;
    for (int i = 0; i < SEATS; i++) if ((t.live() >> i & 1) && c[i] >= level[k]) { if (t.over == 1) { n = 1; best = 0; } else if (score[i] > best) { best = score[i]; n = 1; } else if (score[i] == best) n++; } if (c[me] >= level[k] && (t.over == 1 || score[me] == best)) got += pot / n;
  }
  double fee = 0; if (rake && (t.over == 2 || t.street)) { double first = 0, second = 0; int who = 0; for (int i = 0; i < SEATS; i++) if (c[i] > first) { second = first; first = c[i]; who = i; } else second = std::max(second, c[i]); const double back = t.live() >> who & 1 ? first - second : 0, in = t.pot() - back; fee = std::floor(in * rake / 1000.); if (cap) fee = std::min<double>(fee, cap); fee *= (got - (who == me ? back : 0)) / in; }
  return t.stack[me] + got - fee;
}
static int values(const char* file, double millions) {
  Policy policy; if (!policy.open(file)) { std::fprintf(stderr, "no strategy\n"); return 2; } const struct { const char* name; Question q; } all[] = {
    { "two players, a raise before", asked({ 25, 25 }, 0, "KhQd", "", "r2.1") }, { "two players, flop, after a check-raise", asked({ 26, 26 }, 0, "AhQd", "Qc7h2s", "r2.1 c c r1.45 r6.2") }, { "three players, one all-in, side pot", asked({ 26, 8.2, 26 }, 0, "AsJs", "", "r2.1 r8.1") },
    { "six players, a raise and a call before", asked({ 26, 26, 26, 26, 26, 26 }, 0, "9s8s", "", "f f r2.1 f c") }, { "eight players, all have folded to the small blind", asked({ 20, 20, 20, 20, 20, 20, 20, 20 }, 0, "KsTd", "", "f f f f f f") }, { "four players on the flop", asked({ 48, 48, 48, 48 }, 0, "QsJs", "Ts7s2h", "c c c c c r1.45 c") },
    { "three players, prize money", asked({ 16, 16, 6 }, 0, "Ah9d", "", "r2.1 f", 10, false, 0, { 50, 30, 20 }) }, { "straddle and rake", asked({ 48, 48, 48, 48 }, 0, "AhQs", "", "r4.2 f", 10, false, 200, {}, 50, 300) }, { "three players on the turn", asked({ 48, 48, 48 }, 0, "KhQh", "Jh7h2c5s", "c c c c c r1.1 c c") },
    { "five players on the turn, after a bet", asked({ 48, 48, 48, 48, 48 }, 0, "QhJh", "Th7h2s4c", "c c c c c c c c c c r1.8 c") }, { "six players on the flop, after a bet and two calls", asked({ 48, 48, 48, 48, 48, 48 }, 0, "AcTd", "Tc7s2c", "c c c c c c c r2.2 c c") } };
  constexpr int COUNT = int(sizeof all / sizeof *all); std::vector<std::string> text(COUNT); std::atomic<int> next{0}; std::atomic<bool> failed{false}; std::vector<std::vector<double>> far(COUNT);
  parallel([&](int) { for (int which; (which = next++) < COUNT;) {
    const Question& q = all[which].q; Tuning g; g.doubt = g.seldom = 0; g.first = g.most = 200000; g.work = 1e12; g.sizes = 2; Live live(policy, g, q); if (!live.replay()) { failed = true; return; } const Answer x = live.decide(); const int me = q.seat; const size_t m = x.choices.size(); if (!m) { failed = true; return; }
    std::vector<double> sum(3 * m, 0.), square(3 * m, 0.); std::vector<std::array<double, 3>> cross(m, { 0, 0, 0 }); double weight = 0, weights = 0; Rng r(uint64_t(4242 + which)); Money money; money.set(q.prize, q.field, q.chips); Table now; now.start(q.chips, q.dealer, q.stakes); std::vector<std::pair<Table, Question::Step>> before; for (const auto& s : q.steps) { before.push_back({ now, s }); now.act(s.action == 2 ? int(ALLIN) : s.action, s.to); }
    const Risk* risk = live.risky ? &live.risk : nullptr; Dealt d; const double zero = money.on ? 0 : now.stack[me]; uint64_t known = 0; for (int k = 0; k < q.n; k++) { d.board[k] = uint8_t(q.board[k]); known |= 1ull << d.board[k]; } for (int k = 0; k < 2; k++) { d.card[me][k] = uint8_t(q.card[k]); known |= 1ull << q.card[k]; }
    // Which hands the others can have: for each one, how often the strategy, read a second time, does with it what this player has done. That depends on his own two cards alone, so the hands are drawn from these numbers, all of them again when two need the same card.
    uint64_t used = known; const auto draw = [&] { int c; do c = r.below(52); while (used >> c & 1); used |= 1ull << c; return uint8_t(c); }; for (int k = q.n; k < 5; k++) d.board[k] = draw(); d.look(policy); Plain p[24]; std::vector<double> upto[SEATS]; bool none = false;
    for (int s = 0; s < SEATS; s++) if ((now.in >> s & 1) && s != me) { double all_ = 0; upto[s].resize(COMBOS); for (int h = 0; h < COMBOS; h++) { double w = known & Live::two(h) ? 0 : 1; d.card[s][0] = T.first[h]; d.card[s][1] = T.second[h];
      for (const auto& b : before) if (w > 0 && b.first.actor == s) { const int n = plainly(policy, b.first, d.form, risk, d.group(s, b.first.street), p); double y = 0; for (int k = 0; k < n; k++) if (b.second.action == 2 ? p[k].act == ALLIN && p[k].to == b.second.to : p[k].act == b.second.action) y += p[k].share; w *= y; } all_ += w; upto[s][size_t(h)] = all_; } none |= all_ <= 0; }
    for (long i = 0; i < long(millions * 1e6) && !none; i++) {
      for (bool again = true; again;) { used = known; again = false; for (int s = 0; s < SEATS && !again; s++) if (!upto[s].empty()) { const auto& u = upto[s]; const int h = int(std::min<size_t>(COMBOS - 1, size_t(std::upper_bound(u.begin(), u.end(), r.real() * u.back()) - u.begin()))); again = (used & Live::two(h)) != 0; used |= Live::two(h); d.card[s][0] = T.first[h]; d.card[s][1] = T.second[h]; } }
      for (int k = q.n; k < 5; k++) d.board[k] = draw(); d.look(policy); const double w = 1; weight += w; weights += w * w; uint32_t score[SEATS]; for (int s = 0; s < SEATS; s++) if (now.live() >> s & 1) score[s] = d.on[2].of(d.card[s][0], d.card[s][1]); double luck[SEATS][DECISIONS]; for (auto& y : luck) for (double& u : y) u = r.real();
      for (size_t c = 0; c < m; c++) for (int way = 0; way < 3; way++) {      // three ways to play on, the best counts: like the learned strategy, quietly, calling
        Table t = now; t.act(x.choices[c].act, x.choices[c].to); int turn[SEATS] = {};
        while (!t.over) { const int s = t.actor; if (!money.on && (t.folded >> me & 1)) break; if (s == me && way) { t.act(way == 2 || t.currentBet <= t.bet[s] ? CALL : FOLD, 0); continue; } const int n = plainly(policy, t, d.form, risk, d.group(s, t.street), p); double u = luck[s][turn[s]++ % DECISIONS]; int k = 0; while (k + 1 < n && u >= p[k].share) u -= p[k++].share; t.act(p[k].act, p[k].to); }
        double v; if (money.on) { double won[SEATS]; t.settle(score, won); int after[SEATS]; for (int s = 0; s < SEATS; s++) after[s] = t.stack[s] + int(won[s]); v = money.value(after, me); } else v = t.folded >> me & 1 ? t.stack[me] : settled(t, score, me, q.rake, q.cap); v -= zero; sum[3 * c + size_t(way)] += w * v; square[3 * c + size_t(way)] += w * w * v * v; cross[c][size_t(way)] += w * w * v; }
    }
    std::string& s = text[size_t(which)]; char line[300]; std::snprintf(line, sizeof line, "{\"name\":\"%s\",\"method\":\"%s\",\"prizes\":%s,\"deals\":%.0f,\"choices\":[", all[which].name, x.method, money.on ? "true" : "false", weight > 0 ? weight * weight / weights : 0); s = line;
    if (!(weight > 0)) { s += "]}"; continue; }      // this strategy never plays like that, so there is nothing to compare with
    for (size_t c = 0; c < m; c++) { double best = -1e300, e = 0; for (size_t way = 0; way < 3; way++) { const double v = sum[3 * c + way] / weight, z = std::sqrt(std::max(0., square[3 * c + way] - 2 * v * cross[c][way] + v * v * weights)) / weight; if (v > best) { best = v; e = z; } } const Choice& y = x.choices[c]; const double all_ = std::sqrt(y.error * y.error + e * e), z = all_ > 1e-9 ? (y.value - best) / all_ : std::abs(y.value - best) < 1e-6 * (1 + std::abs(best)) ? 0 : 99; if (all_ > 1e-9) far[size_t(which)].push_back(z); std::snprintf(line, sizeof line, "%s{\"type\":\"%s\",\"to\":%d,\"value\":%.5g,\"error\":%.3g,\"other\":%.5g,\"otherError\":%.3g,\"z\":%.2f}", c ? "," : "", y.type, y.to, y.value, y.error, best, e, z); s += line; } s += "]}";
  } });
  if (failed) { std::fprintf(stderr, "refused\n"); return 1; } double most = 0, two = 0; long n = 0; for (const auto& v : far) for (double z : v) { n++; two += z * z; most = std::max(most, std::abs(z)); } std::printf("{\"values\":%ld,\"most\":%.2f,\"spread\":%.3f,\"cases\":[", n, most, std::sqrt(two / double(n))); for (int i = 0; i < COUNT; i++) std::printf("%s%s", i ? "," : "", text[size_t(i)].c_str()); std::printf("]}\n"); return 0;
}

/** A random question on the river between two players: any stacks, stakes and prizes, actions as they come, sizes too. */
static bool anyRiver(Rng& r, Question& q) {
  const Setup s = r.real() < .3 ? prizeTable(r) : anyTable(r); q = Question{}; q.id = 1; q.stakes = s.stakes; q.dealer = s.dealer; for (int i = 0; i < SEATS; i++) q.chips[i] = s.chips[i]; if (s.places > 0) q.prize.assign(s.prize, s.prize + s.places); Table t; if (!t.start(q.chips, q.dealer, q.stakes)) return false;
  uint8_t deck[52]; for (int i = 0; i < 52; i++) deck[i] = uint8_t(i); for (int i = 0; i < 21; i++) std::swap(deck[i], deck[i + r.below(52 - i)]); const double call = .3 + .6 * r.real(), raise = .05 + .5 * r.real(); int more = r.below(5);
  while (!t.over && (t.street < 3 || more-- > 0)) {
    const Legal l = t.legal(); const double x = r.real(); Question::Step a = l.canCheck ? Question::Step{ x < 1 - raise || !l.canRaise ? 1 : 2, 0 } : Question::Step{ x < raise && l.canRaise ? 2 : x < raise + call ? 1 : 0, 0 };
    if (a.action == 2) { const double z = r.real(); a.to = z < .12 ? l.maxRaiseTo : z < .3 ? std::min(l.maxRaiseTo, l.minRaiseTo) : std::min(l.maxRaiseTo, std::max(l.minRaiseTo, int(t.currentBet + (t.pot() + l.callAmount) * (.1 + 2 * r.real() * r.real())))); } q.steps.push_back(a); t.act(a.action == 2 ? int(ALLIN) : a.action, a.to);
  }
  if (t.over || t.street != 3 || bits(t.live()) != 2) return false; q.seat = t.actor; q.n = 5; for (int i = 0; i < 5; i++) q.board[i] = deck[16 + i]; for (int k = 0; k < 2; k++) q.card[k] = deck[2 * t.actor + k]; q.seed = r.next() >> 12; q.roll = r.below(1000); return true;
}
/** loss: how far the shares of an answer stay behind the best of its own values, in per cent of the pot. beyond: how often the distance of a choice to the best one is more than two and three times its "noise" away from what 3,000 more rounds find. */
static int rivers(const char* file, int count, int effort) {
  Policy policy; if (!policy.open(file)) { std::fprintf(stderr, "no strategy\n"); return 2; } std::atomic<int> next{0}; std::mutex lock; double loss = 0, most = 0, gap = 0, noise = 0; long n = 0, large = 0, two = 0, three = 0, pairs = 0, strange = 0; std::string first; bool failed = false;
  parallel([&](int) { for (int k; (k = next++) < count;) {
    Rng r(uint64_t(k) * 7919 + 77); Question q; while (!anyRiver(r, q)) {} q.effort = effort; std::vector<Answer> x; std::vector<int> hand; double pot = 1; double lost[4] = {}; bool bad = false;
    for (int i = 0; i < 4; i++) {      // four hands of ours on the same river
      if (i) { const auto taken = [&](int c) { bool y = false; for (int b : q.board) y |= b == c; return y; }; do { q.card[0] = r.below(52); q.card[1] = r.below(52); } while (q.card[0] == q.card[1] || taken(q.card[0]) || taken(q.card[1])); }
      Live live(policy, Tuning{}, q); if (!live.replay()) { bad = true; break; } pot = live.table.pot(); Answer a = live.decide(); if (a.chosen < 0 || std::strcmp(a.method, "solved")) { if (a.chosen < 0) bad = true; continue; } double best = -1e300; for (const auto& c : a.choices) if (!c.also) best = std::max(best, c.value); for (const auto& c : a.choices) lost[x.size()] += c.share * (best - c.value) / 1000 / live.unit; x.push_back(a); hand.push_back(T.combo[q.card[0]][q.card[1]]); }
    if (!bad && !x.empty()) {
      Live live(policy, Tuning{}, q); live.replay(); Live::RiverPlay y; std::vector<float> share, value; const bool ok = live.river(y, -1) && (y.game.learn(3000), y.game.small = 3000, y.game.answers(0, share, value)); const double price = live.money.on ? live.rate[q.seat] : 1; const auto& node = y.game.nodes[size_t(y.game.here)]; const size_t m = size_t(y.game.side[0].n); std::lock_guard<std::mutex> hold(lock);
      for (size_t i = 0; i < x.size(); i++) {
        const double l = 100 * lost[i] / price / pot; n++; loss += l; most = std::max(most, l); large += l > 1; gap += 100 * x[i].gap; if (!ok) continue; const int h = y.game.find(0, hand[i]); if (h < 0) continue; int best = -1; for (size_t c = 0; c < x[i].choices.size(); c++) if (!x[i].choices[c].also && (best < 0 || x[i].choices[c].value > x[i].choices[size_t(best)].value)) best = int(c);
        const auto real = [&](const Choice& c) { for (int a = 0; a < node.n; a++) if (c.act <= CALL ? node.act[a] == c.act : node.act[a] == ALLIN && node.to[a] == c.to) return double(value[size_t(a) * m + size_t(h)]) * y.pot / y.per[0] + y.shift; return 1e300; };
        const double top = real(x[i].choices[size_t(best)]); if (std::abs(top) > 1e29) continue;
        for (size_t c = 0; c < x[i].choices.size(); c++) { const Choice& z = x[i].choices[c]; const double v = real(z); if (int(c) == best || z.also || std::abs(v) > 1e29) continue; const double d = std::abs(z.gap - (top - v)) - 1e-4 * pot * price; pairs++; two += d > 2 * z.noise; three += d > 3 * z.noise; noise += 100 * z.noise / price / pot; if (!(z.noise >= 0)) strange++; }
      }
    } else if (bad) { std::lock_guard<std::mutex> hold(lock); failed = true; }
  } });
  if (failed || !n || !pairs) { std::fprintf(stderr, "no result\n"); return 1; } std::printf("{\"answers\":%ld,\"loss\":%.4f,\"most\":%.3f,\"above1\":%.4f,\"gap\":%.4f,\"pairs\":%ld,\"noise\":%.4f,\"beyond2\":%.4f,\"beyond3\":%.4f,\"strange\":%ld}\n", n, loss / double(n), most, double(large) / double(n), gap / double(n), pairs, noise / double(pairs), double(two) / double(pairs), double(three) / double(pairs), strange); return 0;
}

/** Rivers between two players with the same deep stacks; every second time nobody has bet before the river. The answers of the solver for all hands are judged in the whole game: nothing set aside, 4,000 rounds, and after every choice each hand goes on as well as it can.
 *  In shares of the pot: "gap" what is missing by the solver's own word, on average and at most ("refused": how often more than one pot, then the app does not use the answer); "lost" what the shares give away; "away" how far the values of the usual choices are off. "whole": the same without the limit. */
static int deep(const char* file, int count, double bb, int effort) {
  Policy policy; if (!policy.open(file)) { std::fprintf(stderr, "no strategy\n"); return 2; } struct Sum { double gap = 0, most = 0, lost = 0, worst = 0, away = 0, ms = 0; int refused = 0, n = 0; } sum[2]; std::atomic<int> next{0}; std::mutex lock; bool failed = false;
  parallel([&](int) { for (int k; (k = next++) < count;) {
    Rng r(uint64_t(k) * 7919 + 77); Question q; uint8_t deck[52]; for (int i = 0; i < 52; i++) deck[i] = uint8_t(i); for (int i = 0; i < 7; i++) { std::swap(deck[i], deck[i + r.below(52 - i)]); if (i < 5) q.board[i] = deck[i]; else q.card[i - 5] = deck[i]; } q.id = 1; q.n = 5; q.stakes = Stakes{ 50, 100, 0, false, 0 }; q.dealer = 0; Table t;
    do {
      q.chips[0] = q.chips[1] = int(bb * 100); q.steps.clear(); if (!t.start(q.chips, 0, q.stakes)) return; int more = r.below(3);
      while (!t.over && (t.street < 3 || more-- > 0)) { const Legal l = t.legal(); Question::Step a{ 1, 0 }; if ((k % 2 || t.street == 3) && l.canRaise && r.real() < .3) a = { 2, std::min(l.maxRaiseTo, std::max(l.minRaiseTo, int(t.currentBet + (t.pot() + l.callAmount) * (.25 + r.real())))) }; q.steps.push_back(a); t.act(a.action == 2 ? int(ALLIN) : CALL, a.to); }
    } while (t.over || t.street != 3);
    q.seat = t.actor; q.effort = effort; Tuning all; all.deep = 0; Live real(policy, all, q); Live::RiverPlay y; std::vector<float> share, value; if (!real.replay() || !real.river(y, -1, false)) { failed = true; return; } River& g = y.game; g.learn(4000); if (!g.answers(0, share, value)) { failed = true; return; }
    const River::Node& node = g.nodes[size_t(g.here)]; const size_t m = size_t(g.side[0].n); const std::vector<float> reach = g.reached(0), theirs = g.theirsHere; const River::Side &s = g.side[0], &o = g.side[1]; double card[52] = {}, mass = 0; for (int i = 0; i < o.n; i++) { const double z = theirs[size_t(i)]; mass += z; card[o.a[size_t(i)]] += z; card[o.b[size_t(i)]] += z; }
    std::vector<double> best(m, -1e300), left(m); for (size_t i = 0; i < m; i++) left[i] = mass - card[s.a[i]] - card[s.b[i]] + (s.twin[i] >= 0 ? theirs[size_t(s.twin[i])] : 0);
    for (int a = 0; a < node.n; a++) { float* v = &value[size_t(a) * m]; g.walk(node.child[a], 0, nullptr, theirs.data(), v, g.pool.data(), River::BEST); for (size_t i = 0; i < m; i++) if (left[i] > 1e-9 * mass) { v[i] = float(v[i] / left[i]); best[i] = std::max(best[i], double(v[i])); } }
    for (int whole = 0; whole < 2; whole++) {
      Live live(policy, whole ? all : Tuning{}, q); Live::RiverPlay x; timespec from, to; clock_gettime(CLOCK_THREAD_CPUTIME_ID, &from); if (!live.replay() || !live.river(x, -1)) { failed = true; return; } clock_gettime(CLOCK_THREAD_CPUTIME_ID, &to); const River::Node& c = x.game.nodes[size_t(x.game.here)]; double lost = 0, away = 0, n = 0;
      std::vector<int> as(size_t(c.n)); for (int a = 0; a < c.n; a++) { double near = 1e9; for (int b = 0; b < node.n; b++) { const double d = c.act[a] <= CALL || node.act[b] <= CALL ? (c.act[a] == node.act[b] ? 0. : 1e8) : std::abs(std::log2(double(c.to[a] - t.currentBet) / (node.to[b] - t.currentBet))); if (d < near) { near = d; as[size_t(a)] = b; } } }
      for (size_t i = 0; i < m; i++) if (left[i] > 1e-9 * mass) { double mine = 0, off = 0; int usual = 0; for (int a = 0; a < c.n; a++) { const double v = value[size_t(as[size_t(a)]) * m + i]; mine += double(x.share[size_t(a) * m + i]) * v; if (c.act[a] == CALL || (c.act[a] == ALLIN && a < c.n - 1)) { off += std::abs(double(x.value[size_t(a) * m + i]) - v); usual++; } } n += reach[i]; lost += reach[i] * (best[i] - mine); away += reach[i] * off / std::max(1, usual); }
      std::lock_guard<std::mutex> hold(lock); Sum& z = sum[whole]; z.gap += x.gap; z.most = std::max(z.most, x.gap); z.refused += x.gap > 1; z.lost += lost / n; z.worst = std::max(z.worst, lost / n); z.away += away / n; z.ms += (to.tv_sec - from.tv_sec) * 1e3 + (to.tv_nsec - from.tv_nsec) / 1e6; z.n++;
    }
  } });
  if (failed || sum[0].n != count) { std::fprintf(stderr, "no result\n"); return 1; } const auto tell = [&](const Sum& z) { std::printf("\"gap\":%.4f,\"most\":%.4f,\"refused\":%d,\"lost\":%.4f,\"worst\":%.4f,\"away\":%.4f,\"processorMs\":%.0f", z.gap / z.n, z.most, z.refused, z.lost / z.n, z.worst, z.away / z.n, z.ms / z.n); };
  std::printf("{\"rivers\":%d,", count); tell(sum[0]); std::printf(",\"whole\":{"); tell(sum[1]); std::printf("}}\n"); return 0;
}

/** One raise after the other, each as small as the rules allow, up to 280 in one round of betting: 300 big blinds, two players. */
static int longest(const char* file) {
  Policy policy; if (!policy.open(file)) { std::fprintf(stderr, "no strategy\n"); return 2; } long answers = 0, wrong = 0; double most = 0; int where = 0;
  for (int street = 0; street < 4; street++) for (const int raises : { 9, 40, 61, 130, 280 }) {
    Question q; q.id = 1; q.stakes = Stakes{ 50, 100, 10, false, 0 }; q.chips[0] = q.chips[1] = 30000; q.effort = street == 3 ? 2 : 1; q.seed = 5; Table t; t.start(q.chips, 0, q.stakes); while (t.street < street) { t.act(CALL, 0); q.steps.push_back({ 1, 0 }); }
    for (int i = 0; i < raises && !t.over && t.legal().canRaise; i++) { const int to = std::min(t.legal().minRaiseTo, t.legal().maxRaiseTo); t.act(ALLIN, to); q.steps.push_back({ 2, to }); } if (t.over) continue; q.seat = t.actor; const int c[7] = { 51, 41, 42, 23, 2, 13, 28 }; q.card[0] = c[0]; q.card[1] = c[1]; q.n = street ? street + 2 : 0; for (int i = 0; i < q.n; i++) q.board[i] = c[2 + i];
    const std::clock_t from = std::clock(); Live live(policy, Tuning{}, q); if (!live.replay()) { std::fprintf(stderr, "refused: %s\n", live.wrong); return 1; } const Answer x = live.decide(); const double ms = 1000. * double(std::clock() - from) / CLOCKS_PER_SEC; answers++; int sum = 0; for (const auto& y : x.choices) { sum += y.share; if (!(std::abs(y.value) < 1e9)) wrong++; } if (x.chosen < 0 || sum != 1000) wrong++; if (ms > most) { most = ms; where = street * 1000 + raises; }
  }
  std::printf("{\"answers\":%ld,\"wrong\":%ld,\"processorMs\":%.0f,\"where\":%d}\n", answers, wrong, most, where); return 0;
}

/** Random hands with all sizes. Where nothing was learned, a rough rule says how likely somebody calls or raises with which hands, by the price; a check has no price, so it must leave all hands as likely as they were. */
static int unlearned(const char* file, int hands) {
  Policy policy; if (!policy.open(file)) { std::fprintf(stderr, "no strategy\n"); return 2; } Rng r(1); long unmet = 0, frees = 0, wrong = 0, priced = 0;
  for (int k = 0; k < hands; k++) {
    const Setup s = r.real() < .3 ? prizeTable(r) : anyTable(r); Question q; q.stakes = s.stakes; q.dealer = s.dealer; for (int i = 0; i < SEATS; i++) q.chips[i] = s.chips[i]; if (s.places > 0) q.prize.assign(s.prize, s.prize + s.places); uint8_t deck[52]; for (int i = 0; i < 52; i++) deck[i] = uint8_t(i); for (int i = 0; i < 5; i++) { std::swap(deck[i], deck[i + r.below(52 - i)]); q.board[i] = deck[i]; } q.n = 5;
    Live live(policy, Tuning{}, q); if (!live.open(true)) continue;
    while (!live.table.over) {
      const Legal l = live.table.legal(); const double x = r.real(); const int seat = live.table.actor; Question::Step a = l.canCheck ? Question::Step{ x < .5 || !l.canRaise ? 1 : 2, 0 } : Question::Step{ x < .3 ? 0 : x < .7 || !l.canRaise ? 1 : 2, 0 }; if (a.action == 2) a.to = r.real() < .15 ? l.maxRaiseTo : std::min(l.maxRaiseTo, std::max(l.minRaiseTo, int(live.table.currentBet + (live.table.pot() + l.callAmount) * (.2 + 1.3 * r.real()))));
      if (a.action) {
        const auto before = live.range[seat]; Live::Acts u; live.study(seat, a.action, a.to, live.model[seat], u); live.note(seat, u);
        if (!u.met) { unmet++; float low = 1e9f, high = 0; for (int h = 0; h < COMBOS; h++) if (before[size_t(h)] > 0) { const float y = live.range[seat][size_t(h)] / before[size_t(h)]; low = std::min(low, y); high = std::max(high, y); } const bool moved = high > low * 1.0001f; if (l.canCheck) { frees++; wrong += moved; } else priced += moved; }
      }
      live.advance(a);
    }
  }
  std::printf("{\"unlearned\":%ld,\"withoutPrice\":%ld,\"wrong\":%ld,\"withPrice\":%ld}\n", unmet, frees, wrong, priced); return 0;
}

/** Players who raise, call and fold at random, also in tiny steps and all-in at once. Against them, folding aces to a bet before the flop is a mistake when only chips count: an all-in wins chips on average, also when all of them call (with seven
 *  callers aces still win more than a third of the pots and get eight stacks for one). Against hands that happen to fit together it can lose. With prize money folding can be right, so it is only counted. By the number of raises so far: 1, 2, 3, 4, more. */
static int aces(const char* file, int hands) {
  Policy policy; if (!policy.open(file)) { std::fprintf(stderr, "no strategy\n"); return 2; } Rng r(9); constexpr int KINDS_ = 5; struct Sum { long n = 0, clear = 0; double fold = 0, most = 0; } by[2][KINDS_]; long unmet = 0, asked_ = 0;
  const uint8_t form[3] = {}; const int pair = T.pre[T.combo[cardOf("As")][cardOf("Ah")]];
  for (int k = 0; k < hands; k++) {
    const bool prized = k % 2; const Setup s = prized ? prizeTable(r) : anyTable(r); Table t; if (!t.start(s.chips, s.dealer, s.stakes)) continue; Risk risk; double rate[SEATS]; if (prized) risks(s.chips, s.prize, s.places, risk, rate);
    while (!t.over && !t.street) {
      const Legal l = t.legal();
      if (t.raises && !l.canCheck) {
        Plain m[64]; const int n = plainly(policy, t, form, prized ? &risk : nullptr, pair, m); double fold = 0; for (int i = 0; i < n; i++) if (m[i].act == FOLD) fold += m[i].share;
        bool met = true; float x[ACTIONS]; situation(t, form, prized ? &risk : nullptr).each([&](int at, float) { met = met && policy.shares(at, pair, x); }); asked_++; unmet += !met;
        Sum& y = by[prized][std::min<int>(t.raises, KINDS_) - 1]; y.n++; y.fold += fold; y.most = std::max(y.most, fold); y.clear += fold > .01;
      }
      const double x = r.real(); int a = x < .2 ? int(FOLD) : x < .5 || !l.canRaise ? int(CALL) : int(ALLIN), to = 0; if (a == FOLD && l.canCheck) a = CALL;
      if (a == ALLIN) { const double y = r.real(); to = y < .3 ? l.minRaiseTo : y < .5 ? l.maxRaiseTo : std::min(l.maxRaiseTo, std::max(l.minRaiseTo, int(t.currentBet + (t.pot() + l.callAmount) * (.2 + 1.3 * r.real())))); } t.act(a, to);
    }
  }
  const auto show = [&](int prized) { std::string s = "["; for (int i = 0; i < KINDS_; i++) { const Sum& y = by[prized][i]; char b[160]; std::snprintf(b, sizeof b, "%s{\"n\":%ld,\"fold\":%.5f,\"most\":%.4f,\"over1\":%.5f}", i ? "," : "", y.n, y.fold / double(std::max(1l, y.n)), y.most, double(y.clear) / double(std::max(1l, y.n))); s += b; } return s + "]"; };
  std::printf("{\"decisions\":%ld,\"neverLearned\":%ld,\"chips\":%s,\"prizes\":%s}\n", asked_, unmet, show(0).c_str(), show(1).c_str()); return 0;
}

/** Five players, three questions: ordinary hands; four opponents of whom each holds two aces or two kings; four who hold two of these eight cards. In the last two the hands hardly fit together (1 and .4 of 100 draws), so they are drawn one after the other. */
static int errors(const char* file, int seeds) {
  Policy policy; if (!policy.open(file)) { std::fprintf(stderr, "no strategy\n"); return 2; } Tuning every; every.sizes = 2; std::printf("{\"seeds\":%d,\"ways\":[", seeds);      // every: all sizes, so that there are many values to look at
  for (int way = 0; way < 3; way++) {
    const Question base = asked({ 60, 60, 60, 60, 60 }, 0, way ? "JhJd" : "QhQd", "", way ? "c c" : "r2.5 c"); std::vector<std::vector<Answer>> all(static_cast<size_t>(seeds)); std::atomic<int> next{0}; std::atomic<bool> failed{false}, chained{false};
    parallel([&](int) { for (int k; (k = next++) < seeds;) {
      Question q = base; q.seed = uint64_t(1000 + 77 * k); if (way) for (int s = 0; s < 5; s++) if (s != q.seat) { q.given[s].assign(COMBOS, 0.f); for (int h = 0; h < COMBOS; h++) { const int a = T.first[h] >> 2, b = T.second[h] >> 2; q.given[s][size_t(h)] = a >= 11 && b >= 11 && (way == 2 || a == b) ? 1000.f : 0.f; } }
      Live live(policy, every, q); if (!live.replay()) { failed = true; return; } all[size_t(k)].push_back(live.decide()); if (live.chained) chained = true; } });
    if (failed) { std::fprintf(stderr, "refused\n"); return 1; } const size_t m = all[0][0].choices.size(); double sum = 0, most = 0; int n = 0; for (size_t c = 0; c < m; c++) { double a = 0, b = 0, e = 0; for (const auto& x : all) { const Choice& y = x[0].choices[c]; a += y.value; b += y.value * y.value; e += y.error * y.error; } if (e <= 0) continue; a /= seeds; const double ratio = std::sqrt(std::max(0., b / seeds - a * a) * seeds / (seeds - 1) / (e / seeds)); sum += ratio; most = std::max(most, ratio); n++; }
    std::printf("%s{\"oneAfterTheOther\":%s,\"choices\":%d,\"ratio\":%.3f,\"most\":%.3f}", way ? "," : "", chained ? "true" : "false", n, n ? sum / n : 0, most);
  }
  std::printf("]}\n"); return 0;
}

/** How sure is it that a choice is behind the best one? Ordinary decisions with random cards, as the review of a hand asks them, each with many other random cards of the calculation. What all answers say together counts as the truth.
 *  pairs: an answer, and one choice of it that is not its best one. beyond2, beyond3: how often the told distance is larger than the true one by more than two and three times what the answer says about its error (by chance 2.3 and .13 of 100,
 *  a little more because the best choice was picked with the same cards). likely, clear: how often an answer says that a choice is behind, by more than two and three times that error; wrong: in truth it is not behind at all; real: how much
 *  of the told distance is there. Counted twice: with the error as it is told, and with that of the picked way to play on alone (see Live::tryOut). */
static int doubts(const char* file, int hands, int seeds, int effort) {
  Policy policy; if (!policy.open(file)) { std::fprintf(stderr, "no strategy\n"); return 2; }
  struct Place { std::vector<double> chips; const char *board, *actions; int also; std::vector<double> prize; }; const std::vector<double> six(6, 100.), two(2, 25.), three(3, 15.);
  const std::vector<Place> places = { { six, "", "f f f", 250, {} }, { six, "", "f f f r2.5 f", 1000, {} }, { six, "Ks8h3d", "f f f r2.5 f c c", 180, {} }, { six, "Ks8h3d", "f f f r2.5 f c c r1.8", 600, {} }, { six, "Ks8h3d6c", "f f f r2.5 f c c c c", 400, {} }, { two, "", "", 250, {} }, { two, "", "r2.1", 600, {} }, { three, "", "", 200, { .5, .3, .2 } } };
  struct Sum { long pairs = 0, two = 0, three = 0, claims[2] = {}, wrong[2] = {}; double square = 0, said[2] = {}, real[2] = {}; } all[2]; std::mutex lock; std::atomic<int> next{0}, used{0}; std::atomic<bool> failed{false};
  parallel([&](int) { for (int h; !failed && (h = next++) < hands;) {
    const Place& p = places[size_t(h) % places.size()]; Rng r(uint64_t(31 + h)); Question q = asked(p.chips, 0, "", p.board, p.actions, 0, false, 0, p.prize); q.effort = effort; q.also = { p.also };
    uint64_t dead = 0; for (int i = 0; i < q.n; i++) dead |= 1ull << q.board[i]; for (int& c : q.card) { do c = r.below(52); while (dead >> c & 1); dead |= 1ull << c; }
    std::vector<Answer> list; for (int k = 0; k < seeds; k++) { q.seed = uint64_t(5000 + 77 * k); Live live(policy, Tuning{}, q); if (!live.replay()) { failed = true; return; } list.push_back(live.decide()); if (list.back().choices.size() != list[0].choices.size() || !list.back().choices.size()) { failed = true; return; } }
    const size_t m = list[0].choices.size(); if (m < 2 || std::strcmp(list[0].method, "played")) continue; std::vector<double> mean(m, 0.); for (const auto& x : list) for (size_t c = 0; c < m; c++) mean[c] += x.choices[c].value / seeds;
    Sum own[2]; for (const auto& x : list) {
      size_t b = 0; for (size_t c = 1; c < m; c++) if (x.choices[c].value > x.choices[b].value) b = c;
      for (size_t c = 0; c < m; c++) if (c != b) for (int way = 0; way < 2; way++) {
        const auto told = [&](const Choice& y) { return way ? y.noise : std::max(y.noise, y.doubt); }; const double noise = std::hypot(told(x.choices[b]), told(x.choices[c])), gap = x.choices[b].value - x.choices[c].value, truth = mean[b] - mean[c]; if (noise <= 0) continue; Sum& s = own[way]; const double z = (gap - truth) / noise;
        s.pairs++; s.square += z * z; s.two += z > 2; s.three += z > 3; for (int i = 0; i < 2; i++) if (gap > (2 + i) * noise) { s.claims[i]++; s.wrong[i] += truth <= 0; s.said[i] += gap; s.real[i] += truth; }
      }
    }
    std::lock_guard<std::mutex> g(lock); used++; for (int w = 0; w < 2; w++) { Sum &a = all[w], &b = own[w]; a.pairs += b.pairs; a.two += b.two; a.three += b.three; a.square += b.square; for (int i = 0; i < 2; i++) { a.claims[i] += b.claims[i]; a.wrong[i] += b.wrong[i]; a.said[i] += b.said[i]; a.real[i] += b.real[i]; } }
  } });
  if (failed || !all[0].pairs) { std::fprintf(stderr, "refused\n"); return 1; } std::printf("{\"hands\":%d,\"seeds\":%d,\"effort\":%d", used.load(), seeds, effort);
  for (int w = 0; w < 2; w++) { const Sum& s = all[w]; const double n = double(s.pairs); std::printf(",\"%s\":{\"pairs\":%ld,\"spread\":%.3f,\"beyond2\":%.5f,\"beyond3\":%.5f", w ? "pickedWayAlone" : "told", s.pairs, std::sqrt(s.square / n), double(s.two) / n, double(s.three) / n);
    for (int i = 0; i < 2; i++) { const double k = double(std::max(1l, s.claims[i])); std::printf(",\"%s\":{\"claims\":%ld,\"wrong\":%.5f,\"real\":%.4f}", i ? "clear" : "likely", s.claims[i], double(s.wrong[i]) / k, s.said[i] > 0 ? s.real[i] / s.said[i] : 0); } std::printf("}"); }
  std::printf("}\n"); return 0;
}

/** Somebody whose raises are known to be smaller or larger than usual, against the same player without that: with the same luck he does the same, all-in stays all-in, and every other raise has the other size. */
static int bettors(const char* file) {
  Policy policy; if (!policy.open(file)) { std::fprintf(stderr, "no strategy\n"); return 2; } long same = 0, wrong = 0, allin = 0, changed = 0;
  for (const double bb : { 10., 40. }) for (const float by : { -.75f, .8f }) {
    const Question q = asked({ bb, bb }, 0, "AhKd", "", ""); Live a(policy, Tuning{}, q), b(policy, Tuning{}, q); for (Live* x : { &a, &b }) if (!x->replay() || !x->prepare()) return 1; Rng u(9), v(9); auto d = std::make_unique<Deal>(), e = std::make_unique<Deal>(); Table t = a.table; t.act(CALL, 0); const int p = t.actor, top = highest(t, t.legal()); b.model[p].on = true; b.model[p].size[0] = by;
    for (int i = 0; i < 40000; i++) { if (!a.deal(*d, u) || !b.deal(*e, v)) return 1; int x, y, to, other; a.play(t, *d, p, 0, x, to); b.play(t, *e, p, 0, y, other); if (x != y) wrong++; else if (x <= CALL) same++; else if (to >= top) { allin++; if (other != to) wrong++; } else { const Legal l = t.legal(); const int want = std::clamp(int(t.currentBet + (to - t.currentBet) * std::exp2(double(by)) + .5), l.minRaiseTo, l.maxRaiseTo); changed += other != to; if (std::abs(other - want) > 5 && other < top) wrong++; } }
  }
  std::printf("{\"same\":%ld,\"allin\":%ld,\"changed\":%ld,\"wrong\":%ld}\n", same, allin, changed, wrong); return 0;
}

/** Six players, all but the button (or the cutoff) fold, and he raises to 2.5, 4.5, 8, 12 or 20 big blinds: what does the live calculation do in the big blind with each of the 169 hands? How often it folds, calls, raises and goes all-in, of all hands it can be dealt.
 *  Counted is what must never happen: an all-in for more than three pots that the strategy never makes with this hand. */
static int sizes(const char* file, const std::vector<int>& depths) {
  Policy policy; if (!policy.open(file)) { std::fprintf(stderr, "no strategy\n"); return 2; } const double to[5] = { 2.5, 4.5, 8, 12, 20 }; struct Row { int bb, by; double to, did[4] = {}, plain[4] = {}; }; std::vector<Row> rows; for (int bb : depths) for (int by : { 0, 5 }) for (double x : to) if (x < .7 * bb) rows.push_back({ bb, by, x });
  std::atomic<int> next{0}; std::atomic<long> never{0}, wrong{0}; std::mutex lock; std::string first;
  parallel([&](int) { for (int k; (k = next++) < int(rows.size()) * CLASSES;) {
    Row& r = rows[size_t(k / CLASSES)]; const int c = k % CLASSES, x = c / 13, y = c % 13; char hero[5], acts[40]; const char* name = "23456789TJQKA"; std::snprintf(hero, sizeof hero, "%c%c%c%c", name[std::max(x, y)], 'c', name[std::min(x, y)], x > y ? 'c' : 'd'); std::snprintf(acts, sizeof acts, r.by ? "f f r%.2f f f" : "f f f r%.2f f", r.to);      // the higher card first: of one colour when x > y
    Question q = asked(std::vector<double>(6, r.bb), 0, hero, "", acts); const double weight = (x == y ? 6. : x > y ? 4. : 12.) / COMBOS; Live live(policy, Tuning{}, q); if (!live.replay()) { wrong++; continue; } const Table t = live.table; const int cap = highest(t, t.legal()), pot = t.pot(); const Answer a = live.decide(); double did[4] = {}, plain[4] = {}; int sum = 0;
    for (const auto& z : a.choices) {
      const int kind = z.act <= CALL ? z.act : z.to >= cap ? 3 : 2; did[kind] += z.share / 1000. * weight; plain[kind] += double(z.learned) * weight; sum += z.share; if (!z.share) continue; const bool strange = kind == 3 && z.learned <= 0 && z.to - t.currentBet > 3 * pot; never += strange;
      if (strange) { std::lock_guard<std::mutex> g(lock); if (first.empty()) first = std::string(hero) + ", " + std::to_string(r.bb) + " BB, " + acts; }
    }
    if (a.chosen < 0 || sum != 1000) wrong++; std::lock_guard<std::mutex> g(lock); for (int i = 0; i < 4; i++) { r.did[i] += did[i]; r.plain[i] += plain[i]; } } });
  std::printf("{\"decisions\":%zu,\"wrong\":%ld,\"neverLearned\":%ld,\"first\":\"%s\",\"rows\":[", rows.size() * CLASSES, wrong.load(), never.load(), first.c_str());
  for (size_t i = 0; i < rows.size(); i++) { const Row& r = rows[i]; std::printf("%s{\"bb\":%d,\"by\":\"%s\",\"to\":%.1f,\"did\":[%.2f,%.2f,%.2f,%.2f],\"learned\":[%.2f,%.2f,%.2f,%.2f]}", i ? "," : "", r.bb, r.by ? "CO" : "BTN", r.to, 100 * r.did[0], 100 * r.did[1], 100 * r.did[2], 100 * r.did[3], 100 * r.plain[0], 100 * r.plain[1], 100 * r.plain[2], 100 * r.plain[3]); }
  std::printf("]}\n"); return 0;
}

/** Every kind of raise before the flop: the first one, one over a call, the second, third and fourth, from every seat, in many sizes up to the all-in. How often do all who still have to answer it give up together, by the learned strategy as the live calculation reads it?
 *  With chips the limit is counted here on its own: whoever raises with any two cards, still wins 15 of 100 pots when he is called and gives up when he is raised (unless 15 of 100 are enough to go on) must not come out ahead of giving up (or of checking, when that costs nothing). With prize money nothing is as simple, because everybody
 *  else has more to lose than to win: there the same count, with what the chips are worth, is only told (over: how far beyond it). Everywhere: a smaller raise must not be given up clearly more often than the all-in. */
static int answers(const char* file, std::vector<double> depths) {
  Policy policy; if (!policy.open(file)) { std::fprintf(stderr, "no strategy\n"); return 2; } if (depths.empty()) depths = { 5, 6.3, 8, 10, 12.5, 15, 17, 20, 25, 32, 40, 50, 70, 100, 150, 200 };
  struct Found { long raises = 0, often = 0, less = 0; double over = 0, most = 0, mostLess = 0; std::string where, whereLess; }; std::map<std::string, Found> all; std::mutex lock; struct Job { int n; double bb; bool prizes; }; std::vector<Job> jobs; std::atomic<size_t> next{0}; std::atomic<long> wrong{0};
  for (int prizes : { 0, 1 }) for (int n : { 2, 3, 4, 6, 8 }) for (double bb : depths) if (!prizes || bb <= 60) jobs.push_back({ n, bb, prizes > 0 });
  parallel([&](int) { for (size_t j; (j = next++) < jobs.size();) {
    const Job& x = jobs[j]; Question base; base.stakes = Stakes{ 50, 100, 10, false, 0 }; base.dealer = 0; const int chips = int(x.bb * 100 + .5), full = chips - 10; for (int i = 0; i < SEATS; i++) base.chips[i] = i < x.n ? chips : 0; if (x.prizes) base.prize = { 5000, 3000, 2000 };
    std::vector<int> order; if (x.n == 2) order = { 0, 1 }; else { for (int i = 3; i < x.n; i++) order.push_back(i); for (int i : { 0, 1, 2 }) order.push_back(i); } const size_t m = order.size(); using Steps = std::vector<Question::Step>; const auto pass = [](Steps s, size_t k) { for (; k > 0; k--) s.push_back({ FOLD, 0 }); return s; }; const auto then = [](Steps s, int action, int to) { s.push_back({ action, to }); return s; };
    const auto look = [&](const std::string& kind, const Steps& before, std::vector<int> sizes) {
      Table t; t.start(base.chips, 0, base.stakes); for (const auto& s : before) t.act(s.action == 2 ? int(ALLIN) : s.action, s.to); if (t.over || t.street) return; const Legal l = t.legal(); if (!l.canRaise) return; const int by = t.actor, put = t.bet[by], pot = t.pot(), high = t.currentBet;
      for (double f : { .4, .55, .7, .85, .95 }) sizes.push_back(int(f * full / 10) * 10); sizes.push_back(full); std::sort(sizes.begin(), sizes.end()); sizes.erase(std::unique(sizes.begin(), sizes.end()), sizes.end()); struct Did { int to; double none, again; }; std::vector<Did> folds;      // again: how often somebody raises again
      for (int to : sizes) if (to <= full && (to >= l.minRaiseTo || to == full)) {
        double none = 1, again = 0; Steps s = then(before, 2, to); bool good = true; for (int k = 0; k < SEATS; k++) {
          Question q = base; q.steps = s; Live a(policy, Tuning{}, q); if (!a.open(false, true)) { good = false; break; } for (const auto& y : s) { if (!a.possible(y)) { good = false; break; } a.advance(y); } if (!good || a.table.over || a.table.street) break;
          q.seat = a.table.actor; Live g(policy, Tuning{}, q); if (!g.replay(true)) { good = false; break; } const Live::Hands his = g.handsOf(q.seat, 0); double fold = 0, call = 0, sum = 0; g.spot().each([&](int at, float w) { for (int h = 0; h < CLASSES; h++) { float y[ACTIONS]; if (his.mass[h] > 0 && g.ask(at, h, y)) { fold += w * his.mass[h] * y[FOLD]; call += w * his.mass[h] * y[CALL]; sum += w * his.mass[h]; } } }); if (sum > 0) again += none * std::max(0., 1 - (fold + call) / sum); none *= sum > 0 ? fold / sum : 1; s.push_back({ FOLD, 0 });
        }
        if (!good) { wrong++; continue; } folds.push_back({ to, none, again });
      }
      Question q = base; Live money(policy, Tuning{}, q); if (!money.open(false, true)) { wrong++; return; } Found f; const double alone = folds.empty() || folds.back().to != full ? 1 : folds.back().none; const auto told = [&](int to, double none, double limit) { std::string s = std::to_string(x.n) + " players, " + std::to_string(x.bb).substr(0, 5) + " BB,"; for (const auto& y : before) s += y.action == 2 ? " r" + std::to_string(y.to / 100.).substr(0, 5) : y.action ? " c" : " f"; char b[90]; std::snprintf(b, sizeof b, ", raise to %.2f: given up in %.1f %%, limit %.1f %%", to / 100., 100 * none, 100 * limit); return s + b; };
      for (const auto& [to, none, again] : folds) {
        const double risk = to - put, called = .15 * (pot + risk + to - high), idle = high <= put ? .15 * pot : 0, more = full - to, on = std::max(0., .15 * (pot + risk + to - high + 2 * more) - more); double limit; f.raises++;      // everybody has the same chips, so the one who calls can match the raise
        if (!x.prizes) limit = (risk + idle - called + again * std::max(0., called - on)) / (risk - called + pot);      // with prizes he wins all or nothing
        else { double y[SEATS]; for (int i = 0; i < SEATS; i++) y[i] = t.stack[i]; int who = -1; for (int i = 0; i < SEATS; i++) if (i != by && (t.live() >> i & 1) && (who < 0 || t.bet[i] > t.bet[who])) who = i; const auto worth_ = [&](double mine) { double z[SEATS]; std::copy(y, y + SEATS, z); z[by] += mine - risk; z[who] += pot + risk - mine; return money.money.value(z, by); }; const double win = worth_(risk + pot), leave = high <= put ? .15 * win + .85 * worth_(risk) : worth_(risk), lose = .15 * worth_(pot + risk + to - high) + .85 * worth_(0), left = std::max(worth_(0), .15 * worth_(pot + risk + to - high + more) + .85 * worth_(-more)); limit = win > lose ? (leave - lose + again * std::max(0., lose - left)) / (win - lose) : 1; }
        const double over = none - limit, less = none - alone; f.often += over > .02; f.over += std::max(0., over); if (over > f.most) { f.most = over; f.where = told(to, none, limit); } f.less += less > .05; if (less > f.mostLess) { f.mostLess = less; f.whereLess = told(to, none, alone); }
      }
      std::lock_guard<std::mutex> g(lock); Found& a = all[(x.prizes ? "prizes, " : "chips, ") + kind]; a.raises += f.raises; a.often += f.often; a.less += f.less; a.over += f.over; if (f.most > a.most) { a.most = f.most; a.where = f.where; } if (f.mostLess > a.mostLess) { a.mostLess = f.mostLess; a.whereLess = f.whereLess; }
    };
    for (size_t i = 0; i + 1 < m; i++) {
      const Steps s = pass({}, i); look("first raise", s, { 200, 210, 250, 300, 400, 550, 700, 1000, 1500 });
      for (size_t k = i + 1; k < m; k++) {
        look("raise over a call", pass(then(s, CALL, 0), k - i - 1), { 200, 250, 300, 400, 550, 700, 1000 }); if (x.bb < 8) continue; const Steps two = pass(then(s, 2, 210), k - i - 1); look("second raise", two, { 420, 460, 670, 950, 1300 }); if (x.bb < 17) continue;
        const Steps three = pass(then(two, 2, 670), m - 1 - k + i); look("third raise", three, { 1130, 1340, 1500, 1800, 2200 }); if (x.bb >= 40) look("fourth raise", pass(then(three, 2, 1500), k - i - 1), { 2330, 3000, 3300, 4000 });
      }
    }
  } });
  std::printf("{\"wrong\":%ld,\"kinds\":[", wrong.load()); bool comma = false; for (const auto& [name, f] : all) { std::printf("%s{\"kind\":\"%s\",\"raises\":%ld,\"tooOften\":%ld,\"over\":%.4f,\"most\":%.4f,\"where\":\"%s\",\"moreThanAllIn\":%ld,\"mostMore\":%.4f,\"whereMore\":\"%s\"}", comma ? "," : "", name.c_str(), f.raises, f.often, f.over / double(f.raises), f.most, f.where.c_str(), f.less, f.mostLess, f.whereLess.c_str()); comma = true; }
  std::printf("]}\n"); return 0;
}

/** All-ins before the flop of every kind, each answered with all 169 hands, against the rule in Live::guard. Every number but moved must be 0:
 *  held = the rule changed an answer where it must not: it does not hold there (rule: false), the raiser is known to raise less often than usual, or it gives up a call that is cheap or counts for prizes;
 *  best = aces or kings given up for chips;
 *  limits = of the hands from the best one down, fewer go on than by heart; or, for chips, in a hand of two over a call or a raise that asks for 35 % of the pot or more, a hand goes on that comes after a fifth more than by heart.
 *  How much is given up of all hands is told for each kind: at the table without the rule, with it, by heart, and when the raiser is known to raise seldom or often. */
static int allins(const char* file) {
  Policy policy; if (!policy.open(file)) { std::fprintf(stderr, "no strategy\n"); return 2; }
  const std::vector<double> usual = { 5000, 3000, 2000 }; struct Case { int n; double bb; std::vector<double> prizes; const char* acts; int by; std::vector<double> each = {}; double all = 0, gives[5] = {}; bool alone = false, first = false, rule = false, dear = false; double strange = 0; std::vector<double> part, folds, own, wins; };      // acts: a = all-in; by: who goes all-in last; each: the chips of everybody, when they are not equal
  std::vector<Case> cases = { { 2, 20, {}, "c a", 1 }, { 2, 60, {}, "c a", 1 }, { 2, 200, {}, "c a", 1 }, { 2, 25, {}, "a", 0 }, { 2, 100, {}, "a", 0 }, { 2, 60, {}, "r2.1 r6.7 a", 0 }, { 3, 40, {}, "c f a", 2 }, { 6, 20, {}, "f f f c f a", 2 }, { 6, 60, {}, "f f f c f a", 2 }, { 6, 40, {}, "f f c f f a", 2 },
    { 8, 30, {}, "f f f f f c f a", 2 }, { 8, 200, {}, "c f f f f f f a", 2 }, { 6, 20, {}, "f f a f f", 5 }, { 6, 40, {}, "f f f r2.1 f r6.7 a", 0 }, { 6, 60, {}, "f f r2.1 f f a", 2 }, { 3, 20, {}, "c c a f", 2 }, { 6, 30, {}, "f f r2.1 c f a f", 2 }, { 4, 20, usual, "c f f a", 2 }, { 6, 30, usual, "f f f c f a", 2 }, { 6, 25, usual, "f f f r2.1 f r6.7 a", 0 }, { 4, 15, usual, "f c c a f", 2 },
    { 6, 100, {}, "f f f c f a", 2, { 100, 100, 25, 60, 60, 60 } }, { 3, 60, {}, "f r2.1 a", 2, { 60, 60, 9 } }, { 4, 40, usual, "f c f a", 2, { 40, 30, 12, 20 } }, { 6, 40, {}, "f f f r6 f r19.2 a", 0 }, { 2, 20, {}, "r10 a", 1 }, { 4, 5, { 100, 100, 100 }, "f f c r3.1 a", 1 },
    { 3, 20, {}, "c c a", 2 }, { 6, 30, {}, "f f r2.1 c f a", 2 }, { 6, 30, {}, "f r2.1 c f f a", 2, { 100, 60, 90, 50, 30, 80 } },      // others are still in the hand, but for chips, and the call takes our last ones
    // from here on the calculation alone decides: others are still in the hand, and it is for prizes, or they could raise us out, or one of them is all-in already; the all-in is the first thing that happens and comes up often; or several others were in for prizes
    { 4, 15, usual, "f c c a", 2 }, { 6, 40, {}, "f f r2.1 f r9.9 a", 2, { 40, 10, 40, 40, 40, 40 } }, { 6, 100, {}, "f r2.1 r6.7 a", 0, { 15, 100, 100, 100, 100, 100 } }, { 6, 100, {}, "r3 f r10 c a", 1, { 100, 16, 100, 100, 100, 100 } }, { 4, 30, usual, "r2.1 f a", 1, { 30, 8, 2.5, 20 } }, { 4, 20, { 100, 100, 100 }, "c f a", 1, { 20, 20, 1.1, 20 } }, { 6, 100, usual, "f f f r2.1 r14.9 a", 2, { 100, 15, 100, 100, 100, 100 } },
    { 6, 15, usual, "a f f f f", 3 }, { 4, 4, usual, "a f f", 3 }, { 6, 10, usual, "a c", 3 }, { 6, 12, {}, "f f f a f", 0 }, { 6, 20, {}, "f f c c f a c", 2 }, { 2, 10, {}, "a", 0 }, { 4, 15, usual, "c c c a f f", 2 }, { 6, 25, usual, "f r2.1 c c f a f f", 2 } };
  std::atomic<int> next{0}; std::atomic<long> wrong{0}, moved{0}, free{0}, best{0}; std::mutex lock; std::string first; for (Case& r : cases) { r.part.assign(CLASSES, 0); r.folds.assign(CLASSES, 0); r.own.assign(CLASSES, 0); r.wins.assign(CLASSES, 0); }
  parallel([&](int) { for (int k; (k = next++) < int(cases.size()) * CLASSES;) {
    Case& r = cases[size_t(k / CLASSES)]; const int c = k % CLASSES, x = c / 13, y = c % 13; const char* name = "23456789TJQKA"; char hero[5], all[12]; std::snprintf(hero, sizeof hero, "%c%c%c%c", name[std::max(x, y)], 'c', name[std::min(x, y)], x > y ? 'c' : 'd'); std::snprintf(all, sizeof all, "r%.2f", (r.each.empty() ? r.bb : r.each[size_t(r.by)]) - .1); std::string acts; for (const char* a = r.acts; *a; a++) if (*a == 'a') acts += all; else acts += *a;
    Question q = asked(r.each.empty() ? std::vector<double>(size_t(r.n), r.bb) : r.each, 0, hero, "", acts.c_str(), 10, false, 0, r.prizes); q.effort = 1;
    struct Told { Answer a; bool rule = false; double part = 0, wins = 0; }; const auto ask = [&](double times, bool rule) {      // times: he goes all-in so many times as often as usual, and that is known
      Question z = q; if (times != 1) { z.trust = Trust{ true, 1.5, 12 }; z.known[r.by] = true; Seen& s = z.seen[r.by]; s.hands = 400; for (int i = 0; i < KINDS; i++) { const double often_[ACTS] = { 60, 25, 10, 5 }; for (int a = 0; a < ACTS; a++) { s.did[i][a] = s.usual[i][a] = often_[a]; s.sure[i][a] = Seen::MOST; } s.shift[i][3] = std::log(times); } s.proof[0] = Seen::PROVEN; }
      Tuning u; u.guard = rule; Live live(policy, u, z); Told o; if (!live.replay()) { wrong++; return o; } for (int h = 0; h < COMBOS; h++) if (T.pre[h] == c) o.part += live.range[q.seat][size_t(h)];
      if (times == 1 && rule) {      // how often our hand wins against the hands he is taken to have and against any two cards, both together
        std::vector<std::array<float, 2>> odds(COMBOS); if (!policy.chances(q.card[0], q.card[1], reinterpret_cast<float(*)[2]>(odds.data()))) wrong++; const uint64_t own = 1ull << q.card[0] | 1ull << q.card[1]; for (const bool any : { false, true }) { double s = 0, n = 0; for (int h = 0; h < COMBOS; h++) if (const double w = (1ull << T.first[h] | 1ull << T.second[h]) & own ? 0 : any ? 1 : live.range[r.by][size_t(h)]; w > 0) { s += w * (odds[size_t(h)][0] + odds[size_t(h)][1] / 2); n += w; } o.wins += n > 0 ? s / n : 0; }
        std::lock_guard<std::mutex> g(lock); const double cost = live.table.legal().callAmount; r.dear = r.prizes.empty() && cost >= .35 * (live.table.pot(q.seat) + cost); r.alone = live.asker.alone; r.first = live.asker.first; r.strange = live.strange(); }
      o.a = live.decide(); if (live.wrong || o.a.chosen < 0) wrong++; o.rule = live.guarded(); return o; };
    const auto folds = [](const Answer& a, double* own = nullptr) { double f = 0, sum = 0, had = 0; for (const auto& z : a.choices) { if (!z.also) sum += double(z.learned); if (z.act == FOLD) { f = z.share / 1000.; had = double(z.learned); } } if (own) *own = sum > 0 ? had / sum : 0; return f; };
    const auto same = [](const Answer& a, const Answer& b) { for (size_t i = 0; i < a.choices.size() && i < b.choices.size(); i++) if (a.choices[i].share != b.choices[i].share) return false; return true; };
    double own = 0; const Told plain = ask(1, false), now = ask(1, true), seldom = ask(.2, true), seldomFree = ask(.2, false), often = ask(4, true); const bool rule = now.rule; const double f = folds(now.a, &own), was = folds(plain.a); moved += was != f; const bool apart = !same(seldom.a, seldomFree.a) || (!rule && !same(now.a, plain.a)) || (!r.dear && f > was); free += apart;
    const bool high = r.prizes.empty() && rule && (c == 168 || c == 154) && f > 0; best += high;      // aces, kings
    std::lock_guard<std::mutex> g(lock); if ((apart || high) && first.empty()) first = std::string(hero) + ", " + std::to_string(r.n) + " players, " + std::to_string(int(r.bb)) + " BB, " + r.acts; const double w = now.part; r.rule |= rule; r.part[size_t(c)] = w; r.folds[size_t(c)] = f; r.own[size_t(c)] = own; r.wins[size_t(c)] = now.wins; r.all += w; const double each[5] = { was, f, own, folds(seldom.a), folds(often.a) }; for (int i = 0; i < 5; i++) r.gives[i] += w * each[i]; } });
  // Counted again here: of the hands from the best one down, so many surely go on as by heart; and where the upper limit holds, none that comes after a fifth more, except aces and kings.
  long limits = 0; for (const Case& r : cases) if (r.rule) { double go = 0; for (int a = 0; a < CLASSES; a++) go += r.part[size_t(a)] * (1 - r.own[size_t(a)]); for (int a = 0; a < CLASSES; a++) if (r.part[size_t(a)] > 0) {
    double above = 0; for (int b = 0; b < CLASSES; b++) if (r.wins[size_t(b)] > r.wins[size_t(a)] + 1e-6) above += r.part[size_t(b)]; const double f = r.folds[size_t(a)]; const bool less = above + r.part[size_t(a)] < .999 * go && f > .0015, more = r.dear && r.alone && !r.first && above > 1.2 * 1.001 * go && f < .9985 && a != 168 && a != 154;
    if ((less || more) && !limits++ && first.empty()) first = std::string(less ? "given up" : "not given up") + ": hand " + std::to_string(a) + ", " + std::to_string(r.n) + " players, " + std::to_string(int(r.bb)) + " BB, " + r.acts; } }
  std::printf("{\"wrong\":%ld,\"moved\":%ld,\"held\":%ld,\"best\":%ld,\"limits\":%ld,\"first\":\"%s\",\"rows\":[", wrong.load(), moved.load(), free.load(), best.load(), limits, first.c_str());
  for (size_t i = 0; i < cases.size(); i++) { const Case& r = cases[i]; const auto at = [&](int k) { return 100 * r.gives[k] / std::max(1e-12, r.all); }; std::printf("%s{\"players\":%d,\"bb\":%.0f,\"unequal\":%s,\"prizes\":%s,\"actions\":\"%s\",\"two\":%s,\"first\":%s,\"dear\":%s,\"rule\":%s,\"strange\":%.2f,\"withoutRule\":%.1f,\"givesUp\":%.1f,\"byHeart\":%.1f,\"raisesSeldom\":%.1f,\"raisesOften\":%.1f}", i ? "," : "", r.n, r.bb, r.each.empty() ? "false" : "true", r.prizes.empty() ? "false" : "true", r.acts, r.alone ? "true" : "false", r.first ? "true" : "false", r.dear ? "true" : "false", r.rule ? "true" : "false", r.strange, at(0), at(1), at(2), at(3), at(4)); }
  std::printf("]}\n"); return 0;
}

/** Where the shares of a situation begin in the file, -1 = nowhere. */
static int32_t place(const Policy& p, int s) { const int32_t k = p.page[s / PAGE], l = k < 0 ? -1 : p.paper[size_t(k) * (PAGE / ROW) + size_t(s % PAGE / ROW)]; return l < 0 ? -1 : p.row[size_t(l) * ROW + size_t(s % ROW)]; }
static int files(const char* all, const char* small) {
  Policy a, b; if (!a.open(all) || !b.open(small)) return 1; std::set<std::pair<int, std::string>> learned; std::map<int32_t, int> used; std::vector<bool> seen(a.bytes); long answers = 0, without = 0, foreign = 0, outside = 0, alike = 0;
  const auto block = [](const Policy& p, int s, int32_t at) { return std::string(reinterpret_cast<const char*>(p.body) + at, size_t(groupsIn(s)) * size_t(width(choices(s)))); }; const auto fits = [](const Policy& p, int s, int32_t at) { return size_t(at) + size_t(groupsIn(s)) * size_t(width(choices(s))) <= p.bytes; };
  for (int s = 0; s < SITUATIONS; s++) { const int32_t x = place(a, s); if (x < 0) continue; if (!fits(a, s, x)) { outside++; continue; } if (!seen[size_t(x)]) { seen[size_t(x)] = true; learned.insert({ choices(s), block(a, s, x) }); } }
  for (int s = 0; s < SITUATIONS; s++) {
    const int32_t x = place(a, s), y = place(b, s); if (x >= 0) { answers++; if (y < 0) without++; } if (y < 0) continue; if (!fits(b, s, y)) { outside++; continue; }
    const auto old = used.find(y); if (old == used.end()) { used[y] = choices(s); if (!learned.count({ choices(s), block(b, s, y) })) foreign++; } else if (old->second != choices(s)) foreign++;      // the same choices, or the numbers mean something else
    if (x >= 0 && learned.size() && a.body[x] == b.body[y] && block(a, s, x) == block(b, s, y)) alike++;
  }
  std::printf("{\"answers\":%ld,\"without\":%ld,\"foreign\":%ld,\"outside\":%ld,\"alike\":%ld,\"written\":[%zu,%zu],\"bytes\":[%u,%u]}\n", answers, without, foreign, outside, alike, learned.size(), used.size(), a.bytes, b.bytes); return 0;
}

int main(int n, char** a) {
  const std::string what = n > 1 ? a[1] : "";
  if (what == "files" && n == 4) return files(a[2], a[3]);
  if (what == "rivers" && n == 5) return rivers(a[2], std::atoi(a[3]), std::atoi(a[4]));
  if (what == "long" && n == 3) return longest(a[2]);
  if (what == "deep" && n == 6) return deep(a[2], std::atoi(a[3]), std::atof(a[4]), std::atoi(a[5]));
  if (what == "bettors" && n == 3) return bettors(a[2]);
  if (what == "allins" && n == 3) return allins(a[2]);
  if (what == "sizes" && n >= 4) { std::vector<int> bb; for (int i = 3; i < n; i++) bb.push_back(std::atoi(a[i])); return sizes(a[2], bb); }
  if (what == "answers" && n >= 3) { std::vector<double> bb; for (int i = 3; i < n; i++) bb.push_back(std::atof(a[i])); return answers(a[2], bb); }
  if (what == "unlearned" && n == 4) return unlearned(a[2], std::atoi(a[3]));
  if (what == "errors" && n == 4) return errors(a[2], std::atoi(a[3]));
  if (what == "aces" && n == 4) return aces(a[2], std::atoi(a[3]));
  if (what == "doubts" && n == 6) return doubts(a[2], std::atoi(a[3]), std::atoi(a[4]), std::atoi(a[5]));
  if (what == "ranges" && n == 4) return ranges(a[2], std::atof(a[3]));
  if (what == "folded" && n == 4) return folded(a[2], std::atof(a[3]));
  if (what == "values" && n == 4) return values(a[2], std::atof(a[3]));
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
