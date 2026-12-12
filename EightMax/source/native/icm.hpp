// Exact finishing-set recursion. Each worker owns its cache and probability table.
#include <array>
#include <algorithm>
#include <bit>
#include <cstdint>
#include <vector>
#include <memory>
#include <cstdlib>
#include <new>
#if defined(__SSE2__)
#include <emmintrin.h>
#endif
#include <string>
#include "satfield513.hpp"   // 5.13: the satellite-field payoff model (large fields); off unless a spec asks for it
#include "tour515.hpp"      // 5.15: bounties and future-game simulation ("tour-5.15-v1"); off unless a spec asks for it
struct Tournament {
  std::vector<double> start, others, payout;
  sat513::Field field;   // 5.13: field.on() selects "satfield-5.13-v1"; then payout is {1} and others is empty
  t515::Model ext;       // 5.15: ext.on() selects "tour-5.15-v1"; start, others and payout are those of the plain ICM
  struct Entry { std::array<double,8> key, value; };
  // 3.8: entries are raw storage; only the validity bytes are initialized, so a
  // short study does not fault in the whole cache.
  struct Workspace {
    struct Free { void operator()(Entry *p) const { std::free(p); } };
    std::unique_ptr<Entry[],Free> cache; size_t entries=0; std::vector<uint8_t> valid;
    std::vector<double> probability, removed; std::vector<uint8_t> place;
    long long hits=0, misses=0, evictions=0;   // 5.8: of this worker's cache (diagnostics; never part of a result)
    struct XEntry { std::array<double,8> key, value; std::array<uint32_t,8> won; bool valid=false; };
    std::vector<XEntry> xcache;   // 5.15: outcomes of the studied hand under tour-5.15-v1 (allocated only for such a study)
  };
  // 3.8: terminal ICM results cached per worker (exact keys). 3.7 used 127
  // entries; on the eight-player final-table benchmark that hit 23% of calls,
  // while 32,749 entries hit 56%. The size scales with the study's memory
  // budget and is charged to it by the callers through workspaceBytes().
  static size_t cacheEntries(double budgetBytes){
    return budgetBytes>=1024*1048576.0?32749:budgetBytes>=256*1048576.0?16381:budgetBytes>=16*1048576.0?4093:127;
  }
  static size_t workspaceBytes(size_t players,double budgetBytes){return cacheEntries(budgetBytes)*(sizeof(Entry)+1)+((sizeof(double)*2+1)<<players);}
  void prepare(Workspace &ws,double budgetBytes) const {
    const size_t states=(size_t)1<<start.size();
    ws.entries=cacheEntries(budgetBytes); ws.cache.reset(static_cast<Entry*>(std::malloc(ws.entries*sizeof(Entry)))); if(!ws.cache) throw std::bad_alloc(); ws.valid.assign(ws.entries,0); ws.probability.assign(states,0.0); ws.removed.assign(states,0.0); ws.place.assign(states,0);
  }
  // 5.15: the value of an outcome when the study may use "tour-5.15-v1". won[p] is read only for seats without chips:
  // the seats that won the last pot seat p was in (t515::lastPotWinners). Without the model this is evaluate().
  void evaluate(double *chips,int n,Workspace &ws,const uint32_t *won) const {
    if(!ext.on()) { evaluate(chips,n,ws); return; }
    auto plain=[&](double *c){ evaluate(c,n,ws); };
    if(!ext.depth) { ext.evaluate(chips,n,won,plain); return; }   // bounties only: the cached recursion plus a few sums
    constexpr size_t SLOTS=4096;
    if(ws.xcache.empty()) ws.xcache.resize(SLOTS);
    uint32_t w[8]={}; uint64_t hash=0;
    for(int i=0;i<n;i++) { if(chips[i]<=1e-9) w[i]=won[i]; hash=(hash^std::bit_cast<uint64_t>(chips[i])^((uint64_t)w[i]<<52))*1099511628211ULL; }
    auto &e=ws.xcache[(hash^(hash>>29))%SLOTS];
    if(e.valid && std::equal(chips,chips+n,e.key.begin()) && std::equal(w,w+n,e.won.begin())) { std::copy_n(e.value.begin(),n,chips); return; }
    std::copy_n(chips,n,e.key.begin()); std::copy_n(w,n,e.won.begin());
    ext.evaluate(chips,n,w,plain);
    std::copy_n(chips,n,e.value.begin()); e.valid=true;
  }
  void evaluate(double *chips,int n,Workspace &ws) const {
    uint64_t hash=0;
    for(int i=0;i<n;i++) hash=(hash^std::bit_cast<uint64_t>(chips[i]))*1099511628211ULL;
    // 5.8: the cache is four-way set-associative. Through 5.7.1 it was direct-mapped: on the eight-player final-table
    // games 0.6% (32,749 entries) to 3.5% (4,093 entries) of the calls missed, and three quarters to nearly all of
    // those misses were two stack vectors alternating in one slot; a miss runs the whole recursion (about a hundred
    // times the work of a hit), so the misses were most of the cost. A set holds four exact keys; a new key takes
    // an empty way, or else the way after the one replaced last (the counter is kept in the unused bits of the first
    // validity byte of the set). The number of entries, the memory and its accounting (workspaceBytes) are unchanged.
    // A hit returns the very numbers the recursion stored for this exact key, and the recursion is a pure function
    // of the key, so every returned value has the bits it had before: the cache only decides how often they are
    // recomputed (trained states identical to 5.7.1: validation/5.8/identity; mwcli --selftest58, engine checks 3 and 4).
    constexpr size_t WAYS=4;
    const size_t sets=ws.entries/WAYS, base=sets?((hash^(hash>>32))%sets)*WAYS:0, ways=sets?WAYS:1;
    for(size_t w=0;w<ways;++w) if((ws.valid[base+w]&1) && std::equal(chips,chips+n,ws.cache[base+w].key.begin())) {
      std::copy_n(ws.cache[base+w].value.begin(),n,chips); ws.hits++; return;
    }
    size_t slot=base+ways;
    for(size_t w=0;w<ways;++w) if(!(ws.valid[base+w]&1)) { slot=base+w; break; }
    if(slot==base+ways) { const unsigned turn=(ws.valid[base]>>4)%ways; slot=base+turn; ws.valid[base]=(uint8_t)((ws.valid[base]&15)|(((turn+1)%ways)<<4)); ws.evictions++; }
    ws.misses++;
    auto &entry=ws.cache[slot];
    std::copy_n(chips,n,entry.key.begin());
    // 5.13: the satellite-field model replaces the recursion below (same cache, same keys); nothing else changes
    if(field.on()) { field.evaluate(chips,n); std::copy_n(chips,n,entry.value.begin()); ws.valid[slot]|=1; return; }
    std::array<double,16> stack{}, result{};
    std::array<int,16> live{}, busted{};
    int alive=0,dead=0;
    std::copy_n(chips,n,stack.begin());
    std::copy(others.begin(),others.end(),stack.begin()+n);
    double total=0;
    for(int i=0;i<(int)start.size();++i) {
      if(stack[i]>1e-9) { live[alive++]=i; total+=stack[i]; }
      else busted[dead++]=i;
    }
    const unsigned states=1u<<alive;
    // 4.5: five or more live players use the paired kernel below (measured with
    // tools/icm_bench45.cpp: 1.4x for eight players, 1.2x for six and seven); with four or fewer
    // pairing costs more than it saves, so those run the unchanged 4.4 loop.
    const bool paired=alive>=5; double liveStack[16];
    if(paired) for(int j=0;j<alive;++j) liveStack[j]=stack[live[j]];
    auto &prob=ws.probability;
    // 3.8: removed-chip sums and finishing places are built incrementally from
    // the mask without its lowest set bit. The sum is still accumulated from the
    // highest set bit down to the lowest (0 + s_hi + ... + s_lo), so every value
    // is bit-identical to the 3.7 per-mask loop, without its O(n) rescan and the
    // libgcc popcount call that -march=x86-64 builds emit.
    auto &removedOf=ws.removed; auto &placeOf=ws.place;
    if(removedOf.size()<states){removedOf.resize(states);placeOf.resize(states);}
    removedOf[0]=0; placeOf[0]=0;
    for(unsigned mask=1;mask<states;++mask){
      const unsigned low=mask&(0u-mask),rest=mask^low;
      removedOf[mask]=removedOf[rest]+stack[live[std::countr_zero(low)]];
      placeOf[mask]=(uint8_t)(placeOf[rest]+1);
    }
    std::fill_n(prob.begin(),states,0.0); prob[0]=1;
    const int paid=(int)payout.size();
    for(unsigned mask=0;mask<states;++mask) {
      const int place=placeOf[mask];
      if(prob[mask]==0 || place>=paid || place>=alive) continue;
      const double removed=removedOf[mask],pm=prob[mask],pay=payout[place];
      // 4.5: the profile of eight-player ICM training showed 45% of all instructions here, and the
      // loop is bound by the divisions (one per unfinished player and mask: 1,024 for eight
      // players). With five or more live players the unfinished players are visited through the
      // set bits of ~mask (no data-dependent branch per player) and two at a time: the two products and the two
      // quotients are computed in one SSE2 multiply and one SSE2 divide. Each lane performs
      // exactly the scalar operations (pm * stack) / (total - removed) in IEEE double precision,
      // and for one mask every player writes its own accumulators, so every stored value has the
      // same bit pattern as in the 4.4 loop (tests/icm45.cpp compares them with the archived 4.4
      // routine on random stack vectors; trained states are byte-identical).
#if defined(__SSE2__)
      if(paired){
        const double denominator=total-removed;
        unsigned open=(states-1)&~mask;
        const __m128d vpm=_mm_set1_pd(pm),vden=_mm_set1_pd(denominator);
        while(open&(open-1)){
          const int j0=std::countr_zero(open);open&=open-1;
          const int j1=std::countr_zero(open);open&=open-1;
          const __m128d p=_mm_div_pd(_mm_mul_pd(vpm,_mm_set_pd(liveStack[j1],liveStack[j0])),vden);
          const double p0=_mm_cvtsd_f64(p),p1=_mm_cvtsd_f64(_mm_unpackhi_pd(p,p));
          result[live[j0]]+=p0*pay; prob[mask|(1u<<j0)]+=p0;
          result[live[j1]]+=p1*pay; prob[mask|(1u<<j1)]+=p1;
        }
        if(open){
          const int j=std::countr_zero(open);
          const double p=pm*liveStack[j]/denominator;
          result[live[j]]+=p*pay; prob[mask|(1u<<j)]+=p;
        }
        continue;
      }
#endif
      for(int j=0;j<alive;++j) if(!(mask&(1u<<j))) {
        double p=pm*stack[live[j]]/(total-removed);
        result[live[j]]+=p*pay; prob[mask|(1u<<j)]+=p;
      }
    }
    std::sort(busted.begin(),busted.begin()+dead,[&](int a,int b){return start[a]>start[b];});
    for(int k=0;k<dead;) {
      int end=k+1; double pool=0;
      while(end<dead && std::abs(start[busted[k]]-start[busted[end]])<1e-9) ++end;
      for(int j=k;j<end && alive+j<(int)payout.size();++j) pool+=payout[alive+j];
      for(int j=k;j<end;++j) result[busted[j]]=pool/(end-k);
      k=end;
    }
    std::copy_n(result.begin(),n,chips); std::copy_n(chips,n,entry.value.begin()); ws.valid[slot]|=1;
  }
};
