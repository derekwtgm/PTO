// EightMax 5.41, measuring only: how many hands does it take until the solver notices how somebody plays, and how often does it see something in a player who plays exactly like itself?
//   recognise541 <live541.dat> <sessions of each style> <players 2..8> <big blinds> <hands of a session> [style ...]
// In each session one player of the style sits down with players who follow the learned strategy. After every hand the solver reads it as the app lets it read (Live::read). One line of
// JSON for each style and each of the three settings of the app: after 10, 30, 100, 300 and 1,000 hands the share of the sessions in which something about this player counts, and in which
// each trait counts, more than usual or less. "ever": the share of the sessions in which anything counted at any time. "firstHand": the middle one of the first hands after which something did.
#include "learn541.hpp"
#include "modes541.hpp"
using namespace em541;

constexpr int MARKS = 5, TRAITS = 6, SETTINGS = 3;
constexpr int MARK[MARKS] = { 10, 30, 100, 300, 1000 };
struct Setting { const char* name; Trust trust; }; const Setting SETTING[SETTINGS] = { { "careful", { true, 2.5, 30 } }, { "normal", { true, 1.5, 12 } }, { "quick", { true, .75, 5 } } };
struct Count { long on[MARKS] = {}, more[MARKS][TRAITS] = {}, less[MARKS][TRAITS] = {}, ever = 0, everActs = 0, everSize = 0; std::vector<int> first; };

int main(int n, char** a) {
  Policy policy; if (n < 6 || !policy.open(a[1])) { std::fprintf(stderr, "see the first lines of recognise541.cpp\n"); return 2; }
  const int sessions = std::atoi(a[2]), seats = std::atoi(a[3]), chips = int(std::atof(a[4]) * 100), length = std::atoi(a[5]); std::vector<int> styles; for (int i = 6; i < n; i++) { styles.push_back(styleOf(a[i])); if (styles.back() < 0 || styles.back() == S_OLD) { std::fprintf(stderr, "no style %s\n", a[i]); return 2; } }
  if (styles.empty()) styles = { S_LEARNED, S_CALLS, S_TIGHT, S_WILD, S_RANDOM, S_SHOVES, S_FOLDS, S_RAISES, S_BIG };
  for (const int style : styles) {
    Count sum[SETTINGS]; const char* name[TRAITS] = {}; double most = 0; std::atomic<int> todo{0}; std::mutex lock; std::atomic<bool> failed{false}; std::atomic<long> decisions{0};
    parallel([&](int) {
      for (int k; (k = todo++) < sessions && !failed;) {
        Rng r(uint64_t(style * 100003 + k) * 7919 + 13); Seen seen[SEATS]; int who[SEATS]; for (int i = 0; i < seats; i++) who[i] = i ? int(S_LEARNED) : style;
        int first[SETTINGS] = {}; bool acts[SETTINGS] = {}, size[SETTINGS] = {}; double top = 0;
        for (int h = 0, m = 0; h < length; h++) {
          uint8_t deck[52]; for (int i = 0; i < 52; i++) deck[i] = uint8_t(i); for (int i = 0; i < 2 * seats + 5; i++) std::swap(deck[i], deck[i + r.below(52 - i)]); const uint8_t* board = deck + 2 * seats;
          Question q; q.dealer = h % seats; q.stakes = Stakes{ 50, 100, 10, false, 0 }; for (int i = 0; i < seats; i++) q.chips[i] = chips; Table t; t.start(q.chips, q.dealer, q.stakes);
          Board on[3]; Ranker rank[3]; uint8_t form[3] = {}, group[3][SEATS]; double good[4][SEATS]; static thread_local std::vector<uint8_t> all(COMBOS); int dealt = 0;
          const auto deal = [&](int s) { on[s].set(board, s + 3); form[s] = uint8_t(texture(on[s])); rank[s].set(on[s]); if (s < 2) Boards::grouped(on[s], policy.strength, all.data()); else Live::ended(on[s], all.data()); for (int i = 0; i < seats; i++) { group[s][i] = all[size_t(T.combo[deck[2 * i]][deck[2 * i + 1]])]; good[s + 1][i] = Truth::goodOn(on[s], rank[s], deck[2 * i], deck[2 * i + 1]); } };
          for (int i = 0; i < seats; i++) good[0][i] = Truth::goodPre(T.pre[T.combo[deck[2 * i]][deck[2 * i + 1]]]);
          Truth game(policy, Tuning{}, q, who);
          while (!t.over) {
            const int p = t.actor, street = t.street, s = who[p]; for (; dealt < street; dealt++) deal(dealt); Move mv[16]; int c = CALL, to = 0;
            const int count = s == S_LEARNED || s == S_FOLDS || s == S_RAISES || s == S_BIG ? game.learnedMoves(p, t, situation(t, form).pick(r.next()), street ? group[street - 1][p] : T.pre[T.combo[deck[2 * p]][deck[2 * p + 1]]], mv) : Truth::moves(s, t, good[street][p], mv);
            Truth::take(mv, count, r.real(), c, to); q.steps.push_back({ c == FOLD ? 0 : c == CALL ? 1 : 2, c <= CALL ? 0 : to }); t.act(c, to);
          }
          q.n = t.over == 2 ? 5 : t.street ? t.street + 2 : 0; for (int i = 0; i < q.n; i++) q.board[i] = board[i]; if (t.over == 2) for (int i = 0; i < seats; i++) if (t.live() >> i & 1) { q.shown[i][0] = deck[2 * i]; q.shown[i][1] = deck[2 * i + 1]; }
          q.trust = SETTING[1].trust; for (int i = 0; i < seats; i++) { q.known[i] = true; q.seen[i] = seen[i]; } Live reader(policy, Tuning{}, q); if (!reader.read(seen)) { std::fprintf(stderr, "not read: %s\n", reader.wrong); failed = true; return; }
          top = std::max(top, 1 / chanceOf(seen[0])); const bool now = m < MARKS && h + 1 == MARK[m];
          for (int j = 0; j < SETTINGS; j++) {
            const Trust& trust = SETTING[j].trust; const Model x = Model::of(seen[0], trust); bool any = false; for (bool u : x.use) any |= u; acts[j] |= any; size[j] |= x.size[0] != 0 || x.size[1] != 0; if (x.on && !first[j]) first[j] = h + 1;
            if (now) { const auto list = traits(seen[0], trust); std::lock_guard<std::mutex> g(lock); sum[j].on[m] += x.on; for (int i = 0; i < TRAITS; i++) { name[i] = list[size_t(i)].name; if (list[size_t(i)].counts) (list[size_t(i)].did > list[size_t(i)].usual ? sum[j].more : sum[j].less)[m][i]++; } }
          }
          m += now;
        }
        decisions += long(seen[0].count()); std::lock_guard<std::mutex> g(lock); most = std::max(most, top); for (int j = 0; j < SETTINGS; j++) { Count& c = sum[j]; c.ever += first[j] > 0; c.everActs += acts[j]; c.everSize += size[j]; c.first.push_back(first[j] ? first[j] : 1 << 30); }
      }
    });
    if (failed) return 1;
    for (int j = 0; j < SETTINGS; j++) {
      Count& c = sum[j]; std::sort(c.first.begin(), c.first.end()); const int middle = c.first[c.first.size() / 2]; const Trust& u = SETTING[j].trust;
      std::printf("{\"style\":\"%s\",\"setting\":\"%s\",\"z\":%g,\"least\":%d,\"players\":%d,\"stackBB\":%g,\"sessions\":%d,\"hands\":%d,\"decisions\":%ld,\"ever\":%.4f,\"everActions\":%.4f,\"everSizes\":%.4f,\"atMost\":%.4f,\"firstHand\":", STYLE[style], SETTING[j].name, u.z, u.least, seats, chips / 100., sessions, length, decisions.load(), double(c.ever) / sessions, double(c.everActs) / sessions, double(c.everSize) / sessions, beyondOf(u.z));
      if (middle > length) std::printf("null"); else std::printf("%d", middle); std::printf(",\"after\":[");
      for (int m = 0; m < MARKS && MARK[m] <= length; m++) { std::printf("%s{\"hands\":%d,\"adjusted\":%.4f", m ? "," : "", MARK[m], double(c.on[m]) / sessions); for (int i = 0; i < TRAITS; i++) if (c.more[m][i] || c.less[m][i]) std::printf(",\"%s\":[%.3f,%.3f]", name[i], double(c.more[m][i]) / sessions, double(c.less[m][i]) / sessions); std::printf("}"); }
      std::printf("]}\n");
    }
    std::fflush(stdout);
  }
  return 0;
}
