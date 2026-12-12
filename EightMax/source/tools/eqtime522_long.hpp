// EightMax 5.22 (item 2): does the lead of rbes over the default trainer at equal training time, measured at 1, 4 and
// 16 s in 5.13, hold at 64 s and 256 s?  Part "rbes-long" of eqtime (included by eqtime514.cpp, which defines the
// helpers used here: runOne, row, hex, slurp, exists, makeDir, cpuName, bindCpu, specDir, tQuantile, median, fieldOf,
// stringAt, num, Arm).
//
//   eqtime rbes-long [--quick] [--only64] [--jobs N] [--out DIR]   the experiment (resumable: start it again)
//   eqtime rbes-long-analyze DIR                                   summary.txt and summary.json again from the units
//
// The plan is release-5.22/plan-5.22.json, item 2, committed before any run; its text is LONG_PLAN below, written to
// <out>/plan.json before the first unit, and a directory holding another plan is refused.
namespace long522 {
static const char *GAMES[] = {"rg-hu-river", "rg-river3", "rg-hu-turn", "rg-turn3", "rg-turn4", "rg-icm3-river"};
// the 5.13 results from the user's PC (summary.txt of 2026-11, engine e9ce3436fa829e47): ratio at 1, 4 and 16 s
static const double R513[6][3] = {{0.677, 0.634, 0.593}, {0.445, 0.480, 0.463}, {0.857, 0.790, 0.763}, {0.659, 0.692, 0.773}, {0.567, 0.667, 0.888}, {0.304, 0.331, 0.414}};
struct Cfg { bool quick = false; std::vector<std::string> games; std::vector<int> seeds; std::vector<double> budgets; long long checkDeals = 20000; };
static Cfg config(bool quick) {
  Cfg c; c.quick = quick;
  // the quick trial runs the full self-check L1 (six games, both arms, 20,000 deals of seed 5131) and short timed runs
  for (auto g : GAMES) c.games.push_back(g);
  if (quick) { c.seeds = {5131, 5132, 5133}; c.budgets = {0.5, 2.0}; }
  else { for (int s = 5131; s <= 5150; s++) c.seeds.push_back(s); c.budgets = {64.0, 256.0}; }
  return c;
}
static const Arm ARMS[2] = {{"default", "\"trainingStreams\":\"philox64\",", 1, 1}, {"rbes", "\"trainingStreams\":\"philox64\",\"estimator\":\"rbes\",", 1, 1}};
static const char *LONG_PLAN =
  "EightMax 5.22, item 2: rbes against the default trainer at 64 s and 256 s of training (release-5.22/plan-5.22.json, written before any run). "
  "QUESTION: does the lead of rbes over the default trainer at equal training time, measured at 1, 4 and 16 s in 5.13 on this PC, hold at 64 s and 256 s? "
  "PROGRAM: eqtime of release 5.22 (the engine of 5.22). GAMES: the six WIDE games of 5.13 (a seat holds at least 10 hands): rg-hu-river, rg-river3, rg-hu-turn, rg-turn3, rg-turn4, rg-icm3-river, with the spec files of the 5.13 kit (byte for byte). "
  "ARMS: default and rbes, both with the 64-bit training streams (philox64), one thread, table limit 512 MiB. SEEDS: 5131 to 5150 (the seeds of 5.13), paired by seed. "
  "BUDGETS: 64 s and 256 s of training, each a fresh run stopped at the first 64-update boundary after the deadline; the clock starts after the engine is built. "
  "MEASURE: exact NashConv of the average strategy (the sum over the seats of the exact best-response gain). For more than two seats NashConv is not exploitability. "
  "UNITS: one game, seed and budget; the two arms run one after the other on the same processor, the order alternating with the seed; every 64 s unit runs before any 256 s unit. "
  "L1 (self-check, the P1 of 5.13): after 20,000 sampled deals of seed 5131 both arms reproduce, in each of the six games, the NashConv bits recorded from the Linux build of 5.13 (12 values); otherwise the run measures another program and nothing counts. "
  "L2: at least 18 of 20 seeds valid in both arms for every game of a budget; a budget that fails L2 is incomplete and decides nothing. "
  "STATISTIC: per game and budget the mean over seeds of ln(NashConv rbes / NashConv default), paired by seed, Student-t interval; a NashConv below 1e-12 counts as 1e-12. One family: every game and budget that was run (12 intervals, or 6 if only the 64 s family was run), each at level 0.05 / (number of intervals). Verdicts: better (interval below 1), worse (above 1), unresolved. "
  "RULE, decided before any run. HOLDS at a budget: better on at least 4 of the 6 games and worse on none. W (withdrawal): rbes is worse on any WIDE game at 64 s or 256 s, or rbes reaches the table limit in a run in which the default does not; then the automatic choice of rbes is withdrawn in the next release (Automatic chooses the default trainer again; rbes stays an explicit setting; studies already trained with rbes keep their trainer and states), and the games and budgets are named. There is no partial withdrawal for long runs only: a study's training time is not known when its trainer is chosen. If neither HOLDS nor W at 256 s, the automatic choice stays and the lead is reported as shown up to the longest budget at which it HOLDS, not beyond. The trend by budget (1 s to 256 s, with the 5.13 values) is information. "
  "LIMITS: small games with exact evaluation only; nothing follows for studies with hand groups. Several units run at once, each bound to its own processor, so load adds noise but favours no arm. No percentage of GTO follows from this experiment.";
static std::string planJson(const Cfg &c) { return std::string("{\"tool\":\"eqtime522\",\"part\":\"rbes-long\",\"engineBuild\":\"" EM_BUILD_ID "\",\"quick\":") + (c.quick ? "true" : "false") + ",\"plan\":\"" + LONG_PLAN + "\"}\n"; }
static std::string unitFile(const std::string &out, const std::string &g, int s, double b) { char t[32]; std::snprintf(t, sizeof t, "%g", b); return out + "/units/" + g + "-" + std::to_string(s) + "-" + t + "s.jsonl"; }
static int unit(const std::string &dir, const Cfg &c, const std::string &game, int seed, double budget, int cpu, const std::string &out) {
  bindCpu(cpu);
  std::string spec = slurp(specDir(dir) + "/" + game + "-" + std::to_string(seed) + ".json");
  if (spec.empty()) { std::fprintf(stderr, "no spec for %s seed %d in %s\n", game.c_str(), seed, specDir(dir).c_str()); return 2; }
  std::string rows;
  if (seed == c.seeds[0] && budget == c.budgets[0]) for (const Arm &a : ARMS) rows += row(game, seed, a.name, "deals", (double)c.checkDeals, runOne(spec, a, 0, c.checkDeals, 512, true)) + "\n";
  const bool rbesFirst = seed % 2 == 1;
  for (int k = 0; k < 2; k++) { const Arm &a = ARMS[(k == 0) == rbesFirst ? 1 : 0]; rows += row(game, seed, a.name, "time", budget, runOne(spec, a, budget, 0, 512, true)) + "\n"; }
  const std::string f = unitFile(out, game, seed, budget), tmp = f + ".tmp";
  { std::ofstream o(tmp, std::ios::binary); o << rows; if (!o.good()) return 3; }
  std::remove(f.c_str()); return std::rename(tmp.c_str(), f.c_str()) ? 3 : 0;
}
struct Cell { double nc = NAN; long long deals = 0; bool limit = false, ok = false; std::string bits; double gainSeconds = 0; };
static int analyze(const std::string &dir, const std::string &out, const Cfg &c) {
  std::map<std::string, Cell> cells; int rowsN = 0, errors = 0; std::string raw, errorText; std::vector<double> ran;
  for (double b : c.budgets) { bool any = false;
    for (auto &g : c.games) for (int s : c.seeds) {
      std::ifstream f(unitFile(out, g, s, b)); std::string l;
      while (std::getline(f, l)) { if (l.size() < 5) continue; raw += l + "\n"; rowsN++; any = true;
        std::string key = g + "|" + std::to_string(s) + "|" + stringAt(l, "arm") + "|" + stringAt(l, "kind") + "|" + std::to_string(fieldOf(l, "budget"));
        Cell x; if (l.find("\"error\"") != std::string::npos) { errors++; if (errorText.size() < 1500) errorText += l + "\n"; }
        else { x.ok = true; x.nc = fieldOf(l, "nashConv"); x.deals = (long long)fieldOf(l, "deals"); x.limit = l.find("\"limitReached\":true") != std::string::npos; x.bits = stringAt(l, "bits"); x.gainSeconds = fieldOf(l, "gainSeconds"); }
        cells[key] = x; } }
    if (any) ran.push_back(b); }
  { std::ofstream o(out + "/raw.jsonl", std::ios::binary); o << raw; }
  auto cell = [&](const std::string &g, int s, const char *arm, const char *kind, double b) -> const Cell * { auto it = cells.find(g + "|" + std::to_string(s) + "|" + arm + "|" + kind + "|" + std::to_string(b)); return it == cells.end() || !it->second.ok ? nullptr : &it->second; };
  // L1: the 5.13 reference bits (eqtime-specs/reference513.txt: "game arm bits value")
  const std::string ref = slurp(specDir(dir) + "/reference513.txt"); int checked = 0, same = 0; std::string differing;
  for (auto &g : c.games) for (const Arm &a : ARMS) {
    checked++; const std::string key = g + " " + a.name + " "; size_t p = ref.find("\n" + key); if (p == std::string::npos && ref.compare(0, key.size(), key) == 0) p = 0; else if (p != std::string::npos) p++;
    if (p == std::string::npos) { differing += g + "/" + a.name + "(no reference) "; continue; }
    const Cell *x = cell(g, c.seeds[0], a.name.c_str(), "deals", (double)c.checkDeals);
    if (x && x->bits == ref.substr(p + key.size(), 16)) same++; else differing += g + "/" + a.name + (x ? "" : "(not run yet)") + " ";
  }
  const bool l1 = checked > 0 && same == checked;
  const int family = (int)(c.games.size() * ran.size()); const double level = family ? 0.05 / family : 0.05;
  const int needSeeds = c.quick ? 3 : 18;
  std::string txt, js; char b[900];
  std::snprintf(b, sizeof b, "EightMax 5.22: rbes against the default trainer at 64 s and 256 s%s\nProgram build %s. Processor: %s (%u logical).\nRows %d, errors %d.\nL1 self-check (after %lld deals of seed %d both arms reproduce the 5.13 Linux values): %d of %d identical: %s\n",
                c.quick ? "  [QUICK TRIAL - NOT A RESULT]" : "", EM_BUILD_ID, cpuName().c_str(), std::thread::hardware_concurrency(), rowsN, errors, c.checkDeals, c.seeds[0], same, checked, l1 ? "PASSED" : "FAILED");
  txt += b; if (!differing.empty()) txt += "  differing: " + differing + "\n";
  if (!errorText.empty()) txt += "First error rows:\n" + errorText;
  std::snprintf(b, sizeof b, "\nRatio = geometric mean over seeds of NashConv(rbes) / NashConv(default); below 1 favours rbes.\nOne family: %d interval(s), each at level 0.05/%d.\n\n%-14s %7s %5s %8s %21s %-11s %9s %11s %11s %8s\n",
                family, family ? family : 1, "game", "budget", "seeds", "ratio", "interval", "verdict", "deals r/d", "NC default", "NC rbes", "NC s");
  txt += b;
  js = std::string("{\"tool\":\"eqtime522\",\"part\":\"rbes-long\",\"engineBuild\":\"" EM_BUILD_ID "\",\"quick\":") + (c.quick ? "true" : "false") + ",\"rows\":" + std::to_string(rowsN) + ",\"errors\":" + std::to_string(errors) +
       ",\"selfCheck\":{\"compared\":" + std::to_string(checked) + ",\"identical\":" + std::to_string(same) + ",\"passed\":" + (l1 ? "true" : "false") + ",\"differing\":\"" + differing + "\"},\"budgetsRun\":[";
  for (size_t i = 0; i < ran.size(); i++) { std::snprintf(b, sizeof b, "%s%g", i ? "," : "", ran[i]); js += b; }
  js += "],\"familySize\":" + std::to_string(family) + ",\"contrasts\":[";
  struct BudgetTally { int better = 0, worse = 0, unresolved = 0, minSeeds = 1000, games = 0; }; std::map<double, BudgetTally> tally; int limitR = 0, limitD = 0; std::string worseList; bool first = true;
  std::map<std::string, std::map<double, double>> ratioOf;
  for (auto &g : c.games) for (double t : ran) {
    std::vector<double> d, nd, nr, dr, gs;
    for (int s : c.seeds) { const Cell *x = cell(g, s, "rbes", "time", t), *y = cell(g, s, "default", "time", t);
      if (x && x->limit && !(y && y->limit)) limitR++; if (y && y->limit && !(x && x->limit)) limitD++;
      if (!x || !y) continue; d.push_back(std::log(std::max(x->nc, 1e-12) / std::max(y->nc, 1e-12))); nd.push_back(y->nc); nr.push_back(x->nc); gs.push_back(x->gainSeconds + y->gainSeconds); if (y->deals > 0) dr.push_back((double)x->deals / y->deals); }
    const int n = (int)d.size(); double ratio = NAN, lo = NAN, hi = NAN; std::string verdict = "no data";
    if (n >= 3) { double mean = 0; for (double v : d) mean += v; mean /= n; double ss = 0; for (double v : d) ss += (v - mean) * (v - mean);
      const double sd = std::sqrt(ss / (n - 1)), se = sd / std::sqrt((double)n), q = sd > 0 ? tQuantile(1 - level / 2, n - 1) : 0;
      ratio = std::exp(mean); lo = std::exp(mean - q * se); hi = std::exp(mean + q * se); verdict = sd == 0 && mean == 0 ? "identical" : mean + q * se < 0 ? "better" : mean - q * se > 0 ? "worse" : "unresolved"; }
    ratioOf[g][t] = ratio;
    BudgetTally &T = tally[t]; T.games++; T.minSeeds = std::min(T.minSeeds, n); T.better += verdict == "better"; T.worse += verdict == "worse"; T.unresolved += verdict == "unresolved";
    if (verdict == "worse") { std::snprintf(b, sizeof b, "%s@%gs ", g.c_str(), t); worseList += b; }
    char iv[48]; std::snprintf(iv, sizeof iv, "[%.3f, %.3f]", lo, hi);
    std::snprintf(b, sizeof b, "%-14s %6gs %5d %8.3f %21s %-11s %9.3f %11.3g %11.3g %8.1f\n", g.c_str(), t, n, ratio, iv, verdict.c_str(), median(dr), median(nd), median(nr), median(gs)); txt += b;
    std::snprintf(b, sizeof b, "%s{\"game\":\"%s\",\"budget\":%g,\"seeds\":%d,\"ratio\":%s,\"interval\":[%s,%s],\"verdict\":\"%s\",\"medianNashConvDefault\":%s,\"medianNashConvRbes\":%s,\"medianDealsRatio\":%s,\"medianGainSecondsPerUnit\":%s}",
                  first ? "" : ",", g.c_str(), t, n, num(ratio).c_str(), num(lo).c_str(), num(hi).c_str(), verdict.c_str(), num(median(nd)).c_str(), num(median(nr)).c_str(), num(median(dr)).c_str(), num(median(gs)).c_str()); js += b; first = false;
  }
  // the trend, 1 s to 256 s (the 5.13 values from the user's PC, then this run)
  if (!c.quick) {
    txt += "\nTrend (information): ratio by budget; 1, 4 and 16 s are the 5.13 results from this PC.\n";
    std::snprintf(b, sizeof b, "%-14s %7s %7s %7s %7s %7s\n", "game", "1 s", "4 s", "16 s", "64 s", "256 s"); txt += b;
    for (size_t i = 0; i < c.games.size(); i++) { auto &m = ratioOf[c.games[i]]; auto at = [&](double t) { auto it = m.find(t); return it == m.end() ? NAN : it->second; };
      std::snprintf(b, sizeof b, "%-14s %7.3f %7.3f %7.3f %7.3f %7.3f\n", c.games[i].c_str(), R513[i][0], R513[i][1], R513[i][2], at(64), at(256)); txt += b; }
  }
  // the rule
  std::string decision, perBudget; double longestHolds = 0; bool incomplete = false;
  for (double t : ran) { const BudgetTally &T = tally[t]; const bool complete = T.minSeeds >= needSeeds; const bool holds = complete && T.better >= (c.quick ? 1 : 4) && T.worse == 0;
    if (!complete) incomplete = true; if (holds) longestHolds = std::max(longestHolds, t);
    std::snprintf(b, sizeof b, "  %gs: better %d, unresolved %d, worse %d of %d games; fewest valid seeds %d%s; %s\n", t, T.better, T.unresolved, T.worse, T.games, T.minSeeds, complete ? "" : " (L2 FAILED: incomplete)", holds ? "HOLDS" : "does not hold"); perBudget += b; }
  const bool has256 = std::find(ran.begin(), ran.end(), c.budgets.back()) != ran.end() && tally[c.budgets.back()].minSeeds >= needSeeds;
  if (c.quick) decision = "QUICK TRIAL: no decision. This run only shows that the tool works on this PC.";
  else if (!l1) decision = "L1 FAILED: the self-check did not reproduce the 5.13 Linux values. Nothing counts.";
  else if (ran.empty()) decision = "No unit has run yet.";
  else if (limitR > 0 || !worseList.empty()) decision = "W: rbes is WORSE on " + (worseList.empty() ? std::string("no game") : worseList) + (limitR > 0 ? "; rbes reached the table limit in " + std::to_string(limitR) + " run(s) in which the default did not" : "") + ". By the rule written before the run, the automatic choice of rbes is WITHDRAWN in the next release (rbes stays an explicit setting; studies trained with rbes keep their trainer).";
  else if (has256 && longestHolds == c.budgets.back()) decision = "HOLDS at 256 s (better on at least 4 of 6 WIDE games, worse on none). The automatic choice stays.";
  else if (incomplete && !has256) { char x[64]; std::snprintf(x, sizeof x, "%g", longestHolds); decision = std::string(ran.size() == 1 ? "64 s family only" : "Incomplete") + ": worse nowhere so far" + (longestHolds > 0 ? std::string("; HOLDS at ") + x + " s" : std::string("")) + ". No withdrawal; " + (has256 ? "" : "the 256 s family has not run (start the launcher again without --only64 to add it).") ; }
  else { char x[64]; std::snprintf(x, sizeof x, "%g", longestHolds); decision = std::string("Neither HOLDS nor W at 256 s: the automatic choice stays; the lead is shown ") + (longestHolds > 0 ? std::string("up to ") + x + " s, not beyond." : std::string("up to 16 s (5.13), not beyond.")); }
  txt += "\nBy budget:\n" + perBudget + "\nDECISION BY THE RULE OF THE PLAN: " + decision + "\n\nNo percentage of GTO follows from any of this. The games are small reference games with exact evaluation.\n";
  js += "],\"tableLimit\":{\"rbesOnly\":" + std::to_string(limitR) + ",\"defaultOnly\":" + std::to_string(limitD) + "},\"decision\":\"" + decision + "\",\"processor\":\"" + cpuName() + "\",\"logicalProcessors\":" + std::to_string(std::thread::hardware_concurrency()) + "}\n";
  { std::ofstream o(out + "/summary.json", std::ios::binary); o << js; } { std::ofstream o(out + "/summary.txt", std::ios::binary); o << txt; }
  std::printf("\n%s", txt.c_str()); return 0;
}
// seconds of exact NashConv per run, measured on the development machine (Linux, 20,000 deals; see CONVERGENCE-5.22.md);
// the estimate printed before a run scales them with nothing: a faster PC needs less
static double gainSecondsEstimate(const std::string &g) {
  static const std::map<std::string, double> s = GAIN_SECONDS_522;
  auto it = s.find(g); return it == s.end() ? 5.0 : it->second;
}
static int run(const std::string &exe, bool quick, bool only64, int jobs, std::string out) {
  const std::string dir = dirOf(exe); const unsigned logical = std::max(1u, std::thread::hardware_concurrency()); const Cfg c = config(quick);
  if (jobs <= 0) jobs = (int)std::max(1u, std::min(6u, logical / 4)); if (jobs > 16) jobs = 16;
  if (out.empty()) out = dir + (quick ? "/rbes-long-quick" : "/rbes-long-results");
  makeDir(out); makeDir(out + "/units");
  const std::string plan = planJson(c);
  if (exists(out + "/plan.json")) { if (slurp(out + "/plan.json") != plan) { std::fprintf(stderr, "%s holds another plan (or was started by another program): not continued. Choose another --out.\n", out.c_str()); return 1; } }
  else { std::ofstream o(out + "/plan.json", std::ios::binary); o << plan; }
  if (quick) { std::ofstream o(out + "/QUICK"); o << "quick trial\n"; }
  struct U { std::string g; int s; double b; }; std::vector<U> todo; int have = 0; double trainLeft = 0, gainLeft = 0;
  for (size_t bi = 0; bi < c.budgets.size(); bi++) { const double b = c.budgets[bi]; if (only64 && bi > 0) break;
    for (int s : c.seeds) for (auto &g : c.games) { if (exists(unitFile(out, g, s, b))) { have++; continue; } todo.push_back({g, s, b}); trainLeft += 2 * b; gainLeft += 2 * gainSecondsEstimate(g) + (s == c.seeds[0] && bi == 0 ? 2 * gainSecondsEstimate(g) : 0); } }
  std::printf("EightMax 5.22: rbes against the default trainer at %s%s\nProcessor: %s, %u logical processors; %d unit(s) at a time, each on its own processor.\n"
              "%d units done earlier, %d to run: %.0f minutes of training at %d at a time (%.1f hours), plus about %.0f minutes of exact NashConv at the development machine's speed.\n"
              "Expected total: about %.1f hours. It can be interrupted: start it again and it continues with the units that are missing.\nResults: %s\n\n",
              only64 ? "64 s (the 64 s family only)" : "64 s and 256 s", quick ? " (QUICK TRIAL)" : "", cpuName().c_str(), logical, jobs, have, (int)todo.size(), trainLeft / jobs / 60, jobs, trainLeft / jobs / 3600, gainLeft / jobs / 60,
              (trainLeft + gainLeft) / jobs / 3600, out.c_str()); std::fflush(stdout);
  { std::ofstream o(out + "/machine.txt", std::ios::app); o << "processor: " << cpuName() << "; logical processors: " << logical << "; jobs: " << jobs << "; units to run: " << todo.size() << (only64 ? " (64 s only)" : "") << "\n"; }
  std::atomic<size_t> next{0}; std::atomic<int> done{0}, failed{0}; std::mutex io; const auto t0 = Clock::now(); std::vector<std::thread> pool;
  for (int j = 0; j < jobs; j++) pool.emplace_back([&, j] {
    for (;;) { size_t i = next++; if (i >= todo.size()) return;
      const int cpu = jobs == 1 && logical < 4 ? -1 : (2 * j < (int)logical && jobs * 2 <= (int)logical ? 2 * j : j);
      char bt[32]; std::snprintf(bt, sizeof bt, "%g", todo[i].b);
      std::string cmd = "\"" + exe + "\" --unit522 " + todo[i].g + " " + std::to_string(todo[i].s) + " " + bt + " " + std::to_string(cpu) + " \"" + out + "\" " + (quick ? "1" : "0");
#ifdef _WIN32
      cmd = "\"" + cmd + "\"";
#endif
      const int rc = std::system(cmd.c_str()); if (rc) failed++; const int d = ++done;
      std::lock_guard<std::mutex> l(io); const double el = std::chrono::duration<double>(Clock::now() - t0).count();
      std::printf("  %4d / %d  %-14s seed %d  %4ss%s   elapsed %.1f min, about %.1f min left\n", d, (int)todo.size(), todo[i].g.c_str(), todo[i].s, bt, rc ? "  FAILED TO RUN" : "", el / 60, el / d * (todo.size() - d) / 60); std::fflush(stdout); }
  });
  for (auto &t : pool) t.join();
  if (failed) std::printf("\n%d unit(s) did not run. Start it again to retry them.\n", failed.load());
  const int rc = analyze(dir, out, c); return failed ? 1 : rc;
}
}  // namespace long522
