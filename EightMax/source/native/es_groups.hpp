// EightMax 3.3: native Compact and Detailed hand groups for external sampling
// (flop and preflop starts, and turn starts above the 3.2 representative-table
// limit). Included by mw_es.hpp.
//
// The keys reproduce lib_wide.js seatKey() exactly:
//   signal = 256 + combo id   on the starting street when the seat's range has <= 12 hands
//          = 169-class index   preflop (EM.CLS)
//          = strengthGroup()   Compact (lib_wide.js)
//          = handFeatures().key Detailed (lib_information.js)
//   Compact key  = previous * 2048 + signal          (previous = 0 on the starting street)
//   Detailed key = previous + '/' + signal           (text)
// Only the strategy lookup is grouped. Deals, card removal, weighted sampling,
// runouts, showdowns, side pots, chip EV and ICM always use the physical hands.
// Keys are interned into a per-study dictionary; a row is (betting state, key id).
// The dictionary is charged to the table budget and truncated on rollback. EMMW4
// states written in this mode (header "rowKeys":1; 2 for the Ranked grouping of 5.16, so that earlier programs refuse them) carry the key text, so the
// JavaScript and native tables exchange rows without any representative mapping.
// (included inside namespace es by mw_es.hpp)
#pragma once
inline int classOf(int c1, int c2) {   // lib_cards.js classOf
  int r1 = c1 >> 2, r2 = c2 >> 2; const bool suited = (c1 & 3) == (c2 & 3);
  if (r1 < r2) std::swap(r1, r2);
  const int hi = 12 - r1, lo = 12 - r2;
  if (r1 == r2) return hi * 13 + hi;
  return suited ? hi * 13 + lo : lo * 13 + hi;
}
inline int comboId(int a, int b) { if (a > b) std::swap(a, b); return a * 51 - a * (a - 1) / 2 + (b - a - 1); }
inline void base36(std::string &out, unsigned long long x) {
  char tmp[24]; int n = 0; do { const int d = (int)(x % 36); tmp[n++] = (char)(d < 10 ? '0' + d : 'a' + d - 10); x /= 36; } while (x);
  while (n) out += tmp[--n];
}
inline int popcount13(int m) { int p = 0; while (m) { m &= m - 1; p++; } return p; }
inline int evalAny(const int *cards, int count) {   // lib_eval.js evalCards
  int s[4] = {0, 0, 0, 0}; for (int i = 0; i < count; i++) s[cards[i] & 3] |= 1 << (cards[i] >> 2);
  return evalMasks(s[0], s[1], s[2], s[3]);
}
// lib_wide.js strengthGroup(h, cards, score)
inline int strengthGroup(int a, int b, const int *pub, int L, int score) {
  const int category = (int)((unsigned)score >> 26), detail = (int)(((unsigned)score >> 13) & 8191);
  const int bits = detail ? detail : (score & 8191); const int top = bits ? 31 - __builtin_clz((unsigned)bits) : -1;
  int suits[4] = {0, 0, 0, 0}, ranks = 0;
  for (int i = 0; i < L + 2; i++) { const int c = i < L ? pub[i] : i == L ? a : b; suits[c & 3]++; ranks |= 1 << (c >> 2); }
  const bool flushDraw = L < 5 && (suits[0] == 4 || suits[1] == 4 || suits[2] == 4 || suits[3] == 4);
  bool straightDraw = false;
  if (L < 5 && category < 4) for (int hi = 4; hi <= 13; hi++) {
    const int window = hi == 13 ? 0x100f : 31 << (hi - 4);
    if (popcount13(ranks & window) == 4) { straightDraw = true; break; }
  }
  return ((category * 5 + std::max(0, top) / 3) * 2 + (int)flushDraw) * 2 + (int)straightDraw;
}
// lib_information.js EM.handFeatures(h, board, score).key
inline void featureKey(std::string &out, int a, int b, const int *pub, int L, int score) {
  static const int windows[10] = {0x100f, 31, 31 << 1, 31 << 2, 31 << 3, 31 << 4, 31 << 5, 31 << 6, 31 << 7, 31 << 8};
  const int own[2] = {a, b}; int bs[4] = {0, 0, 0, 0}, os[4] = {0, 0, 0, 0}, ranks = 0, publicRanks = 0, ownRanks = 0;
  for (int i = 0; i < L; i++) { ranks |= 1 << (pub[i] >> 2); publicRanks |= 1 << (pub[i] >> 2); bs[pub[i] & 3]++; }
  for (int c : own) { ranks |= 1 << (c >> 2); ownRanks |= 1 << (c >> 2); os[c & 3]++; }
  int suitRanks[4]={};
  for(int i=0;i<L;i++)suitRanks[pub[i]&3]|=1<<(pub[i]>>2);
  int outs = 0, backdoor = 0, blockers = 0, connect = 0;
  for (int i = 0; i < 10; i++) {
    const int mask = windows[i], count = popcount13(ranks & mask), bc = popcount13(publicRanks & mask);
    connect = std::max(connect, bc);
    if (L < 5 && count == 4) outs |= mask & ~ranks;
    if (L == 3 && count == 3 && (ownRanks & mask)) backdoor |= 1 << i;
    if (bc >= 3) blockers |= ownRanks & mask;
  }
  std::string flush[4]; int nf = 0;
  for (int suit = 0; suit < 4; suit++) if (os[suit] && bs[suit]) {
    int top = -1; for (int c : own) if ((c & 3) == suit) top = std::max(top, c >> 2);
    const int higher=12-top-popcount13(suitRanks[suit]>>(top+1));
    std::string &e = flush[nf++];
    base36(e, (unsigned)bs[suit]); e += '.'; base36(e, (unsigned)os[suit]); e += '.'; base36(e, (unsigned)top); e += '.'; base36(e, (unsigned)higher);
  }
  for (int i = 1; i < nf; i++) for (int j = i; j > 0 && flush[j] < flush[j - 1]; j--) std::swap(flush[j], flush[j - 1]);   // JS default (code unit) order
  int counts[13] = {}; for (int i = 0; i < L; i++) counts[pub[i] >> 2]++;
  int shape[5], ns = 0; for (int r = 0; r < 13; r++) if (counts[r]) shape[ns++] = counts[r];
  for (int i = 1; i < ns; i++) for (int j = i; j > 0 && shape[j] > shape[j - 1]; j--) std::swap(shape[j], shape[j - 1]);
  int maxRank = -1, maxSuit = 0, high = 0;
  for (int i = 0; i < L; i++) { maxRank = std::max(maxRank, pub[i] >> 2); if ((pub[i] >> 2) >= 8) high++; }
  for (int s = 0; s < 4; s++) maxSuit = std::max(maxSuit, bs[s]);
  base36(out, (unsigned)classOf(a, b)); out += '.'; base36(out, (unsigned)score); out += '.'; base36(out, (unsigned)outs); out += '.';
  base36(out, (unsigned)backdoor); out += '.'; base36(out, (unsigned)blockers); out += ':';
  for (int i = 0; i < ns; i++) out += (char)('0' + shape[i]);
  out += '.'; out += std::to_string(maxRank); out += '.'; out += std::to_string(maxSuit); out += '.'; out += std::to_string(connect); out += '.'; out += std::to_string(high);
  out += ':'; for (int i = 0; i < nf; i++) { if (i) out += ','; out += flush[i]; }
}
// 5.16: the "Ranked" grouping (identifier ranked-5.16-v1). A numeric key like Compact (previous * 2048 + signal), with
// another signal after the starting street's rule:
//   bucket = position of the hand's score among the DISTINCT scores of the seat's own range on these public cards
//            (hands blocked by the public cards left out); all of them when there are at most 16, else floor(i*16/D)
//   card   = 0 on the starting street, else the class of the newest public card, 1 .. 8:
//            1 + 2 * (it pairs an earlier public card ? 0 : it is higher than every earlier one ? 1 : ten or higher ? 2 : 3)
//              + (at least three public cards now have its suit ? 1 : 0)
//   signal = ((bucket * 9 + card) * 2 + flush draw) * 2 + straight draw + 1          (1 .. 576)
// The draws are those of strengthGroup(). The distinct scores of a seat on a board are a pure function of the spec;
// they are computed once per (seat, cards after the starting street) and kept (not charged to the table budget:
// at most 4 bytes a hand and board). Flop, turn and river starts only. Mirrors lib_wide.js rankedGroup().
struct RankedGroups {
  static constexpr const char *ID = "ranked-5.16-v1";
  static constexpr size_t SLOTS = 1 + 52 + 2704;
  int start = 0; std::vector<std::vector<std::pair<int, int>>> ranges;
  std::vector<std::unique_ptr<std::atomic<const std::vector<int> *>[]>> table;
  RankedGroups(int startLen, std::vector<std::vector<std::pair<int, int>>> r) : start(startLen), ranges(std::move(r)) {
    for (size_t p = 0; p < ranges.size(); p++) { table.emplace_back(new std::atomic<const std::vector<int> *>[SLOTS]); for (size_t i = 0; i < SLOTS; i++) table.back()[i].store(nullptr, std::memory_order_relaxed); }
  }
  RankedGroups(const RankedGroups &) = delete; RankedGroups &operator=(const RankedGroups &) = delete;
  ~RankedGroups() { for (auto &t : table) for (size_t i = 0; i < SLOTS; i++) delete t[i].load(std::memory_order_relaxed); }
  const std::vector<int> &distinct(int seat, const int *pub, int L) const {
    const int extra = L - start; const size_t slot = extra <= 0 ? 0 : extra == 1 ? 1 + (size_t)pub[start] : 53 + (size_t)pub[start] * 52 + (size_t)pub[start + 1];
    std::atomic<const std::vector<int> *> &cell = table[(size_t)seat][slot];
    if (const std::vector<int> *v = cell.load(std::memory_order_acquire)) return *v;
    unsigned long long used = 0; int cards[7]; for (int i = 0; i < L; i++) { used |= 1ULL << pub[i]; cards[i] = pub[i]; }
    auto *nv = new std::vector<int>(); nv->reserve(ranges[(size_t)seat].size());
    for (const auto &h : ranges[(size_t)seat]) { if ((used >> h.first & 1) || (used >> h.second & 1)) continue; cards[L] = h.first; cards[L + 1] = h.second; nv->push_back(evalAny(cards, L + 2)); }
    std::sort(nv->begin(), nv->end()); nv->erase(std::unique(nv->begin(), nv->end()), nv->end());
    const std::vector<int> *expected = nullptr;
    if (!cell.compare_exchange_strong(expected, nv, std::memory_order_acq_rel)) { delete nv; return *expected; }
    return *nv;
  }
  int signal(int seat, int a, int b, const int *pub, int L, int score) const {
    const std::vector<int> &d = distinct(seat, pub, L); const int D = (int)d.size();
    const int i = (int)(std::lower_bound(d.begin(), d.end(), score) - d.begin());
    const int bucket = D <= 16 ? i : (int)((long long)i * 16 / D);
    const int category = (int)((unsigned)score >> 26); int suits[4] = {0, 0, 0, 0}, ranks = 0;
    for (int j = 0; j < L + 2; j++) { const int c = j < L ? pub[j] : j == L ? a : b; suits[c & 3]++; ranks |= 1 << (c >> 2); }
    const bool flushDraw = L < 5 && (suits[0] == 4 || suits[1] == 4 || suits[2] == 4 || suits[3] == 4);
    bool straightDraw = false;
    if (L < 5 && category < 4) for (int hi = 4; hi <= 13; hi++) { const int window = hi == 13 ? 0x100f : 31 << (hi - 4); if (popcount13(ranks & window) == 4) { straightDraw = true; break; } }
    int card = 0;
    if (L > start) {
      const int c = pub[L - 1], r = c >> 2; int high = -1, same = 1; bool pairs = false;
      for (int j = 0; j < L - 1; j++) { high = std::max(high, pub[j] >> 2); pairs = pairs || (pub[j] >> 2) == r; same += (pub[j] & 3) == (c & 3); }
      card = 1 + (pairs ? 0 : r > high ? 1 : r >= 8 ? 2 : 3) * 2 + (same >= 3 ? 1 : 0);
    }
    return ((bucket * 9 + card) * 2 + (int)flushDraw) * 2 + (int)straightDraw + 1;
  }
};
struct GroupKeys {
  bool on = false, detailed = false;
  std::shared_ptr<const RankedGroups> ranked;   // 5.16: set for the Ranked grouping (a numeric key, like Compact)
  const char *name() const { return detailed ? "detailed" : ranked ? "ranked" : "compact"; }
  int strength(int seat, int a, int b, const int *pub, int L, int score) const { return ranked ? ranked->signal(seat, a, b, pub, L, score) : strengthGroup(a, b, pub, L, score); }
  int lengths[4] = {}, nl = 0, start = 0;
  bool small[8] = {};
  // The unordered_map owns each string. Element addresses survive rehash.
  GroupKeys() = default;
  GroupKeys(const GroupKeys&) = delete;
  GroupKeys& operator=(const GroupKeys&) = delete;
  GroupKeys(GroupKeys&&) = default;
  GroupKeys& operator=(GroupKeys&&) = default;
  std::vector<const std::string*> text; std::vector<unsigned long long> number;   // by id
  std::unordered_map<std::string, uint32_t> index;
  double bytes = 0;
  // 5.6: number -> id lookup for Compact keys. A Compact key is the decimal text of its number, so the number
  // identifies the key; this open-addressing table returns the id the dictionary holds for it without building and
  // hashing the text on every (deal, seat, street). It is a cache of `index`: filled as ids are looked up, emptied
  // on truncate(), never consulted for Detailed keys. 16 bytes per slot, at most half full, not charged to the table
  // budget (the charge of a key is unchanged, so when a study reaches its limit is unchanged); dropped for good
  // if it cannot be allocated.
  std::vector<unsigned long long> numKey; std::vector<uint32_t> numId; size_t numCount = 0; bool numOff = false;
  static size_t numSlot(unsigned long long x, size_t mask) { x ^= x >> 33; x *= 0xff51afd7ed558ccdULL; x ^= x >> 33; x *= 0xc4ceb9fe1a85ec53ULL; x ^= x >> 33; return (size_t)x & mask; }
  uint32_t findNumber(unsigned long long num) const {
    if (numKey.empty()) return UINT32_MAX;
    const size_t mask = numKey.size() - 1; size_t i = numSlot(num, mask);
    while (numKey[i]) { if (numKey[i] == num + 1) return numId[i]; i = (i + 1) & mask; }
    return UINT32_MAX;
  }
  void rememberNumber(unsigned long long num, uint32_t id) {
    if (numOff || num == ~0ULL) return;
    try {
      if ((numCount + 1) * 2 > numKey.size()) {
        const size_t cap = numKey.empty() ? 1024 : numKey.size() * 2;
        std::vector<unsigned long long> k2(cap, 0); std::vector<uint32_t> i2(cap, 0);
        for (size_t j = 0; j < numKey.size(); j++) if (numKey[j]) { size_t q = numSlot(numKey[j] - 1, cap - 1); while (k2[q]) q = (q + 1) & (cap - 1); k2[q] = numKey[j]; i2[q] = numId[j]; }
        numKey.swap(k2); numId.swap(i2);
      }
      const size_t mask = numKey.size() - 1; size_t i = numSlot(num, mask);
      while (numKey[i]) { if (numKey[i] == num + 1) return; i = (i + 1) & mask; }
      numKey[i] = num + 1; numId[i] = id; numCount++;
    } catch (const std::bad_alloc &) { numOff = true; numKey = {}; numId = {}; numCount = 0; }
  }
  void forgetNumbers() { std::fill(numKey.begin(), numKey.end(), 0ULL); numCount = 0; }
  // The number signal() computes for a Compact key (same expressions).
  unsigned long long compactNumber(int seat, int a, int b, int id, const int *pub, int L, int score, int previous) const {
    unsigned long long sig;
    if (L == start && small[seat]) sig = 256 + (unsigned)id;
    else if (L == 0) sig = (unsigned)classOf(a, b);
    else sig = (unsigned)strength(seat, a, b, pub, L, score);
    return (previous < 0 ? 0ULL : number[(size_t)previous]) * 2048ULL + sig;
  }
  // 5.7: the two halves of a key, for callers that know the previous street's key itself instead of its id (the
  // parallel preparation of a frozen batch, mw_es_impl.hpp). compactSignal() is the `sig` of compactNumber() and of
  // signal(); detailedText() writes the text signal() writes when `previous` is the key `prev` (nullptr: none).
  unsigned long long compactSignal(int seat, int a, int b, int id, const int *pub, int L, int score) const {
    if (L == start && small[seat]) return 256 + (unsigned)id;
    if (L == 0) return (unsigned)classOf(a, b);
    return (unsigned)strength(seat, a, b, pub, L, score);
  }
  void detailedText(std::string &out, const std::string *prev, int seat, int a, int b, int id, const int *pub, int L, int score) const {
    unsigned long long sig = 0;
    const bool detailedFeature = L > 0 && !(L == start && small[seat]);
    if (L == start && small[seat]) sig = 256 + (unsigned)id;
    else if (L == 0) sig = (unsigned)classOf(a, b);
    if (prev) out = *prev; else out = "0";
    out += '/';
    if (detailedFeature) featureKey(out, a, b, pub, L, score);
    else out += std::to_string(sig);
  }
  static constexpr uint32_t MAX_IDS = 1u << 26;
  static double cost(const std::string &s) { return 96.0 + (double)s.size(); }
  // Returns the id of `key`, interning it within `room` bytes; UINT32_MAX when the budget or id space is full.
  uint32_t intern(const std::string &key, unsigned long long num, double &tableBytes, double budget) {
    auto it = index.find(key); if (it != index.end()) return it->second;
    const double c = cost(key);
    if (text.size() >= MAX_IDS || tableBytes + c > budget) return UINT32_MAX;
    const uint32_t id = (uint32_t)text.size(); auto entry = index.emplace(key, id).first;
    try {
      text.push_back(&entry->first);
      if (!detailed) number.push_back(num);
    } catch (...) {
      if (text.size() > id) text.pop_back();
      index.erase(entry);
      throw;
    }
    tableBytes += c; bytes += c; return id;
  }
  void truncate(size_t size) {
    if (text.size() > size) { forgetNumbers(); idCache.clear(); }
    while (text.size() > size) { const auto *key=text.back(); bytes -= cost(*key); text.pop_back(); index.erase(*key); if (!detailed) number.pop_back(); }
  }
  // 5.10: identifiers by (seat, street, public cards after the starting street, hand), for the DEFAULT trainer. The
  // key of a hand at a street is a pure function of those; computing it costs a hand evaluation, the strength or
  // feature signal and a dictionary lookup for every seat and street of every deal (about a tenth of the
  // instructions of a deal on the flop fixtures). An entry is written when worldGroups()/internGroups() has the
  // identifier, i.e. after the key was interned exactly when 5.9 interned it, so the dictionary, its order and every
  // identifier are those of 5.9 and saved states keep their bytes. A CACHE: never saved, emptied on truncate() and
  // when a dictionary is replaced. Detailed keys, streets one or two cards after a flop or turn start (52 or 2704 boards);
  // its own allowance, not charged to the table budget (reported as keyCache). Not allocated beyond the allowance.
  struct IdCache {
    std::vector<std::vector<uint32_t>> table[8][4]; double bytes = 0, limit = 64.0 * 1048576.0; long long hits = 0, stored = 0;
    void clear() { for (auto &s : table) for (auto &t : s) { t.clear(); t.shrink_to_fit(); } bytes = 0; }
  } idCache;
  // Slot of (street index i of length L, public cards) in idCache, or -1 when that street is not cached.
  long long cacheIndex(int L, const int *cards, size_t &slots) const {
    const int extra = L - start;
    // Detailed keys only: building their text is what costs. A Compact key is a few integer operations, and reading
    // its identifier from a table of several megabytes measured no faster (PERFORMANCE-5.10.md), so Compact keys are
    // computed as in 5.9.
    if (!detailed || start < 3 || extra < 1 || extra > 2) return -1;
    if (extra == 1) { slots = 52; return cards[start]; }
    slots = 2704; return (long long)cards[start] * 52 + cards[start + 1];
  }
  uint32_t cached(int seat, int i, long long index, int hand) const {
    const auto &t = idCache.table[seat][i]; if (index < 0 || (size_t)index >= t.size()) return UINT32_MAX;
    const auto &v = t[(size_t)index]; return v.empty() ? UINT32_MAX : v[(size_t)hand];
  }
  void remember(int seat, int i, long long index, size_t slots, int hand, size_t rangeSize, uint32_t id) {
    if (index < 0) return;
    try {
      auto &t = idCache.table[seat][i];
      if (t.empty()) { if (idCache.bytes + (double)slots * 24 > idCache.limit) return; t.resize(slots); idCache.bytes += (double)slots * 24; }
      auto &v = t[(size_t)index];
      if (v.empty()) { if (idCache.bytes + (double)rangeSize * 4 > idCache.limit) return; v.assign(rangeSize, UINT32_MAX); idCache.bytes += (double)rangeSize * 4; }
      v[(size_t)hand] = id; idCache.stored++;
    } catch (const std::bad_alloc &) { idCache.limit = 0; }
  }
  // Key of seat hand (a, b, combo id) at street L (public cards pub[0..L)) given the previous street's key id.
  void signal(std::string &out, unsigned long long &num, int seat, int a, int b, int id, const int *pub, int L, int score, int previous) const {
    out.clear();
    unsigned long long sig=0;
    const bool detailedFeature=detailed && L>0 && !(L==start && small[seat]);
    if (L == start && small[seat]) sig = 256 + (unsigned)id;
    else if (L == 0) sig = (unsigned)classOf(a, b);
    else if (!detailed) sig = (unsigned)strength(seat, a, b, pub, L, score);
    if (!detailed) {
      num = (previous < 0 ? 0ULL : number[(size_t)previous]) * 2048ULL + sig;
      out = std::to_string(num);
    } else {
      num = 0;
      out = previous < 0 ? std::string("0") : *text[(size_t)previous];
      out += '/';
      if(detailedFeature)featureKey(out,a,b,pub,L,score);
      else out+=std::to_string(sig);
    }
  }
};
