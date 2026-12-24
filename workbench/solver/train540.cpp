// EightMax 5.40: learns the strategy of the live solver by playing against itself (external-sampling Monte Carlo CFR,
// later rounds count more). Runs only when a release is prepared, never on the user's PC.
//   train540 flops <table>                                strength of all hands on all kinds of flops (about 25 s)
//   train540 train <table> <memory> <minutes> [resume]    learn; the memory file can be continued
//   train540 write <table> <memory> <live540.dat>         the small file that is shipped
#include "learn540.hpp"
#include "policy540.hpp"

static std::vector<uint8_t> read(const std::string& name) { FILE* f = std::fopen(name.c_str(), "rb"); if (!f) fail("cannot open " + name); std::vector<uint8_t> v; uint8_t b[1 << 16]; size_t n; while ((n = std::fread(b, 1, sizeof b, f))) v.insert(v.end(), b, b + n); std::fclose(f); return v; }

// ---------------------------------------------------------------- the table of all flops

static void makeFlops(const std::string& out) {
  std::vector<uint8_t> table(1755 * 663); std::atomic<int> todo{0}; const double began = seconds();
  if (flops().kinds != 1755) fail("there must be 1,755 kinds of flops");
  parallel([&](int) {
    Scratch w; std::vector<double> sum(COMBOS); std::vector<std::pair<double, int>> v;
    for (int f; (f = todo++) < 1755;) {
      uint8_t c[5]; std::memcpy(c, flops().example[f], 3); uint64_t used = 0; for (int i = 0; i < 3; i++) used |= 1ull << c[i];
      std::fill(sum.begin(), sum.end(), 0.); Board b;
      for (int x = 1; x < 52; x++) if (!(used >> x & 1)) for (int y = 0; y < x; y++) if (!(used >> y & 1)) {
        c[3] = uint8_t(x); c[4] = uint8_t(y); b.set(c, 5);
        ranked(b, w, [&](int k, uint32_t, float better) { sum[k] += (1. - better) * (1. - better); });
      }
      v.clear(); for (int k = 0; k < COMBOS; k++) if (!(used >> T.first[k] & 1) && !(used >> T.second[k] & 1)) v.push_back({ sum[k], k });
      std::sort(v.begin(), v.end());
      for (size_t i = 0; i < v.size();) {
        size_t j = i; while (j < v.size() && v[j].first - v[i].first < 1e-9) j++;
        const int l = level(float((double(v.size() - j) + .5 * double(j - i)) / double(v.size())));
        for (size_t k = i; k < j; k++) table[size_t(f) * 663 + (v[k].second >> 1)] |= uint8_t(l << (v[k].second & 1 ? 4 : 0));
        i = j;
      }
    }
  });
  FILE* f = std::fopen(out.c_str(), "wb"); if (!f || std::fwrite(table.data(), 1, table.size(), f) != table.size() || std::fclose(f)) fail("cannot write " + out);
  std::printf("flops: %.1f s\n", seconds() - began);
}

// ---------------------------------------------------------------- learning

static void train(const std::string& table, const std::string& file, double minutes, bool resume) {
  const auto flop = read(table); if (flop.size() != 1755 * 663) fail("the table of flops is not complete");
  Memory m; const double began = seconds(); double before = 0;
  if (resume) { FILE* f = std::fopen(file.c_str(), "rb"); if (!f || std::fread(&before, 8, 1, f) != 1 || std::fread(m.node, sizeof(Node), m.count, f) != m.count) fail("cannot continue " + file); std::fclose(f); }
  const char* e = std::getenv("BOARDS"); Boards boards(e ? std::atoi(e) : 250000, flop.data(), 1 + uint64_t(before));
  std::printf("%zu groups in %d situations, %.0f MB; boards ready after %.1f s\n", m.count, SITUATIONS, double(m.count * sizeof(Node)) / 1e6, seconds() - began); std::fflush(stdout);
  const double start = seconds(), end = start + minutes * 60; std::atomic<uint64_t> deals{0}, visits{0};
  parallel([&](int id) {
    Learner l(m, boards, 1000003 * (id + 1) + uint64_t(before)); double told = start;
    for (uint64_t n = 0;; n++) {
      if (n % 256 == 0) {
        const double now = seconds(); if (now >= end) break;
        l.weight = float(.02 + (before + now - start) / 60);                          // later rounds count more; in minutes, so that a run can be continued
        deals += 256;
        if (id == 0 && now - told >= 60) { told = now; std::printf("%.0f min, %.1f million deals\n", (now - start) / 60, double(deals) / 1e6); std::fflush(stdout); }
      }
      l.deal(anyTable(l.r));
    }
    visits += l.visits;
  });
  before += seconds() - start;
  std::printf("%.1f million deals, %.0f million decisions, %.0f s\n", double(deals) / 1e6, double(visits) / 1e6, seconds() - start);
  FILE* f = std::fopen(file.c_str(), "wb"); if (!f || std::fwrite(&before, 8, 1, f) != 1 || std::fwrite(m.node, sizeof(Node), m.count, f) != m.count || std::fclose(f)) fail("cannot write " + file);
}

// ---------------------------------------------------------------- the file that is shipped

static void write(const std::string& table, const std::string& file, const std::string& out, double least) {
  const auto flop = read(table); Memory m; double before; FILE* f = std::fopen(file.c_str(), "rb");
  if (!f || std::fread(&before, 8, 1, f) != 1 || std::fread(m.node, sizeof(Node), m.count, f) != m.count) fail("cannot read " + file);
  std::fclose(f);
  std::vector<int32_t> index(SITUATIONS, -1); std::vector<uint8_t> body; int kept = 0; size_t empty = 0, all = 0;
  for (int s = 0; s < SITUATIONS; s++) {
    double total = 0; const Node* n = m.node + m.at[s]; for (int h = 0; h < handsIn(s); h++) for (float x : n[h].used) total += x;
    if (total < least) continue;
    index[s] = int32_t(body.size() / 4); kept++;
    for (int h = 0; h < handsIn(s); h++) {
      double sum = 0; for (float x : n[h].used) sum += x;
      uint8_t q[4] = { 0, 0, 0, 0 }; all++;
      if (sum <= least / 1000) { q[0] = q[1] = q[2] = q[3] = 255; empty++; }                      // never seen: marked, the live mode has a rule for it
      else {      // shares of 250 for fold, small, big, all-in; the rest is check or call
        const int a[4] = { FOLD, SMALL, BIG, ALLIN }; double x[4]; for (int k = 0; k < 4; k++) x[k] = n[h].used[a[k]] / sum;
        int left = 250; for (int k = 0; k < 4; k++) { const int y = std::min(left, int(std::lround(x[k] * 250))); q[k] = uint8_t(y); left -= y; }
        if (n[h].used[CALL] <= 0) { int big = 0; for (int k = 1; k < 4; k++) if (q[k] > q[big]) big = k; q[big] = uint8_t(q[big] + left); }
      }
      body.insert(body.end(), q, q + 4);
    }
  }
  if (!savePolicy(out, index, flop, body)) fail("cannot write " + out);
  std::printf("%d of %d situations, %zu groups (%zu never seen), %.1f MB, learned for %.0f minutes\n", kept, SITUATIONS, all, empty, double(body.size() + flop.size() + index.size() * 4) / 1e6, before / 60);
}

int main(int n, char** a) {
  const std::string what = n > 1 ? a[1] : "";
  if (what == "flops" && n == 3) makeFlops(a[2]);
  else if (what == "train" && n >= 5) train(a[2], a[3], std::atof(a[4]), n > 5);
  else if (what == "write" && n >= 5) write(a[2], a[3], a[4], n > 5 ? std::atof(a[5]) : 1000);
  else { std::fprintf(stderr, "see the first lines of train540.cpp\n"); return 2; }
}
