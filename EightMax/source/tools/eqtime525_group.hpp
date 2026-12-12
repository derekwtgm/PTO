// EightMax 5.25 item 3 (release-5.25/plan-5.25.json, item 3 and amendment 1): rbes against the default trainer on the
// grouped flop starts that rbes accepts (rg-hu-flop and rg-flop3c, Compact and Detailed hand groups), equal training
// time. One unit = one spec file (one game, grouping and seed) and one budget: both arms one after the other on one
// processor, the order alternating with the seed (odd: rbes first), each trained to the deadline and then measured by
// exact NashConv in the same process (runOne: mw_response_gain method exact); then the default arm again at rbes's
// deal count (equal deals, information). The arms are those of 5.22 (long522::ARMS: philox64 streams, one thread,
// table limit 512 MiB). Nothing about training changes: this is a runner, like --unit522.
//   eqtime --unit525 <spec.json> <game> <grouping> <seed> <budget seconds> <cpu> <out.jsonl>
// The unit's rows (tag "game|grouping|seed|budget", the fields of tools/eqg525.cpp) are written to out.jsonl.tmp and
// renamed when complete, so an interrupted unit leaves no file and runs again.
namespace group525 {
static std::string rowOf(const std::string &tag, const std::string &arm, const char *kind, double budget, const Run &r) {
  char b[900];
  if (!r.ok) std::snprintf(b, sizeof b, "{\"tag\":\"%s\",\"arm\":\"%s\",\"kind\":\"%s\",\"budget\":%g,\"error\":\"%s\"}", tag.c_str(), arm.c_str(), kind, budget, r.error.c_str());
  else std::snprintf(b, sizeof b, "{\"tag\":\"%s\",\"arm\":\"%s\",\"kind\":\"%s\",\"budget\":%g,\"nashConv\":%.17g,\"bits\":\"%s\",\"trainSeconds\":%.4f,\"deals\":%lld,\"limitReached\":%s,\"gainSeconds\":%.3f}",
                     tag.c_str(), arm.c_str(), kind, budget, r.nashConv, hex(r.nashConv).c_str(), r.seconds, r.deals, r.limit ? "true" : "false", r.gainSeconds);
  return b;
}
static int unit(const char *specFile, const std::string &game, const std::string &grouping, int seed, double budget, int cpu, const std::string &out) {
  bindCpu(cpu);
  const std::string spec = slurp(specFile);
  if (spec.empty()) { std::fprintf(stderr, "cannot read %s\n", specFile); return 2; }
  if (!(budget > 0 && budget <= 3600)) { std::fprintf(stderr, "budget must be 0 < seconds <= 3600\n"); return 2; }
  char bt[32]; std::snprintf(bt, sizeof bt, "%g", budget);
  const std::string tag = game + "|" + grouping + "|" + std::to_string(seed) + "|" + bt;
  const bool rbesFirst = seed % 2 == 1; std::string rows; long long rbesDeals = 0;
  for (int k = 0; k < 2; k++) {
    const Arm &a = long522::ARMS[(k == 0) == rbesFirst ? 1 : 0];
    const Run r = runOne(spec, a, budget, 0, 512, true);
    if (a.name == "rbes" && r.ok) rbesDeals = r.deals;
    rows += rowOf(tag, a.name, "time", budget, r) + "\n";
  }
  if (rbesDeals > 0) rows += rowOf(tag, "default", "deals", (double)rbesDeals, runOne(spec, long522::ARMS[0], 0, rbesDeals, 512, true)) + "\n";
  const std::string tmp = out + ".tmp";
  { std::ofstream o(tmp, std::ios::binary); o << rows; if (!o.good()) return 3; }
  std::remove(out.c_str()); return std::rename(tmp.c_str(), out.c_str()) ? 3 : 0;
}
}  // namespace group525

// EightMax 5.25 item 2 (plan-5.25.json, "fix"; amendment 4): the candidate rbes-5.25-uniform on your PC. One unit =
// rbes (philox64 streams, one thread, table limit 512 MiB) with the spec's "weighting":"linear" replaced by "uniform",
// trained to a fixed deal count (the count rbes-5.10-v1 reached in 1,024 s on your PC in 5.23, so its NashConv there is
// already recorded), then exact NashConv in the same process. Training at a fixed deal count is deterministic.
//   eqtime --unit525u <game> <seed> <deals> <cpu> <out.jsonl>
namespace uniform525 {
static const Arm ARM = {"rbes-uniform", "\"trainingStreams\":\"philox64\",\"estimator\":\"rbes\",", 1, 1};
static int unit(const std::string &dir, const std::string &game, int seed, long long deals, int cpu, const std::string &out) {
  bindCpu(cpu);
  std::string spec = slurp(specDir(dir) + "/" + game + "-" + std::to_string(seed) + ".json");
  if (spec.empty()) { std::fprintf(stderr, "no spec for %s seed %d in %s\n", game.c_str(), seed, specDir(dir).c_str()); return 2; }
  if (!replaceOnce(spec, "\"weighting\":\"linear\"", "\"weighting\":\"uniform\"")) { std::fprintf(stderr, "spec without linear weighting\n"); return 2; }
  if (deals <= 0) { std::fprintf(stderr, "deals must be positive\n"); return 2; }
  const std::string rows = row(game, seed, ARM.name, "deals", (double)deals, runOne(spec, ARM, 0, deals, 512, true)) + "\n";
  const std::string tmp = out + ".tmp";
  { std::ofstream o(tmp, std::ios::binary); o << rows; if (!o.good()) return 3; }
  std::remove(out.c_str()); return std::rename(tmp.c_str(), out.c_str()) ? 3 : 0;
}
}  // namespace uniform525
