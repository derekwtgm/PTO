// Independent chip-by-chip accounting vs. the production layered settlement.
// Fractional split awards are deliberate in the EV model.
#include <chrono>
#include <vector>
#include <cassert>
#define EM_BUILD_ID "settlement-test"
#include "live538.hpp"
#include "live539.hpp"
int liveScore538(const int*,int,int){std::abort();}
int main(){
  using namespace em539;
  std::mt19937 rng(53971);
  int ties=0,uneven=0,shortCalls=0;
  for(int trial=0;trial<12000;trial++){
    int n=2+trial%7, mask=(1<<n)-1, level=1+rng()%100;
    Chips stack{},bet{},total{},score{},paid{};
    Stacks expected{};
    int bank=0;
    for(int i=0;i<8;i++){
      bet[i]=rng()%(level+1);
      total[i]=bet[i]+1+rng()%75;
      stack[i]=rng()%130;
      score[i]=rng()%10;
      int extra=i<n?std::min(stack[i],level-bet[i]):0;
      if(i<n&&extra+bet[i]<level)shortCalls++;
      paid[i]=total[i]+extra;expected[i]=stack[i]-extra;
      bank+=stack[i]+total[i];
    }
    int winners=0;
    for(int chip=1;chip<=*std::max_element(paid.begin(),paid.end());chip++){
      int best=-1,payers=0,eligible=0;
      for(int i=0;i<8;i++){
        if(paid[i]<chip)continue;
        payers++;
        if(i>=n)continue;
        if(score[i]>best){best=score[i];eligible=0;}
        if(score[i]==best)eligible|=1<<i;
      }
      if(eligible)winners=eligible; // dead chips flow to the last contestable layer
      int count=__builtin_popcount(unsigned(winners));
      if(count>1)ties++;
      if(payers<8)uneven++;
      for(int i=0;i<n;i++)if(winners>>i&1)expected[i]+=double(payers)/count;
    }
    Pot p;p.init(mask,level,stack,bet,total);
    auto result=p.settle(score);
    assert(std::abs(std::accumulate(result.begin(),result.end(),0.)-bank)<1e-8);
    for(int j=0;j<8;j++)assert(std::abs(result[j]-expected[j])<1e-8);
  }
  std::cout<<"{\"settlements\":12000,\"players\":[2,3,4,5,6,7,8],\"shortCalls\":"<<shortCalls<<",\"tiedLayers\":"<<ties<<",\"partialLayers\":"<<uneven<<",\"mismatches\":0}\n";
}
