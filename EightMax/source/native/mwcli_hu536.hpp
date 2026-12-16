// EightMax 5.36: the heads-up DCFR solver of the desktop host (solver.c, the /api/build, /api/solve, /api/node and
// /api/check64 routes) as mwcli verbs (design m65 addendum A 7.1; SOLVER-API-1.0.md section 3.6):
//   mwcli --hu-estimate cfg.json [threads=] [core=] [memMiB=]
//   mwcli --hu-solve cfg.json out.husol [target=] [maxIter=] [threads=] [core=] [memMiB=] [checkEvery=] [det=]
//   mwcli --hu-node out.husol request.json [precision=host|full] [threads=] [core=] [memMiB=] [det=]
//   mwcli --hu-check64 out.husol [threads=] [core=] [memMiB=]
// 5.37 (package S3, m66-design 4 items 1, 2, 3, 5; every new output field appears only when a new option is given, so
// the 5.36 requests keep their bytes): --hu-estimate and --hu-solve take layout=full|compact (compact: strategy sums, and
// float32 regrets, only for the hands a dealt card does not block; the same bits as full) and sums8=0|1 (8-bit strategy
// sums, a reduced-precision option, default off, labelled); with either the output adds "storage" and
// "predictedPeakRssMiB". --hu-solve takes checkpoint=FILE [checkpointEvery=K] (EM8SOL4: regrets and sums, written at the
// first check at or after every K iterations and at the end) and resume=FILE (continue that checkpoint's solve; the
// same bits as the uninterrupted solve with the same cfg, options, core and build; both need checkEvery > 0 and det=1).
// The solve schedule is the host's (hu_run536.h, shared with server.c); the core is chosen as the host chooses it
// unless core= names one; the solution file is VT->save's (the cfg bytes embedded), read back by VT->load.
// threads= is clamped to the logical processor count (as the host clamps EIGHTMAX_THREADS); memMiB= refuses a solve
// above --hu-estimate stats.memMB, and --hu-node / --hu-check64 above what VT->load (and check64) allocates.
// Exit codes: 0 ok, 1 refused (bad cfg, memory, a query the solver refuses), 2 usage, 3 unreadable solution, 4 save failed.
// Built only with EM_HU536 (source/native/build.sh links solver.c, cfg.c, hu_gpu_none536.c).
#ifndef EM_MWCLI_HU536
#define EM_MWCLI_HU536
#ifdef EM_HU536
#include "num_safe.h"
#ifndef _WIN32
#include <unistd.h>
#endif
extern "C" {
#include "solver.h"
#include "hu_run536.h"
}
#endif
namespace hu536 {
#ifndef EM_HU_SUMS8_VALIDATED
#define EM_HU_SUMS8_VALIDATED "false"   // JSON literal: whether sums8 passed its numerical validation (MATHEMATICAL-VALIDATION-5.37.md)
#endif
// sums8=1 runs only when it passed its validation, or with EIGHTMAX_HU_SUMS8_EXPERIMENTAL=1 (to re-run the validation)
static bool sums8Experimental() { const char *e = std::getenv("EIGHTMAX_HU_SUMS8_EXPERIMENTAL"); return e && !std::strcmp(e, "1"); }
static bool sums8Enabled() { return !std::strcmp(EM_HU_SUMS8_VALIDATED, "true") || sums8Experimental(); }
#ifdef EM_HU536
struct Core { const char *name; const SolverVT *(*vt)(void); bool avx2; };
#if defined(EM_DUAL)
static const Core CORES[] = {{"avx2", solver_vt_avx2, true}, {"sse", solver_vt_sse, false}, {"gen", solver_vt_gen, false}};   // the cores of EightMax.exe (5.37: + gen, the Linux host's core, for EIGHTMAX_HU_CORE=gen)
#else
static const Core CORES[] = {{"gen", solver_vt_gen, false}, {"sse", solver_vt_sse, false}, {"avx2", solver_vt_avx2, true}};   // gen = the Linux host's core
#endif
static const size_t NCORES = sizeof CORES / sizeof CORES[0];
#endif
static const int MAX_ITER = 49000;   // the host's cap (server.c /api/solve)

// capabilities.huSolver (appended after "limits" by printCapabilities)
inline void capabilities(std::string &out) {
#ifdef EM_HU536
  out += ",\"huSolver\":{\"verbs\":[\"--hu-estimate\",\"--hu-solve\",\"--hu-node\",\"--hu-check64\"],\"cores\":[";
  for (size_t i = 0; i < NCORES; i++) { if (i) out += ","; out += "\""; out += CORES[i].name; out += "\""; }
  out += "],\"autoCore\":\""; out += em_hu_host_core()->name;
  out += "\",\"maxIter\":49000,\"rangeWeights\":true,\"rake\":true,\"icm\":\"tables\",\"gpu\":false,\"nodePrecision\":[\"host\",\"full\"],"
         "\"fixedOrderSums\":true,\"schedules\":[\"host\",\"every\"],\"solutionFormats\":[\"EM8SOL2\",\"EM8SOL3\"],"
         // 5.37 (S3): storage layouts, the reduced-precision option (default off; validation: MATHEMATICAL-VALIDATION-5.37.md),
         // the peak-RSS model of --hu-estimate, and the resumable checkpoint
         "\"layouts\":[\"full\",\"compact\"],\"sums8\":{\"default\":false,\"enabled\":" EM_HU_SUMS8_VALIDATED ",\"validated\":" EM_HU_SUMS8_VALIDATED ",\"experimentalEnv\":\"EIGHTMAX_HU_SUMS8_EXPERIMENTAL\"},\"rssModel\":\"5.37\","
         "\"checkpoint\":{\"format\":\"EM8SOL4\",\"resume\":\"bit-identical\",\"requires\":[\"checkEvery>0\",\"det=1\",\"same build\",\"same core\",\"same cfg bytes\",\"same layout and sums8\"]}}";
#else
  (void)out;
#endif
}

#ifdef EM_HU536
struct Opts {
  double target = 0.5, memMiB = 0; long long maxIter = 1000, threads = 1, threadsAsked = 1, checkEvery = 0, det = 1; bool full = false;
  const SolverVT *vt = nullptr; std::string coreAsked = "auto";
  // 5.37 (S3): -1 = not given (5.36 output bytes)
  long long layout = -1, sums8 = -1, ckptEvery = 0; std::string ckpt, resume;
  bool s537() const { return layout >= 0 || sums8 >= 0 || !ckpt.empty() || !resume.empty(); }
};
// the logical processor count of mwcli --hardware; threads= is clamped to it as the host clamps EIGHTMAX_THREADS (S2-R6)
static long long logicalProcessors() {
#ifdef _WIN32
  const DWORD n = GetActiveProcessorCount(ALL_PROCESSOR_GROUPS); return n ? (long long)n : 1;
#else
  const long n = sysconf(_SC_NPROCESSORS_ONLN); return n > 0 ? (long long)n : 1;
#endif
}
static int usage(const char *why) {
  std::fprintf(stderr, "error: %s\nusage: mwcli --hu-estimate cfg.json [threads=N] [core=auto|%s] [memMiB=N]\n"
    "       mwcli --hu-solve cfg.json out.husol [target=PCT] [maxIter=1..49000] [threads=N] [core=...] [memMiB=N] [checkEvery=K] [det=0|1]\n"
    "       mwcli --hu-node out.husol request.json [precision=host|full] [threads=N] [core=...] [memMiB=N] [det=0|1]\n"
    "       mwcli --hu-check64 out.husol [threads=N] [core=...] [memMiB=N]\n"
    "  5.37: --hu-estimate and --hu-solve also [layout=full|compact] [sums8=0|1]; --hu-solve also [checkpoint=FILE] [checkpointEvery=K] [resume=FILE]\n", why,
#ifdef EM_DUAL
    "avx2|sse|gen"
#else
    "gen|sse|avx2"
#endif
  );
  return 2;
}
// key=value options; `allowed` lists the keys of the verb. Returns 0 or the exit code (2) after printing the usage.
static int parseOpts(int argc, char **argv, int first, const std::vector<std::string> &allowed, Opts &o) {
  std::vector<std::string> seen;
  for (int i = first; i < argc; i++) {
    const char *a = argv[i], *eq = std::strchr(a, '=');
    if (!eq || eq == a) return usage((std::string("bad option '") + a + "' (key=value expected)").c_str());
    std::string k(a, (size_t)(eq - a)); const char *v = eq + 1;
    if (k == "memoryMiB") k = "memMiB";   // the design's name (m65 7.1) for the same option
    bool ok = false; for (const auto &x : allowed) ok = ok || x == k;
    if (!ok) return usage(("option '" + k + "' is not used by this verb").c_str());
    for (const auto &x : seen) if (x == k) return usage(("option '" + k + "' given twice").c_str());
    seen.push_back(k);
    char *end = nullptr; errno = 0;
    if (k == "target") { const double d = em_parse_double(v, &end); if (!*v || errno || *end || !std::isfinite(d) || d < 0 || d > 1e6) return usage("target must be a number from 0 to 1e6 (exploitability, % of the pot)"); o.target = d; }
    else if (k == "maxIter") { if (!wholeArg(v, 1, MAX_ITER, o.maxIter)) return usage("maxIter must be a whole number from 1 to 49000"); }
    else if (k == "threads") { if (!wholeArg(v, 1, 256, o.threads)) return usage("threads must be a whole number from 1 to 256"); }
    else if (k == "checkEvery") { if (!wholeArg(v, 0, MAX_ITER, o.checkEvery)) return usage("checkEvery must be a whole number from 0 (the host schedule) to 49000"); }
    else if (k == "det") { if (!wholeArg(v, 0, 1, o.det)) return usage("det must be 0 or 1"); }
    else if (k == "memMiB") { double d = 0; if (!numberArg(v, d) || d < 1) return usage("memMiB must be a number from 1 to 65536"); o.memMiB = d; }
    else if (k == "layout") { if (!std::strcmp(v, "full")) o.layout = 0; else if (!std::strcmp(v, "compact")) o.layout = 1; else return usage("layout must be full or compact"); }
    else if (k == "sums8") { if (!wholeArg(v, 0, 1, o.sums8)) return usage("sums8 must be 0 or 1"); }
    else if (k == "checkpoint") { if (!*v) return usage("checkpoint needs a file name"); o.ckpt = v; }
    else if (k == "resume") { if (!*v) return usage("resume needs a file name"); o.resume = v; }
    else if (k == "checkpointEvery") { if (!wholeArg(v, 1, MAX_ITER, o.ckptEvery)) return usage("checkpointEvery must be a whole number from 1 to 49000"); }
    else if (k == "precision") { if (!std::strcmp(v, "full")) o.full = true; else if (!std::strcmp(v, "host")) o.full = false; else return usage("precision must be host or full"); }
    else if (k == "core") {
      o.coreAsked = v;
      if (!std::strcmp(v, "auto")) o.vt = nullptr;
      else { const Core *c = nullptr; for (size_t j = 0; j < NCORES; j++) if (!std::strcmp(v, CORES[j].name)) c = &CORES[j];
        if (!c) return usage((std::string("core '") + v + "' is not built into this program").c_str());
        if (c->avx2 && !em_hu_cpu_has_avx2()) { std::fprintf(stderr, "error: core=avx2: this processor lacks AVX2 or FMA\n"); return 1; }
        o.vt = c->vt(); }
    }
  }
  if (!o.vt) o.vt = em_hu_host_core();
  o.threadsAsked = o.threads; o.threads = std::min(o.threads, logicalProcessors());
  if (o.ckptEvery > 0 && o.ckpt.empty()) return usage("checkpointEvery needs checkpoint=FILE");
  // 5.37 (S3 review): a resume continues the uninterrupted solve bit for bit only on a fixed check schedule (the host
  // schedule, checkEvery 0, places checks by measured time, so a resumed solve can stop at another iteration) and with
  // the fixed-order sums (det=1); checkpoint= and resume= are refused otherwise
  if ((!o.ckpt.empty() || !o.resume.empty()) && (o.checkEvery <= 0 || o.det != 1))
    return usage("checkpoint= and resume= need checkEvery=K (K > 0) and det=1: only a fixed check schedule makes a resumed solve the uninterrupted solve bit for bit");
  if (o.sums8 > 0 && !sums8Enabled()) {   // 5.37 (S3): sums8 failed its validation, so it ships disabled (exit 1, as a refused cfg)
    std::fprintf(stderr, "error: sums8=1 is disabled in this build: it failed its numerical validation (MATHEMATICAL-VALIDATION-5.37.md, "
                 "validation/5.37/S3/precision-537.json); set EIGHTMAX_HU_SUMS8_EXPERIMENTAL=1 only to re-run that validation\n");
    return 1;
  }
  return 0;
}
// 5.37: the storage options into the cfg (cfg.c never reads them from the JSON)
static void applyStorage(const Opts &o, GameCfg &cfg) { cfg.layout = o.layout > 0 ? 1 : 0; cfg.sums8 = o.sums8 > 0 ? 1 : 0; }
// 5.37: the fields every request with a 5.37 option adds (after "core"/"threads" of --hu-estimate, before "checks" of --hu-solve)
static void storageFields(const Opts &o, Game *g, JB &b) {
  jb_puts(&b, ",\"storage\":"); o.vt->storage(g, &b);
  jb_puts(&b, ",\"predictedPeakRssMiB\":"); jb_num(&b, o.vt->rss_mb(g), 1);
  if (o.sums8 > 0) jb_printf(&b, ",\"precisionLabel\":\"reduced precision: 8-bit strategy sums (sums8=1, off by default); validated: " EM_HU_SUMS8_VALIDATED "%s\"", sums8Experimental() && std::strcmp(EM_HU_SUMS8_VALIDATED, "true") ? "; experimental run (EIGHTMAX_HU_SUMS8_EXPERIMENTAL=1)" : "");
}
static double nowSec() { return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
static void startCore(const Opts &o) { o.vt->init((int)o.threads); o.vt->set_det((int)o.det); o.vt->set_precision(o.full ? 1 : 0); }
static std::string readText(const char *path, bool &ok) {
  const std::vector<unsigned char> b = slurp(path); ok = !b.empty(); return std::string(b.begin(), b.end());
}
// the memory refusal of every verb (findings T-1): before anything is allocated beyond the tree
static int memRefused(const Opts &o, double needMiB, const char *what, const char *basis, const char *after) {
  if (o.memMiB > 0 && needMiB > o.memMiB) {
    std::fprintf(stderr, "error: memory: %s needs an estimated %.1f MiB (%s), above memMiB=%g; %s\n", what, needMiB, basis, o.memMiB, after);
    return 1;
  }
  return 0;
}
// the memMiB check of --hu-node / --hu-check64 (S2-R2): the embedded cfg of a solution file, built as VT->load builds
// it (compress=1), and VT->load_mem_mb: what VT->load allocates (16-bit strategy, tree, per-thread buffers, the history of
// the file's iteration count), plus check64's double buffers for --hu-check64. A header it cannot read is left to VT->load.
static int loadEstimate(const Opts &o, const char *file, bool forCheck64, double &mib) {
  FILE *f = std::fopen(file, "rb"); if (!f) return 3;
  char magic[8]; uint32_t L = 0;
  if (std::fread(magic, 1, 8, f) != 8 || std::fread(&L, 4, 1, f) != 1 || L > 50000000) { std::fclose(f); return 3; }
  std::string js(L, '\0'); if (L && std::fread(&js[0], 1, L, f) != L) { std::fclose(f); return 3; }
  int32_t isoFlag = 0; if (std::memcmp(magic, "EM8SOL1", 8) && std::fread(&isoFlag, 4, 1, f) != 1) { std::fclose(f); return 3; }
  int64_t ds = 0; int32_t nn = 0, t = 0;
  if (std::fread(&ds, 8, 1, f) != 1 || std::fread(&nn, 4, 1, f) != 1 || std::fread(&t, 4, 1, f) != 1 || t < 0 || t > 10000000) { std::fclose(f); return 3; }
  std::fclose(f);
  GameCfg cfg; char err[512] = "";
  if (!solver_parse_cfg(js.c_str(), &cfg, err, sizeof err)) return 3;
  cfg.compress = 1; cfg.iso = isoFlag;
  Game *g = o.vt->build(&cfg, err, sizeof err); if (!g) return 3;
  mib = o.vt->load_mem_mb(g, (int)t, forCheck64 ? 1 : 0); o.vt->free_game(g); return 0;
}
static Game *loadSolution(const Opts &o, const char *file, bool forCheck64, int &rc) {
  rc = 0;
  if (o.memMiB > 0) {
    double mib = 0; const int st = loadEstimate(o, file, forCheck64, mib);
    if (!st && (rc = memRefused(o, mib, forCheck64 ? "loading and checking this solution" : "loading this solution",
                                forCheck64 ? "16-bit strategy, tree, thread buffers and check64's double buffers" : "16-bit strategy, tree and thread buffers",
                                "the solution was not loaded"))) return nullptr;
  }
  char err[512] = "", *cfgJson = nullptr; double ex = 0;
  Game *g = o.vt->load(file, &cfgJson, &ex, err, sizeof err);
  std::free(cfgJson);
  if (!g) {
    const bool memory = std::strstr(err, "exceeds") || std::strstr(err, "Not enough memory");
    std::fprintf(stderr, "error: %s%s\n", memory ? "memory: " : "cannot read the solution: ", err); rc = memory ? 1 : 3; return nullptr;
  }
  return g;
}

struct SolveLog {
  double t0 = 0, checkSeconds = 0; std::string checks; int nChecks = 0;
  // 5.37 checkpoints (written from the check hook, the solve state at that check's iteration)
  const Opts *o = nullptr; Game *g = nullptr; const std::string *cfg = nullptr; long long nextCk = 0; int written = 0, lastCk = 0;
  double ckSeconds = 0; std::string ckErr;
};
// 5.37 (S3 review): what a checkpoint records of the run besides the cfg bytes and the core, and a resume must repeat:
// the program's build (another build may round differently), det and checkEvery (the check schedule)
static std::string ckptRun(const Opts &o) { return "build=" EM_BUILD_ID ";det=" + std::to_string(o.det) + ";checkEvery=" + std::to_string(o.checkEvery); }
// 5.37: VT->ckpt_save to a temporary name next to the target, then a rename (the previous checkpoint stays on failure)
static bool writeCheckpoint(SolveLog *L) {
  const std::string &out = L->o->ckpt, tmpName = out + ".tmp-" + std::to_string((long long)
#ifdef _WIN32
    GetCurrentProcessId()
#else
    getpid()
#endif
  );
  char err[512] = ""; const double c0 = nowSec(); const std::string run = ckptRun(*L->o);
  if (!L->o->vt->ckpt_save(L->g, tmpName.c_str(), L->cfg->c_str(), L->o->vt->name, run.c_str(), err, sizeof err)) { std::remove(tmpName.c_str()); L->ckErr = err; return false; }
  std::error_code ec; std::filesystem::rename(tmpName, out, ec);
  if (ec) { std::remove(tmpName.c_str()); L->ckErr = "rename: " + ec.message(); return false; }
  L->written++; L->lastCk = L->o->vt->iterations(L->g); L->ckSeconds += nowSec() - c0; return true;
}
static double hookNow(void *) { return nowSec(); }
static void hookChecked(void *c, int it, double ex, double chips, double checkSec, double iterSec, int nextCheck) {
  SolveLog *L = (SolveLog *)c; L->checkSeconds += checkSec;
  char b[256]; std::snprintf(b, sizeof b, "%s{\"it\":%d,\"ex\":%.17g,\"chips\":%.17g,\"atSeconds\":%.3f,\"checkSeconds\":%.3f,\"iterSeconds\":%.4f,\"next\":%d}",
    L->nChecks ? "," : "", it, ex, chips, nowSec() - L->t0, checkSec, iterSec, nextCheck);
  L->checks += b; L->nChecks++;
  if (L->o && L->o->ckptEvery > 0 && L->ckErr.empty() && it >= L->nextCk) {
    writeCheckpoint(L); L->nextCk = ((long long)it / L->o->ckptEvery + 1) * L->o->ckptEvery;
  }
}

static int estimate(int argc, char **argv) {
  if (argc < 3) return usage("--hu-estimate needs cfg.json");
  Opts o; if (int rc = parseOpts(argc, argv, 3, {"threads", "core", "memMiB", "layout", "sums8"}, o)) return rc;
  bool ok = false; const std::string js = readText(argv[2], ok);
  if (!ok) { std::fprintf(stderr, "error: cannot read %s\n", argv[2]); return 2; }
  startCore(o);
  GameCfg cfg; char err[512] = "";
  if (!solver_parse_cfg(js.c_str(), &cfg, err, sizeof err)) { std::fprintf(stderr, "error: cfg: %s\n", err); return 1; }
  applyStorage(o, cfg);
  const double b0 = nowSec(); Game *g = o.vt->build(&cfg, err, sizeof err); const double bs = nowSec() - b0;
  if (!g) { std::fprintf(stderr, "error: cfg: %s\n", err); return 1; }
  JB b; jb_init(&b); jb_puts(&b, "{\"format\":\"eightmax-hu-estimate\",\"stats\":"); o.vt->stats(g, &b);
  jb_printf(&b, ",\"core\":\"%s\",\"threads\":%d,\"threadsRequested\":%lld,\"buildSeconds\":%.3f,\"processPeakRssMiB\":%.1f", o.vt->name, o.vt->threads(), o.threadsAsked, bs, peakRssMiB());
  if (o.s537()) storageFields(o, g, b);
  if (o.memMiB > 0) jb_printf(&b, ",\"memMiB\":%.17g,\"fitsMemMiB\":%s", o.memMiB, o.vt->mem_mb(g) <= o.memMiB ? "true" : "false");
  jb_putc(&b, '}'); o.vt->free_game(g);
  std::printf("%.*s\n", (int)b.n, b.s); jb_free(&b); return 0;
}

static int solve(int argc, char **argv) {
  if (argc < 4) return usage("--hu-solve needs cfg.json and out.husol");
  Opts o; if (int rc = parseOpts(argc, argv, 4, {"target", "maxIter", "threads", "core", "memMiB", "checkEvery", "det", "layout", "sums8", "checkpoint", "checkpointEvery", "resume"}, o)) return rc;
  bool ok = false; const std::string js = readText(argv[2], ok);
  if (!ok) { std::fprintf(stderr, "error: cannot read %s\n", argv[2]); return 2; }
  startCore(o);
  GameCfg cfg; char err[512] = "";
  if (!solver_parse_cfg(js.c_str(), &cfg, err, sizeof err)) { std::fprintf(stderr, "error: cfg: %s\n", err); return 1; }
  applyStorage(o, cfg);
  const double b0 = nowSec(); Game *g = o.vt->build(&cfg, err, sizeof err); const double buildSec = nowSec() - b0;
  if (!g) { std::fprintf(stderr, "error: cfg: %s\n", err); return 1; }
  const double memMB = o.vt->mem_mb(g);
  if (int rc = memRefused(o, memMB, "this solve", "--hu-estimate stats.memMB", "nothing was allocated")) { o.vt->free_game(g); return rc; }
  const double a0 = nowSec();
  int resumedAt = 0; std::string resumeSha;
  if (!o.resume.empty()) {
    // 5.37: the tree above only checked memMiB; the checkpoint's tree is built and allocated by VT->ckpt_load
    o.vt->free_game(g); uint64_t rb = 0; resumeSha = emsha::fileHex(o.resume.c_str(), &rb);
    g = o.vt->ckpt_load(o.resume.c_str(), &cfg, js.c_str(), o.vt->name, ckptRun(o).c_str(), err, sizeof err);
    if (!g) { const bool memory = std::strstr(err, "exceeds") || std::strstr(err, "Not enough memory"); std::fprintf(stderr, "error: %sresume: %s\n", memory ? "memory: " : "", err); return memory ? 1 : 3; }
    resumedAt = o.vt->iterations(g);
    if (resumedAt >= o.maxIter) { std::fprintf(stderr, "error: resume: the checkpoint is at iteration %d; maxIter (%lld) must be above it\n", resumedAt, o.maxIter); o.vt->free_game(g); return 2; }
  } else if (!o.vt->alloc(g, err, sizeof err)) { std::fprintf(stderr, "error: memory: %s\n", err); o.vt->free_game(g); return 1; }
  const double allocSec = nowSec() - a0;
  SolveLog L; L.t0 = nowSec(); L.o = &o; L.g = g; L.cfg = &js;
  L.nextCk = o.ckptEvery > 0 ? ((long long)resumedAt / o.ckptEvery + 1) * o.ckptEvery : 0;
  // 5.37 resume: the checks continue on the uninterrupted solve's grid (checkEvery k: the next multiple of k)
  const int firstCheck = resumedAt > 0 ? (int)((resumedAt / o.checkEvery + 1) * o.checkEvery) : 0;   // resume= needs checkEvery > 0 (parseOpts)
  const EmHuRunHooks hooks = { &L, hookNow, nullptr, nullptr, nullptr, nullptr, nullptr, nullptr, hookChecked, nullptr, (int)o.checkEvery, firstCheck };
  double ex = -1, chips = 0;
  const int measured = em_hu_run_iterations(o.vt, g, o.target, (int)o.maxIter, &hooks, &ex, &chips);
  if (!measured) { const double c0 = nowSec(); o.vt->exploit(g, &ex, &chips); L.checkSeconds += nowSec() - c0; }   // as solve_job (never reached: maxIter is a check)
  const double secs = nowSec() - L.t0; const int it = o.vt->iterations(g), raked = o.vt->raked(g);
  // 5.37: the final checkpoint (the state at the last iteration), unless the last periodic one is already there
  if (!o.ckpt.empty() && L.ckErr.empty() && L.lastCk != it) writeCheckpoint(&L);
  // the solution: VT->save to a temporary name next to the target, then a rename (the previous file stays on failure)
  const std::string out = argv[3], tmpName = out + ".tmp-" + std::to_string((long long)
#ifdef _WIN32
    GetCurrentProcessId()
#else
    getpid()
#endif
  );
  const double s0 = nowSec();
  if (!o.vt->save(g, tmpName.c_str(), js.c_str(), ex, err, sizeof err)) {
    std::remove(tmpName.c_str()); std::fprintf(stderr, "error: cannot write the solution '%s': %s. The previous file at that path, if any, is unchanged.\n", argv[3], err); o.vt->free_game(g); return 4; }
  std::error_code ec; std::filesystem::rename(tmpName, out, ec);
  if (ec) { std::remove(tmpName.c_str()); std::fprintf(stderr, "error: cannot write the solution '%s': rename: %s. The previous file at that path, if any, is unchanged.\n", argv[3], ec.message().c_str()); o.vt->free_game(g); return 4; }
  const double saveSec = nowSec() - s0;
  uint64_t bytes = 0; const std::string fileSha = emsha::fileHex(out.c_str(), &bytes);
  JB b; jb_init(&b);
  jb_printf(&b, "{\"format\":\"eightmax-hu-solve\",\"iterations\":%d,\"exploitabilityPct\":%.17g,\"exploitabilityChips\":%.17g,\"targetReached\":%s,\"target\":%.17g,\"maxIter\":%lld,",
    it, ex, chips, ex <= o.target ? "true" : "false", o.target, o.maxIter);
  jb_printf(&b, "\"seconds\":%.3f,\"secondsChecking\":%.3f,\"secondsIterating\":%.3f,\"secondsPerIteration\":%.4f,\"buildSeconds\":%.3f,\"allocSeconds\":%.3f,\"saveSeconds\":%.3f,",
    secs, L.checkSeconds, secs - L.checkSeconds, it > 0 ? (secs - L.checkSeconds) / it : 0.0, buildSec, allocSec, saveSec);
  jb_printf(&b, "\"memMB\":%.1f,\"memMiB\":", memMB); if (o.memMiB > 0) jb_printf(&b, "%.17g", o.memMiB); else jb_puts(&b, "null");
  jb_printf(&b, ",\"processPeakRssMiB\":%.1f,\"core\":\"%s\",\"threads\":%d,\"threadsRequested\":%lld,\"det\":%lld,\"schedule\":\"%s\",\"checkEvery\":%lld,\"raked\":%s,",
    peakRssMiB(), o.vt->name, o.vt->threads(), o.threadsAsked, o.det, o.checkEvery ? "every" : "host", o.checkEvery, raked ? "true" : "false");
  if (raked && it >= o.maxIter && ex > o.target) jb_puts(&b, "\"note\":\"raked game: target not reached; no convergence guarantee\",");   // as the host (5.20)
  if (o.s537()) {   // 5.37 (S3): only with a 5.37 option, so 5.36 requests keep their bytes
    jb_printf(&b, "\"layout\":\"%s\",\"sums8\":%s", o.layout > 0 ? "compact" : "full", o.sums8 > 0 ? "true" : "false");
    storageFields(o, g, b);
    if (!o.ckpt.empty()) {
      jb_puts(&b, ",\"checkpoint\":{\"file\":"); jb_str(&b, o.ckpt.c_str());
      jb_printf(&b, ",\"every\":%lld,\"written\":%d,\"lastIteration\":%d,\"seconds\":%.3f", o.ckptEvery, L.written, L.lastCk, L.ckSeconds);
      if (L.ckErr.empty()) { uint64_t cb = 0; const std::string cs = emsha::fileHex(o.ckpt.c_str(), &cb); jb_printf(&b, ",\"bytes\":%llu,\"sha256\":\"%s\"", (unsigned long long)cb, cs.c_str()); }
      else { jb_puts(&b, ",\"error\":"); jb_str(&b, L.ckErr.c_str()); }
      jb_putc(&b, '}');
    }
    if (resumedAt > 0) jb_printf(&b, ",\"resumedFrom\":{\"iterations\":%d,\"sha256\":\"%s\"}", resumedAt, resumeSha.c_str());
    jb_putc(&b, ',');
  }
  jb_printf(&b, "\"checks\":[%s],\"stats\":", L.checks.c_str()); o.vt->stats(g, &b);
  jb_printf(&b, ",\"solution\":{\"bytes\":%llu,\"sha256\":\"%s\"},\"build\":\"%s\",\"version\":\"%s\"}", (unsigned long long)bytes, fileSha.c_str(), EM_BUILD_ID, EM_VERSION);
  o.vt->free_game(g);
  std::printf("%.*s\n", (int)b.n, b.s); jb_free(&b);
  if (!L.ckErr.empty()) { std::fprintf(stderr, "error: cannot write the checkpoint '%s': %s. The solution was saved.\n", o.ckpt.c_str(), L.ckErr.c_str()); return 4; }
  return 0;
}

static int node(int argc, char **argv) {
  if (argc < 4) return usage("--hu-node needs out.husol and request.json");
  Opts o; if (int rc = parseOpts(argc, argv, 4, {"precision", "threads", "core", "memMiB", "det"}, o)) return rc;
  bool ok = false; const std::string rq = readText(argv[3], ok);
  if (!ok) { std::fprintf(stderr, "error: cannot read %s\n", argv[3]); return 2; }
  char err[512] = "";
  JV *v = json_parse(rq.data(), rq.size(), err, sizeof err);
  if (!v) { std::fprintf(stderr, "error 400: %s\n", err); return 1; }
  // the host's path_from (server.c /api/node): at most 64 integer action indices 0-255; no path = the root
  int pth[64], n = 0; { const JV *a = jget(v, "path");
    if (a && a->type == J_ARR) { if (a->n > 64) n = -1; else for (int i = 0; i < a->n; i++) { int x; if (em_jv_int(a->items[i], 0, 255, &x) != EM_NUM_OK) { n = -1; break; } pth[n++] = x; } } }
  json_free(v);
  if (n < 0) { std::fprintf(stderr, "error 400: path must be an array of at most 64 integer action indices (0-255)\n"); return 1; }
  startCore(o);
  int rc = 0; Game *g = loadSolution(o, argv[2], false, rc); if (!g) return rc;
  JB b; jb_init(&b);
  const int good = o.vt->node_info(g, pth, n, 1, &b, err, sizeof err);
  o.vt->free_game(g);
  if (!good) { jb_free(&b); std::fprintf(stderr, "error 400: %s\n", err); return 1; }
  std::printf("%.*s\n", (int)b.n, b.s); jb_free(&b); return 0;
}

static int check64(int argc, char **argv) {
  if (argc < 3) return usage("--hu-check64 needs out.husol");
  Opts o; if (int rc = parseOpts(argc, argv, 3, {"threads", "core", "memMiB"}, o)) return rc;
  startCore(o);
  int rc = 0; Game *g = loadSolution(o, argv[2], true, rc); if (!g) return rc;
  JB b; jb_init(&b); o.vt->check64(g, &b); o.vt->free_game(g);
  std::printf("%.*s\n", (int)b.n, b.s); jb_free(&b); return 0;
}
#endif

inline int run(int argc, char **argv) {
#ifdef EM_HU536
  if (!std::strcmp(argv[1], "--hu-estimate")) return estimate(argc, argv);
  if (!std::strcmp(argv[1], "--hu-solve")) return solve(argc, argv);
  if (!std::strcmp(argv[1], "--hu-node")) return node(argc, argv);
  return check64(argc, argv);
#else
  (void)argc; std::fprintf(stderr, "error: %s: this mwcli was built without the heads-up solver (build with source/native/build.sh)\n", argv[1]); return 2;
#endif
}
}   // namespace hu536
#endif
