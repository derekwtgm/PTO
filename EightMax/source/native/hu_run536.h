// EightMax 5.36: the heads-up DCFR solve schedule and the core choice, shared by the desktop host (server.c:
// /api/solve, flop reports) and mwcli (--hu-solve), so the two cannot diverge. The loop and next_check are the
// 5.35 server.c code (run_iterations, next_check, cpu_has_avx2) moved here unchanged; the host-specific parts
// (stop flag, process memory limit, the game mutex, the progress fields, the GPU status) are hooks.
// Plain C, included by C (server.c) and C++ (mwcli.cpp). Every function is static.
#ifndef EM_HU_RUN536_H
#define EM_HU_RUN536_H
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include "solver.h"

typedef struct EmHuRunHooks {
  void *ctx;
  double (*now)(void *ctx);                    // monotonic seconds (host: now_s)
  int (*stop)(void *ctx);                      // nonzero: stop now (host: JOB_STOP); NULL = never
  int (*over_memory)(void *ctx);               // nonzero: give up (host: process memory limit; sets its error); NULL = never
  void (*lock)(void *ctx);                     // around solver calls (host: GAME_MU); NULL = none
  void (*unlock)(void *ctx);
  void (*locked_tick)(void *ctx, Game *g);     // inside the lock after each block of iterations (host: GPU status)
  void (*progress)(void *ctx, int it, int due, double ex, double chips, double t0);   // after the unlock (host: STATE_MU fields)
  void (*checked)(void *ctx, int it, double ex, double chips, double checkSeconds, double iterSeconds, int nextCheck);   // after each check (mwcli log)
  void (*pause)(void *ctx);                    // between blocks (host: sleep_ms(1)); NULL = none
  int checkEvery;                              // 0: the host schedule (em_hu_next_check); k > 0: a check every k iterations
  int firstCheck;                              // 5.37 (mwcli resume=): > 0: the first check at this iteration; 0 (the host): as 5.36
} EmHuRunHooks;

// Exploitability checks cost about as much as an iteration, so they are scheduled: after two checks the
// decay rate predicts when the target will be reached and the next check lands there (no wasted
// iterations past the target), with checks kept to a small share of the time otherwise.
static int em_hu_next_check(int it, double ex, int it0, double ex0, double target, double checkCost, double iterCost) {
  if (iterCost <= 0) iterCost = 1e-3;
  const double r = checkCost / iterCost;
  int gapMin = (int)(12 * r + 0.999); if (gapMin < 3) gapMin = 3;             // checks <= ~8% of the time
  // but at least one every ~8 s, and at most +50% iterations per check: early decay rates under-predict
  // how fast the solve speeds up, so long jumps would overshoot the target
  int gapMax = (int)(8.0 / iterCost); if (gapMax > it / 2) gapMax = it / 2;
  if (gapMax > 400) gapMax = 400;
  if (gapMax < gapMin) gapMax = gapMin;
  int gap = gapMin;
  if (it0 > 0 && ex0 > ex && ex > target && it > it0) {
    const double k = log(ex0 / ex) / log((double)it / it0);   // ex ~ it^-k
    if (k > 0.2) {
      double pred = it * pow(ex / target, 1.0 / k);
      // a slow decay or a tiny target can predict billions of iterations; clamp before converting to int
      if (!(pred < (double)it + 1e6)) pred = (double)it + 1e6;
      int want = (int)ceil(pred) - it;
      int lo = gapMin / 4; if (lo < 1) lo = 1;
      gap = want < lo ? lo : want > gapMax ? gapMax : want;
    }
  }
  return it + gap;
}

// iterate g until target/maxIter/stop; returns 1 when the exploitability in *exOut / *chipsOut was measured at the
// final iteration (5.35 run_iterations). Stops at the first check with ex <= target at 10 or more iterations, or at
// maxIter (always a check). Never stopped by the clock: the clock only decides where the checks fall (checkEvery 0)
// and how many iterations run between two looks at the stop flag.
static int em_hu_run_iterations(const SolverVT *vt, Game *g, double target, int maxIter, const EmHuRunHooks *h, double *exOut, double *chipsOut) {
  const int every = h->checkEvery > 0 ? h->checkEvery : 0;
  double t0 = h->now(h->ctx), checkCost = 0, iterCost = 0, ex = -1, chips = 0, lastEx = -1; int lastIt = 0, nextCheck = h->firstCheck > 0 ? h->firstCheck : every ? every : 3;
  for (;;) {
    if (h->stop && h->stop(h->ctx)) break;
    if (h->over_memory && h->over_memory(h->ctx)) return 0;
    if (h->lock) h->lock(h->ctx);
    double cs = h->now(h->ctx); const int itStart = vt->iterations(g);
    do { vt->iterate(g); } while (h->now(h->ctx) - cs < 0.25 && vt->iterations(g) < maxIter && vt->iterations(g) < nextCheck);
    int it = vt->iterations(g);
    if (it > itStart) { const double c = (h->now(h->ctx) - cs) / (it - itStart); iterCost = iterCost > 0 ? 0.7 * iterCost + 0.3 * c : c; }
    if (h->locked_tick) h->locked_tick(h->ctx, g);
    int due = it >= maxIter || it >= nextCheck;
    if (due) {
      double c0 = h->now(h->ctx);
      vt->exploit(g, &ex, &chips); checkCost = h->now(h->ctx) - c0;
      nextCheck = every ? it + every : em_hu_next_check(it, ex, lastIt, lastEx, target, checkCost, iterCost);
      lastIt = it; lastEx = ex;
      if (h->checked) h->checked(h->ctx, it, ex, chips, checkCost, iterCost, nextCheck);
    }
    if (h->unlock) h->unlock(h->ctx);
    if (h->progress) h->progress(h->ctx, it, due, ex, chips, t0);
    if ((due && ex <= target && it >= 10) || it >= maxIter) { *exOut = ex; *chipsOut = chips; return due; }
    if (h->pause) h->pause(h->ctx);
  }
  return 0;
}

// The host's automatic core: the Windows host (built with EM_DUAL) runs AVX2 when the processor has AVX2 and FMA, else
// SSE; the Linux host runs gen. 5.37: both hosts also link the other cores, chosen by EIGHTMAX_HU_CORE (below).
static int em_hu_cpu_has_avx2(void) {
#if defined(__x86_64__) || defined(_M_X64)
  __builtin_cpu_init();
  return __builtin_cpu_supports("avx2") && __builtin_cpu_supports("fma");
#else
  return 0;
#endif
}
static const SolverVT *em_hu_host_core(void) {
#ifdef EM_DUAL
  return em_hu_cpu_has_avx2() ? solver_vt_avx2() : solver_vt_sse();
#else
  return solver_vt_gen();
#endif
}

// 5.37: the desktop host's core override, environment variable EIGHTMAX_HU_CORE=gen|avx2|auto. Unset, empty or auto:
// em_hu_host_core() above, unchanged. gen: the generic x86-64 core (solver.c built with -O3 -march=x86-64 -DSFX=gen,
// no FMA), the Linux host's core; the 5.37 Windows programs link it too, so both hosts can run the same core. avx2:
// the AVX2+FMA core (refused when the processor lacks AVX2 or FMA). Anything else is refused: NULL, with the reason
// in *why; the host then does not start (never a silent substitute). mwcli is not affected (it has core=).
static const SolverVT *em_hu_host_core_env(const char **why) {
  const char *v = getenv("EIGHTMAX_HU_CORE");
  *why = 0;
  if (!v || !*v || !strcmp(v, "auto")) return em_hu_host_core();
  if (!strcmp(v, "gen")) return solver_vt_gen();
  if (!strcmp(v, "avx2")) {
    if (em_hu_cpu_has_avx2()) return solver_vt_avx2();
    *why = "EIGHTMAX_HU_CORE=avx2: this processor lacks AVX2 or FMA"; return 0;
  }
  *why = "EIGHTMAX_HU_CORE must be gen, avx2 or auto"; return 0;
}
#endif
