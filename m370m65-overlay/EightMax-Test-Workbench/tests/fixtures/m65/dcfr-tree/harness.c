// Scratch harness: build a DCFR tree from a cfg JSON and print node_info for paths read from stdin (one JSON int array per line).
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "solver.h"
#include "json.h"
static char *slurp(const char *f, size_t *n) { FILE *fp = fopen(f, "rb"); if (!fp) return NULL; fseek(fp, 0, SEEK_END); long L = ftell(fp); fseek(fp, 0, SEEK_SET); char *b = malloc(L + 1); *n = fread(b, 1, L, fp); b[*n] = 0; fclose(fp); return b; }
int main(int argc, char **argv) {
  size_t n; char *js = slurp(argv[1], &n); char err[512] = "";
  GameCfg cfg; if (!solver_parse_cfg(js, &cfg, err, sizeof err)) { printf("{\"error\":\"cfg %s\"}\n", err); return 2; }
  const SolverVT *VT = solver_vt_gen(); VT->init(1);
  Game *g = VT->build(&cfg, err, sizeof err); if (!g) { printf("{\"error\":\"build %s\"}\n", err); return 2; }
  if (!VT->alloc(g, err, sizeof err)) { printf("{\"error\":\"alloc %s\"}\n", err); return 2; }
  char line[65536]; int path[512];
  while (fgets(line, sizeof line, stdin)) {
    int np = 0; char *p = line; while (*p && *p != '[') p++; if (*p) p++;
    while (*p && *p != ']') { char *e; long v = strtol(p, &e, 10); if (e == p) { p++; continue; } path[np++] = (int)v; p = e; }
    JB o; jb_init(&o);
    if (VT->node_info(g, path, np, argc > 2 ? atoi(argv[2]) : 0, &o, err, sizeof err)) printf("%s\n", o.s); else printf("{\"error\":\"%s\"}\n", err);
    jb_free(&o); fflush(stdout);
  }
  return 0;
}
