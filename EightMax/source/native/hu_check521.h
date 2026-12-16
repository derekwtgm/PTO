// EightMax 5.21 (fix 4): a full-precision check of the heads-up solver's root values.
//
// Included once into solver.c (each instruction-set build has its own copy). The solver trains and evaluates in
// float32; this file evaluates the STORED average strategy (the same strategy s_exploit scores) in double: double
// reach, double values, double normalisation of the strategy sums, double terminal payoffs from the tree's chip
// amounts. It is single-threaded, CPU only (a GPU-trained tree is synchronised first), and changes nothing: no
// training state, no save, no value that any other route reports. It returns the four root values of s_exploit
// (best response and policy value of each player, chips times Z) so that the exploitability can be recomputed with
// the formula of s_exploit, and for a game without ICM and without rake the interval [-BR1, BR0] that contains the
// game value for every strategy profile (the agreement rule A1 of validation/5.21/plan.json).
#ifndef EM_HU_CHECK521
#define EM_HU_CHECK521
typedef struct { const Game *g; f64 *buf; int N, A, D; } C64;
static f64 *c64_ro(C64 *c, int d) { return c->buf + (size_t)d * (size_t)(c->A + 3) * c->N; }
static f64 *c64_tmp(C64 *c, int d) { return c64_ro(c, d) + c->N; }
static f64 *c64_st(C64 *c, int d) { return c64_ro(c, d) + 2 * (size_t)c->N; }
static f64 *c64_acc(C64 *c, int d) { return c64_ro(c, d) + (size_t)(c->A + 2) * c->N; }
static void c64_compat(const Game *g, int p, const f64 *ro, f64 *out, f64 pay) {
  const int o = 1 - p, nO = g->N[o], nP = g->N[p]; const i32 *woff = g->WOFF[o], *wdat = g->WDAT[o], *same = g->SAME[p];
  f64 cs[52], tot = 0; for (int c = 0; c < nO; c++) tot += ro[c];
  for (int k = 0; k < 52; k++) { f64 a = 0; for (int q = woff[k]; q < woff[k + 1]; q++) a += ro[wdat[q]]; cs[k] = a; }
  for (int h = 0; h < nP; h++) { const int k = same[h]; out[h] = pay * (tot - cs[g->L1[p][h]] - cs[g->L2[p][h]] + (k >= 0 ? ro[k] : 0)); }
}
// out = pw * (mass beaten) + pl * (mass lost to) + ut * (compatible mass on this board), by direct sweeps in double
static void c64_showdown(const Game *g, int bid, int p, const f64 *ro, f64 *out, f64 pw, f64 pl, f64 ut) {
  const int o = 1 - p; const Board *B = &g->boards[bid]; const int mP = B->m[p], mO = B->m[o], nP = g->N[p];
  const u16 *ordP = B->ord[p], *ordO = B->ord[o], *lt = B->lt[p], *le = B->le[p];
  for (int h = 0; h < nP; h++) out[h] = 0;
  f64 cw[52], cl[52], tw = 0, tl = 0; memset(cw, 0, sizeof cw); memset(cl, 0, sizeof cl);
  int j = 0;
  for (int i = 0; i < mP; i++) {   // beaten: ascending
    while (j < lt[i]) { const int c = ordO[j++]; const f64 r = ro[c]; tw += r; cw[g->L1[o][c]] += r; cw[g->L2[o][c]] += r; }
    const int h = ordP[i]; out[h] = pw * (tw - cw[g->L1[p][h]] - cw[g->L2[p][h]]);
  }
  int k = mO - 1;
  for (int i = mP - 1; i >= 0; i--) {   // lost to: descending
    while (k >= le[i]) { const int c = ordO[k--]; const f64 r = ro[c]; tl += r; cl[g->L1[o][c]] += r; cl[g->L2[o][c]] += r; }
    const int h = ordP[i]; out[h] += pl * (tl - cl[g->L1[p][h]] - cl[g->L2[p][h]]);
  }
  if (ut != 0) {
    f64 cs[52], tot = 0; memset(cs, 0, sizeof cs);
    for (int q = 0; q < mO; q++) { const int c = ordO[q]; const f64 r = ro[c]; tot += r; cs[g->L1[o][c]] += r; cs[g->L2[o][c]] += r; }
    for (int i = 0; i < mP; i++) { const int h = ordP[i], q = g->SAME[p][h]; out[h] += ut * (tot - cs[g->L1[p][h]] - cs[g->L2[p][h]] + (q >= 0 ? ro[q] : 0)); }
  }
}
static void c64_allin(C64 *c, int d, int node, int p, const f64 *ro, f64 *out, f64 pw, f64 pl, f64 ut) {
  const Game *g = c->g; const Runout *R = &g->run[g->NX[node]]; const int nP = g->N[p]; f64 *t = c64_acc(c, d);
  for (int h = 0; h < nP; h++) out[h] = 0;
  for (int k = 0; k < R->n; k++) { c64_showdown(g, R->ids[k], p, ro, t, pw, pl, ut); for (int h = 0; h < nP; h++) out[h] += t[h]; }
  for (int h = 0; h < nP; h++) out[h] *= (f64)R->w;
}
static f64 c64_icmU(const Game *g, int p, f64 x) {
  const int n = g->cfg.icmN; f64 f = (x - g->cfg.icmX0) / g->cfg.icmDx; if (!(f > 0)) f = 0; if (f > n - 1) f = n - 1;
  int i = (int)f; if (i > n - 2) i = n - 2; const f64 w = f - i; const float *u = g->cfg.icmU[p];
  return (f64)u[i] + ((f64)u[i + 1] - (f64)u[i]) * w;
}
static void c64_terminal(C64 *c, int d, int node, int p, const f64 *ro, f64 *out) {
  const Game *g = c->g; const int ty = g->TY[node]; const f64 P0H = g->P0H, c0 = g->NC0[node], c1 = g->NC1[node];
  if (g->cfg.icm) {
    const f64 pot = (f64)g->P0 + c0 + c1, xl = g->cfg.icmB0 - c0, xw = xl + pot;
    if (ty == T_FOLD) { c64_compat(g, p, ro, out, c64_icmU(g, p, g->PL[node] == 0 ? xl : xw)); return; }
    const f64 uw = c64_icmU(g, p, p == 0 ? xw : xl), ul = c64_icmU(g, p, p == 0 ? xl : xw), ut = c64_icmU(g, p, xl + 0.5 * pot);
    if (ty == T_SHOW) c64_showdown(g, g->NX[node], p, ro, out, uw - ut, ul - ut, ut); else c64_allin(c, d, node, p, ro, out, uw - ut, ul - ut, ut);
    return;
  }
  if (g->rake) {
    const f64 R = g->RK[node];
    if (ty == T_FOLD) { const int f = g->PL[node]; const f64 cf = f == 0 ? c0 : c1; c64_compat(g, p, ro, out, f == p ? -(P0H + cf) : P0H + cf - R); return; }
    const f64 pw = P0H + c0 - 0.5 * R, pl = -(P0H + c0) + 0.5 * R, ut = -0.5 * R;
    if (ty == T_SHOW) c64_showdown(g, g->NX[node], p, ro, out, pw, pl, ut); else c64_allin(c, d, node, p, ro, out, pw, pl, ut);
    return;
  }
  if (ty == T_FOLD) { const int f = g->PL[node]; const f64 cf = f == 0 ? c0 : c1; c64_compat(g, p, ro, out, (f == p ? -1.0 : 1.0) * (P0H + cf)); }
  else if (ty == T_SHOW) { const f64 pay = P0H + c0; c64_showdown(g, g->NX[node], p, ro, out, pay, -pay, 0); }
  else { const f64 pay = P0H + c0; c64_allin(c, d, node, p, ro, out, pay, -pay, 0); }
}
// the stored average strategy of a decision node, normalised in double (a lock is used as the solver uses it)
static void c64_avg(const Game *g, int node, f64 *dst) {
  const int q = g->PL[node], nA = g->NN[node], nq = g->N[q]; const i64 off = g->DO[node];
  if (g->LOCK[node]) { for (int i = 0; i < nA * nq; i++) dst[i] = g->LOCK[node][i]; return; }
  const f64 sc = g->comp ? (f64)g->SSC[node] : 1.0;
  if (g->compact || g->s8) {   // 5.37: the sums in the full layout (each stored value exact in float32), same arithmetic
    f32 *full = (f32 *)malloc(sizeof(f32) * (size_t)(nA * nq)); sumsFull(g, node, full);
    for (int h = 0; h < nq; h++) {
      f64 s = 0; for (int a = 0; a < nA; a++) s += (f64)full[a * nq + h] * sc;
      for (int a = 0; a < nA; a++) { const f64 x = (f64)full[a * nq + h] * sc; dst[a * nq + h] = s > 0 ? x / s : 1.0 / nA; }
    }
    free(full); return;
  }
  for (int h = 0; h < nq; h++) {
    f64 s = 0; for (int a = 0; a < nA; a++) s += (g->comp ? (f64)g->S16[off + (i64)a * nq + h] : (f64)g->S32[off + (i64)a * nq + h]) * sc;
    for (int a = 0; a < nA; a++) { const f64 x = (g->comp ? (f64)g->S16[off + (i64)a * nq + h] : (f64)g->S32[off + (i64)a * nq + h]) * sc; dst[a * nq + h] = s > 0 ? x / s : 1.0 / nA; }
  }
}
static void c64_eval(C64 *c, int node, int p, const f64 *ro, f64 *out, int d, int br) {
  const Game *g = c->g; const int ty = g->TY[node], nP = g->N[p];
  if (ty >= T_FOLD) { c64_terminal(c, d, node, p, ro, out); return; }
  if (ty == T_CHANCE) {
    const int o = 1 - p, nO = g->N[o], nc = g->NN[node], s = g->CS[node]; const f64 w = g->ST[node] == 0 ? 1.0 / 45.0 : 1.0 / 44.0;
    f64 *r2 = c64_ro(c, d + 1), *tmp = c64_tmp(c, d), *acc = c64_acc(c, d);
    for (int h = 0; h < nP; h++) acc[h] = 0;
    for (int k = 0; k < nc; k++) {
      const int card = g->CHC[s + k]; if (g->CHP[s + k]) continue;   // an equivalent card: added with its canonical card
      memcpy(r2, ro, sizeof(f64) * (size_t)nO);
      for (int q = g->WOFF[o][card]; q < g->WOFF[o][card + 1]; q++) r2[g->WDAT[o][q]] = 0;
      c64_eval(c, g->CHN[s + k], p, r2, tmp, d + 1, br);
      for (int q = g->WOFF[p][card]; q < g->WOFF[p][card + 1]; q++) tmp[g->WDAT[p][q]] = 0;
      for (int h = 0; h < nP; h++) acc[h] += tmp[h];
      const int child = g->CHN[s + k];
      for (int k2 = k + 1; k2 < nc; k2++) if (g->CHP[s + k2] && g->CHN[s + k2] == child) { const i16 *ph = g->PH[g->CHP[s + k2]][p]; for (int h = 0; h < nP; h++) acc[h] += tmp[ph[h]]; }
    }
    for (int h = 0; h < nP; h++) out[h] = acc[h] * w;
    return;
  }
  const int q = g->PL[node], nA = g->NN[node], s0 = g->CS[node], nq = g->N[q];
  f64 *st = c64_st(c, d), *tmp = c64_tmp(c, d);
  c64_avg(g, node, st);
  if (q == p) {
    const int useMax = br && !g->LOCK[node];
    for (int a = 0; a < nA; a++) {
      c64_eval(c, g->CHN[s0 + a], p, ro, tmp, d + 1, br);
      if (useMax) { if (a == 0) for (int h = 0; h < nP; h++) out[h] = tmp[h]; else for (int h = 0; h < nP; h++) out[h] = tmp[h] > out[h] ? tmp[h] : out[h]; }
      else { const f64 *s = st + a * nq; if (a == 0) for (int h = 0; h < nP; h++) out[h] = s[h] * tmp[h]; else for (int h = 0; h < nP; h++) out[h] += s[h] * tmp[h]; }
    }
  } else {
    f64 *rq = c64_ro(c, d + 1);
    for (int h = 0; h < nP; h++) out[h] = 0;
    for (int a = 0; a < nA; a++) {
      const f64 *s = st + a * nq; f64 any = 0;
      for (int h = 0; h < nq; h++) { const f64 v = ro[h] * s[h]; rq[h] = v; any += v; }
      if (any == 0) continue;
      c64_eval(c, g->CHN[s0 + a], p, rq, tmp, d + 1, br);
      for (int h = 0; h < nP; h++) out[h] += tmp[h];
    }
  }
}
// v[0..3] = b0, b1, v0, v1 (chips times Z, as evalRoot); returns 0 when there is nothing to check
static int s_check64(Game *g, f64 v[4]) {
  if (!g->allocated) return 0;
  if (g->gs && !gpu_sync(g)) gpu_fallback(g, gpu_error());
  C64 c = { g, NULL, g->maxN > 0 ? g->maxN : 1, g->maxA > 0 ? g->maxA : 1, g->maxDepth + 6 };
  c.buf = (f64 *)calloc((size_t)c.D * (size_t)(c.A + 3) * (size_t)c.N, sizeof(f64));
  f64 *out = (f64 *)calloc((size_t)c.N, sizeof(f64)), *w[2];
  w[0] = (f64 *)calloc((size_t)c.N, sizeof(f64)); w[1] = (f64 *)calloc((size_t)c.N, sizeof(f64));
  if (!c.buf || !out || !w[0] || !w[1]) { free(c.buf); free(out); free(w[0]); free(w[1]); return 0; }
  for (int p = 0; p < 2; p++) for (int h = 0; h < g->N[p]; h++) w[p][h] = g->W[p][h];
  for (int br = 1, k = 0; br >= 0; br--) for (int p = 0; p < 2; p++, k++) {
    c64_eval(&c, 0, p, w[1 - p], out, 0, br);
    f64 s = 0; for (int h = 0; h < g->N[p]; h++) s += w[p][h] * out[h]; v[k] = s;
  }
  free(c.buf); free(out); free(w[0]); free(w[1]);
  return 1;
}
// the same quantities as s_exploit, from the double values; JSON for the host route /api/check64
static void s_check64_json(Game *g, JB *o) {
  f64 v[4]; double pct = -1, chips = -1;
  s_exploit(g, &pct, &chips);   // the float32 figure every other route reports, for comparison
  if (!s_check64(g, v)) { jb_puts(o, "null"); return; }
  const f64 Z = g->Z, b0 = v[0], b1 = v[1], v0 = v[2], v1 = v[3]; f64 e, p64;
  if (g->cfg.icm || g->rake) {
    e = ((b0 - v0) + (b1 - v1)) / 2 / Z;
    if (g->rake) p64 = e / g->P0 * 100;
    else { f64 sc = c64_icmU(g, 0, g->cfg.icmB0 + g->P0) - c64_icmU(g, 0, g->cfg.icmB0); if (!(sc > 1e-9)) sc = 1e-9; p64 = e / sc * 100; }
  } else { e = (b0 / Z + b1 / Z) / 2; p64 = e / g->P0 * 100; }
  jb_printf(o, "{\"iterations\":%d,\"float32\":{\"pct\":%.17g,\"chips\":%.17g},\"double\":{\"pct\":%.17g,\"chips\":%.17g,\"br\":[%.17g,%.17g],\"v\":[%.17g,%.17g]",
    g->t, pct, chips, p64, e, b0 / Z, b1 / Z, v0 / Z, v1 / Z);
  if (!g->cfg.icm && !g->rake) jb_printf(o, ",\"interval\":[%.17g,%.17g]", -b1 / Z, b0 / Z);
  jb_printf(o, "},\"differencePct\":%.17g,\"zeroSum\":%s,\"build\":\"%s\"}", pct - p64, !g->cfg.icm && !g->rake ? "true" : "false", STR(SFX));
}
#endif
