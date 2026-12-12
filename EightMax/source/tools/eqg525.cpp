// EightMax 5.25 (item 3): one unit of the grouped comparison. Trains one spec with one arm for a training time
// (seconds) or a deal count, one thread, table 512 MiB, then exact NashConv in the same process (the method of
// eqtime514.cpp runOne: mw_response_gain method exact, sum over seats of best-response value minus policy value).
//   eqg525 spec.json default|rbes time|deals budget cpu out.jsonl tag
#include "mw.h"
#include "json.h"
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <chrono>
#include <cmath>
#include <fstream>
#include <sstream>
#include <sched.h>
extern "C" double em_parse_double(const char *, char **);
using Clock = std::chrono::steady_clock;
struct Deadline { Clock::time_point end; volatile int stop; bool timed; };
static void tick(void *ctx, long long, long long) { auto &d = *static_cast<Deadline *>(ctx); if (d.timed && Clock::now() >= d.end) d.stop = 1; }
static std::string slurp(const char *p) { std::ifstream f(p, std::ios::binary); std::stringstream s; s << f.rdbuf(); return s.str(); }
static double fieldOf(const std::string &doc, const char *key) { std::string k = std::string("\"") + key + "\":"; size_t p = doc.find(k); return p == std::string::npos ? NAN : em_parse_double(doc.c_str() + p + k.size(), nullptr); }
int main(int argc, char **argv) {
  if (argc < 8) { std::fprintf(stderr, "usage: eqg525 spec.json default|rbes time|deals budget cpu out.jsonl tag\n"); return 2; }
  const std::string arm = argv[2], kind = argv[3], tag = argv[7]; const double budget = std::atof(argv[4]); const int cpu = std::atoi(argv[5]);
  if (cpu >= 0) { cpu_set_t s; CPU_ZERO(&s); CPU_SET(cpu, &s); sched_setaffinity(0, sizeof s, &s); }
  std::string spec = slurp(argv[1]);
  const std::string add = arm == "rbes" ? "\"trainingStreams\":\"philox64\",\"estimator\":\"rbes\"," : "\"trainingStreams\":\"philox64\",";
  size_t k = spec.find('{'); spec = spec.substr(0, k + 1) + add + spec.substr(k + 1);
  char err[512] = ""; FILE *o = std::fopen(argv[6], "a");
  MW *m = mw_create(spec.data(), spec.size(), 512, err, sizeof err);
  if (!m) { std::fprintf(o, "{\"tag\":\"%s\",\"arm\":\"%s\",\"error\":\"create: %s\"}\n", tag.c_str(), arm.c_str(), err); return 1; }
  const bool timed = kind == "time"; const auto t0 = Clock::now();
  Deadline d{t0 + std::chrono::microseconds((long long)(budget * 1e6)), 0, timed};
  if (!mw_train(m, timed ? mw_max_updates(m) : (long long)budget, 1, &d.stop, tick, &d, err, sizeof err)) { std::fprintf(o, "{\"tag\":\"%s\",\"arm\":\"%s\",\"error\":\"train: %s\"}\n", tag.c_str(), arm.c_str(), err); return 1; }
  const double secs = std::chrono::duration<double>(Clock::now() - t0).count();
  JB info; jb_init(&info); mw_info(m, &info); std::string inf(info.s, info.n); jb_free(&info);
  const char *q = "{\"method\":\"exact\",\"policy\":\"average\",\"device\":\"cpu\",\"threads\":1,\"timeLimitMs\":3600000,\"maxVisits\":2000000000,\"memoryMiB\":2048}";
  JB out; jb_init(&out); volatile int cancel = 0; const auto g0 = Clock::now();
  const int st = mw_response_gain(m, q, std::strlen(q), &out, err, sizeof err, &cancel);
  const double gs = std::chrono::duration<double>(Clock::now() - g0).count();
  std::string doc(out.s, out.n); jb_free(&out);
  if (st != 200) { std::fprintf(o, "{\"tag\":\"%s\",\"arm\":\"%s\",\"error\":\"gain: %s\"}\n", tag.c_str(), arm.c_str(), err); return 1; }
  double sum = 0; size_t p = doc.find("\"seats\":["); int n = 0;
  for (;;) { size_t b = doc.find("\"bestResponseValue\":", p); if (b == std::string::npos) break; size_t open = doc.rfind('{', b); size_t v = doc.find("\"policyValue\":", open);
    sum += em_parse_double(doc.c_str() + b + 20, nullptr) - em_parse_double(doc.c_str() + v + 14, nullptr); n++; p = b + 20; }
  unsigned long long u; std::memcpy(&u, &sum, 8);
  std::fprintf(o, "{\"tag\":\"%s\",\"arm\":\"%s\",\"kind\":\"%s\",\"budget\":%g,\"nashConv\":%.17g,\"bits\":\"%016llx\",\"seats\":%d,\"trainSeconds\":%.4f,\"deals\":%.0f,\"rows\":%.0f,\"tableMiB\":%.3f,\"limitReached\":%s,\"gainSeconds\":%.3f}\n",
    tag.c_str(), arm.c_str(), kind.c_str(), budget, sum, u, n, secs, fieldOf(inf, "trainingDeals"), fieldOf(inf, "rows"), fieldOf(inf, "tableMiB"), inf.find("\"limitReached\":true") != std::string::npos ? "true" : "false", gs);
  std::fclose(o); mw_free(m); return 0;
}
