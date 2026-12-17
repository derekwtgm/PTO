// Live 5.39. Shared deals across candidates. No request ID in the random stream.
// Ranges are priors, responses are a one-round model, not a Nash solver.
#include <array>
#include <map>
#include <numeric>
#include <iomanip>
namespace em539 {
using Chips=std::array<int,8>;
using Stacks=std::array<double,8>;
struct Combo{int a,b,end;};
struct Range{
  std::vector<Combo> v;
  int mass=0;
  void add(int a,int b,int w){if(w>0){mass+=w;v.push_back({a,b,mass});}}
  const Combo& draw(std::mt19937& rng)const{
    int r=std::uniform_int_distribution<int>(1,mass)(rng);
    return *std::lower_bound(v.begin(),v.end(),r,[](const Combo& c,int k){return c.end<k;});
  }
};
int bucket(int a,int b){
  int x=a/4,y=b/4;
  if((x==y&&x>=8)||(std::max(x,y)==12&&std::min(x,y)>=10))return 0;
  return x==y?1:a%4==b%4?2:3;
}
// Exact Plackett-Luce finish probabilities for the actor. Already busted seats
// do not take part. Same-hand busts ordered by starting chips, ties split.
double icm(const Stacks& s,int h,const Chips& prizes,const Chips& start){
  if(s[h]==0){
    int better=0,tied=0;
    for(int i=0;i<8;i++)if(s[i]>0||start[i]>start[h])better++;
    else if(start[i]==start[h])tied++;
    double v=0;for(int i=0;i<tied;i++)v+=prizes[better+i];
    return v/tied;
  }
  double prob[256]={1},v=0;
  for(int m=0;m<256;m++)if(prob[m]>0){
    int rank=__builtin_popcount(unsigned(m));
    if(!prizes[rank])continue;
    double left=0;
    for(int j=0;j<8;j++)if(!(m>>j&1))left+=s[j];
    double f=prob[m]/left;
    v+=f*s[h]*prizes[rank];
    if(rank<7&&prizes[rank+1])
      for(int j=0;j<8;j++)if(j!=h&&s[j]&&!(m>>j&1))prob[m|(1<<j)]+=f*s[j];
  }
  return v;
}
struct Layer{int mask,value;};
struct Pot{
  Stacks left{};
  Layer layers[8];int n=0;
  void init(int mask,int level,const Chips& stack,const Chips& bet,const Chips& total){
    Chips paid;
    for(int i=0;i<8;i++){
      int add=(mask>>i&1)?std::min(stack[i],level-bet[i]):0;
      paid[i]=total[i]+add;left[i]=stack[i]-add;
    }
    Chips order=paid;std::sort(order.begin(),order.end());int prev=0;
    for(int cap:order)if(cap>prev){
      int live=0,amount=0;
      for(int i=0;i<8;i++)if(paid[i]>=cap){amount+=cap-prev;live|=(1<<i)&mask;}
      if(live)layers[n++]={live,amount};
      else if(n)layers[n-1].value+=amount;
      else layers[n++]={mask,amount};
      prev=cap;
    }
  }
  Stacks settle(const Chips& score)const{
    Stacks after=left;
    for(int k=0;k<n;k++){
      int win=0,best=-1;
      for(int m=layers[k].mask;m;m&=m-1){
        int i=__builtin_ctz(unsigned(m));
        if(score[i]>best){best=score[i];win=0;}
        if(score[i]==best)win|=1<<i;
      }
      double split=double(layers[k].value)/__builtin_popcount(unsigned(win));
      for(int w=win;w;w&=w-1)after[__builtin_ctz(unsigned(w))]+=split;
    }
    return after;
  }
};
struct Choice{
  int level;const char *type;
  double sum=0,square=0;
  std::map<int,Pot> pots;
  std::map<Stacks,double> values;
  double mean(double count)const{return sum/count;}
  double se(double count)const{return std::sqrt(std::max(0.,square/count-mean(count)*mean(count))/(count-1));}
};
// Visible cards only. A pair, two pair, a made straight/flush or a draw
// increases willingness to continue. No future board cards enter this policy.
double willingness(int a,int b,const int *board,int n){
  double strength=0.20+0.015*(a/4+b/4)+(a%4==b%4?0.05:0)+(a/4==b/4?0.22:0);
  if(!n)return std::min(.94,strength);
  int rank[13]={},suit[4]={},mask=0;
  for(int i=-2;i<n;i++){
    int c=i==-2?a:i==-1?b:board[i];rank[c/4]++;suit[c%4]++;mask|=1<<(1+c/4);
  }
  if(mask&(1<<13))mask|=1;
  int run=0,pairs=0,flush=*std::max_element(suit,suit+4);
  for(int i=0;i<=9;i++)run=std::max(run,__builtin_popcount(unsigned((mask>>i)&31)));
  for(int x:rank){if(x>=3)return .96;pairs+=x==2;}
  if(flush>=5||run==5||pairs>1)return .93;
  if(rank[a/4]>=2||rank[b/4]>=2)return .51+strength*.38;
  return .05+.45*strength+((n<5&&(flush==4||run==4))?.23:0);
}
static int solve(){
  auto begin=std::chrono::steady_clock::now();
  int id,h,n,target,minimum,hero[2],board[5]={},model;
  if(!(std::cin>>id>>h>>n>>target>>minimum)||id<=0||h<0||h>=8||
     (n!=0&&n!=3&&n!=4&&n!=5)||target<0||target>8000000||minimum<0||minimum>16000000||
     (minimum&&minimum<=target))return 2;
  bool known[52]={};
  for(int i=0;i<n+2;i++){
    int c;if(!(std::cin>>c)||c<0||c>=52||known[c])return 2;
    known[c]=true;if(i<2)hero[i]=c;else board[i-2]=c;
  }
  Chips stack,bet,total,start,prizes;int active=0,pot=0,bank=0;
  for(int i=0;i<8;i++){
    int folded;
    if(!(std::cin>>stack[i]>>bet[i]>>total[i]>>folded)||stack[i]<0||stack[i]>8000000||
       bet[i]<0||bet[i]>target||total[i]<bet[i]||total[i]>8000000||folded<0||folded>1)return 2;
    if(!folded)active|=1<<i;
    start[i]=stack[i]+total[i];pot+=total[i];bank+=start[i];
  }
  int cnt=__builtin_popcount(unsigned(active)),maxTo=stack[h]+bet[h],call=std::min(stack[h],target-bet[h]);
  if(bank>8000000||cnt<2||!(active>>h&1)||!stack[h]||(minimum&&maxTo<=target))return 2;
  if(!(std::cin>>model)||model<0||model>1)return 2;
  for(int i=0;i<8;i++)if(!(std::cin>>prizes[i])||prizes[i]<0||prizes[i]>1000000||(i&&prizes[i]>prizes[i-1]))return 2;
  bool tour=prizes[0]>0;
  Range ranges[8];std::vector<int> rivals;
  for(int i=0;i<8;i++){
    int w[4];for(int& x:w)if(!(std::cin>>x)||x<0||x>10000)return 2;
    if(i==h||!(active>>i&1))continue;
    rivals.push_back(i);
    for(int a=0;a<52;a++)if(!known[a])for(int b=0;b<a;b++)if(!known[b])ranges[i].add(a,b,w[bucket(a,b)]);
    if(!ranges[i].mass)return 2;
  }
  std::string extra;if(std::cin>>extra)return 2;
  std::vector<Choice> actions;
  if(call)actions.push_back({target,"fold"});
  actions.push_back({target,call?"call":"check"});
  if(minimum){
    int highest=0;
    for(int i:rivals)if(stack[i])highest=std::max(highest,stack[i]+bet[i]);
    if(!highest)return 2;
    int cap=std::min(maxTo,std::max(minimum,highest));
    for(int size:{minimum,target+(pot+call+1)/3,target+(pot+call+1)/2,target+pot+call,cap}){
      int amount=std::min(cap,std::max(size,minimum));
      if(amount>actions.back().level)actions.push_back({amount,"raise"});
    }
  }
  bool exact=n==5&&cnt==2;
  std::mt19937 rng(539391u);
  int trials=0,accepted=0,limit=exact?int(ranges[rivals[0]].v.size()):16384;
  double weight=0,delta[8][8]={};bool extended=false;
  auto rank=[&](){
    std::vector<int> order(actions.size());std::iota(order.begin(),order.end(),0);
    std::stable_sort(order.begin(),order.end(),[&](int a,int b){return actions[a].sum>actions[b].sum;});
    return order;
  };
  while(accepted<limit){
    if(++trials>limit*12)return 3;
    unsigned long long used=0;
    for(int i=0;i<52;i++)if(known[i])used|=1ULL<<i;
    Chips a{},b{},scores{};bool collision=false;double mass=1;
    for(int i:rivals){
      const auto& range=ranges[i];const auto& c=exact?range.v[accepted]:range.draw(rng);
      if(exact)mass=c.end-(accepted?range.v[accepted-1].end:0);
      auto bits=(1ULL<<c.a)|(1ULL<<c.b);
      if(used&bits){collision=true;break;}
      used|=bits;a[i]=c.a;b[i]=c.b;
    }
    if(collision)continue; // Reject the entire independently sampled joint deal.
    for(int i=n;i<5;i++){
      int c;do{c=std::uniform_int_distribution<int>(0,51)(rng);}while(used>>c&1);
      used|=1ULL<<c;board[i]=c;
    }
    scores[h]=liveScore538(board,hero[0],hero[1]);
    double strength[8]={};
    for(int i:rivals){
      scores[i]=liveScore538(board,a[i],b[i]);
      if(model)strength[i]=willingness(a[i],b[i],board,n);
    }
    double gains[8]={};
    for(int j=0;j<int(actions.size());j++){
      auto& action=actions[j];
      bool fold=call&&j==0;
      int mask=fold?active^(1<<h):active;
      if(model&&!fold&&action.level>target)for(int i:rivals){
        int cost=std::min(stack[i],action.level-bet[i]);
        double price=double(cost)/(pot+action.level-bet[h]+cost);
        if(cost&&strength[i]<.10+price*.94)mask^=1<<i;
      }
      auto pair=action.pots.try_emplace(mask);
      if(pair.second)pair.first->second.init(mask,action.level,stack,bet,total);
      Stacks after=pair.first->second.settle(scores);
      double v=after[h]-stack[h];
      if(tour){
        auto hit=action.values.try_emplace(after);
        if(hit.second)hit.first->second=icm(after,h,prizes,start);
        v=hit.first->second;
      }
      action.sum+=mass*v;action.square+=mass*v*v;gains[j]=v;
      for(int k=0;k<j;k++)delta[j][k]+=(v-gains[k])*(v-gains[k]);
    }
    weight+=mass;accepted++;
    if(!exact&&accepted==16384&&actions.size()>1){
      auto order=rank();int i=std::max(order[0],order[1]),j=std::min(order[0],order[1]);
      double diff=std::abs(actions[i].mean(weight)-actions[j].mean(weight));
      double noise=std::sqrt(std::max(0.,delta[i][j]/weight-diff*diff)/(weight-1));
      if(diff<=2.5*noise+(tour?prizes[0]*.0002:1.)){limit=32768;extended=true;}
    }
  }
  auto order=rank();auto& best=actions[order[0]];
  auto& cont=actions[call&&order[0]==0?order[1]:order[0]];
  auto ms=std::chrono::duration<double,std::milli>(std::chrono::steady_clock::now()-begin).count();
  std::printf(R"({"build":"%s","id":%d,"type":"%s","amount":%d,"samples":%d,"continueEV":%.12g,"se":%.12g,"ms":%.5f,"exact":%s,"extended":%s,"utility":"%s","choices":[)",
    EM_BUILD_ID,id,best.type,best.level>target?best.level:0,accepted,cont.mean(weight),exact?0:cont.se(weight),ms,
    exact?"true":"false",extended?"true":"false",tour?"ICM":"chips");
  bool first=true;
  for(auto& x:actions){
    std::printf(R"(%s{"type":"%s","amount":%d,"value":%.12g})",first?"":",",x.type,x.level>target?x.level:0,x.mean(weight));first=false;
  }
  std::printf("]}");return 0;
}
}
static int live539(){return em539::solve();}
