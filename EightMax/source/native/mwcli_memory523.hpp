// EightMax 5.23: mwcli --memory523, the peak memory of the training engine on the path of the desktop application.
//
//   mwcli --memory523 spec.json out.json [memory=MiB] [threads=T] [seconds=S] [updates=N] [first=N] [growth=G] [export=1|0]
//
// The application creates the engine with its table budget (mw_create), trains, and saves the state by exporting it
// once (mw_export: GET /mw/state). This command does exactly that and nothing else: it trains in segments (first,
// first*growth, ... updates; no state is exported or parsed between segments), stops at the table limit, the update
// bound or the time limit, then exports the state once (export=1, the default) and frees the buffer. It reports the
// operating system's peak of the process (Windows: PeakWorkingSetSize; Linux: ru_maxrss) after training and after
// the export, beside the engine's own table figures. save=FILE writes the exported state (the bytes the application
// would save), for the check that this command trains the engine unchanged (plan-5.23.json, G1).
//
// mwcli --monitor is a different tool: at every evaluation it exports the state, parses it into an analysis copy and
// keeps the previous copy to measure strategy change, so its peak is several times the table budget. 5.22 measured
// with --monitor; 5.23 measures the engine with this command (plan-5.23.json, B amendment 3).
// Training is the engine's, unchanged: the same spec, budget and update count give the same state bytes as --monitor.
#pragma once
namespace mem523 {
// the operating system's peak of this process (the function of study52.hpp, which mwcli.cpp includes later)
inline double peakRssMiB() {
#ifdef _WIN32
  PROCESS_MEMORY_COUNTERS pmc; if (K32GetProcessMemoryInfo(GetCurrentProcess(), &pmc, sizeof pmc)) return pmc.PeakWorkingSetSize / 1048576.0;
  return -1;
#else
  struct rusage ru; if (!getrusage(RUSAGE_SELF, &ru)) return ru.ru_maxrss / 1024.0;
  return -1;
#endif
}
inline int run(int argc, char **argv) {
  if (argc < 4) { std::fprintf(stderr, "usage: mwcli --memory523 spec.json out.json [memory=MiB] [threads=T] [seconds=S] [updates=N] [first=N] [growth=G] [export=1|0] [save=state-file]\n"); return 2; }
  const mwa::Args a = mwa::keyValues(argc, argv, 4);
  if (mwa::unknownKeys(a, {"memory", "threads", "seconds", "updates", "first", "growth", "export", "save"})) return 2;
  const double mib = mwa::num(a, "memory", 512), threads = mwa::num(a, "threads", 4), seconds = mwa::num(a, "seconds", 600),
               maxUpdates = mwa::num(a, "updates", 10000000), first = mwa::num(a, "first", 100), growth = mwa::num(a, "growth", 2), exp = mwa::num(a, "export", 1);
  if (!(mib > 0 && mib <= 65536) || !(threads >= 1 && threads <= 256) || !(seconds > 0 && seconds <= 86400) || !(maxUpdates >= 1 && maxUpdates <= 1e7) ||
      !(first >= 1 && first <= 1e7) || !(growth >= 1.05 && growth <= 100) || !(exp == 0 || exp == 1) || (a.count("save") && (exp != 1 || a.at("save").empty()))) {
    std::fprintf(stderr, "error: memory 0 to 65536 MiB, threads 1 to 256, seconds 0 to 86400, updates 1 to 10000000, first 1 to 10000000, growth 1.05 to 100, export 0 or 1; save needs export=1\n"); return 2; }
  auto specBytes = slurp(argv[2]); if (specBytes.empty()) { std::fprintf(stderr, "error: cannot read %s\n", argv[2]); return 2; }
  const std::string specText((const char *)specBytes.data(), specBytes.size());
  const double peakBefore = peakRssMiB();
  char err[512] = ""; MW *m = mw_create(specText.c_str(), specText.size(), mib, err, sizeof err);
  if (!m) { std::fprintf(stderr, "error: %s\n", err); return 1; }
  const double peakCreated = peakRssMiB();
  std::string stopReason = "maximum updates"; double trainSeconds = 0; long long nextGoal = (long long)first; volatile int stop = 0;
  long long updates = 0, rows = 0, rowsBefore = 0, updatesBefore = 0; double tableMiB = NAN; bool limit = false; int segments = 0;
  for (;;) {
    mwa::Json ib(mwa::infoText(m)); updates = (long long)jnum(jget(ib.v, "iterations"), 0);
    if (updates >= (long long)maxUpdates) break;
    const long long goal = std::min<long long>(std::max(nextGoal, updates + 1), (long long)maxUpdates);
    stop = 0; std::atomic<bool> done{false}; std::atomic<int> why{0}; const double remaining = seconds - trainSeconds;
    std::thread watch([&] { const double until = mwa::nowSeconds() + remaining; while (!done.load()) { if (mwa::nowSeconds() >= until) { why = 1; __atomic_store_n(&stop, 1, __ATOMIC_RELAXED); break; } std::this_thread::sleep_for(std::chrono::milliseconds(2)); } });
    const double t0 = mwa::nowSeconds(); const int ok = mw_train(m, goal - updates, (int)threads, &stop, nullptr, nullptr, err, sizeof err);
    done = true; watch.join(); trainSeconds += mwa::nowSeconds() - t0; segments++;
    if (!ok) { std::fprintf(stderr, "error: training failed: %s\n", err); mw_free(m); return 1; }
    mwa::Json ia(mwa::infoText(m));
    rowsBefore = rows; updatesBefore = updates;
    updates = (long long)jnum(jget(ia.v, "iterations"), 0); rows = (long long)jnum(jget(ia.v, "rows"), 0); tableMiB = jnum(jget(ia.v, "tableMiB"), NAN);
    limit = jget(ia.v, "limitReached") && jget(ia.v, "limitReached")->num != 0;
    if (limit) { stopReason = "memory budget"; break; }
    if (why == 1) { stopReason = "maximum elapsed training time"; break; }
    if (updates >= (long long)maxUpdates) { stopReason = "maximum updates"; break; }
    nextGoal = (long long)std::ceil((double)nextGoal * growth);
  }
  std::string trainer = "null", estimator; { mwa::Json info(mwa::infoText(m)); if (info.v && jget(info.v, "trainer")) { trainer = jvText(jget(info.v, "trainer")); const JV *e = jget(jget(info.v, "trainer"), "estimator"); if (e && e->type == J_STR) estimator = e->str; } }
  const double rssTrained = mwa::currentRssMiB(), peakTrained = peakRssMiB();
  double exportMiB = NAN, peakExported = NAN, exportSeconds = NAN;
  if (exp == 1) {
    const double t0 = mwa::nowSeconds(); unsigned char *buf = nullptr; const size_t len = mw_export(m, &buf);
    if (!buf || !len) { std::fprintf(stderr, "error: the state could not be exported (out of memory)\n"); std::free(buf); mw_free(m); return 1; }
    bool saved = true; if (a.count("save")) { std::FILE *f = std::fopen(a.at("save").c_str(), "wb"); saved = f && std::fwrite(buf, 1, len, f) == len; if (f && std::fclose(f)) saved = false; }
    if (!saved) { std::fprintf(stderr, "error: cannot write %s\n", a.at("save").c_str()); std::free(buf); mw_free(m); return 1; }
    exportMiB = len / 1048576.0; std::free(buf); exportSeconds = mwa::nowSeconds() - t0; peakExported = peakRssMiB();
  }
  mw_free(m);
  std::ostringstream o;
  o << "{\"tool\":\"mwcli memory 5.23\",\"version\":\"" << EM_VERSION << "\",\"build\":\"" << EM_BUILD_ID << "\",\"spec\":" << mwa::jsonEsc(argv[2])
    << ",\"path\":\"the desktop application's: create, train, export the state once\""
    << ",\"budgetMiB\":" << mwa::fmt(mib) << ",\"threads\":" << (int)threads << ",\"seconds\":" << mwa::fmt(seconds) << ",\"maxUpdates\":" << (long long)maxUpdates
    << ",\"trainer\":" << trainer << ",\"estimator\":" << mwa::jsonEsc(estimator)
    << ",\"updates\":" << updates << ",\"segments\":" << segments << ",\"trainSeconds\":" << mwa::fmt(trainSeconds)
    << ",\"rows\":" << rows << ",\"rowsBefore\":" << rowsBefore << ",\"updatesBefore\":" << updatesBefore << ",\"tableMiB\":" << mwa::fmt(tableMiB) << ",\"limitReached\":" << (limit ? "true" : "false")
    << ",\"stop\":{\"reason\":" << mwa::jsonEsc(stopReason) << "}"
    << ",\"peakRssMiB\":{\"start\":" << mwa::fmt(peakBefore) << ",\"created\":" << mwa::fmt(peakCreated) << ",\"trained\":" << mwa::fmt(peakTrained) << ",\"exported\":" << mwa::fmt(peakExported) << "}"
    << ",\"rssAfterTrainingMiB\":" << mwa::fmt(rssTrained) << ",\"exportMiB\":" << mwa::fmt(exportMiB) << ",\"exportSeconds\":" << mwa::fmt(exportSeconds)
    << ",\"peakMiB\":" << mwa::fmt(std::isfinite(peakExported) ? std::max(peakTrained, peakExported) : peakTrained)
    << ",\"peakSource\":\"" <<
#ifdef _WIN32
    "PeakWorkingSetSize"
#else
    "ru_maxrss"
#endif
    << "\"}\n";
  const std::string text = o.str();
  if (!mwa::writeAtomic(argv[3], text)) { std::fprintf(stderr, "error: cannot write %s\n", argv[3]); return 1; }
  std::fputs(text.c_str(), stdout);
  return 0;
}
}  // namespace mem523
