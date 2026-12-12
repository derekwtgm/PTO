// EightMax 5.20: checks of the cash rules cash-5.20-v1 without a command-line surface of their own, for
// mwcli --selftest520 (mwcli_selftest520.hpp). Included at the end of mw.cpp.
//
//   mw_cash520_pots       one terminal of the rule table: Rules::potsRaked on a constructed Rules and betting state
//   mw_cash520_node       the betting state at a path of a base-4 study (actor, price, full raise, actions)
//   mw_cash520_terminals  every terminal of a study: base 4 from its rules; base 1/3 from the JavaScript-built tree,
//                         whose pots are compared with the rule recomputed here. The section-1 invariant at each.
#pragma once
namespace cash520chk {
using es::BS; using es::Rules; using es::LPot; using es::EPS;
struct Bad { std::string why; };
static double num(const JV *v, double d = NAN) { return v && v->type == J_NUM ? v->num : d; }
static void list(JB *o, const int *s, int c, int n) { jb_putc(o, '['); bool first = true; for (int j = 0; j < c; j++) if (s[j] < n) { jb_printf(o, "%s%d", first ? "" : ",", s[j]); first = false; } jb_putc(o, ']'); }
static void dbl(JB *o, double v) { jb_printf(o, "%.17g", v); }
// two pot layouts are the same: amounts bit for bit, seats and masks
static bool same(const LPot *a, int na, const LPot *b, int nb) {
  if (na != nb) return false;
  for (int q = 0; q < na; q++) { if (std::memcmp(&a[q].amount, &b[q].amount, 8) || a[q].count != b[q].count || a[q].mask != b[q].mask || !std::equal(a[q].seat, a[q].seat + a[q].count, b[q].seat)) return false; }
  return true;
}
// Utilities of the seats at a terminal for a score vector (Walker::payoff: ties split a pot, amount / count).
static void award(const LPot *pots, int np, const double *own, const int *score, int n, double *u) {
  for (int p = 0; p < n; p++) u[p] = -own[p];
  for (int q = 0; q < np; q++) {
    double top = -INFINITY; int count = 0; const uint32_t mask = pots[q].mask;
    for (uint32_t x = mask; x; x &= x - 1) { const int e = std::countr_zero(x); const double v = score[e]; if (v > top) { top = v; count = 1; } else if (v == top) count++; }
    if (!count) continue;
    const double share = pots[q].amount / count;
    for (uint32_t x = mask; x; x &= x - 1) { const int e = std::countr_zero(x); if (score[e] == top) u[e] += share; }
  }
}
// The score vectors of the invariant: all tied, each seat alone on top, ascending and descending order.
static std::vector<std::vector<int>> scoreSets(int n) {
  std::vector<std::vector<int>> s; s.push_back(std::vector<int>((size_t)n, 1));
  for (int w = 0; w < n; w++) { std::vector<int> x((size_t)n, 1); x[(size_t)w] = 2; s.push_back(x); }
  std::vector<int> up((size_t)n), down((size_t)n); for (int p = 0; p < n; p++) { up[(size_t)p] = p + 1; down[(size_t)p] = n - p; }
  s.push_back(up); s.push_back(down); return s;
}
struct Tally {
  long long terminals = 0, raked = 0, notRaked = 0, noDrop = 0, capBinds = 0, capFree = 0, capEqual = 0, returned = 0, failures = 0, layerMismatches = 0;
  double worst = 0, worstLayer = 0; std::string first;
  void fail(const std::string &w) { failures++; if (first.empty()) first = w; }
};
// One terminal of a study whose rules are R (rake on or off): the checks of plan C1(c).
static void terminal(const Rules &R, const BS &t, const double *own, double D, Tally &T, const LPot *given = nullptr, int ngiven = -1) {
  const int n = R.n; T.terminals++;
  Rules::RakeTrace tr; LPot pots[24], viaPots[24]; int np = 0;
  if (R.rake.on) {
    np = R.potsRaked(t, pots, &tr); const int nv = R.pots(t, viaPots);
    if (!same(pots, np, viaPots, nv)) T.fail("Rules::pots does not dispatch to Rules::potsRaked");
  } else np = R.pots(t, pots);
  int liveSeats = 0; for (int p = 0; p < n; p++) liveSeats += t.live[p];
  const bool noDrop = R.pre && t.length == 0 && liveSeats == 1;
  const double Rk = R.rake.on && tr.raked ? tr.R : 0.0;
  if (noDrop) { T.noDrop++; if (tr.raked) T.fail("a preflop fold-out was raked"); }
  if (R.rake.on && tr.raked) {
    T.raked++;
    if (!(Rk >= 0) || (R.rake.capped && Rk > R.rake.cap)) T.fail("R outside [0, cap]");
    const double full = R.rake.rate * tr.T;
    if (R.rake.capped) { if (std::fabs(full - R.rake.cap) <= 1e-12 * R.rake.cap) T.capEqual++; else if (full > R.rake.cap) T.capBinds++; else T.capFree++; }
    else T.capFree++;   // no cap: counted as not binding (as tools/cases520.js counts)
    // the excess returned to its owner is never raked: the layers hold T - R plus every returned entry
    double back = 0, sum = 0; bool anyBack = false; for (int i = 0; i < tr.ne; i++) if (tr.returned[i]) { back += tr.amount[i]; anyBack = true; }
    for (int q = 0; q < np; q++) sum += pots[q].amount;
    T.returned += anyBack;
    if (std::fabs(sum - (tr.T - Rk + back)) > 1e-12 * std::max(1.0, tr.T)) T.fail("the layers do not hold T - R plus the returned excess");
  } else T.notRaked++;
  // the JavaScript-built pots (base 1/3) against the rule recomputed here
  if (given) {
    bool same = ngiven == np;
    for (int q = 0; same && q < np; q++) {
      same = given[q].mask == pots[q].mask;
      const double d = std::fabs(given[q].amount - pots[q].amount) / std::max(std::fabs(pots[q].amount), 1e-300);
      T.worstLayer = std::max(T.worstLayer, d); if (d > 1e-12) same = false;
    }
    if (!same) { T.layerMismatches++; if (T.first.empty()) T.first = "the pots of a JavaScript-built terminal differ from the rule"; }
  }
  // the section-1 invariant, with the pots the engine uses
  const LPot *use = given ? given : pots; const int nu = given ? ngiven : np;
  double chips = D; for (int p = 0; p < n; p++) chips += own[p];   // unraked: the scale is every chip of the terminal
  const double tol = 1e-12 * std::max(1.0, R.rake.on && tr.raked ? tr.T : chips);
  for (const auto &sc : scoreSets(n)) {
    double u[8], s = 0; award(use, nu, own, sc.data(), n, u); for (int p = 0; p < n; p++) s += u[p];
    const double d = std::fabs(s - (D - Rk)); T.worst = std::max(T.worst, d);
    if (d > tol) { T.fail("the utilities do not sum to D - R"); break; }
  }
}
static void tallyJson(JB *o, const Tally &T) {
  jb_printf(o, "\"terminals\":%lld,\"raked\":%lld,\"notRaked\":%lld,\"preflopFoldOuts\":%lld,\"capBinds\":%lld,\"capNotBinding\":%lld,\"rateTimesTEqualsCap\":%lld,\"withReturnedExcess\":%lld,\"failures\":%lld,\"layerMismatches\":%lld,\"largestInvariantError\":%.3g,\"largestLayerDifference\":%.3g",
            T.terminals, T.raked, T.notRaked, T.noDrop, T.capBinds, T.capFree, T.capEqual, T.returned, T.failures, T.layerMismatches, T.worst, T.worstLayer);
  if (!T.first.empty()) { jb_puts(o, ",\"firstFailure\":"); jb_str(o, T.first.c_str()); }
}
// Every terminal of a base-1/3 study (the JavaScript-built tree) against the rule recomputed here. prior, folded and
// common name the root's chips; without them prior is 0, nothing is folded, and the common chips are inferred from
// the first terminal (documented in mwcli_selftest520.hpp).
static void tree13v(MW *m, const double *prior, const std::vector<double> *folded, const double *common, Tally &T, std::string &inputs);
static void tree13(MW *m, const JV *pr, const JV *fo, const JV *co, Tally &T, std::string &inputs) {
  double prior[8] = {0}; std::vector<double> folded; double common = 0;
  if (pr && pr->type == J_ARR && pr->n == m->n) for (int p = 0; p < m->n; p++) prior[p] = num(pr->items[p], 0);
  if (fo && fo->type == J_ARR) for (int i = 0; i < fo->n; i++) folded.push_back(num(fo->items[i], 0));
  const bool given = co && co->type == J_NUM; if (given) common = co->num;
  tree13v(m, prior, &folded, given ? &common : nullptr, T, inputs);
}
// 5.27: the same with the inputs as numbers (common null: inferred from the first terminal, as before)
static void tree13v(MW *m, const double *prior, const std::vector<double> *folded, const double *common, Tally &T, std::string &inputs) {
  const int n = m->n;
  // the JavaScript-built tree: a terminal's street is its parent decision's; its live seats are the seats that
  // can win one of its pots
  Rules R; R.n = n; R.pre = m->startLen == 0;
  R.rake.on = m->cash.rake; R.rake.rate = m->cash.rate; R.rake.cap = m->cash.cap; R.rake.capped = m->cash.capped;
  for (int p = 0; p < n; p++) R.ownAnte[p] = R.pre ? m->anteOf[(size_t)p] : 0;
  for (int p = 0; p < n; p++) R.prior[p] = prior[p];
  for (double f : *folded) R.folded.push_back(f);
  std::vector<int> parentLen(m->nodes.size(), m->startLen);
  for (size_t i = 0; i < m->nodes.size(); i++) { const Node &o = m->nodes[i]; if (o.kind == 0) for (int a = 0; a < o.k; a++) parentLen[(size_t)m->children[(size_t)(o.child0 + a)]] = o.len; }
  auto state = [&](const Node &o, size_t i, BS &t, LPot *given, int &ng) {
    const Terminal &x = m->terms[(size_t)o.term]; t = BS{}; t.length = parentLen[i];
    for (int p = 0; p < n; p++) { t.total[p] = x.total[(size_t)p]; t.live[p] = false; }
    ng = (int)x.pots.size(); if (ng > 24) throw Bad{"a terminal has more than 24 pots"};
    for (int k = 0; k < ng; k++) { given[k].amount = x.pots[(size_t)k].amount; given[k].count = (int)x.pots[(size_t)k].eligible.size(); given[k].mask = 0;
      for (int e = 0; e < given[k].count; e++) { const int seat = x.pots[(size_t)k].eligible[(size_t)e]; given[k].seat[e] = seat; given[k].mask |= 1u << seat; t.live[seat] = true; } }
  };
  if (common) { R.common = *common; inputs = "case file"; }
  else {
    // infer the common chips from the first terminal: P = sum of its pots, X = its returned excess, S = its
    // seats' chips; not raked: common = P - S; raked: T - R = P - X gives T, and common = T - (S - X)
    inputs = "inferred (prior 0, nothing folded)";
    for (size_t i = 0; i < m->nodes.size(); i++) if (m->nodes[i].kind == 2) {
      BS t; LPot given[24]; int ng; state(m->nodes[i], i, t, given, ng);
      double P = 0, S = 0; for (int k = 0; k < ng; k++) P += given[k].amount;
      for (int p = 0; p < n; p++) S += R.prior[p] + t.total[p] + R.ownAnte[p];
      for (double f : R.folded) S += f;
      Rules Z = R; Z.common = 0; Rules::RakeTrace tr; LPot tmp[24]; Z.rake.on = true; Z.potsRaked(t, tmp, &tr);
      double X = 0; for (int k = 0; k < tr.ne; k++) if (tr.returned[k]) X += tr.amount[k];
      int liveSeats = 0; for (int p = 0; p < n; p++) liveSeats += t.live[p];
      if (!R.rake.on || (R.pre && t.length == 0 && liveSeats == 1)) R.common = P - S;
      else { const double Y = P - X; double TT = Y / (1 - R.rake.rate); if (R.rake.capped && R.rake.rate * TT > R.rake.cap) TT = Y + R.rake.cap; R.common = TT - (S - X); }
      if (std::fabs(R.common) < 1e-9) R.common = 0;
      break;
    }
  }
  double D = R.common; if (!R.pre) { for (int p = 0; p < n; p++) D += R.prior[p]; for (double f : R.folded) D += f; }
  R.pot0 = D;
  for (size_t i = 0; i < m->nodes.size(); i++) if (m->nodes[i].kind == 2) {
    BS t; LPot given[24]; int ng; state(m->nodes[i], i, t, given, ng);
    double own[8]; for (int p = 0; p < n; p++) own[p] = t.total[p] + m->anteOf[(size_t)p];
    terminal(R, t, own, D, T, given, ng);
  }
}
}

// {"committed":[...],"live":[...],"common":c,"preflopStart":b,"length":L,"rate":r,"cap":c|null,"scores":[...]?}
extern "C" int mw_cash520_pots(const char *json, size_t len, JB *out, char *err, int errlen) {
  using namespace cash520chk;
  JV *q = json_parse(json, len, err, errlen); if (!q) return 400;
  std::unique_ptr<JV, decltype(&json_free)> hold(q, json_free);
  const JV *c = jget(q, "committed"), *l = jget(q, "live"), *sc = jget(q, "scores");
  if (!c || c->type != J_ARR || c->n < 2 || c->n > 8 || !l || l->type != J_ARR || l->n != c->n) { fail(err, errlen, "committed and live: 2 to 8 seats"); return 400; }
  Rules R; R.n = c->n; R.common = num(jget(q, "common"), 0); R.pre = jget(q, "preflopStart") && jget(q, "preflopStart")->num != 0;
  const double rate = num(jget(q, "rate"), 0); const JV *cap = jget(q, "cap");
  R.rake.on = rate > 0; R.rake.rate = rate; R.rake.capped = cap && cap->type == J_NUM; R.rake.cap = R.rake.capped ? cap->num : 0;
  BS t{}; t.length = (int)num(jget(q, "length"), 5);
  for (int p = 0; p < R.n; p++) { t.total[p] = num(c->items[p], 0); t.live[p] = l->items[p]->num != 0; }
  Rules::RakeTrace tr; LPot pots[24], viaPots[24], plain[24];
  const int np = R.potsRaked(t, pots, &tr), nv = R.pots(t, viaPots);
  Rules P = R; P.rake.on = false; const int nplain = P.pots(t, plain);   // the 5.19 body
  const bool dispatch = same(pots, np, viaPots, nv);
  const bool plainSame = tr.raked || same(pots, np, plain, nplain);
  jb_printf(out, "{\"raked\":%s,\"T\":", tr.raked ? "true" : "false"); dbl(out, tr.T); jb_puts(out, ",\"R\":"); dbl(out, tr.raked ? tr.R : 0.0); jb_puts(out, ",\"f\":"); dbl(out, tr.raked ? tr.f : 1.0);
  jb_puts(out, ",\"before\":[");
  for (int i = 0; i < tr.ne; i++) { jb_puts(out, i ? ",{\"amount\":" : "{\"amount\":"); dbl(out, tr.amount[i]); jb_puts(out, ",\"eligible\":"); list(out, tr.seat[i], tr.count[i], 8); jb_printf(out, ",\"returned\":%s}", tr.returned[i] ? "true" : "false"); }
  jb_puts(out, "],\"layers\":[");
  for (int q2 = 0; q2 < np; q2++) { jb_puts(out, q2 ? ",{\"amount\":" : "{\"amount\":"); dbl(out, pots[q2].amount); jb_puts(out, ",\"eligible\":"); list(out, pots[q2].seat, pots[q2].count, R.n); jb_putc(out, '}'); }
  jb_printf(out, "],\"dispatchSame\":%s,\"unrakedIsThe519Body\":%s", dispatch ? "true" : "false", plainSame ? "true" : "false");
  if (sc && sc->type == J_ARR && sc->n == R.n) {
    int score[8]; double own[8], u[8]; for (int p = 0; p < R.n; p++) { score[p] = (int)num(sc->items[p], 0); own[p] = t.total[p]; }
    award(pots, np, own, score, R.n, u); jb_puts(out, ",\"net\":["); for (int p = 0; p < R.n; p++) { if (p) jb_putc(out, ','); dbl(out, u[p]); } jb_putc(out, ']');
  }
  jb_putc(out, '}'); return 200;
}

// {"path":[action slots; 7 = the next street]} on a base-4 study: the betting state reached
extern "C" int mw_cash520_node(MW *m, const char *json, size_t len, JB *out, char *err, int errlen) {
  using namespace cash520chk;
  if (!m || !m->es) { fail(err, errlen, "a base-4 (native rules) study is needed"); return 400; }
  JV *q = json_parse(json, len, err, errlen); if (!q) return 400;
  std::unique_ptr<JV, decltype(&json_free)> hold(q, json_free);
  const Rules &R = m->es->rules; BS s = m->es->rootState; const JV *path = jget(q, "path");
  for (int i = 0; path && path->type == J_ARR && i < path->n; i++) {
    const int a = (int)num(path->items[i], -1); BS c;
    if (a == es::CHANCE_SLOT && s.kind == 1) R.nextStreet(s, c);
    else if (s.kind == 0 && a >= 0 && a < s.k) R.advance(s, a, c);
    else { fail(err, errlen, "the path leaves the betting tree"); return 422; }
    s = c;
  }
  jb_printf(out, "{\"kind\":%d,\"actor\":%d,\"length\":%d,\"count\":%d,\"facing\":%s,\"price\":", s.kind, s.actor, s.length, s.count, s.facing ? "true" : "false");
  dbl(out, s.price); jb_puts(out, ",\"full\":"); dbl(out, s.full); jb_puts(out, ",\"pot\":"); dbl(out, s.pot); jb_puts(out, ",\"actions\":[");
  for (int a = 0; s.kind == 0 && a < s.k; a++) {
    const char *kind = s.facing && a == 0 ? "fold" : s.to[a] <= s.price + EPS ? (s.facing ? "call" : "check") : "raise";
    jb_printf(out, "%s{\"kind\":\"%s\",\"to\":", a ? "," : "", kind); dbl(out, s.to[a]); jb_putc(out, '}');
  }
  jb_puts(out, "]}"); return 200;
}

// Every terminal of the study. Base 1/3: {"prior":[...],"folded":[...],"common":c} name the root's chips; without
// them prior is 0, nothing is folded, and the common chips are inferred from the first terminal (documented in
// mwcli_selftest520.hpp). {"limit":n} bounds the terminals walked (base 4).
extern "C" int mw_cash520_terminals(MW *m, const char *json, size_t len, JB *out, char *err, int errlen) {
  using namespace cash520chk;
  if (!m) { fail(err, errlen, "no study"); return 400; }
  JV *q = json_parse(json, len, err, errlen); if (!q) return 400;
  std::unique_ptr<JV, decltype(&json_free)> hold(q, json_free);
  Tally T; const int n = m->n; const long long limit = (long long)num(jget(q, "limit"), 5e6); std::string inputs = "rules";
  try {
    if (m->es) {
      const Rules &R = m->es->rules; const double D = R.pre ? R.common : R.pot0;
      std::vector<BS> stack; stack.push_back(m->es->rootState);
      while (!stack.empty()) {
        const BS s = stack.back(); stack.pop_back();
        if (s.kind == 2) { double own[8]; for (int p = 0; p < n; p++) own[p] = s.total[p] + m->anteOf[(size_t)p]; terminal(R, s, own, D, T); if (T.terminals > limit) throw Bad{"more terminals than the limit"}; continue; }
        BS c;
        if (s.kind == 1) { R.nextStreet(s, c); stack.push_back(c); continue; }
        for (int a = s.k - 1; a >= 0; a--) { R.advance(s, a, c); stack.push_back(c); }
      }
    } else tree13(m, jget(q, "prior"), jget(q, "folded"), jget(q, "common"), T, inputs);
  } catch (const Bad &b) { fail(err, errlen, b.why.c_str()); return 422; }
  catch (const std::bad_alloc &) { fail(err, errlen, "out of memory"); return 503; }
  jb_printf(out, "{\"pass\":%s,\"base\":%d,\"inputs\":", T.failures || T.layerMismatches || !T.terminals ? "false" : "true", m->es ? 4 : m->cash.base); jb_str(out, inputs.c_str()); jb_putc(out, ','); tallyJson(out, T); jb_putc(out, '}');
  return 200;
}

// mw_create of a base-1/3 cash study (never of a plain one): the JavaScript-built tree must follow the cash rules.
// Shove mode: a chance node from the preflop straight to the river. A straddle: seat 0 has its 2 bb in at every
// terminal. The pots: cash520chk::tree13 with prior 0, nothing folded and the common chips inferred from the first
// terminal, every layer within 1e-12 relative. These are the inputs of every preflop tree (lib_river.js refuses earlier
// wagers preflop); the spec does not carry the earlier wagers of a postflop study, so a postflop tree is checked when
// its terminal with every seat live and equal chips has one pot for every seat (equal earlier contributions: then the
// inferred common chips give the same layers), and is not checked otherwise.
static const char *cash520TreeRefusal(MW *m) {
  using namespace cash520chk;
  if (m->startLen == 0) for (const Node &o : m->nodes) if (o.kind == 1 && o.len == 0) {
    const Node &c = m->nodes[(size_t)m->children[(size_t)o.child0]];
    if (c.kind == 0 && c.len == 5) return "Cash rules (rake or straddle) cannot be combined with shove mode";
  }
  const char *BAD = "terminal pots do not follow the cash rules";
  if (m->cash.straddle) for (const Terminal &t : m->terms) if (!(t.total[0] >= 2 - EPS)) return "terminal pots do not follow the cash rules (no 2 bb straddle by seat 0)";
  // 5.27 (plan-5.27.json item 16): a postflop tree whose spec gives its earlier contributions is checked with them
  if (m->startLen != 0 && m->cash.potInputs) {
    Tally T; std::string inputs; const double common = m->cash.common;
    try { tree13v(m, m->cash.prior, &m->cash.folded, &common, T, inputs); } catch (const Bad &) { return BAD; }
    return T.failures || T.layerMismatches || !T.terminals ? BAD : nullptr;
  }
  if (m->startLen != 0) {
    bool equal = false;
    for (const Terminal &t : m->terms) {
      unsigned live = 0; for (const Pot &q : t.pots) for (int e : q.eligible) live |= 1u << e;
      if (live != (1u << m->n) - 1 || std::any_of(t.total.begin(), t.total.end(), [&](double x) { return x != t.total[0]; })) continue;
      equal = t.pots.size() == 1; break;
    }
    // 5.27: unequal earlier contributions without potInputs (a spec of 5.20 to 5.26, or one written by hand) were
    // trusted until 5.26; they are refused now, with the reason
    if (!equal) return "the earlier contributions are not in the spec (written before 5.27): open the spot in the 5.27 page to rebuild it (potInputs)";
  }
  Tally T; std::string inputs;
  try { tree13(m, nullptr, nullptr, nullptr, T, inputs); } catch (const Bad &) { return BAD; }
  return T.failures || T.layerMismatches ? BAD : nullptr;
}
