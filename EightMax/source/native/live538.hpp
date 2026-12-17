// One decision per process. No private cards except the acting hand.
// Best chip-EV response to uniform hands, calls to target and check-down.
// Sample every choice on the same runout. Split pots fractionally.
#include <random>
#include <iostream>
#include <algorithm>
#include <cmath>
int liveScore538(const int*,int,int);
static int live538(){
  auto start=std::chrono::steady_clock::now();
  int id,h,n,hero[2],board[5],target,raise;
  if(!(std::cin>>id>>h>>n>>target>>raise)||id<1||h<0||h>=8||
     (n!=0&&n!=3&&n!=4&&n!=5)||target<0||target>10000000||raise<0||raise>10000000)return 2;
  bool seen[52]={};
  for(int i=0;i<n+2;i++){
    int c;
    if(!(std::cin>>c)||c<0||c>=52||seen[c])return 2;
    seen[c]=true;
    if(i<2)hero[i]=c;else board[i-2]=c;
  }
  int stack[8],bet[8],total[8],out[8],active=0;
  for(int i=0;i<8;i++){
    int &s=stack[i],&b=bet[i],&t=total[i],&f=out[i];
    if(!(std::cin>>s>>b>>t>>f)||s<0||s>10000000||b<0||b>target||
       t<b||t>10000000||(f!=0&&f!=1))return 2;
    active+=!f;
  }
  if(out[h]||!stack[h]||active<2||(raise&&(raise<=target||raise>bet[h]+stack[h])))return 2;
  struct Choice {
    int paid,level[8],count,cap[8];
    double sum,squares;
  } choices[2]={};
  int count=raise?2:1;
  for(int k=0;k<count;k++){
    auto &a=choices[k];
    for(int i=0;i<8;i++){
      int add=out[i]?0:std::min(stack[i],(k?raise:target)-bet[i]);
      a.cap[i]=total[i]+add;
      if(i==h)a.paid=add;
    }
    for(int i=0;i<8;i++)a.level[i]=std::min(a.cap[h],a.cap[i]);
    std::sort(a.level,a.level+8);
    a.count=std::unique(a.level,a.level+8)-a.level;
  }
  int deck[52],size=0;
  for(int c=0;c<52;c++)if(!seen[c])deck[size++]=c;
  std::mt19937 rng(538u+unsigned(id));
  constexpr int samples=16384;
  for(int r=0;r<samples;r++){
    int d=0,score[8]={};
    auto draw=[&](){
      int j=std::uniform_int_distribution<int>(d,size-1)(rng);
      std::swap(deck[d],deck[j]);return deck[d++];
    };
    for(int j=n;j<5;j++)board[j]=draw();
    score[h]=liveScore538(board,hero[0],hero[1]);
    for(int i=0;i<8;i++)if(i!=h&&!out[i]){
      int x=draw(),y=draw();
      score[i]=liveScore538(board,x,y);
    }
    for(int k=0;k<count;k++){
      auto &a=choices[k];double gain=-a.paid;
      int prev=0;
      for(int j=0;j<a.count;j++){
        int level=a.level[j],paying=0,ties=0;bool won=true;
        for(int i=0;i<8;i++)if(a.cap[i]>=level){
          paying++;
          if(!out[i]){
            if(score[i]>score[h])won=false;
            ties+=score[i]==score[h];
          }
        }
        if(won)gain+=double(paying)*(level-prev)/ties;
        prev=level;
      }
      a.sum+=gain;a.squares+=gain*gain;
    }
  }
  int best=(raise&&choices[1].sum>choices[0].sum)?1:0;
  auto &a=choices[best];double ev=a.sum/samples;
  bool fold=target>bet[h]&&ev<0;
  double se=std::sqrt(std::max(0.,a.squares/samples-ev*ev)/(samples-1));
  double ms=std::chrono::duration<double,std::milli>(std::chrono::steady_clock::now()-start).count();
  std::printf(R"({"build":"%s","id":%d,"type":"%s","amount":%d,"samples":%d,"continueEV":%.9g,"se":%.9g,"ms":%.5f})",
    EM_BUILD_ID,id,fold?"fold":best?"raise":target>bet[h]?"call":"check",best&&!fold?raise:0,samples,ev,se,ms);
  return 0;
}
