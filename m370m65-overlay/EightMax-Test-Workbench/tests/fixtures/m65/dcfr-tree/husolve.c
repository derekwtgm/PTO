// SCRATCH harness (package T verification only, NOT the S2 verbs): --hu-estimate / --hu-solve / --hu-node / --hu-check64 with the
// interface of design 7.1, linked against solver.c of the 5.36 source tree. Not committed; results made with it are labelled.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include "solver.h"
#include "json.h"
static char *slurp(const char *f) { FILE *fp = fopen(f, "rb"); if (!fp) return NULL; fseek(fp, 0, SEEK_END); long L = ftell(fp); fseek(fp, 0, SEEK_SET); char *b = malloc(L + 1); size_t n = fread(b, 1, L, fp); b[n] = 0; fclose(fp); return b; }
static const char *arg(int argc, char **argv, const char *k, const char *d) { size_t n = strlen(k); for (int i = 1; i < argc; i++) if (!strncmp(argv[i], k, n) && argv[i][n] == '=') return argv[i] + n + 1; return d; }
static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec + t.tv_nsec / 1e9; }
int main(int argc, char **argv) {
  char err[512] = ""; const SolverVT *VT = solver_vt_gen();
  if (argc < 3) { fprintf(stderr, "usage\n"); return 2; }
  if (!strcmp(argv[1], "--hu-estimate") || !strcmp(argv[1], "--hu-solve")) {
    char *js = slurp(argv[2]); if (!js) { fprintf(stderr, "cfg unreadable\n"); return 2; }
    GameCfg cfg; if (!solver_parse_cfg(js, &cfg, err, sizeof err)) { fprintf(stderr, "%s\n", err); return 1; }
    int th = atoi(arg(argc, argv, "threads", "1")); VT->init(th > 0 ? th : 1);
    Game *g = VT->build(&cfg, err, sizeof err); if (!g) { fprintf(stderr, "%s\n", err); return 1; }
    JB o; jb_init(&o);
    if (!strcmp(argv[1], "--hu-estimate")) { jb_puts(&o, "{\"format\":\"eightmax-hu-estimate\",\"stats\":"); VT->stats(g, &o); jb_puts(&o, ",\"core\":\"gen\",\"harness\":\"scratch\"}"); printf("%s\n", o.s); return 0; }
    if (argc < 4) return 2;
    if (!VT->alloc(g, err, sizeof err)) { fprintf(stderr, "%s\n", err); return 1; }
    double target = atof(arg(argc, argv, "target", "0.5")); int maxIter = atoi(arg(argc, argv, "maxIter", "1000")), every = atoi(arg(argc, argv, "checkEvery", "10"));
    double t0 = now(), ex = -1, chips = -1; int it = 0, reached = 0;
    while (it < maxIter) { VT->iterate(g); it++; if (it % every == 0 || it == maxIter) { VT->exploit(g, &ex, &chips); if (it >= 10 && ex <= target) { reached = 1; break; } } }
    if (ex < 0) VT->exploit(g, &ex, &chips);
    if (!VT->save(g, argv[3], js, ex, err, sizeof err)) { fprintf(stderr, "%s\n", err); return 4; }
    jb_printf(&o, "{\"format\":\"eightmax-hu-solve\",\"iterations\":%d,\"exploitabilityPct\":", VT->iterations(g)); jb_num(&o, ex, 6);
    jb_puts(&o, ",\"exploitabilityChips\":"); jb_num(&o, chips, 6); jb_printf(&o, ",\"targetReached\":%s,\"seconds\":", reached ? "true" : "false"); jb_num(&o, now() - t0, 2);
    jb_puts(&o, ",\"memMB\":"); jb_num(&o, VT->mem_mb(g), 1); jb_printf(&o, ",\"core\":\"gen\",\"threads\":%d,\"harness\":\"scratch\",\"stats\":", VT->threads()); VT->stats(g, &o); jb_putc(&o, '}');
    printf("%s\n", o.s); return 0;
  }
  if (!strcmp(argv[1], "--hu-node") || !strcmp(argv[1], "--hu-check64")) {
    VT->init(1); char *cj = NULL; double ex = 0;
    Game *g = VT->load(argv[2], &cj, &ex, err, sizeof err); if (!g) { fprintf(stderr, "%s\n", err); return 3; }
    JB o; jb_init(&o);
    if (!strcmp(argv[1], "--hu-check64")) { VT->check64(g, &o); printf("%s\n", o.s); return 0; }
    if (argc < 4) return 2;
    char *rq = slurp(argv[3]); int path[512], np = 0; char *p = strchr(rq ? rq : "", '[');
    if (!p) { fprintf(stderr, "bad request\n"); return 2; } p++;
    while (*p && *p != ']') { char *e; long v = strtol(p, &e, 10); if (e == p) { p++; continue; } path[np++] = (int)v; p = e; }
    if (!VT->node_info(g, path, np, 1, &o, err, sizeof err)) { fprintf(stderr, "%s\n", err); return 1; }
    printf("%s\n", o.s); return 0;
  }
  fprintf(stderr, "unknown verb\n"); return 2;
}
