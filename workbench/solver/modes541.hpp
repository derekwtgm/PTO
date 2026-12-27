// EightMax 5.41: the modes of mwcli that belong to the live solver. Each reads one question (see live541.hpp) and prints one line of JSON.
//   --live541   what our seat does (section "style": a practice opponent with this fixed style acts instead, see players541.hpp)
//   --read541   a finished hand: what it says about how everybody plays (sections "seen" in, the same numbers out)
//   --node541   the strategy for all hands at a decision, and what everybody can hold there. Section "want" may hold: 1 the values of all starting hands before the flop too (some seconds),
//               2 the river between two players solved, not learned; 3 the learned strategy of 5.40 in place of 5.41
//   --spot541   plays hands with the learned strategy until our seat has to decide on a certain street, for training. Section "pick": street number tries, and if wanted least and most raises before the flop. No actions in "hand";
//               own cards may be -1 -1 (random), a board that is given stays
// Exit: 2 bad question, 3 no result, 4 no strategy.
#pragma once
#include "players541.hpp"
namespace em541 {

struct Order { Question q; int style = -1, against[SEATS] = {}, street = 0, number = 0, tries = 0, least = 0, most = 400; bool values = false, solved = false, old = false, rivals = false; };
/** Reads the sections of a question. why: what is wrong with it. */
inline bool ask(std::istream& in, Order& o, std::string& why) {
  Question& q = o.q; std::string name; bool hand = false; std::vector<std::string> met; const auto no = [&](const std::string& s) { why = s; return false; };
  while (in >> name) {
    double count; if (name.size() > 12 || !(in >> count) || count < 0 || count > 20000 || count != std::floor(count)) return no("bad section"); std::vector<double> v(size_t(count), 0.); for (double& x : v) if (!(in >> x) || !(std::abs(x) <= 9007199254740991.)) return no("bad number in " + name);
    const bool many = name == "seen" || name == "range"; if (!many && std::find(met.begin(), met.end(), name) != met.end()) return no("section twice: " + name); met.push_back(name);
    size_t at = 0; bool whole = true; const auto next = [&](double low, double high) { const double x = at < v.size() ? v[at] : low - 1; at++; if (!(x >= low && x <= high) || x != std::floor(x)) { whole = false; return 0; } return int(x); };
    if (name == "hand") {
      hand = true; q.id = next(1, 2e9); q.roll = next(0, 999); { const double s = at < v.size() ? v[at] : -1; at++; if (s < 0 || s != std::floor(s)) whole = false; else q.seed = uint64_t(s); }
      q.stakes.sb = next(0, 2e9); q.stakes.bb = next(0, 2e9); q.stakes.ante = next(0, 2e9); q.stakes.bigBlindAnte = next(0, 1) == 1; q.stakes.straddle = next(0, 2e9); q.rake = next(0, 1000); q.cap = next(0, 2e9); q.dealer = next(0, 7); q.seat = next(0, 7);
      for (int& c : q.chips) c = next(0, 2e9); q.card[0] = next(-1, 51); q.card[1] = next(-1, 51); q.n = next(0, 5); for (int i = 0; i < q.n; i++) q.board[i] = next(0, 51); const int m = next(0, 400); q.steps.resize(size_t(m)); for (auto& s : q.steps) { s.action = next(0, 2); s.to = next(0, 2e9); }
    } else if (name == "prizes") { q.prize = v; at = v.size(); if (v.size() > 5000) return no("too many prizes"); }
    else if (name == "field") { if (v.size() % 2 || v.size() > 600) return no("bad section field"); for (size_t i = 0; i < v.size(); i += 2) q.field.push_back({ v[i], v[i + 1] >= 0 && v[i + 1] <= 1e6 ? int(v[i + 1]) : -1 }); at = v.size(); }
    else if (name == "adapt") { q.trust.on = next(0, 1) == 1; q.trust.z = next(0, 1000) / 100.; q.trust.least = next(1, 100000); }
    else if (name == "seen") { const int s = next(0, 7); if (v.size() != size_t(Seen::NUMBERS) + 1) return no("bad section seen"); q.known[s] = true; q.seen[s].each([&](double& x) { x = at < v.size() ? v[at] / 1000 : 0; at++; }); if (!q.seen[s].sound()) return no("impossible numbers in section seen"); }
    else if (name == "also") { if (v.size() > 6) return no("too many choices"); while (at < v.size()) q.also.push_back(next(1, 2e9)); }
    else if (name == "range") { const int s = next(0, 7); if (v.size() != size_t(COMBOS) + 1) return no("bad section range"); q.given[s].resize(COMBOS); for (float& x : q.given[s]) x = float(next(0, 1000)) / 1000; }
    else if (name == "shown") { if (v.size() % 3 || v.size() > 24) return no("bad section shown"); while (at < v.size()) { const int s = next(0, 7); q.shown[s][0] = next(0, 51); q.shown[s][1] = next(0, 51); } }
    else if (name == "effort") q.effort = next(0, 4);
    else if (name == "style") { o.style = next(S_LEARNED, S_BIG); }
    else if (name == "against") { if (v.size() % 2 || v.size() > 16) return no("bad section against"); o.rivals = true; while (at < v.size()) { const int s = next(0, 7); o.against[s] = next(S_LEARNED, S_BIG); } }
    else if (name == "pick") { o.street = next(0, 3); o.number = next(1, 200); o.tries = next(1, 2000000); if (at < v.size()) { o.least = next(0, 400); o.most = next(o.least, 400); } }
    else if (name == "want") { while (at < v.size()) { const int w = next(1, 3); (w == 1 ? o.values : w == 2 ? o.solved : o.old) = true; } }
    else return no("unknown section " + name.substr(0, 12));
    if (!whole || at != v.size()) return no("bad section " + name);
  }
  return hand || no("no hand");
}

/** A number in the shortest form that is exact enough. */
struct Out {
  std::string s; void text(const char* x) { s += x; }
  void number(double x) { char b[40]; if (!(std::abs(x) < 1e300)) { s += "null"; return; } std::snprintf(b, sizeof b, "%.10g", x); s += b; }
  void whole(long x) { s += std::to_string(x); }
  void field(const char* name, double x) { s += '"'; s += name; s += "\":"; number(x); s += ','; }
  void field(const char* name, const char* x) { s += '"'; s += name; s += "\":\""; s += x; s += "\","; }
  void flag(const char* name, bool x) { s += '"'; s += name; s += x ? "\":true," : "\":false,"; }
  void close(char c) { if (s.back() == ',') s.back() = c; else s += c; }
  void send() { s += '\n'; std::fputs(s.c_str(), stdout); }
};
inline void begin(Out& w, const char* build, const char* mode, const Question& q) { w.text("{"); w.field("build", build); w.field("mode", mode); w.field("id", q.id); }

inline void print(const Question& q, const Answer& a, const char* build) {
  Out w; const Choice& c = a.choices[size_t(a.chosen)]; begin(w, build, "5.41", q); w.field("type", c.type); w.field("amount", c.act == ALLIN ? c.to : 0); w.field("roll", q.roll); w.field("method", a.method); w.field("samples", double(a.deals)); w.field("se", a.error); w.field("gap", a.gap); w.field("ms", a.ms);
  w.flag("learned", a.met); w.field("unknown", a.unknown); w.field("utility", a.money ? "ICM" : "chips"); if (a.money) w.field("risk", a.risk); w.text("\"choices\":[");
  for (const Choice& x : a.choices) { w.text("{"); w.field("type", x.type); w.field("amount", x.act == ALLIN ? x.to : 0); w.field("value", x.value); w.field("se", x.error); w.field("noise", std::max(x.noise, x.doubt)); w.field("share", x.share); w.field("learned", std::floor(x.leads || x.act <= CALL || x.learned > 0 ? 1000 * x.learned + .5 : 0)); if (x.also) { w.flag("also", true); if (x.vague) w.flag("rare", true); } w.close('}'); w.text(","); }
  w.close(']'); w.text(",\"assumed\":["); for (int x : a.assumed) { w.whole(x); w.text(","); } w.close(']'); w.text(",\"adapted\":["); bool any = false; for (int i = 0; i < SEATS; i++) if (a.adapted[i]) { w.whole(i); w.text(","); any = true; } if (any) w.close(']'); else w.text("]"); w.text("}"); w.send();
}

inline bool find(Policy& p) { if (p.beside("live541.dat")) return true; std::fprintf(stderr, "live541.dat is missing or damaged\n"); return false; }
inline int refuse(const std::string& why) { std::fprintf(stderr, "bad question: %s\n", why.c_str()); return 2; }

inline int live(const char* build) {
  Order o; std::string why; if (!ask(std::cin, o, why)) return refuse(why); Policy policy; if (!find(policy)) return 4; const Question& q = o.q;
  if (o.style >= 0) {      // a practice opponent: his chances for each move, nothing is calculated
    const auto began = std::chrono::steady_clock::now(); int styles[SEATS]; for (int& s : styles) s = o.style; Truth t(policy, Tuning{}, q, styles); if (!t.replay()) return refuse(t.wrong); t.ready(); Move m[16]; int n = 0; const int k = T.combo[q.card[0]][q.card[1]], street = t.table.street; std::vector<Move> all;
    const auto add = [&](double w) { for (int i = 0; i < n; i++) { bool found = false; for (auto& x : all) if (x.act == m[i].act && x.to == m[i].to) { x.p += w * m[i].p; found = true; } if (!found) all.push_back({ m[i].act, m[i].to, w * m[i].p }); } };
    if (o.style == S_LEARNED || o.style == S_FOLDS || o.style == S_RAISES || o.style == S_BIG) situation(t.table, t.form, t.risky ? &t.risk : nullptr).each([&](int at, float w) { n = t.learnedMoves(q.seat, t.table, at, street ? t.group[size_t(street - 1) * COMBOS + size_t(k)] : T.pre[k], m); add(w); });
    else { n = Truth::moves(o.style, t.table, !Truth::simple(o.style) ? 0 : street ? t.good[street - 1][size_t(k)] : Truth::goodPre(T.pre[k]), m); add(1); }
    Answer a; const Legal l = t.table.legal(); std::sort(all.begin(), all.end(), [](const Move& x, const Move& y) { return x.act != y.act ? x.act < y.act : x.to < y.to; }); std::vector<double> x; for (const auto& y : all) if (y.p > 0) { a.choices.push_back({ y.act == FOLD ? "fold" : y.act == CALL ? (l.canCheck ? "check" : "call") : "raise", y.act, y.to, float(y.p), false, true, -1 }); x.push_back(y.p); }
    if (x.empty()) return 3; double left = 0; for (double y : x) left += y; for (double& y : x) y /= left; a.chosen = Live::draw(a.choices, x, q.roll); a.method = "style"; for (int& y : a.assumed) y = -1; a.money = t.money.on; a.risk = 1; a.ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - began).count(); if (a.chosen < 0) return 3; print(q, a, build); return 0;
  }
  if (o.rivals) {      // the others really play these styles: what they can hold and how they go on is known
    Tuning t; t.solve = t.guard = false; t.calm = .002; t.small = .01; t.unmet = t.prized = t.early = 1; t.sizes = 2; t.work *= 4; o.against[q.seat] = S_LEARNED;      // their play is known, so the best choice may be taken nearly alone, and then its value must be known well: before the flop, with six players, the usual work is 1,200 deals
    Truth game(policy, t, q, o.against); if (!game.replayReally()) return refuse(game.wrong ? game.wrong : "it is not the turn of this seat"); const Answer a = game.decide(); if (a.chosen < 0) { std::fprintf(stderr, "%s\n", game.wrong ? game.wrong : "no result"); return 3; } print(q, a, build); return 0;
  }
  Live game(policy, Tuning{}, q); if (!game.replay()) return refuse(game.wrong); const Answer a = game.decide(); if (a.chosen < 0) { std::fprintf(stderr, "%s\n", game.wrong ? game.wrong : "no result"); return 3; } print(q, a, build); return 0;
}

// ---------------------------------------------------------------- what is known about a player, in words that the app can show

struct Trait { const char* name; double did, usual, z; bool counts; };      // did, usual: how often in 100 decisions; z: standard errors between them; counts: the calculation uses it
inline std::vector<Trait> traits(const Seen& s, const Trust& trust) {
  const Model m = Model::of(s, trust); std::vector<Trait> v; const auto sum = [&](const char* name, std::initializer_list<int> kinds, std::initializer_list<int> acts) { double n = 0, did = 0, usual = 0, spread = 0; bool counts = false; for (int k : kinds) { n += s.count(k); for (int a : acts) { did += s.did[k][a]; usual += s.usual[k][a]; spread += s.spread[k][a]; counts |= m.use[k] && std::abs(m.factor[k][a] - 1) > .05f; } } v.push_back({ name, n ? 100 * did / n : 0, n ? 100 * usual / n : 0, spread > 0 ? (did - usual) / std::sqrt(spread) : 0, counts }); };
  sum("plays", { 0, 1 }, { 1, 2, 3 }); sum("raises", { 0, 1, 2, 3, 4, 5 }, { 2, 3 }); sum("allin", { 0, 1, 2, 3, 4, 5 }, { 3 }); sum("folds", { 1, 2, 4, 5 }, { 0 }); sum("calls", { 1, 2, 4, 5 }, { 1 }); const double n = s.raises[0] + s.raises[1], x = s.size[0] + s.size[1]; v.push_back({ "size", n ? 100 * exp2of(x / n) : 100, 100, n ? x / std::sqrt(n) / .6 : 0, m.size[0] != 0 || m.size[1] != 0 }); return v;
}
inline void tell(Out& w, int seat, const Seen& s, const Trust& t) {
  double n = 0; for (int k = 0; k < KINDS; k++) n += s.count(k); w.text("{"); w.field("seat", seat); w.field("hands", s.hands); w.field("decisions", n); w.field("loose", Model::looseOf(s)); w.field("sure", 100 * (1 - chanceOf(s))); w.field("needed", 100 * (1 - beyondOf(t.z))); w.flag("used", Model::of(s, t).on); w.text("\"traits\":{"); for (const auto& x : traits(s, t)) { w.text("\""); w.text(x.name); w.text("\":{"); w.field("did", x.did); w.field("usual", x.usual); w.field("z", x.z); w.flag("counts", x.counts); w.close('}'); w.text(","); } w.close('}');
  w.text(",\"seen\":["); Seen c = s; c.each([&](double& x) { w.number(std::floor(x * 1000 + .5)); w.text(","); }); w.close(']'); w.text("}");
}
inline int read(const char* build) {
  Order o; std::string why; if (!ask(std::cin, o, why)) return refuse(why); Policy policy; if (!find(policy)) return 4; Question& q = o.q; if (!q.trust.on) q.trust = Trust{ true, 1.5, 12 }; const auto began = std::chrono::steady_clock::now();
  Seen next[SEATS]; for (int i = 0; i < SEATS; i++) next[i] = q.seen[i]; Live game(policy, Tuning{}, q); if (!game.read(next)) return refuse(game.wrong);
  Out w; begin(w, build, "read541", q); w.field("ms", std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - began).count()); w.text("\"seats\":["); for (int i = 0; i < SEATS; i++) if (game.table.in >> i & 1) { tell(w, i, next[i], q.trust); w.text(","); } w.close(']'); w.text("}"); w.send(); return 0;
}

// ---------------------------------------------------------------- the strategy at a decision, for charts and for looking around

inline int node(const char* build) {
  Order o; std::string why; if (!ask(std::cin, o, why)) return refuse(why); Policy policy; if (!find(policy)) return 4; Question& q = o.q; const auto began = std::chrono::steady_clock::now(); q.card[0] = q.card[1] = -1;
  Live game(policy, Tuning{}, q); if (!game.open(false, true)) return refuse(game.wrong); for (const auto& s : q.steps) { if (!game.possible(s)) return refuse(game.wrong); game.advance(s); } if (game.table.over) return refuse("the hand is over"); q.seat = game.table.actor; Live g(policy, Tuning{}, q); if (!g.replay(true)) return refuse(g.wrong);
  const Table& t = g.table; const Legal l = t.legal(); const int street = t.street, hands = street ? COMBOS : CLASSES; struct Column { const char* type; int act, to; }; std::vector<Column> column; std::vector<std::vector<float>> share, value; const char* method = "learned"; double gap = 0;
  const auto of = [&](int act, int to) { for (size_t i = 0; i < column.size(); i++) if (column[i].act == act && column[i].to == to) return i; column.push_back({ act == FOLD ? "fold" : act == CALL ? (l.canCheck ? "check" : "call") : "raise", act, to }); share.emplace_back(size_t(hands), -1.f); return column.size() - 1; };
  Live::RiverPlay x; if (o.solved && street == 3 && bits(t.live()) == 2 && !o.old) {
    if (!g.river(x, -1)) return 3; g.led(x.game); method = "solved"; gap = x.gap; const std::vector<float> &s = x.share, &v = x.value; const auto& k = x.game.nodes[size_t(x.game.here)]; const auto& side = x.game.side[0]; const size_t n = size_t(side.n); const double factor = x.pot / x.per[0];
    const int spare = x.game.spare(); std::vector<int> as(size_t(k.n)); for (int a = 0; a < k.n; a++) as[size_t(a)] = a;
    if (spare >= 0) { double far = 1e9; for (int a = 0; a < k.n; a++) if (a != spare && k.act[a] == ALLIN) if (const double d = std::abs(log2of(double(k.to[spare] - t.currentBet) / std::max(1, k.to[a] - t.currentBet))); d < far) { far = d; as[size_t(spare)] = a; } }
    for (int a = 0; a < k.n; a++) if (a != spare) { const size_t c = of(k.act[a] <= CALL ? k.act[a] : int(ALLIN), k.act[a] <= CALL ? 0 : k.to[a]); value.resize(column.size(), std::vector<float>(size_t(hands), __builtin_nanf(""))); for (size_t i = 0; i < n; i++) { share[c][size_t(side.combo[i])] = s[size_t(a) * n + i] + (spare >= 0 && as[size_t(spare)] == a ? s[size_t(spare) * n + i] : 0); value[c][size_t(side.combo[i])] = v[size_t(a) * n + i] * float(factor) + float(x.shift); } }
  } else if (o.old) {
    method = "learned 5.40"; em540::Policy past; if (!past.beside("live540.dat")) { std::fprintf(stderr, "live540.dat is missing or damaged\n"); return 4; } em540::flops(); const em540::Strategy s(past); int styles[SEATS] = {}; Truth z(policy, Tuning{}, q, styles, &past); if (!z.open(false, true)) return refuse(z.wrong); z.ready();
    const em540::Spot spot = em540::asked(t, z.pastForm); const em540::Options p = em540::options(t, spot); const uint8_t* group = street ? &z.pastGroup[size_t(street - 1) * COMBOS] : nullptr; std::vector<size_t> to(em540::ACTIONS, 0); for (int a = 0; a < em540::ACTIONS; a++) if (p.mask >> a & 1) to[size_t(a)] = of(a <= em540::CALL ? a : int(ALLIN), a <= em540::CALL ? 0 : p.to[a]);
    for (int h = 0; h < hands; h++) { const int k = group ? group[h] : h; if (k == 255) continue; float y[em540::ACTIONS]; s.shares(spot, p, k, double(l.callAmount) / (t.pot(t.actor) + l.callAmount), y); for (auto& c : share) c[size_t(h)] = 0; for (int a = 0; a < em540::ACTIONS; a++) if (p.mask >> a & 1) share[to[size_t(a)]][size_t(h)] += y[a]; }
  } else {
    const uint8_t* group = street ? &g.group[size_t(street - 1) * COMBOS] : nullptr; const int groups = street ? GROUPS : CLASSES; std::vector<std::array<float, ACTIONS>> all(size_t(groups), std::array<float, ACTIONS>{}); std::vector<float> part(size_t(groups), 0.f); uint8_t mask = 0; int size[ACTIONS] = {};
    g.spot().each([&](int at, float w) { const uint8_t m = choices(at); const Options p = options(t, m); mask |= m; for (int a = R1; a <= ALLIN; a++) if (m >> a & 1) size[a] = p.to[a]; for (int k = 0; k < groups; k++) { float y[ACTIONS]; if (!g.ask(at, k, y)) continue; part[size_t(k)] += w; for (int a = 0; a < ACTIONS; a++) all[size_t(k)][size_t(a)] += w * y[a]; } });
    if (l.canCheck) mask &= uint8_t(~(1 << FOLD)); if (!l.canRaise) mask &= 3; size_t to[ACTIONS] = {}; for (int a = 0; a < ACTIONS; a++) if (mask >> a & 1) to[a] = of(a <= CALL ? a : int(ALLIN), a <= CALL ? 0 : size[a]);
    for (int h = 0; h < hands; h++) { const int k = group ? group[h] : h; if (k == 255 || part[size_t(k)] <= 0) continue; for (auto& c : share) c[size_t(h)] = 0; double sum = 0; for (int a = 0; a < ACTIONS; a++) if (mask >> a & 1) sum += all[size_t(k)][size_t(a)]; for (int a = 0; a < ACTIONS; a++) if (mask >> a & 1) share[to[a]][size_t(h)] += sum > 0 ? float(all[size_t(k)][size_t(a)] / sum) : a == CALL; }
    if (o.values && !street) {      // the values of all starting hands, each with the same number of deals
      value.assign(column.size(), std::vector<float>(size_t(hands), __builtin_nanf(""))); Tuning few; few.first = few.most = q.effort >= 3 ? 4096 : 1024; few.sizes = 0;
      for (int c = 0; c < CLASSES; c++) { int k = 0; while (T.pre[k] != c) k++; Question w = q; w.card[0] = T.first[k]; w.card[1] = T.second[k]; w.effort = 2; w.also.clear(); Live one(policy, few, w, &g); if (!one.replay()) continue; const Answer a = one.decide(); for (const auto& y : a.choices) for (size_t i = 0; i < column.size(); i++) if (column[i].act == y.act && column[i].to == (y.act == ALLIN ? y.to : 0)) value[i][size_t(c)] = float(y.value); }
    }
  }
  Out w; begin(w, build, "node541", q); w.field("method", method); w.field("street", street); w.field("actor", t.actor); w.field("pot", t.pot()); w.field("toCall", l.callAmount); w.field("minRaiseTo", l.canRaise ? l.minRaiseTo : 0); w.field("maxRaiseTo", l.canRaise ? l.maxRaiseTo : 0); w.field("utility", g.money.on ? "ICM" : "chips"); w.field("gap", gap);
  w.text("\"choices\":["); for (const auto& c : column) { w.text("{"); w.field("type", c.type); w.field("amount", c.act == ALLIN ? c.to : 0); w.close('}'); w.text(","); } w.close(']');
  const auto rows = [&](const char* name, const std::vector<std::vector<float>>& v, bool shares) { w.text(",\""); w.text(name); w.text("\":["); for (const auto& r : v) { w.text("["); for (float y : r) { if (shares) w.whole(y < 0 ? -1 : long(1000 * y + .5f)); else { char b[24]; if (std::abs(y) < 1e30f) { std::snprintf(b, sizeof b, "%.5g", double(y)); w.text(b); } else w.text("null"); } w.text(","); } w.close(']'); w.text(","); } w.close(']'); };
  rows("shares", share, true); if (!value.empty()) rows("values", value, false);
  w.text(",\"ranges\":{"); for (int i = 0; i < SEATS; i++) if (t.live() >> i & 1) {      // before the flop by starting hands, later by combinations; 1000 = the most likely hand
    w.text("\""); w.whole(i); w.text("\":["); const auto& r = g.range[i]; if (street) for (float y : r) { w.whole(long(1000 * y + .5f)); w.text(","); } else { std::vector<float> c(CLASSES, 0.f); for (int k = 0; k < COMBOS; k++) c[T.pre[k]] = std::max(c[T.pre[k]], r[size_t(k)]); for (float y : c) { w.whole(long(1000 * y + .5f)); w.text(","); } } w.close(']'); w.text(","); }
  w.close('}'); w.text(","); w.field("ms", std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - began).count()); w.close('}'); w.send(); return 0;
}

// ---------------------------------------------------------------- situations for training

inline int spot(const char* build) {
  Order o; std::string why; if (!ask(std::cin, o, why)) return refuse(why); if (!o.number) return refuse("no section pick"); Policy policy; if (!find(policy)) return 4; const Question& q = o.q; if (!q.steps.empty()) return refuse("actions in a question for new situations");
  const auto began = std::chrono::steady_clock::now(); o.against[q.seat] = S_LEARNED; Truth g(policy, Tuning{}, q, o.against); if (!g.open(false, true)) return refuse(g.wrong); if (!(g.table.in >> q.seat & 1)) return refuse("nobody sits on this seat"); g.ready(); if (!g.prepare()) return 3;
  Rng r(q.seed); Out w; begin(w, build, "spot541", q); w.text("\"spots\":["); auto d = std::make_unique<Deal>(); int found = 0, tried = 0; struct Step { int a, to; };
  while (found < o.number && tried < o.tries) {
    tried++; if (!g.deal(*d, r)) return 3; Table t = g.table; int used[SEATS] = {}, raises = 0; std::vector<Step> steps; std::vector<size_t> here;      // here: our decisions on this street, with as many raises before the flop as are wanted
    while (!t.over && t.street <= o.street && !(t.folded >> q.seat & 1)) {
      if (t.actor == q.seat && t.street == o.street && raises >= o.least && raises <= o.most) here.push_back(steps.size()); const Legal l = t.legal(); int a, to; g.play(t, *d, t.actor, used[t.actor]++, a, to);
      if (a == FOLD && l.canCheck) a = CALL; if (a > CALL && !l.canRaise) a = CALL; if (a > CALL) to = std::min(l.maxRaiseTo, std::max(l.minRaiseTo, to)); else to = 0; raises += a > CALL && !t.street; steps.push_back({ a <= CALL ? a : 2, to }); t.act(a <= CALL ? a : int(ALLIN), to);
    }
    if (here.empty()) continue; found++; steps.resize(here[size_t(r.below(int(here.size())))]); Table x = g.table; for (const auto& s : steps) x.act(s.a == 2 ? int(ALLIN) : s.a, s.to);
    const int n = x.street ? x.street + 2 : 0, group = g.groupOf(*d, x.street, q.seat); const Legal l = x.legal(); struct Way { const char* type; int to; double share; }; std::vector<Way> ways; double all = 0;
    situation(x, d->texture, g.risky ? &g.risk : nullptr).each([&](int at, float part) { const uint8_t mask = choices(at); const Options p = options(x, mask); float y[ACTIONS]; if (!policy.shares(at, group, y)) return; for (int a = 0; a < ACTIONS; a++) if (y[a] > 0) { const char* type = a == FOLD ? "fold" : a == CALL ? (l.canCheck ? "check" : "call") : "raise"; const int to = a > CALL ? p.to[a] : 0; all += part * y[a]; bool known = false; for (auto& z : ways) if (z.type == type && z.to == to) { z.share += part * y[a]; known = true; } if (!known) ways.push_back({ type, to, part * y[a] }); } });
    w.text("{\"steps\":["); for (const auto& s : steps) { w.text("["); w.whole(s.a); w.text(","); w.whole(s.to); w.text("],"); } if (steps.empty()) w.text("]"); else w.close(']');
    w.text(",\"street\":"); w.whole(x.street); w.text(",\"cards\":["); w.whole(d->card[q.seat][0]); w.text(","); w.whole(d->card[q.seat][1]); w.text("],\"board\":["); for (int i = 0; i < 5; i++) { w.whole(d->board[i]); w.text(","); } w.close(']'); w.text(",\"known\":"); w.whole(n);
    w.text(",\"hands\":["); for (int i = 0; i < SEATS; i++) { if (g.table.in >> i & 1) { w.text("["); w.whole(d->card[i][0]); w.text(","); w.whole(d->card[i][1]); w.text("]"); } else w.text("null"); w.text(","); } w.close(']');
    w.text(",\"learned\":["); for (const auto& z : ways) { w.text("{"); w.field("type", z.type); w.field("amount", z.to); w.field("share", std::floor(1000 * z.share / all + .5)); w.close('}'); w.text(","); } if (ways.empty()) w.text("]"); else w.close(']'); w.text("},");
  }
  if (found) w.close(']'); else w.text("]"); w.text(","); w.field("tried", tried); w.field("ms", std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - began).count()); w.close('}'); w.send(); return 0;
}

/** The mode of this name, or -1. */
inline int mode(const char* name, const char* build) { return !std::strcmp(name, "--live541") ? live(build) : !std::strcmp(name, "--read541") ? read(build) : !std::strcmp(name, "--node541") ? node(build) : !std::strcmp(name, "--spot541") ? spot(build) : -1; }

}   // namespace em541
