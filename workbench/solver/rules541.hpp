// EightMax 5.41, measuring only: learned strategies as fixed rules, played straight from the prepared boards (no ranges, no calculation), so millions of hands a minute.
#pragma once
#include "learn541.hpp"
#include "policy541.hpp"
#include "live540.hpp"
namespace em541 {

/** The strategy of 5.41, from the memory of the training or from the shipped file. */
struct NewRule : Rule {
  const Boards& boards; std::unique_ptr<Memory> memory; Policy policy; mutable std::atomic<uint64_t> asked{0}, unknown{0};
  NewRule(const Boards& b, const std::string& name) : boards(b) { if (name.size() > 4 && name.substr(name.size() - 4) == ".mem") { memory = std::make_unique<Memory>(12); if (!memory->load(name)) fail("cannot read " + name); } else if (!policy.open(name.c_str())) fail("cannot read " + name); }
  void choose(const Table& t, int board, const uint8_t (*hole)[2], uint64_t luck, int& action, int& to) override {
    const int p = t.actor, q = t.street, k = T.combo[hole[p][0]][hole[p][1]], g = q ? boards.group[size_t(board) * 3 * COMBOS + size_t(q - 1) * COMBOS + size_t(k)] : T.pre[k];
    uint64_t z = luck; const int at = situation(t, &boards.form[size_t(board) * 3]).pick(Rng::mix(z)); const uint8_t mask = choices(at); float x[ACTIONS] = {}; bool seen = false; asked.fetch_add(1, std::memory_order_relaxed);
    if (memory) { if (const Node* n = memory->find(at)) { float sum = 0; for (int a = 0; a < ACTIONS; a++) sum += n[g].used[a]; if (sum > 0) { seen = true; for (int a = 0; a < ACTIONS; a++) x[a] = n[g].used[a] / sum; } } } else seen = policy.shares(at, g, x);
    if (!seen) { unknown.fetch_add(1, std::memory_order_relaxed); x[mask >> FOLD & 1 ? FOLD : CALL] = 1; }
    float u = float(luck >> 40) * 0x1p-24f; action = CALL; for (int a = 0; a < ACTIONS; a++) if (x[a] > 0) { action = a; if (u < x[a]) break; u -= x[a]; }
    to = action > CALL ? options(t, mask).to[action] : 0;
  }
};

/** The strategy of 5.40, from its file. */
struct OldRule : Rule {
  const Boards& boards; em540::Policy policy; em540::Strategy strategy{ policy }; std::vector<uint8_t> group, form;
  OldRule(const Boards& b, const std::string& name) : boards(b), group(size_t(b.count) * 3 * COMBOS), form(size_t(b.count) * 3) {
    if (!policy.open(name.c_str())) fail("cannot read " + name); em540::flops(); std::atomic<int> todo{0};
    parallel([&](int) { em540::Scratch w; for (int i; (i = todo++) < b.count;) { Board x; uint8_t* g = &group[size_t(i) * 3 * COMBOS]; for (int q = 0; q < 3; q++) { x.set(&b.card[size_t(i) * 5], q + 3); form[size_t(i) * 3 + size_t(q)] = uint8_t(x.texture()); if (q) em540::groups(x, w, g + q * COMBOS); else em540::groupsFlop(x, policy.flop, g); } } });
  }
  void choose(const Table& t, int board, const uint8_t (*hole)[2], uint64_t luck, int& action, int& to) override {
    const int p = t.actor, q = t.street, k = T.combo[hole[p][0]][hole[p][1]], g = q ? group[size_t(board) * 3 * COMBOS + size_t(q - 1) * COMBOS + size_t(k)] : T.pre[k];
    const em540::Spot s = em540::asked(t, &form[size_t(board) * 3]); const em540::Options o = em540::options(t, s); const Legal l = t.legal(); float x[em540::ACTIONS]; strategy.shares(s, o, g, double(l.callAmount) / (t.pot(p) + l.callAmount), x);
    float u = float(luck >> 40) * 0x1p-24f; int c = em540::CALL; for (int a = 0; a < em540::ACTIONS; a++) if (x[a] > 0) { c = a; if (u < x[a]) break; u -= x[a]; }
    action = c <= em540::CALL ? c : ALLIN; to = c > em540::CALL ? o.to[c] : 0;
  }
};

inline std::unique_ptr<Rule> ruleOf(const Boards& b, const std::string& name) { if (name.rfind("old:", 0) == 0) return std::make_unique<OldRule>(b, name.substr(4)); return std::make_unique<NewRule>(b, name); }

}   // namespace em541
