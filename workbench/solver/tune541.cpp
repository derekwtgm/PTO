// EightMax 5.41, measuring only: how strictly should the live calculation follow its own estimates? Reads the decisions that gain541 has recorded (RECORD=<file>), mixes them again with other numbers
// (Live::weigh in live541.hpp, the same code as at the table) and counts with the true values of the choices what each setting wins more than the learned strategy alone.
//   tune541 show <file> ...                          what the shipped setting wins in each file, by street
//   tune541 try "calm=.02 early=10 ..." <file> ...   the same for another setting, beside the shipped one
//   tune541 search <rounds> <file> ...               looks for better numbers: one after the other, all files count the same (gain divided by what the best choice could win in that file)
// A file holds one opponent and one table. The unit is big blinds (with prize money percent of the prizes) for 100 hands. One thing of the table is missing here: the rule for all-ins before the flop (Live::guard).
#include <cstring>
#include <map>
#include "learn541.hpp"
#include "live541.hpp"
using namespace em541;

struct Row { long hand; int kind, live; Live::Where w; std::vector<Choice> c; std::vector<float> plain, truth, share; };
struct File { std::string name; std::vector<Row> rows; double hands = 0, best = 0; };
struct Result { double mean = 0, error = 0, street[4] = {}, kind[4] = {}; };

static bool load(const char* name, File& f) {
  FILE* in = std::fopen(name, "r"); if (!in) return false; f.name = name; if (const size_t cut = f.name.rfind('/'); cut != std::string::npos) f.name = f.name.substr(cut + 1); char tag; long base = 0, top = 0;
  while (std::fscanf(in, " %c", &tag) == 1) {
    if (tag == 'N') { long n; if (std::fscanf(in, "%ld", &n) != 1) return false; f.hands += double(n); base += top + 1; top = 0; continue; }
    Row r; int met, adapted, prize, plain; size_t m; if (tag != 'D' || std::fscanf(in, "%ld %d %d %d %d %d %d %d %lf %lf %zu", &r.hand, &r.w.street, &r.kind, &r.live, &met, &adapted, &prize, &plain, &r.w.pot, &r.w.bb, &m) != 11 || m > 64) return false;
    top = std::max(top, r.hand); r.hand += base; r.w.met = met; r.w.adapted = adapted; r.w.prize = prize; r.w.plain = plain; r.w.unit = r.w.bb / 100; r.w.pot /= r.w.unit; r.w.bb = 100; r.c.resize(m); r.plain.resize(m); r.truth.resize(m); r.share.resize(m);
    for (size_t k = 0; k < m; k++) { Choice& c = r.c[k]; int also, leads, share; if (std::fscanf(in, "%d %d %f %d %d %d %f %lf %lf %d %f %lf %f %f", &c.act, &c.to, &r.plain[k], &c.kin, &also, &leads, &c.learned, &c.value, &c.noise, &share, &r.truth[k], &c.use, &c.mine, &c.open) != 14) return false; c.also = also & 1; c.fresh = also >> 1 & 1; c.known = also >> 2 & 1; c.leads = leads; r.share[k] = float(share) / 1000; }
    r.w.sure = r.kind == 1; r.w.raises = 0; for (size_t k = 0; k < m; k++) { if (r.c[k].act == ALLIN) r.w.raises += double(r.plain[k]); else if (r.c[k].act == FOLD) r.w.bet = r.w.street > 0; }
    double most = -1e30, plain_ = 0; for (size_t k = 0; k < m; k++) { most = std::max(most, double(r.truth[k])); plain_ += double(r.plain[k]) * r.truth[k]; } f.best += most - plain_; f.rows.push_back(std::move(r));
  }
  std::fclose(in); if (f.hands > 0) f.best /= f.hands; return f.hands > 0;
}
static Result count(const File& f, const Tuning& u) {
  std::map<long, double> hand; Result out; std::vector<double> x;
  for (const Row& r : f.rows) {
    double g = 0; if (r.kind == 3) for (size_t k = 0; k < r.c.size(); k++) g += (r.share[k] - r.plain[k]) * r.truth[k]; else { std::vector<Choice> c = r.c; for (size_t k = 0; k < c.size(); k++) { c[k].share = int(k); g -= double(r.plain[k]) * r.truth[k]; } Live::usual(u, r.w, c); Live::weigh(u, r.w, c, x); for (size_t k = 0; k < c.size(); k++) g += x[k] * r.truth[size_t(c[k].share)]; }
    hand[r.hand] += g; out.street[r.w.street] += g; out.kind[r.kind] += g;
  }
  double s = 0, q = 0; for (const auto& h : hand) { s += h.second; q += h.second * h.second; } out.mean = s / f.hands; out.error = std::sqrt(std::max(0., q / f.hands - out.mean * out.mean) / f.hands); for (int i = 0; i < 4; i++) { out.street[i] /= f.hands; out.kind[i] /= f.hands; } return out;
}
static std::map<std::string, double*> names(Tuning& u) { return { { "calm", &u.calm }, { "small", &u.small }, { "noise", &u.noise }, { "floor", &u.floor }, { "least", &u.least }, { "early", &u.early }, { "prized", &u.prized }, { "adapted", &u.adapted }, { "unmet", &u.unmet }, { "seldom", &u.seldom }, { "much", &u.much }, { "bluff", &u.bluff }, { "lead", &u.lead }, { "sure", &u.sure } }; }
static void print(const std::vector<File>& all, const std::vector<std::pair<std::string, Tuning>>& list) {
  for (const File& f : all) {
    std::printf("%-34s %8.0f hands, best possible %+8.1f\n", f.name.c_str(), f.hands, f.best);
    for (const auto& u : list) { const Result r = count(f, u.second); std::printf("    %-10s %+8.2f +- %5.2f   preflop %+7.2f flop %+7.2f turn %+7.2f river %+7.2f | exact %+7.2f played %+7.2f solved %+7.2f\n", u.first.c_str(), r.mean, 1.96 * r.error, r.street[0], r.street[1], r.street[2], r.street[3], r.kind[1], r.kind[2], r.kind[3]); }
  }
}
int main(int n, char** a) {
  const std::string mode = n > 1 ? a[1] : ""; const int from = mode == "show" ? 2 : 3; if (n <= from || (mode != "show" && mode != "try" && mode != "search")) { std::fprintf(stderr, "see the first lines of tune541.cpp\n"); return 2; }
  std::vector<File> all; for (int i = from; i < n; i++) { File f; if (!load(a[i], f)) { std::fprintf(stderr, "%s cannot be read\n", a[i]); return 2; } all.push_back(std::move(f)); }
  std::vector<std::pair<std::string, Tuning>> list{ { "shipped", Tuning{} } };
  if (mode == "try") { std::istringstream in(a[2]); std::string x; Tuning u; auto at = names(u); while (in >> x) { const size_t e = x.find('='); if (e == std::string::npos || !at.count(x.substr(0, e))) { std::fprintf(stderr, "unknown: %s\n", x.c_str()); return 2; } *at[x.substr(0, e)] = std::atof(x.c_str() + e + 1); } list.push_back({ "tried", u }); }
  if (mode == "search") {
    const auto score = [&](const Tuning& u) { std::vector<double> part(all.size()); parallel([&](int id) { for (size_t i = size_t(id); i < all.size(); i += size_t(threads())) { const Result r = count(all[i], u); part[i] = r.mean / std::max(1e-9, all[i].best); } }); double s = 0; for (double x : part) s += x + 2 * std::min(0., x); return s / double(all.size()); };      // a loss counts three times
    Tuning u; double now = score(u); std::printf("shipped: %.5f of what is possible\n", now);
    for (int round = 0; round < std::atoi(a[2]); round++) { bool better = false; for (const char* name : { "calm", "small", "noise", "early", "prized", "adapted", "unmet", "floor", "least" }) for (const double f : { .5, .7, .85, 1.2, 1.4, 2. }) { Tuning t = u; double* x = names(t)[name]; *x *= f; const double y = score(t); if (y > now + 1e-6) { now = y; u = t; better = true; } } std::printf("round %d: %.5f ", round + 1, now); for (const auto& x : names(u)) std::printf(" %s=%.4g", x.first.c_str(), *x.second); std::printf("\n"); std::fflush(stdout); if (!better) break; }
    list.push_back({ "found", u });
  }
  print(all, list); return 0;
}
