// EightMax 5.36 (package S2): the desktop host's heads-up solve, outside the HTTP server, so that 5.35 and 5.36 can be
// compared without starting the host. hu_host_check536.sh compiles this file twice:
//   OLD: with the run_iterations / next_check text cut from the 5.35 server.c and the 5.35 solver.c
//   NEW: with the run_iterations text (hooks) cut from the 5.36 server.c, hu_run536.h and the 5.36 solver.c
// Both call the host's own code through the host's names (VT, JOB_STOP, GAME_MU, P_*, now_s, sleep_ms). A fake clock
// (each iteration 0.05 s, each check 0.03 s) makes the check schedule a function of the iterations only, so the
// two builds must print the same checks, the same final figures, the same solution file and the same node JSON.
// usage: hu_host_check cfg.json core(gen|sse|avx2) threads target maxIter out.husol node-root.json node-path0.json [real]
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <pthread.h>
#include <time.h>
#include <stdatomic.h>
#include "solver.h"
#include "json.h"
#ifndef OLD535
#include "hu_run536.h"
#endif
static const SolverVT *VT;            // the host's global (server.c)
static const SolverVT *REAL; static SolverVT WRAP;
static double FAKE = 0; static int FAKE_CLOCK = 1;
static double now_s(void) {
  if (FAKE_CLOCK) return FAKE;
  struct timespec ts; clock_gettime(CLOCK_MONOTONIC, &ts); return (double)ts.tv_sec + ts.tv_nsec * 1e-9;
}
static void sleep_ms(int ms) { (void)ms; }
static _Atomic int JOB_STOP = 0;
static long PROCESS_LIMIT_MIB = 1L << 30;
static double resident_mib(void) { return 0; }
static pthread_mutex_t GAME_MU = PTHREAD_MUTEX_INITIALIZER, STATE_MU = PTHREAD_MUTEX_INITIALIZER;
static char P_ERR[512];
static void set_err(const char *m) { snprintf(P_ERR, sizeof P_ERR, "%s", m); }
static int P_IT = 0, R_CUR_IT = 0; static double P_EX = -1, P_ELAPSED = 0, P_CHIPS = 0, R_CUR_EX = -1; static char P_GPU[1024];
static void w_iterate(Game *g) { REAL->iterate(g); FAKE += 0.05; }
static void w_exploit(Game *g, double *pct, double *chips) {
  REAL->exploit(g, pct, chips); FAKE += 0.03;
  printf("check it=%d pct=%.17g chips=%.17g\n", REAL->iterations(g), *pct, *chips);
}
#include SCHED_INC   /* the host's own text: run_iterations (and its hooks / next_check), cut from server.c */
static char *slurp(const char *f) {
  FILE *fp = fopen(f, "rb"); if (!fp) return NULL; fseek(fp, 0, SEEK_END); long n = ftell(fp); fseek(fp, 0, SEEK_SET);
  char *b = (char *)malloc((size_t)n + 1); if (fread(b, 1, (size_t)n, fp) != (size_t)n) { fclose(fp); free(b); return NULL; } b[n] = 0; fclose(fp); return b;
}
static int node_to(Game *g, const int *path, int n, const char *file) {
  JB b; jb_init(&b); char err[512] = "";
  if (!VT->node_info(g, path, n, 1, &b, err, sizeof err)) { fprintf(stderr, "node: %s\n", err); jb_free(&b); return 0; }
  FILE *f = fopen(file, "wb"); fwrite(b.s, 1, b.n, f); fclose(f); jb_free(&b); return 1;
}
int main(int argc, char **argv) {
  if (argc < 9) { fprintf(stderr, "usage: hu_host_check cfg.json gen|sse|avx2 threads target maxIter out.husol node-root.json node-path0.json [real]\n"); return 2; }
  FAKE_CLOCK = !(argc > 9 && !strcmp(argv[9], "real"));
  REAL = !strcmp(argv[2], "avx2") ? solver_vt_avx2() : !strcmp(argv[2], "sse") ? solver_vt_sse() : solver_vt_gen();
  REAL->init(atoi(argv[3]));
  WRAP = *REAL; WRAP.iterate = w_iterate; WRAP.exploit = w_exploit; VT = &WRAP;
  char *cfgText = slurp(argv[1]); if (!cfgText) { fprintf(stderr, "cannot read cfg\n"); return 2; }
  GameCfg cfg; char err[512] = "";
  if (!solver_parse_cfg(cfgText, &cfg, err, sizeof err)) { fprintf(stderr, "cfg: %s\n", err); return 1; }
  Game *g = VT->build(&cfg, err, sizeof err); if (!g) { fprintf(stderr, "build: %s\n", err); return 1; }
  if (!VT->alloc(g, err, sizeof err)) { fprintf(stderr, "alloc: %s\n", err); return 1; }
  double ex = -1, chips = 0;
  const int measured = run_iterations(g, atof(argv[4]), atoi(argv[5]), 0, &ex, &chips);
  if (!measured) VT->exploit(g, &ex, &chips);   // as solve_job
  printf("result core=%s threads=%d measured=%d it=%d P_IT=%d pct=%.17g chips=%.17g P_EX=%.17g\n", REAL->name, VT->threads(), measured, VT->iterations(g), P_IT, ex, chips, P_EX);
  if (!VT->save(g, argv[6], cfgText, ex, err, sizeof err)) { fprintf(stderr, "save: %s\n", err); return 4; }
  int p0[1] = { 0 };
  if (!node_to(g, NULL, 0, argv[7]) || !node_to(g, p0, 1, argv[8])) return 1;
  JB c; jb_init(&c); VT->check64(g, &c); printf("check64 %s\n", c.s); jb_free(&c);
  VT->free_game(g); free(cfgText);
  return 0;
}
