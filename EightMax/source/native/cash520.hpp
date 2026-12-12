// EightMax 5.20 (Phase 10, cash games): the cash rules cash-5.20-v1 of a study. Included by mw.cpp after mw_es.hpp.
//
// A spec with a rake or a straddle carries "protocol":5, "baseProtocol" (1, 3 or 4: the protocol it would have had)
// and "cash":{"model":"cash-5.20-v1","rake":{"rate":r,"cap":c}?,"straddle":{"seat":0,"amount":2}?} (DESIGN-5.20
// section 3.1). mw_create validates it here and then parses the rest as the base protocol. Programs 5.10 to 5.19
// refuse protocol 5 ("Unsupported native protocol version") and the state magics EMMC4/EMMC1/EMMC3/EMMCG.
//   rake      Rules::potsRaked (mw_es.hpp) for base 4; base 1/3 terminals carry the raked pots of the JavaScript tree
//   straddle  Rules::root (base 4); the JavaScript tree (base 3)
//   key       cashKey: FNV-1a 64 of "rate=<R>;cap=<C>;straddle=<S>" (section 3.2), the "payoffKey" of every header
//             a cash study writes, beside "payoffModel":"cash-5.20-v1". No study identifier is derived from it.
#pragma once
namespace cash520 {
constexpr const char *MODEL = "cash-5.20-v1";
struct Cash {
  bool on = false; int base = 0;
  bool rake = false, capped = false; double rate = 0, cap = 0;
  bool straddle = false;
  std::string key;   // cashKey, 16 lower-case hexadecimal digits
  // 5.27 (plan-5.27.json item 16): the earlier contributions of a postflop base-1/3 study ("potInputs"), when given
  bool potInputs = false; double prior[8] = {0}; std::vector<double> folded; double common = 0;
};
// the 16 lower-case hexadecimal digits of the IEEE-754 bits of v (most significant first)
inline std::string bitsHex(double v) { uint64_t u; std::memcpy(&u, &v, 8); char b[20]; std::snprintf(b, sizeof b, "%016llx", (unsigned long long)u); return b; }
inline std::string keyText(const Cash &c) {
  return "rate=" + (c.rake ? bitsHex(c.rate) : std::string("none")) + ";cap=" + (c.rake && c.capped ? bitsHex(c.cap) : std::string("none")) +
         ";straddle=" + (c.straddle ? "0:" + bitsHex(2.0) : std::string("none"));
}
inline std::string fnv64(const std::string &text) {
  uint64_t h = 0xcbf29ce484222325ULL; for (unsigned char ch : text) { h ^= ch; h *= 0x100000001b3ULL; }
  char b[20]; std::snprintf(b, sizeof b, "%016llx", (unsigned long long)h); return b;
}
inline const char *STRADDLE_ONLY = "5.20 supports a 2 bb straddle by the first seat to act only";
// The cash object of a protocol-5 spec (and what it cannot be combined with). Returns the refusal or nullptr.
inline const char *parse(const JV *root, Cash &c) {
  const JV *bp = jget(root, "baseProtocol");
  if (!bp || bp->type != J_NUM || !(bp->num == 1 || bp->num == 3 || bp->num == 4)) return "Protocol 5 (cash rules cash-5.20-v1) needs \"baseProtocol\" 1, 3 or 4";
  const JV *o = jget(root, "cash");
  if (!o || o->type != J_OBJ) return "Protocol 5 needs a \"cash\" object (cash-5.20-v1: a rake, a straddle or both)";
  for (int i = 0; i < o->n; i++) if (std::strcmp(o->keys[i], "model") && std::strcmp(o->keys[i], "rake") && std::strcmp(o->keys[i], "straddle")) return "Unknown key in the cash rules (cash-5.20-v1 takes \"model\", \"rake\" and \"straddle\")";
  const char *model = jstr(jget(o, "model"));
  if (!model || std::strcmp(model, MODEL)) return "Unknown cash.model (this program knows \"cash-5.20-v1\")";
  if (const JV *r = jget(o, "rake")) {
    if (r->type != J_OBJ) return "cash.rake must be an object {\"rate\": r, \"cap\": c} (cap optional)";
    for (int i = 0; i < r->n; i++) if (std::strcmp(r->keys[i], "rate") && std::strcmp(r->keys[i], "cap")) return "Unknown key in cash.rake (it takes \"rate\" and \"cap\")";
    const JV *rate = jget(r, "rate"), *cap = jget(r, "cap");
    if (!rate || rate->type != J_NUM || !std::isfinite(rate->num) || !(rate->num > 0) || !(rate->num <= 0.25)) return "cash.rake.rate must be above 0 and at most 0.25";
    if (cap && (cap->type != J_NUM || !std::isfinite(cap->num) || !(cap->num > 0))) return "cash.rake.cap must be a positive number of bb (leave it out for no cap)";
    c.rake = true; c.rate = rate->num; c.capped = cap != nullptr; c.cap = cap ? cap->num : 0;
  }
  if (const JV *s = jget(o, "straddle")) {
    const JV *seat = jget(s, "seat"), *amount = jget(s, "amount"), *n = jget(root, "n"), *board = jget(root, "board");
    if (s->type != J_OBJ || s->n != 2 || !seat || seat->type != J_NUM || seat->num != 0 || !amount || amount->type != J_NUM || amount->num != 2 ||
        bp->num == 1 || !n || n->type != J_NUM || !(n->num >= 3) || !board || board->type != J_ARR || board->n != 0) return STRADDLE_ONLY;
    c.straddle = true;
  }
  if (!c.rake && !c.straddle) return "Protocol 5 needs a rake or a straddle in its cash rules (cash-5.20-v1)";
  if (jget(root, "icm")) return "Cash rules (rake or straddle) cannot be combined with a tournament payoff (icm)";
  { const JV *sh = jget(jget(root, "rules"), "shove"), *so = jget(root, "shoveOnly");
    if ((sh && sh->type == J_BOOL && sh->num != 0) || (so && so->type == J_BOOL && so->num != 0)) return "Cash rules (rake or straddle) cannot be combined with shove mode"; }
  // 5.27: "potInputs":{"prior":[n numbers],"folded":[numbers],"common":c} - the earlier contributions of a postflop
  // base-1/3 study, so that mw_create can check its pots (cash520_check.hpp). Not part of the cash key.
  if (const JV *pi = jget(root, "potInputs")) {
    const JV *n = jget(root, "n"), *pr = jget(pi, "prior"), *fo = jget(pi, "folded"), *co = jget(pi, "common");
    const char *BADPI = "potInputs must be {\"prior\": one number for each seat, \"folded\": numbers, \"common\": a number}, none negative";
    if (bp->num == 4) return "potInputs is for a study of base protocol 1 or 3 (base 4 carries its betting rules)";
    if (pi->type != J_OBJ || pi->n != 3 || !n || n->type != J_NUM || !pr || pr->type != J_ARR || pr->n != (int)n->num || !fo || fo->type != J_ARR ||
        fo->n + pr->n > 8 || !co || co->type != J_NUM || !std::isfinite(co->num) || co->num < 0) return BADPI;
    for (int i = 0; i < pr->n; i++) { const JV *v = pr->items[i]; if (v->type != J_NUM || !std::isfinite(v->num) || v->num < 0) return BADPI; c.prior[i] = v->num; }
    for (int i = 0; i < fo->n; i++) { const JV *v = fo->items[i]; if (v->type != J_NUM || !std::isfinite(v->num) || v->num < 0) return BADPI; c.folded.push_back(v->num); }
    c.common = co->num; c.potInputs = true;
  }
  c.base = (int)bp->num; c.on = true; c.key = fnv64(keyText(c));
  return nullptr;
}
// Base 4: the straddle's stack and blinds (section 2), then the rules take the rake and the straddle.
inline const char *rules(const Cash &c, int n, es::Rules &R) {
  if (R.shove) return "Cash rules (rake or straddle) cannot be combined with shove mode";
  if (c.straddle) {
    if (!(R.stacks[0] > 2)) return "The straddler needs more than 2 bb";
    for (int p = 0; p < n; p++) {
      const double want = p == 0 ? 2.0 : p == n - 1 ? std::min(R.stacks[p], 1.0) : p == n - 2 ? std::min(R.stacks[p], 0.5) : 0.0;
      if (R.posted[p] != want) return "posted blinds do not match the straddle";
    }
  } else if (R.pre && n >= 3 && R.posted[0] != 0) return "posted blinds do not match the straddle";
  R.rake.on = c.rake; R.rake.rate = c.rate; R.rake.cap = c.cap; R.rake.capped = c.capped; R.straddle = c.straddle;
  return nullptr;
}
// The magic test of a state reader, before its own: a state of the other kind is refused with the reason.
inline bool isMagic(const unsigned char *b, size_t len, char family) {
  return len >= 8 && b[0] == 'E' && b[1] == 'M' && b[2] == 'M' && b[3] == family && (b[4] == '1' || b[4] == '3' || b[4] == '4' || b[4] == 'G') && !b[5] && !b[6] && !b[7];
}
inline const char *magicRefusal(bool cash, const unsigned char *b, size_t len) {
  if (!cash && isMagic(b, len, 'C')) return "State has cash rules (rake or straddle) and this study has none";
  if (cash && isMagic(b, len, 'W')) return "This cash study needs a state trained with its cash rules";
  return nullptr;
}
// The cash branch of a reader's payoff tests (after the magic test): when the study has cash rules or the header names
// cash-5.20-v1, the cash test decides alone and the tournament and satellite tests are skipped (DESIGN-5.20 3.3).
inline bool cashBranch(const Cash &c, const char *model) { return c.on || (model && !std::strcmp(model, MODEL)); }
inline const char *payoffMismatch(const Cash &c, const char *model, const char *key) {
  if (!model || std::strcmp(model, MODEL) || !key || c.key != key) return "State belongs to a study with different cash rules (rake or straddle)";
  return nullptr;
}
// The "cashFrom" of a translated state: "none" or a cashKey (16 lower-case hexadecimal digits); a reader refuses anything else.
inline bool fromValid(const char *s) {
  if (!std::strcmp(s, "none")) return true;
  for (int i = 0; i < 16; i++) if (!((s[i] >= '0' && s[i] <= '9') || (s[i] >= 'a' && s[i] <= 'f'))) return false;
  return s[16] == 0;
}
// The shortest of %.15g, %.16g, %.17g that reads back as v (reports only; keys and comparisons use the bits).
inline void number(JB *out, double v) { char b[40]; for (int digits = 15; digits <= 17; digits++) { std::snprintf(b, sizeof b, "%.*g", digits, v); if (em_parse_double(b, nullptr) == v) break; } jb_puts(out, b); }
// The header fields of a cash study (none for a plain one).
inline void header(JB *out, const Cash &c) { if (c.on) jb_printf(out, ",\"payoffModel\":\"%s\",\"payoffKey\":\"%s\"", MODEL, c.key.c_str()); }
}
