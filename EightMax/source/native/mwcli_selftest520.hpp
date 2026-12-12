// EightMax 5.20 (Phase 10, cash games): mwcli --selftest520 <cases-dir> <work-dir> [all|record]
//
// cash-5.20-v1: the rake rule (Rules::potsRaked), the straddle, protocol-5 specs and the readers' refusals
// (DESIGN-5.20 sections 1-3 and 7). Data-driven; the cases directory holds
//
//   tables.json      a copy of tests/v520-tables.json, the hand-written rule tables:
//                    "rake" rows, each through Rules::potsRaked on a constructed Rules and betting state (committed
//                    chips as the seats' contributions since the root, "common" as the dead chips): the raked flag,
//                    T, R, f and the unmerged entries ("before") within 1e-12 relative, the merged layers ("layers")
//                    within 1e-12 relative with their eligible seats, each seat's net for "scores", the section-1
//                    invariant (the nets sum to common - R), Rules::pots dispatching to the same layers, and an
//                    unraked terminal giving the layers of the 5.19 body;
//                    "straddle" rows, each through a protocol-5 base-4 spec built here (one hand a seat, opens of
//                    2.5 and 6 bb, raises of 3x and all-in): the first actor, the price, the full raise, the smallest
//                    raise, the straddler's option after every seat calls, who acts last, who acts first on the flop,
//                    the first actor's actions with noLimp (and no call of the straddle anywhere), or the refusal
//   specs/*.json     protocol-5 specs of any base. Each is trained for N updates: N from the sidecar
//                    <stem>.case.json ({"updates":N}), else from a trailing number of the file name ("x-2000.json",
//                    "x.u2000.json", "x_u2000.json"), else 1000. Checked: every terminal of the tree (base 4: from the
//                    rules; base 1/3: the JavaScript-built pots against the rule recomputed here) for the section-1
//                    invariant |sum of utilities - (D - R)| <= 1e-12 max(1, T) under several score vectors,
//                    0 <= R <= cap, no rake at preflop fold-outs, the returned excess never raked, Rules::pots
//                    dispatching to Rules::potsRaked; the SHA-256 of the trained state (one thread, fixed thread
//                    choice; base 1/3 states without the wall-clock fields of their header, see stateHash); for
//                    postflop base-4 specs the bits of method exact-hu (two seats) or exact (more) and, when raked,
//                    "exploitability": null with the note "raked game: not constant-sum".
//                    A base-1/3 spec does not carry the chips of its root; the sidecar may give them
//                    ({"prior":[...],"folded":[...],"common":c}); without them prior is 0, nothing is folded and the
//                    common chips are inferred from the first terminal (exact when the seats' earlier contributions
//                    are equal, as in every games48/games518 spot). The sidecar may also say {"evaluate":false}.
//   refuse/*.json    {"spec": {...}, "message": "<substring>"}: each spec is refused (mw_create, or its first update)
//                    with a message containing the substring
//   recorded.json    the state SHA-256 and the exact / exact-hu bits of every spec, written by
//                    "mwcli --selftest520 cases work record" to <work-dir>/recorded.json (on Linux, at release) and
//                    copied into the cases directory; "all" compares every spec with it (a spec without a record fails)
//
// Files of other names (the .case.json sidecars, a terminals/ directory, cases.json of tools/cases520.js) are ignored.
//
// Built in (on the first raked base-4 postflop spec of specs/): protocol 5 without a cash object, a cash object under
// protocol 4, an unknown base protocol and model, cash with a tournament payoff, rake rates out of range; a raked state
// into the plain study and a plain state into the raked study (training and --gain; nothing written), a state of
// other cash rules; --translate between the raked and the plain study in both directions (allowed: the target's magic
// and payoff fields, "cashFrom"), training from a translated state (refused, nothing written); and on the first
// straddled base-4 spec, translation to the same game without the straddle (seat 0 posts nothing; refused: different
// cash rules).
//
// One line per check on stdout ("PASS id: detail" / "FAIL id: detail"), then a summary; report <work-dir>/selftest520.json.
// Exit status: 0 every check passed, 1 a check failed, 2 usage or an unreadable cases directory.
#pragma once
#include <set>
#include <map>
namespace st520 {
namespace fs = std::filesystem;
using st58::get; using st58::num; using st58::str; using st58::Doc; using st510::writeText; using st510::Trained; using st510::train;
static const std::vector<std::pair<std::string, std::string>> FIXED = {{"EIGHTMAX_THREAD_CHOICE", "fixed"}};
static std::string text(const std::string &path) { const std::vector<unsigned char> raw = slurp(path.c_str()); return std::string(raw.begin(), raw.end()); }
static std::string bitsOf(double v) { uint64_t u; std::memcpy(&u, &v, 8); char b[20]; std::snprintf(b, sizeof b, "%016llx", (unsigned long long)u); return b; }
static std::string g17(double v) { char b[40]; std::snprintf(b, sizeof b, "%.17g", v); return b; }
static bool near520(double a, double b, double rel = 1e-12) { return a == b || std::fabs(a - b) <= rel * std::max(std::fabs(a), std::fabs(b)); }
static bool isTrue(const JV *v) { return v && v->type == J_BOOL && v->num != 0; }
struct Out {
  int passed = 0, failed = 0; std::string json;
  void check(const std::string &id, bool ok, const std::string &detail) {
    (ok ? passed : failed)++; std::printf("%s %s: %s\n", ok ? "PASS" : "FAIL", id.c_str(), detail.c_str()); std::fflush(stdout);
    json += std::string(json.empty() ? "" : ",") + "{\"id\":" + mwa::jsonEsc(id) + ",\"status\":\"" + (ok ? "passed" : "failed") + "\",\"detail\":" + mwa::jsonEsc(detail) + "}";
  }
};
static std::string call(int (*fn)(const char *, size_t, JB *, char *, int), const std::string &rq, int &status, std::string &why) {
  JB b; jb_init(&b); char err[512] = ""; status = fn(rq.c_str(), rq.size(), &b, err, sizeof err); std::string o(b.s ? b.s : "", b.n); jb_free(&b); why = err; return o;
}
static std::string callM(int (*fn)(MW *, const char *, size_t, JB *, char *, int), MW *m, const std::string &rq, int &status, std::string &why) {
  JB b; jb_init(&b); char err[512] = ""; status = fn(m, rq.c_str(), rq.size(), &b, err, sizeof err); std::string o(b.s ? b.s : "", b.n); jb_free(&b); why = err; return o;
}
// A spec's text with top-level keys dropped or replaced (raw JSON) and keys added at the end.
static std::string rewrite(const JV *root, const std::set<std::string> &drop, const std::map<std::string, std::string> &set) {
  std::string o = "{"; bool first = true; std::set<std::string> done;
  for (int i = 0; i < root->n; i++) {
    const std::string k = root->keys[i]; if (drop.count(k)) continue;
    o += std::string(first ? "" : ",") + mwa::jsonEsc(k) + ":" + (set.count(k) ? set.at(k) : jvText(root->items[i])); first = false; done.insert(k);
  }
  for (const auto &kv : set) if (!done.count(kv.first) && !drop.count(kv.first)) { o += std::string(first ? "" : ",") + mwa::jsonEsc(kv.first) + ":" + kv.second; first = false; }
  return o + "}";
}
// mw_create, then (if it accepts the spec) one update: the refusal text, or "" when neither refuses
static std::string refusal(const std::string &spec) {
  char err[512] = ""; MW *m = mw_create(spec.c_str(), spec.size(), 256, err, sizeof err);
  if (!m) return err[0] ? err : "refused without a message";
  const int ok = mw_train(m, 1, 1, nullptr, nullptr, nullptr, err, sizeof err); mw_free(m);
  return ok ? "" : (err[0] ? err : "refused without a message");
}
static std::vector<int> ints(const JV *a) { std::vector<int> v; if (a && a->type == J_ARR) for (int i = 0; i < a->n; i++) v.push_back((int)num(a->items[i], -1)); return v; }

// ---- tables.json: the rake rows ----
static void rakeRows(const JV *rows, Out &out) {
  for (int i = 0; rows && i < rows->n; i++) {
    const JV *r = rows->items[i]; const std::string name = str(get(r, "name")); std::string rq = "{";
    for (const char *k : {"committed", "live", "common", "preflopStart", "length", "rate", "cap", "scores"}) if (const JV *v = get(r, k)) rq += std::string(rq.size() > 1 ? "," : "") + "\"" + k + "\":" + jvText(v);
    rq += "}";
    int st; std::string why; const std::string res = call(mw_cash520_pots, rq, st, why); Doc d(res);
    std::string bad;
    if (st != 200 || !d.v) bad = "mw_cash520_pots: " + why;
    else {
      const bool raked = isTrue(get(d.v, "raked")); const double T = num(get(d.v, "T")), R = num(get(d.v, "R")), f = num(get(d.v, "f"));
      if (raked != isTrue(get(r, "raked"))) bad += "raked " + std::string(raked ? "true" : "false") + "; ";
      if (raked) {
        if (!near520(T, num(get(r, "T")))) bad += "T " + g17(T) + "; ";
        if (!near520(R, num(get(r, "R")))) bad += "R " + g17(R) + "; ";
        if (!near520(f, num(get(r, "f")))) bad += "f " + g17(f) + "; ";
      } else if (num(get(r, "R"), 0) != 0) bad += "R is not 0; ";
      auto layers = [&](const char *k, bool withReturned) {
        const JV *want = get(r, k), *got = get(d.v, k); if (!want) return;
        if (!got || got->type != J_ARR || got->n != want->n) { bad += std::string(k) + ": " + std::to_string(got ? got->n : -1) + " entries, want " + std::to_string(want->n) + "; "; return; }
        for (int j = 0; j < want->n; j++) {
          const JV *w = want->items[j], *g = got->items[j];
          if (!near520(num(get(g, "amount")), num(get(w, "amount"))) || ints(get(g, "eligible")) != ints(get(w, "eligible")) || (withReturned && isTrue(get(g, "returned")) != isTrue(get(w, "returned"))))
            bad += std::string(k) + "[" + std::to_string(j) + "] " + g17(num(get(g, "amount"))) + "; ";
        }
      };
      layers("before", true); layers("layers", false);
      if (const JV *want = get(r, "net")) {
        const JV *got = get(d.v, "net"); double sum = 0;
        for (int p = 0; p < want->n; p++) { const double g = got && got->type == J_ARR && p < got->n ? num(got->items[p]) : NAN; sum += g;
          if (!(std::fabs(g - num(want->items[p])) <= 1e-12 * std::max(1.0, std::fabs(num(want->items[p]))))) bad += "net[" + std::to_string(p) + "] " + g17(g) + "; "; }
        if (!(std::fabs(sum - (num(get(r, "common"), 0) - (raked ? R : 0))) <= 1e-12 * std::max(1.0, raked ? T : 0.0))) bad += "the nets do not sum to common - R; ";
      }
      if (!isTrue(get(d.v, "dispatchSame"))) bad += "Rules::pots does not give the layers of Rules::potsRaked; ";
      if (!isTrue(get(d.v, "unrakedIsThe519Body"))) bad += "an unraked terminal does not give the layers of the 5.19 body; ";
    }
    out.check("tables rake " + name, bad.empty(), bad.empty() ? std::string("raked ") + (isTrue(get(r, "raked")) ? "true" : "false") + ", T, R, f, entries, layers, nets and the invariant as written" : bad);
  }
}
// ---- tables.json: the straddle rows ----
static std::string preflopSpec(int n, const std::vector<double> &stacks, const std::vector<double> &posted, const std::string &straddle, bool noLimp, const std::string &rake = "") {
  auto arr = [](const std::vector<double> &v) { std::string o = "["; for (size_t i = 0; i < v.size(); i++) o += (i ? "," : "") + g17(v[i]); return o + "]"; };
  auto zeros = [&](int k) { return arr(std::vector<double>((size_t)k, 0.0)); };
  std::string hands = "[";
  for (int p = 0; p < n; p++) { const int a = 2 * p, b = 2 * p + 1 + 16; const int lo = std::min(a, b), hi = std::max(a, b); const int id = lo * 51 - lo * (lo - 1) / 2 + (hi - lo - 1);
    hands += std::string(p ? "," : "") + "[[" + std::to_string(id) + "," + std::to_string(a) + "," + std::to_string(b) + ",1]]"; }
  hands += "]";
  std::string open = "["; for (int p = 0; p < n; p++) open += std::string(p ? "," : "") + "true"; open += "]";
  const std::string street = "{\"bets\":[[2,0.5]],\"raises\":[[0,0]],\"cap\":1}";
  std::string cash = "{\"model\":\"cash-5.20-v1\"" + (straddle.empty() ? "" : ",\"straddle\":" + straddle) + (rake.empty() ? "" : ",\"rake\":" + rake) + "}";
  return "{\"protocol\":5,\"baseProtocol\":4,\"cash\":" + cash + ",\"algorithm\":\"external\",\"engine\":\"EightMax multiway\",\"n\":" + std::to_string(n) + ",\"board\":[],\"anteOf\":" + zeros(n) +
         ",\"hands\":" + hands + ",\"rules\":{\"stacks\":" + arr(stacks) + ",\"prior\":" + zeros(n) + ",\"folded\":[],\"common\":0,\"pot0\":0,\"ownAnte\":" + zeros(n) + ",\"posted\":" + arr(posted) +
         ",\"open\":" + open + ",\"pre\":true,\"shove\":false,\"noLimp\":" + (noLimp ? "true" : "false") + ",\"sizes\":{\"0\":{\"bets\":[[4,2.5],[4,6]],\"raises\":[[3,3],[0,0]],\"cap\":3},\"3\":" + street + ",\"4\":" + street + ",\"5\":" + street + "}}" +
         ",\"batchDeals\":1,\"weighting\":\"linear\",\"regretMatching\":\"standard\",\"actionStreams\":\"shared\",\"actionSeed\":1,\"state\":{\"rng\":17,\"actionRng\":0,\"iterations\":0,\"trainingDeals\":0,\"stateVisits\":0}}";
}
static std::vector<double> nums(const JV *a) { std::vector<double> v; if (a && a->type == J_ARR) for (int i = 0; i < a->n; i++) v.push_back(num(a->items[i])); return v; }
struct Node { bool ok = false; int kind = -1, actor = -1, length = -1; double price = NAN, full = NAN; bool facing = false; std::vector<std::string> kinds; std::vector<double> to; std::string why; };
static Node node(MW *m, const std::vector<int> &path) {
  std::string rq = "{\"path\":["; for (size_t i = 0; i < path.size(); i++) rq += (i ? "," : "") + std::to_string(path[i]); rq += "]}";
  int st; Node x; const std::string o = callM(mw_cash520_node, m, rq, st, x.why); Doc d(o); if (st != 200 || !d.v) return x;
  x.kind = (int)num(get(d.v, "kind")); x.actor = (int)num(get(d.v, "actor")); x.length = (int)num(get(d.v, "length")); x.price = num(get(d.v, "price")); x.full = num(get(d.v, "full")); x.facing = isTrue(get(d.v, "facing"));
  const JV *a = get(d.v, "actions"); for (int i = 0; a && i < a->n; i++) { x.kinds.push_back(str(get(a->items[i], "kind"))); x.to.push_back(num(get(a->items[i], "to"))); }
  x.ok = true; return x;
}
static std::vector<std::string> distinct(const std::vector<std::string> &v) { std::vector<std::string> o; for (const auto &s : v) if (o.empty() || o.back() != s) o.push_back(s); return o; }
static std::vector<std::string> strs(const JV *a) { std::vector<std::string> v; if (a && a->type == J_ARR) for (int i = 0; i < a->n; i++) v.push_back(str(a->items[i])); return v; }
static std::string join(const std::vector<std::string> &v) { std::string o; for (const auto &s : v) o += (o.empty() ? "" : ",") + s; return o; }
static int slotOf(const Node &x, const char *kind) { for (size_t i = 0; i < x.kinds.size(); i++) if (x.kinds[i] == kind) return (int)i; return -1; }
static void straddleRows(const JV *rows, Out &out) {
  for (int i = 0; rows && i < rows->n; i++) {
    const JV *r = rows->items[i]; const std::string name = str(get(r, "name")); const int n = (int)num(get(r, "n"), 4);
    std::vector<double> stacks = nums(get(r, "stacks")); if (stacks.empty()) stacks.assign((size_t)n, 100.0);
    std::vector<double> posted = nums(get(r, "posted"));
    if (posted.empty()) { posted.assign((size_t)n, 0.0); if (n == 2) { posted[0] = std::min(stacks[0], 0.5); posted[1] = std::min(stacks[1], 1.0); } else { posted[0] = std::min(stacks[0], 2.0); posted[(size_t)n - 2] = std::min(stacks[(size_t)n - 2], 0.5); posted[(size_t)n - 1] = std::min(stacks[(size_t)n - 1], 1.0); } }
    const std::string straddle = get(r, "straddle") ? jvText(get(r, "straddle")) : "{\"seat\":0,\"amount\":2}";
    const std::string spec = preflopSpec(n, stacks, posted, straddle, false);
    if (const JV *want = get(r, "refused")) {
      char err[512] = ""; MW *m = mw_create(spec.c_str(), spec.size(), 256, err, sizeof err); if (m) mw_free(m);
      const bool ok = !m && std::string(err).find(str(want)) != std::string::npos;
      out.check("tables straddle " + name, ok, ok ? std::string("refused: ") + err : std::string(m ? "NOT refused" : "refused with another message: ") + err); continue;
    }
    char err[512] = ""; MW *m = mw_create(spec.c_str(), spec.size(), 256, err, sizeof err);
    if (!m) { out.check("tables straddle " + name, false, std::string("the spec is refused: ") + err); continue; }
    std::string bad; const Node root = node(m, {});
    if (!root.ok || root.kind != 0) bad += "no decision at the root; ";
    else {
      if (root.actor != (int)num(get(r, "firstActor"))) bad += "first actor " + std::to_string(root.actor) + "; ";
      if (root.price != num(get(r, "price"))) bad += "price " + g17(root.price) + "; ";
      if (root.full != num(get(r, "fullRaise"))) bad += "full raise " + g17(root.full) + "; ";
      double low = INFINITY; for (size_t a = 0; a < root.to.size(); a++) if (root.kinds[a] == "raise") low = std::min(low, root.to[a]);
      if (low != num(get(r, "minRaiseTo"))) bad += "smallest raise to " + g17(low) + "; ";
      // every seat calls the straddle: the straddler has its option and acts last
      std::vector<int> path; Node x = root; int guard = 0;
      while (x.ok && x.kind == 0 && x.facing && guard++ < 16) { const int c = slotOf(x, "call"); if (c < 0) break; path.push_back(c); x = node(m, path); }
      if (!x.ok || x.kind != 0 || x.actor != (int)num(get(r, "actsLastPreflop"))) bad += "after the calls seat " + std::to_string(x.actor) + " acts (kind " + std::to_string(x.kind) + "); ";
      else {
        if (distinct(x.kinds) != strs(get(r, "straddlerOptionAfterCalls"))) bad += "the straddler's option: " + join(distinct(x.kinds)) + "; ";
        const int c = slotOf(x, "check"); path.push_back(c); const Node after = node(m, path);
        if (c < 0 || !after.ok || after.kind != 1) bad += "the straddler's check does not end the preflop betting; ";
        else { path.push_back(7); const Node flop = node(m, path); const std::string pf = str(get(r, "postflopFirst")); const size_t at = pf.find("(seat ");
          const int want = at == std::string::npos ? n - 2 : std::atoi(pf.c_str() + at + 6);
          if (!flop.ok || flop.kind != 0 || flop.length != 3 || flop.actor != want) bad += "first on the flop: seat " + std::to_string(flop.actor) + "; "; }
      }
    }
    mw_free(m);
    // noLimp: nobody may call the straddle (the big blind included)
    if (const JV *want = get(r, "noLimpFirstActorActions")) {
      const std::string nl = preflopSpec(n, stacks, posted, straddle, true); MW *q = mw_create(nl.c_str(), nl.size(), 256, err, sizeof err);
      if (!q) bad += std::string("the noLimp spec is refused: ") + err + "; ";
      else {
        const Node first = node(q, {}); if (distinct(first.kinds) != strs(want)) bad += "noLimp first actor: " + join(distinct(first.kinds)) + "; ";
        std::vector<int> path; Node x = first; int guard = 0;
        while (x.ok && x.kind == 0 && guard++ < 16) { if (slotOf(x, "call") >= 0) { bad += "noLimp: seat " + std::to_string(x.actor) + " may call the straddle; "; break; } if (!x.facing) break; path.push_back(0); x = node(q, path); }
        mw_free(q);
      }
    }
    out.check("tables straddle " + name, bad.empty(), bad.empty() ? "first actor, price, full raise, smallest raise, the straddler's option, last to act, first on the flop" + std::string(get(r, "noLimpFirstActorActions") ? ", noLimp" : "") + " as written" : bad);
  }
}

// ---- specs/ ----
struct Case { std::string name, path, text; long long updates = 1000; std::string inputs = "{}"; bool evaluate = true, evaluateSet = false; };
struct Got { bool trained = false, evaluated = false; std::string sha, err, method, nash; std::vector<std::string> bits; bool exploitNull = false; std::string note; };
static std::vector<Case> cases(const std::string &dir) {
  std::vector<Case> v; std::error_code ec; const fs::path d = fs::path(dir) / "specs"; if (!fs::is_directory(d, ec)) return v;
  for (const auto &e : fs::directory_iterator(d, ec)) {
    const std::string f = e.path().filename().string(); if (e.path().extension() != ".json" || f.size() > 10 && f.substr(f.size() - 10) == ".case.json") continue;
    Case c; c.path = e.path().string(); c.name = e.path().stem().string(); c.text = text(c.path);
    const std::string side = (d / (c.name + ".case.json")).string();
    size_t k = c.name.size(); while (k && std::isdigit((unsigned char)c.name[k - 1])) k--;
    if (k < c.name.size() && k > 0) { size_t j = k; if (c.name[j - 1] == 'u' && j >= 2) j--; if (c.name[j - 1] == '-' || c.name[j - 1] == '.' || c.name[j - 1] == '_') c.updates = std::atoll(c.name.c_str() + k); }
    if (fs::exists(side, ec)) { Doc s(text(side)); if (s.v) { if (get(s.v, "updates")) c.updates = (long long)num(get(s.v, "updates")); if (get(s.v, "evaluate")) { c.evaluate = isTrue(get(s.v, "evaluate")); c.evaluateSet = true; }
        std::string in = "{"; for (const char *key : {"prior", "folded", "common"}) if (const JV *x = get(s.v, key)) in += std::string(in.size() > 1 ? "," : "") + "\"" + key + "\":" + jvText(x); c.inputs = in + "}"; } }
    v.push_back(c);
  }
  std::sort(v.begin(), v.end(), [](const Case &a, const Case &b) { return a.name < b.name; });
  return v;
}
static std::string stateOf(const std::string &work, const std::string &name) { return (fs::path(work) / ("st520-" + name + ".state")).string(); }
// The recorded hash of a state: the file's SHA-256 for EMMC4/EMMW4; for the base 1/3 forms (EMMC1, EMMC3, EMMCG), whose
// header is the mw_info text with wall-clock fields, the SHA-256 of the magic, the header without "seconds",
// "scheduling", "scoreCalibrationSeconds" and "automaticProjectedScoreSeconds" (the other keys in their order, each
// as written), and the bytes after the header.
static std::string stateHash(const std::string &path, const std::string &fileSha) {
  const std::vector<unsigned char> b = slurp(path.c_str()); if (b.size() < 16 || b[4] == '4') return fileSha;
  uint32_t hl; std::memcpy(&hl, b.data() + 8, 4); if ((size_t)hl + 12 > b.size()) return fileSha;
  Doc h(std::string((const char *)b.data() + 12, hl)); if (!h.v || h.v->type != J_OBJ) return fileSha;
  std::string text = "{"; bool first = true;
  for (int i = 0; i < h.v->n; i++) { const std::string k = h.v->keys[i]; if (k == "seconds" || k == "scheduling" || k == "scoreCalibrationSeconds" || k == "automaticProjectedScoreSeconds") continue;
    text += std::string(first ? "" : ",") + mwa::jsonEsc(k) + ":" + jvText(h.v->items[i]); first = false; }
  text += "}";
  emsha::Sha256 s; s.add(b.data(), 8); s.add(text.data(), text.size()); s.add(b.data() + 12 + hl, b.size() - 12 - hl); return s.hex();
}
static Got evaluate(const std::string &self, const std::string &work, const Case &c, int seats, bool raked) {
  Got g; g.evaluated = true; const std::string rq = (fs::path(work) / "st520-request.json").string(); g.method = seats == 2 ? "exact-hu" : "exact";
  writeText(rq, seats == 2 ? "{\"method\":\"exact-hu\",\"timeLimitMs\":3600000,\"memoryMiB\":4096,\"threads\":1}" : "{\"method\":\"exact\",\"maxVisits\":2000000000,\"timeLimitMs\":3600000,\"memoryMiB\":2048,\"threads\":1}");
  const ckpt::Run r = ckpt::spawn({self, "--gain", c.path, stateOf(work, c.name), rq, "4096"}, work, 3600, {});
  if (!r.started || r.exitCode != 0) { g.err = "--gain exit " + std::to_string(r.exitCode) + ": " + (r.err + r.out).substr(0, 200); g.evaluated = false; return g; }
  Doc d(r.out); const JV *s = get(d.v, "seats"); if (!s || s->type != J_ARR) { g.err = "no seats in the result"; g.evaluated = false; return g; }
  for (int p = 0; p < s->n; p++) { const JV *x = s->items[p];
    for (const auto &kv : {std::pair<const char *, const char *>{"policyValueBits", "policyValue"}, {"bestResponseValueBits", "bestResponseValue"}, {"gainBits", "gain"}}) { const std::string b = str(get(x, kv.first)); g.bits.push_back(b.empty() ? bitsOf(num(get(x, kv.second))) : b); } }
  g.nash = str(get(d.v, "nashConvBits")); if (g.nash.empty()) g.nash = bitsOf(num(get(d.v, "nashConv")));
  const JV *ex = get(d.v, "exploitability"); g.exploitNull = ex && ex->type == J_NULL; g.note = str(get(d.v, "exploitabilityNote"));
  (void)raked; return g;
}
static std::string recordJson(const Case &c, const Got &g, bool es) {
  std::string o = "{\"name\":" + mwa::jsonEsc(c.name) + ",\"file\":" + mwa::jsonEsc(fs::path(c.path).filename().string()) + ",\"updates\":" + std::to_string(c.updates) + ",\"base\":" + (es ? "4" : "\"1/3\"") + ",\"stateSha256\":\"" + g.sha + "\"";
  if (g.evaluated) { o += ",\"method\":\"" + g.method + "\",\"nashConvBits\":\"" + g.nash + "\",\"seats\":["; for (size_t p = 0; p * 3 < g.bits.size(); p++) o += std::string(p ? "," : "") + "{\"policyValueBits\":\"" + g.bits[p * 3] + "\",\"bestResponseValueBits\":\"" + g.bits[p * 3 + 1] + "\",\"gainBits\":\"" + g.bits[p * 3 + 2] + "\"}"; o += "]"; }
  else o += ",\"method\":null";
  return o + "}";
}

static int run(int argc, char **argv) {
  if (argc < 4 || argc > 5) { std::fprintf(stderr, "usage: mwcli --selftest520 cases-dir work-dir [all|record]\n"); return 2; }
  const std::string dir0 = argv[2], work0 = argv[3], section = argc > 4 ? argv[4] : "all"; std::error_code ec; fs::create_directories(work0, ec); mw_study_identity(EM_VERSION, EM_BUILD_ID);
  if (section != "all" && section != "record") { std::fprintf(stderr, "error: the section must be all or record\n"); return 2; }
  if (!fs::is_directory(dir0, ec) || !fs::is_directory(work0, ec)) { std::fprintf(stderr, "error: cases-dir and work-dir must be directories\n"); return 2; }
  const std::string dir = fs::absolute(dir0, ec).string(), work = fs::absolute(work0, ec).string(), self = ckpt::selfPath(argv[0]);
  Doc tables(text((fs::path(dir) / "tables.json").string()));
  if (!tables.v || !get(tables.v, "rake") || !get(tables.v, "straddle")) { std::fprintf(stderr, "error: %s/tables.json (a copy of tests/v520-tables.json) is missing or unreadable\n", dir.c_str()); return 2; }
  const std::vector<Case> all = cases(dir);
  if (all.empty()) { std::fprintf(stderr, "error: %s/specs holds no spec\n", dir.c_str()); return 2; }
  Out out; const auto t0 = std::chrono::steady_clock::now();
  const bool record = section == "record";
  Doc rec(record ? std::string() : text((fs::path(dir) / "recorded.json").string()));
  if (!record) { rakeRows(get(tables.v, "rake"), out); straddleRows(get(tables.v, "straddle"), out); }
  std::string recorded; const Case *raked = nullptr, *straddled = nullptr;
  for (const Case &c : all) {
    char err[512] = ""; MW *m = mw_create(c.text.c_str(), c.text.size(), 2048, err, sizeof err); Doc spec(c.text);
    const bool five = spec.v && num(get(spec.v, "protocol")) == 5 && get(spec.v, "cash");
    if (!m || !five) { out.check("spec " + c.name, false, m ? "not a protocol-5 spec with cash rules" : std::string("refused: ") + err); if (m) mw_free(m); continue; }
    const bool es = mw_is_external(m) != 0, rk = get(get(spec.v, "cash"), "rake") != nullptr, st = get(get(spec.v, "cash"), "straddle") != nullptr;
    const int seats = (int)num(get(spec.v, "n"), 0); const bool postflop = get(spec.v, "board") && get(spec.v, "board")->n >= 3;
    if (es && rk && postflop && !raked) raked = &c;
    if (es && st && !straddled) straddled = &c;
    if (!record) {
      int status; std::string why; const std::string o = callM(mw_cash520_terminals, m, c.inputs, status, why); Doc d(o);
      const bool ok = status == 200 && d.v && isTrue(get(d.v, "pass"));
      std::string detail = status == 200 && d.v ? o : "mw_cash520_terminals: " + why;
      out.check("invariant " + c.name, ok, detail);
    }
    mw_free(m);
    // training: the state's SHA-256
    Got g; const Trained t = train(self, work, c.path, c.updates, 1, stateOf(work, c.name), "", "2048", FIXED);
    g.trained = t.ok; g.sha = t.ok ? stateHash(stateOf(work, c.name), t.sha) : t.sha; if (!t.ok) g.err = "training: exit " + std::to_string(t.exitCode) + " " + t.err;
    const bool doEval = c.evaluateSet ? c.evaluate : es && postflop;
    if (t.ok && doEval && es) { Got e = evaluate(self, work, c, seats, rk); e.sha = g.sha; e.trained = true; g = e; if (!g.evaluated) g.err = e.err; }
    if (record) { recorded += std::string(recorded.empty() ? "" : ",") + "\n " + recordJson(c, g, es); if (!t.ok || (doEval && es && !g.evaluated)) out.check("record " + c.name, false, g.err); else out.check("record " + c.name, true, "state " + g.sha.substr(0, 16) + (g.evaluated ? ", " + g.method + " NashConv " + g.nash : "")); continue; }
    // compare with recorded.json
    const JV *list = get(rec.v, "cases"); const JV *r = nullptr; for (int i = 0; list && list->type == J_ARR && i < list->n; i++) if (str(get(list->items[i], "name")) == c.name) r = list->items[i];
    if (!r) { out.check("recorded " + c.name, false, "no entry in recorded.json (run record and copy the file into the cases directory)"); continue; }
    out.check("state " + c.name, t.ok && g.sha == str(get(r, "stateSha256")), t.ok ? (g.sha == str(get(r, "stateSha256")) ? "SHA-256 as recorded after " + std::to_string(c.updates) + " updates" : "another state: " + g.sha) : g.err);
    if (get(r, "method") && get(r, "method")->type == J_STR) {
      bool same = g.evaluated && g.method == str(get(r, "method")) && g.nash == str(get(r, "nashConvBits")); const JV *s = get(r, "seats");
      for (int p = 0; same && s && p < s->n; p++) same = g.bits.size() >= (size_t)(3 * p + 3) && g.bits[(size_t)(3 * p)] == str(get(s->items[p], "policyValueBits")) && g.bits[(size_t)(3 * p + 1)] == str(get(s->items[p], "bestResponseValueBits")) && g.bits[(size_t)(3 * p + 2)] == str(get(s->items[p], "gainBits"));
      out.check(str(get(r, "method")) + " " + c.name, same, same ? "policy, best-response and gain bits of every seat and NashConv as recorded" : g.evaluated ? "other bits (NashConv " + g.nash + ")" : g.err);
      if (rk && seats == 2) out.check("exploitability " + c.name, g.evaluated && g.exploitNull && g.note == "raked game: not constant-sum", g.evaluated ? "exploitability " + std::string(g.exploitNull ? "null" : "NOT null") + ", note \"" + g.note + "\"" : g.err);
    }
  }
  if (record) {
    writeText((fs::path(work) / "recorded.json").string(), "{\"tool\":\"mwcli selftest520\",\"model\":\"cash-5.20-v1\",\"build\":\"" + std::string(EM_BUILD_ID) + "\",\"cases\":[" + recorded + "\n]}\n");
    std::printf("{\"tool\":\"mwcli selftest520\",\"section\":\"record\",\"recorded\":%d,\"failed\":%d,\"file\":%s}\n", out.passed, out.failed, mwa::jsonEsc((fs::path(work) / "recorded.json").string()).c_str());
    return out.failed ? 1 : 0;
  }
  // ---- refuse/ ----
  { std::vector<fs::path> files; const fs::path d = fs::path(dir) / "refuse"; if (fs::is_directory(d, ec)) for (const auto &e : fs::directory_iterator(d, ec)) if (e.path().extension() == ".json") files.push_back(e.path());
    std::sort(files.begin(), files.end());
    for (const auto &f : files) { Doc d2(text(f.string())); const JV *sp = get(d2.v, "spec"); const std::string want = str(get(d2.v, "message"));
      if (!sp || want.empty()) { out.check("refuse " + f.stem().string(), false, "the file needs \"spec\" and \"message\""); continue; }
      const std::string why = refusal(jvText(sp)); out.check("refuse " + f.stem().string(), !why.empty() && why.find(want) != std::string::npos, why.empty() ? "NOT refused" : "refused: " + why); } }
  // ---- built in ----
  if (!raked) out.check("built-in refusals", false, "specs/ has no raked base-4 postflop spec to derive them from");
  else {
    Doc sp(raked->text); const JV *root = sp.v; const std::string cashText = jvText(get(root, "cash"));
    auto refused = [&](const std::string &id, const std::string &spec, const std::string &want) { const std::string why = refusal(spec); out.check(id, !why.empty() && why.find(want) != std::string::npos, why.empty() ? "NOT refused" : "refused: " + why); };
    refused("built-in protocol 5 without cash", rewrite(root, {"cash"}, {}), "needs a \"cash\" object");
    refused("built-in cash under protocol 4", rewrite(root, {"baseProtocol"}, {{"protocol", "4"}}), "cash rules need protocol 5");
    refused("built-in baseProtocol 2", rewrite(root, {}, {{"baseProtocol", "2"}}), "needs \"baseProtocol\" 1, 3 or 4");
    refused("built-in unknown cash model", rewrite(root, {}, {{"cash", "{\"model\":\"cash-9\",\"rake\":{\"rate\":0.05}}"}}), "Unknown cash.model");
    refused("built-in cash with icm", rewrite(root, {}, {{"icm", "{\"start\":[20,20],\"others\":[],\"payouts\":[1]}"}}), "cannot be combined with a tournament payoff");
    for (const char *rate : {"0", "0.3", "-0.05", "\"x\""}) refused(std::string("built-in rake rate ") + rate, rewrite(root, {}, {{"cash", std::string("{\"model\":\"cash-5.20-v1\",\"rake\":{\"rate\":") + rate + "}}"}}), "rate must be above 0 and at most 0.25");
    refused("built-in rake cap 0", rewrite(root, {}, {{"cash", "{\"model\":\"cash-5.20-v1\",\"rake\":{\"rate\":0.05,\"cap\":0}}"}}), "cap must be a positive number");
    // states across cash rules: the plain study is the same spec under protocol 4 without cash
    const std::string plain = (fs::path(work) / "st520-plain.json").string(), other = (fs::path(work) / "st520-other.json").string();
    writeText(plain, rewrite(root, {"cash", "baseProtocol"}, {{"protocol", "4"}}));
    writeText(other, rewrite(root, {}, {{"cash", "{\"model\":\"cash-5.20-v1\",\"rake\":{\"rate\":0.1}}"}}));
    const std::string rs = (fs::path(work) / "st520-r.state").string(), ps = (fs::path(work) / "st520-p.state").string(), cont = (fs::path(work) / "st520-cont.state").string();
    const Trained tr = train(self, work, raked->path, 20, 1, rs, "", "2048", FIXED), tp = train(self, work, plain, 20, 1, ps, "", "2048", FIXED);
    out.check("built-in train the raked and the plain study", tr.ok && tp.ok && tr.sha != tp.sha, tr.ok && tp.ok ? "two different states" : tr.err + " " + tp.err);
    auto refusedState = [&](const std::string &id, const std::string &spec, const std::string &state, const std::string &want) {
      fs::remove(cont, ec); const Trained c = train(self, work, spec, 1, 1, cont, state, "2048", FIXED); const bool written = fs::exists(cont, ec);
      const std::string rq = (fs::path(work) / "st520-request.json").string(); writeText(rq, "{\"method\":\"exact-hu\",\"threads\":1}");
      const ckpt::Run g = ckpt::spawn({self, "--gain", spec, state, rq, "2048"}, work, 600, {});
      const bool ok = !c.ok && c.err.find(want) != std::string::npos && !written && g.exitCode != 0 && (g.err + g.out).find(want) != std::string::npos;
      out.check(id, ok, ok ? "training and --gain refused: " + want + "; nothing written" : "training: " + (c.ok ? "NOT refused" : c.err) + (written ? " (a state was written)" : "") + "; --gain: exit " + std::to_string(g.exitCode) + " " + (g.err + g.out).substr(0, 160)); };
    if (tr.ok && tp.ok) {
      refusedState("built-in raked state into the plain study", plain, rs, "State has cash rules (rake or straddle) and this study has none");
      refusedState("built-in plain state into the raked study", raked->path, ps, "This cash study needs a state trained with its cash rules");
      refusedState("built-in state of other cash rules", other, rs, "State belongs to a study with different cash rules (rake or straddle)");
      // translation between the raked and the plain study (the same tree): allowed both ways, evaluated, never trained
      auto translated = [&](const std::string &id, const std::string &a, const std::string &state, const std::string &b, const std::string &outState, bool cashTarget, const std::string &from) {
        fs::remove(outState, ec); const ckpt::Run r = ckpt::spawn({self, "--translate", a, state, b, outState, "nearest", "2048"}, work, 900, {});
        const ckpt::StateInfo s = ckpt::inspect(outState); std::string bad;
        if (r.exitCode != 0) bad = "exit " + std::to_string(r.exitCode) + " " + (r.err + r.out).substr(0, 200);
        else {
          if (s.cash != cashTarget) bad += std::string("magic ") + (s.cash ? "EMMC4" : "EMMW4") + "; ";
          if (s.field("cashFrom") != "\"" + from + "\"") bad += "cashFrom " + s.field("cashFrom") + "; ";
          if (cashTarget && s.field("payoffKey").empty()) bad += "no payoffKey; ";
          if (!cashTarget && !s.field("payoffModel").empty()) bad += "a payoffModel in a plain target; ";
          Doc rep(r.out); if (num(get(rep.v, "nodesAnsweredByOneNodeWithTheSameActions")) != num(get(rep.v, "decisionNodes")) || num(get(rep.v, "actionsOutsideTheSourceTree"), -1) != 0) bad += "the mapping is not exact; ";
          const std::string rq = (fs::path(work) / "st520-request.json").string(); writeText(rq, "{\"method\":\"exact-hu\",\"threads\":1}");
          const ckpt::Run g = ckpt::spawn({self, "--gain", b, outState, rq, "2048"}, work, 900, {}); if (g.exitCode != 0) bad += "--gain in the target: exit " + std::to_string(g.exitCode) + " " + g.err.substr(0, 120) + "; ";
          fs::remove(cont, ec); const Trained c = train(self, work, b, 1, 1, cont, outState, "2048", FIXED);
          if (c.ok || c.err.find("translated") == std::string::npos || fs::exists(cont, ec)) bad += "training from the translated state: " + (c.ok ? std::string("NOT refused") : c.err) + "; ";
        }
        out.check(id, bad.empty(), bad.empty() ? std::string("written with ") + (cashTarget ? "EMMC4" : "EMMW4") + ", cashFrom " + from + ", exact mapping, evaluated by --gain, training from it refused" : bad); };
      char err[512] = ""; MW *km = mw_create(raked->text.c_str(), raked->text.size(), 256, err, sizeof err); std::string key; if (km) { Doc info(mwa::infoText(km)); key = str(get(info.v, "payoffKey")); mw_free(km); }
      translated("built-in translate raked to plain", raked->path, rs, plain, (fs::path(work) / "st520-r2p.state").string(), false, key);
      translated("built-in translate plain to raked", plain, ps, raked->path, (fs::path(work) / "st520-p2r.state").string(), true, "none");
      translated("built-in translate raked to other rake", raked->path, rs, other, (fs::path(work) / "st520-r2o.state").string(), true, key);
    }
    for (const char *f : {"st520-r.state", "st520-p.state", "st520-cont.state", "st520-r2p.state", "st520-p2r.state", "st520-r2o.state", "st520-plain.json", "st520-other.json", "st520-request.json"}) fs::remove(fs::path(work) / f, ec);
  }
  if (straddled) {
    // the same game without the straddle (and, if it has none, without a rake): different cash rules
    Doc sp(straddled->text); const JV *cash = get(sp.v, "cash"); const JV *rk = get(cash, "rake"); const std::string target = (fs::path(work) / "st520-nostraddle.json").string();
    // the blinds of the game without the straddle: seat 0 posts nothing
    const JV *rules = get(sp.v, "rules"), *posted = get(rules, "posted"); std::string blinds = "[0";
    for (int p = 1; posted && posted->type == J_ARR && p < posted->n; p++) blinds += "," + jvText(posted->items[p]);
    const std::string unstraddled = rules ? rewrite(rules, {}, {{"posted", blinds + "]"}}) : "{}";
    writeText(target, rk ? rewrite(sp.v, {}, {{"cash", "{\"model\":\"cash-5.20-v1\",\"rake\":" + jvText(rk) + "}"}, {"rules", unstraddled}}) : rewrite(sp.v, {"cash", "baseProtocol"}, {{"protocol", "4"}, {"rules", unstraddled}}));
    const std::string out1 = (fs::path(work) / "st520-s.state").string();
    const ckpt::Run r = ckpt::spawn({self, "--translate", straddled->path, stateOf(work, straddled->name), target, out1, "nearest", "2048"}, work, 900, {});
    const bool ok = r.exitCode != 0 && (r.err + r.out).find("different cash rules") != std::string::npos && !fs::exists(out1, ec);
    out.check("built-in translate across a straddle difference", ok, ok ? "refused: different cash rules" : "exit " + std::to_string(r.exitCode) + " " + (r.err + r.out).substr(0, 200));
    fs::remove(target, ec); fs::remove(out1, ec);
  } else out.check("built-in translate across a straddle difference", false, "specs/ has no straddled base-4 spec");
  for (const Case &c : all) fs::remove(stateOf(work, c.name), ec);
  const double secs = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
  const std::string report = (fs::path(work) / "selftest520.json").string();
  writeText(report, "{\"tool\":\"mwcli selftest520\",\"version\":\"" + std::string(EM_VERSION) + "\",\"build\":\"" + EM_BUILD_ID + "\",\"model\":\"cash-5.20-v1\",\"passed\":" + std::to_string(out.passed) + ",\"failed\":" + std::to_string(out.failed) + ",\"seconds\":" + g17(secs) + ",\"checks\":[" + out.json + "]}\n");
  std::printf("{\"tool\":\"mwcli selftest520\",\"build\":\"%s\",\"section\":\"all\",\"passed\":%d,\"failed\":%d,\"report\":%s}\n", EM_BUILD_ID, out.passed, out.failed, mwa::jsonEsc(report).c_str());
  return out.failed ? 1 : 0;
}
}
