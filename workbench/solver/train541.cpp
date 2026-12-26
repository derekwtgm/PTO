// EightMax 5.41: learns the strategy of the live solver by playing against itself (external-sampling Monte Carlo CFR, later rounds count more).
// Runs only when a release is prepared, never on the user's PC.
//   train541 tables <tables>                                                    strength of all hands on all kinds of flops and turns
//   train541 train <tables> <equity> <memory> <minutes> chips|prizes            learn; goes on where the memory file ends, saves it every CHECK minutes (20) and at the end
//   train541 write <tables> <equity> <memory chips> <memory prizes|-> <live541.dat> [least, .1] [lean, 200] [cut, 0] [grain, 1] [room, 0]      the file that is shipped (see write)
//   train541 show <memory>                                                      how far it is
//   train541 parts <live541.dat> <tables> <equity>                              takes both tables out of a shipped file again
// equity: who wins before the flop, made by equity541.cpp. THREADS, GIGABYTES (room for the memory, 9), BOARDS (complete boards prepared at a time, 150000)
// For experiments: ONLY="players big-blinds" (one kind of table), FEW="players low high" (players: one bit for each number, 4 = two players; equal stacks from low to high big blinds), DEALS (millions; an
// amount of work instead of a time, so that the result does not depend on how busy the machine is)
#include <unordered_map>
#include "learn541.hpp"
#include "policy541.hpp"
using namespace em541;

// ---------------------------------------------------------------- the strength of all hands on all kinds of flops and turns

static void makeTables(const std::string& out) {
  Tables t; const double began = seconds(); std::vector<std::array<uint8_t, 4>> kinds[2];
  for (int n = 3; n <= 4; n++) {
    auto& row = n == 3 ? t.flopRow : t.turnRow; std::vector<uint8_t> c(static_cast<size_t>(n)); uint8_t x[4]; const uint8_t* way;
    const auto visit = [&] { for (int i = 0; i < n; i++) x[i] = c[size_t(i)]; const int k = Strengths::index(x, n); if (Strengths::smallest(x, n, way) == k) { row[size_t(k)] = uint16_t(kinds[n - 3].size()); kinds[n - 3].push_back({ x[0], x[1], x[2], n > 3 ? x[3] : uint8_t(0) }); } };
    for (int a = 0; a < 52; a++) for (int b = 0; b < a; b++) for (int d = 0; d < b; d++) { c[0] = uint8_t(a); c[1] = uint8_t(b); c[2] = uint8_t(d); if (n == 3) visit(); else for (int e = 0; e < d; e++) { c[3] = uint8_t(e); visit(); } }
  }
  if (kinds[0].size() != FLOPS || kinds[1].size() != TURNS) fail("wrong number of kinds of boards");
  std::atomic<int> todo{0};
  parallel([&](int) {
    em540::Scratch w; std::vector<double> sum(COMBOS); std::vector<std::pair<double, int>> v;
    for (int f; (f = todo++) < FLOPS + TURNS;) {
      const int n = f < FLOPS ? 3 : 4; uint8_t c[5]; std::memcpy(c, (n == 3 ? kinds[0][size_t(f)] : kinds[1][size_t(f - FLOPS)]).data(), size_t(n)); uint64_t used = 0; for (int i = 0; i < n; i++) used |= 1ull << c[i];
      std::fill(sum.begin(), sum.end(), 0.); Board b; const auto add = [&] { b.set(c, 5); em540::ranked(b, w, [&](int k, uint32_t, float better) { sum[size_t(k)] += (1. - better) * (1. - better); }); };
      for (int x = 0; x < 52; x++) if (!(used >> x & 1)) { c[n] = uint8_t(x); if (n == 4) add(); else for (int y = 0; y < x; y++) if (!(used >> y & 1)) { c[4] = uint8_t(y); add(); } }
      v.clear(); for (int k = 0; k < COMBOS; k++) if (!(used >> T.first[k] & 1) && !(used >> T.second[k] & 1)) v.push_back({ sum[size_t(k)], k });
      std::sort(v.begin(), v.end()); uint8_t* line = n == 3 ? &t.flop[size_t(f) * LINE] : &t.turn[size_t(f - FLOPS) * LINE];
      for (size_t i = 0; i < v.size();) {
        size_t j = i; while (j < v.size() && v[j].first - v[i].first < 1e-9) j++;
        const int l = level(float((double(v.size() - j) + .5 * double(j - i)) / double(v.size())));
        for (size_t k = i; k < j; k++) line[v[k].second >> 1] |= uint8_t(l << (v[k].second & 1 ? 4 : 0));
        i = j;
      }
    }
  });
  if (!t.save(out)) fail("cannot write " + out);
  std::printf("tables: %.1f s\n", seconds() - began);
}

// ---------------------------------------------------------------- learning

static void train(const std::string& tables, const std::string& chances, const std::string& file, double minutes, bool prizes) {
  Tables t; if (!t.load(tables)) fail("cannot read " + tables); const Strengths strength = t.view(); Equity equity; if (!equity.load(chances)) fail("cannot read " + chances);
  Memory m; m.patience = std::getenv("PATIENCE") ? std::atoi(std::getenv("PATIENCE")) : 1; if (const char* w = std::getenv("START")) m.start = std::atof(w); if (FILE* f = std::fopen(file.c_str(), "rb")) { std::fclose(f); if (!m.load(file)) fail("cannot continue " + file); }
  Setup only; if (const char* o = std::getenv("ONLY")) { double big = 25; std::sscanf(o, "%d %lf", &only.seats, &big); for (int i = 0; i < only.seats; i++) only.chips[i] = int(big * 100); only.stakes.ante = 10; }      // for experiments: one kind of table
  int few = 0; double low = 0, high = 0; if (const char* f = std::getenv("FEW")) std::sscanf(f, "%d %lf %lf", &few, &low, &high);      // experiments: bits of the numbers of players, depths
  const double budget = std::getenv("DEALS") ? std::atof(std::getenv("DEALS")) : 0; std::atomic<uint64_t> spent{0};      // millions of deals
  const char *e = std::getenv("BOARDS"), *c = std::getenv("CHECK"); const int many = e ? std::atoi(e) : 150000; const double check = c ? std::atof(c) : 20;
  const int wild = std::getenv("WILD") ? std::atoi(std::getenv("WILD")) : 8;      // one of so many deals is played at a wild table; 0: none
  std::printf("%s, %d threads, goes on after %.1f minutes, %.1f million deals\n", prizes ? "prizes" : "chips", threads(), m.minutes, m.deals / 1e6); std::fflush(stdout);
  for (double left = minutes; left > 0;) {
    const double began = seconds(); Boards boards(many, strength, 1 + uint64_t(m.minutes * 60 * 1000003)); const double start = seconds(), piece = std::min(left, check), end = start + piece * 60, before = m.minutes; std::atomic<uint64_t> deals{0}, visits{0}, bare{0};
    parallel([&](int id) {
      Learner l(m, &boards, &equity, 1000003 * uint64_t(id + 1) + uint64_t(before * 60 * 7919)); uint64_t n = 0; Setup s;
      for (;; n++) {
        if (n % 256 == 0) { const double now = seconds(); if (now >= end) break; if (budget > 0 && n && (spent += 256) >= uint64_t(budget * 1e6)) break; l.weight = budget > 0 ? float(.02 + double(spent) / (budget * 1e6)) : float(.02 + before + (now - start) / 60); }      // later rounds count more; in minutes, so that a run can be continued
        const float usual = l.weight; l.tame(); if (wild > 0 && !l.r.below(wild)) { l.unleash(); l.weight *= Learner::WILD; }
        if (only.seats) { if (!n) { s = only; l.sit(s); } l.deal(s, l.r.below(s.seats)); }
        else if (!prizes) { do s = anyTable(l.r); while (few && !(few >> s.seats & 1)); if (high > 0) { const double d = low * std::pow(high / low, l.r.real()); for (int i = 0; i < s.seats; i++) s.chips[i] = int(100 * d); } l.sit(s); l.deal(s, s.dealer); } else { if (n % 16 == 0) { s = prizeTable(l.r); l.sit(s); } l.deal(s, l.r.below(s.seats)); }
        l.weight = usual;
      }
      deals += n; visits += l.visits; bare += l.bare;
    });
    const double took = seconds() - start; m.minutes += took / 60; m.deals += double(deals); m.visits += double(visits); left = budget > 0 ? 0 : left - took / 60; const double full = double(m.count) / double(m.most); const int64_t gone = full > .7 ? m.tidy() : 0;
    if (!m.save(file)) fail("cannot write " + file);
    int64_t pre = 0, post = 0; for (int s = 0; s < SITUATIONS; s++) (s < PRE ? pre : post) += m.at[size_t(s)] >= 0;
    std::printf("%7.1f min  %8.1f million deals  %7.2f billion decisions  %.2f million/s  situations %lld + %lld  %.2f GB, %.0f %% full, %lld forgotten  %.1f %% of the visits without room  (boards %.0f s, saving %.0f s)\n", m.minutes, m.deals / 1e6, m.visits / 1e9, double(visits) / took / 1e6, static_cast<long long>(pre), static_cast<long long>(post), m.gigabytes(), 100 * full, static_cast<long long>(gone), 100. * double(bare) * HANDS / double(std::max<uint64_t>(1, visits)), start - began, seconds() - start - took); std::fflush(stdout);
  }
}

// ---------------------------------------------------------------- the file that is shipped

/** Similar situations: one step in one property. Those that were hardly ever met borrow from the most similar one with the same choices, those that were seldom met lean on their neighbours. */
struct Similar {
  static constexpr int PART = 6; std::vector<int> radix, cost; int river = -1;      // the properties from the last to the first: how many values, and how bad a step is; river: from this value of property PART on the groups of hands mean something else, so no step leads there
  template <class F> void steps(int x, F take) const {      // take(cost, neighbour)
    int unit = 1;
    for (size_t i = 0; i < radix.size(); i++) { const int d = x / unit % radix[i]; const bool part = river >= 0 && i == PART; if (d + 1 < radix[i] && !(part && d + 1 == river)) take(cost[i], x + unit); if (d > 0 && !(part && d == river)) take(cost[i], x - unit); unit *= radix[i]; }
  }
};

/** Lines of n numbers, equal ones only once. A line of nothing but -1 is -1 itself. */
struct Once {
  const int n; std::vector<int32_t> all; std::unordered_multimap<uint64_t, int32_t> seen; explicit Once(int n_) : n(n_) {}
  size_t count() const { return all.size() / size_t(n); }
  int32_t add(const int32_t* line) {
    bool any = false; uint64_t hash = 0; for (int i = 0; i < n; i++) { any |= line[i] >= 0; hash ^= uint32_t(line[i]); hash = Rng::mix(hash); } if (!any) return -1;
    const auto same = seen.equal_range(hash); for (auto x = same.first; x != same.second; ++x) if (!std::memcmp(&all[size_t(x->second) * size_t(n)], line, size_t(n) * 4)) return x->second;
    const int32_t at = int32_t(count()); seen.insert({ hash, at }); all.insert(all.end(), line, line + n); return at;
  }
};

/** least: so many meetings with average weight a situation needs in all to count as learned. lean: so many meetings of its neighbours are added to what it has learned itself. cut: shares below this are left out,
 *  they are mostly what is left of the first rounds of learning. grain: shares are rounded to so many 250ths, for a smaller file. room: megabytes for the shares, 0 = all that was learned.
 *  When there is not room for all, those situations are kept whose loss would change the play most for each byte: how often each group of hands comes there, times how different its shares are from the ones that it
 *  would borrow instead. This goes in rounds, because what can be borrowed depends on what is kept. */
static void write(const std::string& tables, const std::string& equity, const std::string& chips, const std::string& prizes, const std::string& out, double least, double lean, double cut, int grain, double room) {
  Tables t; if (!t.load(tables)) fail("cannot read " + tables); std::vector<uint8_t> wins(EQUITY_BYTES + 1); { FILE* f = std::fopen(equity.c_str(), "rb"); if (!f || std::fread(wins.data(), 1, wins.size(), f) != EQUITY_BYTES) fail("cannot read " + equity); std::fclose(f); } double minutes[2] = {};
  const Similar open_{ { ANTES, DEPTHS, PRE_SPOTS }, { 2, 1, 9 } }, pre{ { ANTES, DEPTHS, PRE_SPOTS, 2, 3 }, { 2, 1, 9, 2, 3 } }, two{ { ROOMS, TEXTURES, TWO_POTS, TWO_LEADS, FACING, TWO_PLACES, TWO_PARTS, DEEPS }, { 2, 3, 2, 3, 6, 5, 4, 1 }, RIVER_TWO },
    more{ { ROOMS, TEXTURES, MORE_POTS, MORE_LEADS, FACING, MORE_PLACES, MORE_PARTS, MORE_DEEPS }, { 2, 3, 3, 3, 6, 5, 8, 2 }, RIVER_MORE };
  /** All situations that are one step away: take(cost, situation). chips and prize money before the flop have their own numbering: class 0 is not a neighbour of the others. boards: after the flop also the same on all kinds of boards. risk: also with a little more or less risk. */
  const auto near_ = [&](int s, bool boards, bool risk, auto take) {
    if (s < PRE_CHIPS) open_.steps(s, take); else if (s < PRE) pre.steps(s - PRE_CHIPS, [&](int e, int x) { take(e, x + PRE_CHIPS); });
    else {
      const int y = (s - PRE) % POST_CHIPS, start = y < POST_TWO ? s - y : s - y + POST_TWO, in = s - start; (y < POST_TWO ? two : more).steps(in, [&](int e, int x) { take(e, x + start); });
      if (boards) { const int look = in / ROOMS % TEXTURES; for (int k = 0; k < TEXTURES; k++) if (k != look) take((k / 4 != look / 4) * 2 + (k % 4 != look % 4) * 3, s + (k - look) * ROOMS); }
      if (risk) { if (s >= PRE + POST_CHIPS) take(2, s - POST_CHIPS); if (s + POST_CHIPS < SITUATIONS) take(2, s + POST_CHIPS); }
    }
  };

  // what was learned, as it can be written: the shares of each group of hands, and how often it came there (as a logarithm)
  std::vector<int> number; std::vector<size_t> at, first; std::vector<uint8_t> body, often; size_t empty = 0, part2 = 0; std::vector<double> others(size_t(CLASSES) * ACTIONS);
  const auto around = [&](const Memory& m, int s) {      // what the neighbours do: the shares they have learned, the more similar ones count more
    std::fill(others.begin(), others.end(), 0.); const uint8_t mask = choices(s); const int n = groupsIn(s) * bits(mask);
    near_(s, true, false, [&](int e, int x) { if (s < PRE && e >= 9) return; const Block y = choices(x) == mask ? m.find(x) : Block(); if (!y) return; const double w = std::exp2(-double(e) / 2); const float* u = y.used(0); for (int i = 0; i < n; i++) others[size_t(i)] += w * u[i]; });      // the number of the spot before the flop is no scale
  };
  /** Before the flop a situation that came up only a few times was played evenly at first, because nothing was known yet, and that is still a large part of its average: so two aces were folded in raise wars that hardly
   *  ever happen. The fewer times a group of hands was there, the more it therefore leans on what similar ones have learned, up to WIDE times for each minute of learning. First on the same spot at the other depths, with other
   *  antes, with a little more or less risk and against a raise of the next size, the nearer the more. */
  const double WIDE = std::getenv("WIDE") ? std::atof(std::getenv("WIDE")) : 3; long untaught = 0;
  const auto wide = [&](const Memory& m, int s) {
    std::fill(others.begin(), others.end(), 0.); const uint8_t mask = choices(s); const int n = CLASSES * bits(mask), risk = s / PRE_CHIPS, in = s % PRE_CHIPS, ante = in % ANTES, depth = in / ANTES % DEPTHS, spot = in / ANTES / DEPTHS;
    int first = spot, last = spot, x = spot; const int part[4] = { LIMP, ONCE, TWICE, THRICE }, each[4] = { 1, OPENS + 2, 6, 5 }, open[4] = { 1, OPENS, 4, 3 };      // the row of raise sizes that this spot belongs to; all-in and "no raise fits" stand at its end and are no sizes
    for (int k = 0; k < 4; x -= part[k++]) if (x < part[k]) { if (const int size = x % each[k]; size < open[k]) { first = spot - size; last = first + open[k] - 1; } break; }
    const auto away = [](int a, int b) { return a < b ? b - a : a - b; };
    for (int r = risk ? 1 : 0; r < (risk ? PRE_RISKS : 1); r++) for (int o = std::max(first, spot - 1); o <= std::min(last, spot + 1); o++) for (int d = 0; d < DEPTHS; d++) for (int a = 0; a < ANTES; a++) {
      const int y = r * PRE_CHIPS + (o * DEPTHS + d) * ANTES + a; if (y == s || choices(y) != mask) continue; const Block b = m.find(y); if (!b) continue;
      const int e = away(d, depth) + 2 * away(a, ante) + 2 * away(o, spot) + (risk ? 2 * away((r - 1) % 2, (risk - 1) % 2) + 3 * away((r - 1) / 2, (risk - 1) / 2) : 0); if (e > 24) continue; const double w = std::exp2(-double(e) / 2); const float* u = b.used(0); for (int i = 0; i < n; i++) others[size_t(i)] += w * u[i];
    }
  };
  /** Then, if these are rare, too, on its family: everybody who has to answer as many raises of about this size at this depth and risk, whatever his seat is and whoever still comes after him. family: its number, -1 for a spot where nobody has raised. */
  const auto family = [](int s) {
    int x = s % PRE_CHIPS / ANTES / DEPTHS, first = 0; const int depth = s % PRE_CHIPS / ANTES % DEPTHS, part[5] = { LIMP, ONCE, TWICE, THRICE, LATER }, each[5] = { 0, OPENS + 2, 6, 5, 3 };
    for (int k = 0; k < 5; x -= part[k], first += each[k++]) if (x < part[k]) return k ? ((first + (k == 4 ? x / 4 % 3 : x % each[k])) * DEPTHS + depth) * PRE_RISKS + s / PRE_CHIPS : -1;
    return -1;
  };
  constexpr int FAMILIES = (OPENS + 2 + 6 + 5 + 3) * DEPTHS * PRE_RISKS; std::vector<float> shared; const auto of = [&](int k, int h) { return &shared[(size_t(k) * CLASSES + size_t(h)) * ACTIONS]; };
  const auto taught = [](const Block& n, int h) { for (int k = 0; k < n.wide; k++) if (n.regret(h)[k] != 0) return true; return false; };      // not: this group was there only while others learned, so its shares are still the even ones of the beginning and say nothing
  for (int part = 0; part < 2; part++) {
    const std::string& name = part ? prizes : chips; if (part) part2 = number.size(); if (name == "-") continue; Memory m(.001); if (!m.view(name)) fail("cannot read " + name); minutes[part] = m.minutes;
    if (WIDE > 0) {
      shared.assign(size_t(FAMILIES) * CLASSES * ACTIONS, 0.f);
      for (int s = 0; s < PRE; s++) if (const int k = family(s); k >= 0 && (s >= PRE_CHIPS) == (part == 1)) if (const Block n = m.find(s)) for (int h = 0; h < CLASSES; h++) if (taught(n, h)) for (int a = 0; a < ACTIONS; a++) if (choices(s) >> a & 1) of(k, h)[a] += n.of(n.used(h), a);
    }
    for (int s = 0; s < SITUATIONS; s++) {
      if ((s < PRE ? s >= PRE_CHIPS : s >= PRE + POST_CHIPS) != (part == 1)) continue; const Block n = m.find(s); if (!n) continue;
      double total = 0; for (int i = 0; i < n.groups * n.wide; i++) total += n.used(0)[i];
      const double enough = least * m.minutes * (s < PRE ? Learner::WILD : 1); if (total < enough * groupsIn(s)) continue;      // before the flop visits from wild tables are enough, and they count less
      const uint8_t mask = choices(s); const int w = width(mask); if (!w) continue; number.push_back(s); at.push_back(body.size()); first.push_back(often.size());
      const bool early = s < PRE && WIDE > 0; if (early) wide(m, s); else if (lean > 0) around(m, s); const double unit = early ? WIDE * m.minutes : lean * m.minutes / 2 / groupsIn(s); const int kin = early ? family(s) : -1;
      for (int h = 0; h < groupsIn(s); h++) {
        double used[ACTIONS] = {}, sum = 0, own = 0, other = 0, met = 0; const bool learned = taught(n, h); untaught += !learned; for (int k = 0; k < n.wide; k++) { other += others[size_t(h * n.wide + k)]; if (learned) met += n.used(h)[k]; }
        const double want = early ? unit * unit / (unit + met) : unit, much = other > 0 ? std::min(want, other) / other : 0; const float* more = nullptr; double rest_ = 0;
        if (kin >= 0 && other < want) { more = of(kin, h); double all_ = 0; for (int a = 0; a < ACTIONS; a++) if (mask >> a & 1) all_ += more[a]; rest_ = all_ > 0 ? std::min(want - other, all_) / all_ : 0; }
        for (int a = 0; a < ACTIONS; a++) if (mask >> a & 1) { const double x = learned ? n.of(n.used(h), a) : 0; own += x; sum += used[a] = x + much * others[size_t(h * n.wide + n.place(a))] + (more ? rest_ * more[a] : 0); } uint8_t q[ACTIONS] = {}; int k = 0;
        often.push_back(own > 0 ? uint8_t(std::clamp(int(std::lround(7 * std::log2(own / m.minutes) + 80)), 1, 255)) : 0);
        if (sum <= enough * .02) { q[0] = 255; empty++; }                                // never seen: marked, the live mode has a rule for it
        else {
          double most = 0, rest = 0; for (double x : used) most = std::max(most, x); for (double& x : used) { if (x < cut * sum && x < most) x = 0; rest += x; } sum = rest;
          int left = 250, top = 0; for (int a = 0; a < ACTIONS; a++) if (a != CALL && (mask >> a & 1)) { const int y = std::min(left, int(std::lround(used[a] / sum * 250 / grain)) * grain); q[k] = uint8_t(y); if (y > q[top]) top = k; left -= y; k++; }
          if (used[CALL] <= 0) q[top] = uint8_t(q[top] + left);
        }
        body.insert(body.end(), q, q + w);
      }
    }
  }
  const size_t all = number.size(); if (part2 > all) part2 = all; if (!all) fail("nothing was learned"); std::printf("%ld groups of hands were met but never taught: they play like similar situations\n", untaught);

  // borrow: a search from all situations at once whose shares are written, the most similar ones first. source: whose shares (number in the list above) are played there. FAR: any learned answer is better than the rough rule that the live mode has without one.
  constexpr int FAR = 250; std::vector<int32_t> source(SITUATIONS, -1); std::vector<char> kept(all, 1); size_t borrowed = 0;
  const auto spread = [&] {
    std::vector<uint8_t> far(SITUATIONS, 255); std::vector<std::vector<int>> open(FAR + 1); borrowed = 0; std::fill(source.begin(), source.end(), -1);
    for (size_t i = 0; i < all; i++) if (kept[i]) { const int s = number[i]; source[size_t(s)] = int32_t(i); far[size_t(s)] = 0; open[0].push_back(s); } std::sort(open[0].begin(), open[0].end());
    for (int d = 0; d <= FAR; d++) {
      for (size_t i = 0; i < open[size_t(d)].size(); i++) {
        const int s = open[size_t(d)][i]; if (far[size_t(s)] != d) continue; const uint8_t mask = choices(s);
        near_(s, false, true, [&](int e, int x) { const int n = d + e; if (n > FAR || n >= far[size_t(x)] || choices(x) != mask) return; borrowed += far[size_t(x)] == 255; far[size_t(x)] = uint8_t(n); source[size_t(x)] = source[size_t(s)]; open[size_t(n)].push_back(x); });
      }
      std::vector<int>().swap(open[size_t(d)]);
    }
  };
  std::array<double, 256> weight{}; for (int i = 1; i < 256; i++) weight[size_t(i)] = std::exp2((i - 80) / 7.); double sum[2] = {}; for (size_t i = 0; i < all; i++) for (size_t k = first[i]; k < (i + 1 < all ? first[i + 1] : often.size()); k++) sum[i >= part2] += weight[often[k]];
  const auto bytes = [&](size_t i) { return (i + 1 < all ? at[i + 1] : body.size()) - at[i]; };
  /** How much the play in situation i of the list changes when it uses the shares of j (-1: nobody's), of all play with chips or with prize money.
   *  floor: a group of hands before the flop counts as if it came there at least so many times a minute. Raise wars hardly ever come up here, but often against somebody who raises with everything. */
  const auto change = [&](size_t i, int j, double floor) {
    const int s = number[i], w = width(choices(s)); const uint8_t *a = &body[at[i]], *b = j < 0 ? nullptr : &body[at[size_t(j)]], *o = &often[first[i]]; double lost = 0; const double rare = s < PRE ? floor : 0;
    for (int h = 0; h < groupsIn(s); h++, a += w) { if (!o[h] || a[0] == 255) continue; const uint8_t* x = b ? b + h * w : nullptr; int d = 500; if (x && x[0] != 255) { int rest = 0; d = 0; for (int k = 0; k < w; k++) { const int y = int(a[k]) - int(x[k]); rest += y; d += y < 0 ? -y : y; } d += rest < 0 ? -rest : rest; } lost += std::max(weight[o[h]], rare) * d; }
    return lost / 500 / sum[i >= part2];
  };
  const size_t limit = room > 0 ? size_t(room * 1e6) : body.size(); double lost[2] = {};
  if (limit >= body.size()) spread();
  else {
    constexpr int ROUNDS = 5; constexpr double NOTE = 17; const double RARE = std::getenv("RARE") ? std::atof(std::getenv("RARE")) : 3; std::fill(kept.begin(), kept.end(), 0); std::vector<double> value(all); std::vector<int> order(all); size_t full = 0; std::vector<int32_t> better(all);      // NOTE: another source than the nearest one takes about as much room in the packed file as so many bytes of shares
    const auto each = [&](auto f) { std::atomic<size_t> next{0}; parallel([&](int) { for (size_t i; (i = next.fetch_add(4096)) < all;) for (size_t k = i; k < std::min(all, i + 4096); k++) if (!kept[k]) f(k); }); };
    // Some answer everywhere: of all situations that hang together by steps with the same choices, the one that was met most often is kept in any case. Without that, rare situations would have no answer at all.
    std::vector<double> met(all, 0.); for (size_t i = 0; i < all; i++) for (size_t k = first[i]; k < (i + 1 < all ? first[i + 1] : often.size()); k++) if (often[k]) met[i] += weight[often[k]] / sum[i >= part2];
    for (size_t i = 0; i < all; i++) order[i] = int(i); std::sort(order.begin(), order.end(), [&](int x, int y) { return met[size_t(x)] != met[size_t(y)] ? met[size_t(x)] > met[size_t(y)] : x < y; }); std::vector<char> reached(SITUATIONS, 0); std::vector<int> open; size_t islands = 0;
    for (int i : order) {
      if (reached[size_t(number[size_t(i)])]) continue; kept[size_t(i)] = 1; full += bytes(size_t(i)); islands++; open.assign(1, number[size_t(i)]); reached[size_t(open[0])] = 1;
      while (!open.empty()) { const int s = open.back(); open.pop_back(); const uint8_t mask = choices(s); near_(s, false, true, [&](int, int x) { if (!reached[size_t(x)] && choices(x) == mask) { reached[size_t(x)] = 1; open.push_back(x); } }); }
    }
    std::vector<char>().swap(reached); spread(); std::printf("%zu groups of situations hang together: %.1f MB of shares for one of each\n", islands, double(full) / 1e6); std::fflush(stdout);
    for (int round = 1; round <= ROUNDS; round++) {
      each([&](size_t i) { value[i] = change(i, source[size_t(number[i])], RARE) / double(bytes(i)); }); order.clear(); for (size_t i = 0; i < all; i++) if (!kept[i]) order.push_back(int(i));
      std::sort(order.begin(), order.end(), [&](int x, int y) { return value[size_t(x)] != value[size_t(y)] ? value[size_t(x)] > value[size_t(y)] : x < y; });
      double worth = 0; for (int i : order) { if (full + bytes(size_t(i)) > limit / ROUNDS * size_t(round)) break; full += bytes(size_t(i)); kept[size_t(i)] = 1; worth = value[size_t(i)]; }
      spread(); const std::vector<int32_t> nearest = source;
      for (int again = 0; again < 2; again++) {      // the most similar situation is not always the one that is played most alike: look what the neighbours borrow
        each([&](size_t i) { const int s = number[i]; const int32_t plain = nearest[size_t(s)]; int32_t best = source[size_t(s)]; const auto cost = [&](int32_t y) { return change(i, y, RARE) + (y == plain ? 0 : worth * NOTE); }; double least_ = cost(best); const uint8_t mask = choices(s); int32_t seen[4] = { best, -1, -1, -1 }; int n = 1;
          near_(s, true, true, [&](int, int x) { if (choices(x) != mask) return; const int32_t y = source[size_t(x)]; if (y < 0) return; for (int32_t k : seen) if (k == y) return; seen[n++ & 3] = y; const double z = cost(y); if (z < least_) { least_ = z; best = y; } }); better[i] = best; });
        for (size_t i = 0; i < all; i++) if (!kept[i]) source[size_t(number[i])] = better[i];
      }
      lost[0] = lost[1] = 0; for (size_t i = 0; i < all; i++) if (!kept[i]) lost[i >= part2] += change(i, source[size_t(number[i])], 0);
      size_t early = 0, early2 = 0, of = 0; for (size_t i = 0; i < all; i++) if (number[i] < PRE) { of++; if (kept[i]) { early++; early2 += bytes(i); } }
      std::printf("round %d: %.1f MB of shares kept, %.2f %% of the play changes with chips, %.2f %% with prize money; before the flop %zu of %zu situations, %.1f MB\n", round, double(full) / 1e6, 100 * lost[0], 100 * lost[1], early, of, double(early2) / 1e6); std::fflush(stdout);
    }
  }

  // Most dozens of situations are empty or like another one (all depths that nobody met borrow from the same one), and so are most pages of a dozen dozens: each is written once.
  std::vector<int32_t> place(all, -1); std::vector<uint8_t> shares; size_t many = 0; for (size_t i = 0; i < all; i++) if (kept[i]) { place[i] = int32_t(shares.size()); if (shares.size() > 2000000000) fail("the file would be too large"); shares.insert(shares.end(), &body[at[i]], &body[at[i]] + bytes(i)); many++; }
  const size_t groups = often.size(); std::vector<uint8_t>().swap(body); std::vector<int32_t> page(size_t(PAGES), -1); Once rows(ROW), paper(PAGE / ROW);
  for (int k = 0; k < PAGES; k++) {
    int32_t line[ROW], leaf[PAGE / ROW]; for (int j = 0; j < PAGE / ROW; j++) { for (int i = 0; i < ROW; i++) { const int s = k * PAGE + j * ROW + i; line[i] = s < SITUATIONS && source[size_t(s)] >= 0 ? place[size_t(source[size_t(s)])] : -1; } leaf[j] = rows.add(line); }
    page[size_t(k)] = paper.add(leaf);
  }
  FILE* f = std::fopen(out.c_str(), "wb"); if (!f) fail("cannot write " + out); const uint32_t head[4] = { uint32_t(SITUATIONS), uint32_t(shares.size()), uint32_t(paper.count()), uint32_t(rows.count()) };
  bool ok = std::fwrite(MAGIC, 1, 8, f) == 8 && std::fwrite(head, 4, 4, f) == 4 && std::fwrite(page.data(), 4, page.size(), f) == page.size() && std::fwrite(paper.all.data(), 4, paper.all.size(), f) == paper.all.size() && std::fwrite(rows.all.data(), 4, rows.all.size(), f) == rows.all.size();
  ok = ok && std::fwrite(t.flopRow.data(), 2, FLOP_SETS, f) == FLOP_SETS && std::fwrite(t.turnRow.data(), 2, TURN_SETS, f) == TURN_SETS && std::fwrite(t.flop.data(), 1, t.flop.size(), f) == t.flop.size() && std::fwrite(t.turn.data(), 1, t.turn.size(), f) == t.turn.size();
  if ((TABLE_BYTES + shares.size()) & 1) shares.push_back(0);      // the last part stands at an even place
  ok = ok && std::fwrite(shares.data(), 1, shares.size(), f) == shares.size() && std::fwrite(wins.data(), 1, EQUITY_BYTES, f) == EQUITY_BYTES; if (std::fclose(f) || !ok) fail("cannot write " + out);
  std::printf("%zu situations learned, %zu of them written, %zu borrowed, %zu groups (%zu never seen), %.1f MB; learned for %.0f minutes with chips and %.0f with prize money\n", all, many, borrowed, groups, empty, double(shares.size() + (page.size() + paper.all.size() + rows.all.size()) * 4 + TABLE_BYTES + EQUITY_BYTES) / 1e6, minutes[0], minutes[1]);
}

static void parts(const char* file, const std::string& tables, const std::string& equity) {
  Policy p; if (!p.open(file) || !p.wins) fail("cannot read it"); const auto put = [](const std::string& name, const void* x, size_t bytes) { FILE* f = std::fopen(name.c_str(), "wb"); if (!f || std::fwrite(x, 1, bytes, f) != bytes || std::fclose(f)) fail("cannot write " + name); };
  put(tables, p.strength.flopRow, TABLE_BYTES); put(equity, p.wins, EQUITY_BYTES);
}

int main(int n, char** a) {
  const std::string what = n > 1 ? a[1] : "";
  if (what == "tables" && n == 3) makeTables(a[2]);
  else if (what == "train" && n == 7) train(a[2], a[3], a[4], std::atof(a[5]), std::string(a[6]) == "prizes");
  else if (what == "write" && n >= 7) write(a[2], a[3], a[4], a[5], a[6], n > 7 ? std::atof(a[7]) : .1, n > 8 ? std::atof(a[8]) : 200, n > 9 ? std::atof(a[9]) : 0, n > 10 ? std::max(1, std::atoi(a[10])) : 1, n > 11 ? std::atof(a[11]) : 0);
  else if (what == "show" && n == 3) { Memory m; if (!m.load(a[2])) fail("cannot read it"); std::printf("%.1f minutes, %.1f million deals, %.2f billion decisions, %.2f GB\n", m.minutes, m.deals / 1e6, m.visits / 1e9, m.gigabytes()); }
  else if (what == "parts" && n == 5) parts(a[2], a[3], a[4]);
  else { std::fprintf(stderr, "see the first lines of train541.cpp\n"); return 2; }
}
