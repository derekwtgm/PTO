// EightMax 5.25 diagnostic (item 2): one seeded training run of a spec with one arm, exact NashConv and per-seat
// gains at checkpoints (deal counts). Training continues across checkpoints (mw_train called again), and the
// evaluation only reads the engine.
//   rbtrace525 spec.json default|rbes checkpoints(comma deals) out.jsonl [memoryMiB]
#include "mw.h"
#include "json.h"
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>
#include <chrono>
#include <cmath>
#include <fstream>
#include <sstream>
extern "C" double em_parse_double(const char *, char **);
static std::string slurp(const char *p) { std::ifstream f(p, std::ios::binary); std::stringstream s; s << f.rdbuf(); return s.str(); }
int main(int argc, char **argv) {
  if (argc < 5) { std::fprintf(stderr, "usage: rbtrace525 spec.json default|rbes|<json-fragment> d1,d2,... out.jsonl [memoryMiB]\n"); return 2; }
  std::string spec = slurp(argv[1]); std::string arm = argv[2];
  std::string add = arm == "default" ? "\"trainingStreams\":\"philox64\"," : arm == "rbes" ? "\"trainingStreams\":\"philox64\",\"estimator\":\"rbes\"," : arm;
  size_t k = spec.find('{'); spec = spec.substr(0, k + 1) + add + spec.substr(k + 1);
  std::vector<long long> cps; { std::stringstream ss(argv[3]); std::string t; while (std::getline(ss, t, ',')) cps.push_back(std::atoll(t.c_str())); }
  double mem = argc > 5 ? std::atof(argv[5]) : 512;
  char err[512] = ""; MW *m = mw_create(spec.data(), spec.size(), mem, err, sizeof err);
  if (!m) { std::fprintf(stderr, "create: %s\n", err); return 1; }
  FILE *o = std::fopen(argv[4], "a"); long long done = 0; double tsec = 0;
  for (long long c : cps) {
    volatile int stop = 0; auto t0 = std::chrono::steady_clock::now();
    if (!mw_train(m, c - done, 1, &stop, nullptr, nullptr, err, sizeof err)) { std::fprintf(stderr, "train: %s\n", err); return 1; }
    tsec += std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count(); done = c;
    JB info; jb_init(&info); mw_info(m, &info); std::string inf(info.s, info.n); jb_free(&info);
    const char *q = "{\"method\":\"exact\",\"policy\":\"average\",\"device\":\"cpu\",\"threads\":1,\"timeLimitMs\":3600000,\"maxVisits\":2000000000,\"memoryMiB\":2048}";
    JB out; jb_init(&out); volatile int cancel = 0;
    int st = mw_response_gain(m, q, std::strlen(q), &out, err, sizeof err, &cancel);
    std::string doc(out.s, out.n); jb_free(&out);
    if (st != 200) { std::fprintf(stderr, "gain: %s\n", err); return 1; }
    std::string gains; double sum = 0; size_t p = doc.find("\"seats\":[");
    for (;;) { size_t b = doc.find("\"bestResponseValue\":", p); if (b == std::string::npos) break; size_t open = doc.rfind('{', b); size_t v = doc.find("\"policyValue\":", open);
      double g = em_parse_double(doc.c_str() + b + 20, nullptr) - em_parse_double(doc.c_str() + v + 14, nullptr); sum += g; char t[64]; std::snprintf(t, sizeof t, "%s%.17g", gains.empty() ? "" : ",", g); gains += t; p = b + 20; }
    unsigned long long u; std::memcpy(&u, &sum, 8);
    size_t li = inf.find("\"limitReached\":true");
    std::fprintf(o, "{\"spec\":\"%s\",\"arm\":\"%s\",\"deals\":%lld,\"nashConv\":%.17g,\"bits\":\"%016llx\",\"gains\":[%s],\"trainSeconds\":%.3f,\"limitReached\":%s}\n",
      argv[1], arm.size() < 12 ? arm.c_str() : "custom", c, sum, u, gains.c_str(), tsec, li != std::string::npos ? "true" : "false");
    std::fflush(o);
  }
  std::fclose(o); mw_free(m); return 0;
}
