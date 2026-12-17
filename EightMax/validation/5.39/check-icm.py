"""Cross-check production 5.39 ICM helpers against ordered finish enumeration.
Compiles only the helper test. No live decision or hand score is evaluated here.
"""
import math,random,subprocess,tempfile,itertools,json
from pathlib import Path
native=Path(__file__).resolve().parents[2]/'source/native'
source="""
#include <chrono>
#include <vector>
#define EM_BUILD_ID "icm-unit"
#include "live538.hpp"
#include "live539.hpp"
int liveScore538(const int*,int,int){std::abort();}
int main(){
 int h;
 while(std::cin>>h){
   em539::Stacks s; em539::Chips p,a;
   for(double&x:s)std::cin>>x;
   for(int&x:p)std::cin>>x;
   for(int&x:a)std::cin>>x;
   std::cout<<std::setprecision(16)<<em539::icm(s,h,p,a)<<"\\n";
 }
}
"""
rng=random.Random(539)
cases=[]
for n in range(2,9):
 for _ in range(4):
  s=[rng.randint(1,1000000) for i in range(n)]+[0]*(8-n)
  p=sorted((rng.randint(0,100) for i in range(n)),reverse=True)+[0]*(8-n)
  ref=[0.]*8
  for order in itertools.permutations(range(n)):
   mass=1.; chips=sum(s)
   for i in order:
    mass*=s[i]/chips;chips-=s[i]
   for i,seat in enumerate(order):ref[seat]+=p[i]*mass
  for i in range(n):cases.append(([i]+s+p+s,ref[i]))
for i,reward in [(1,25),(2,25),(3,10)]:
 cases.append(([i]+[1000,0,0,0,0,0,0,0]+[50,30,20,10,0,0,0,0]+[500,200,200,100,0,0,0,0],reward))
with tempfile.TemporaryDirectory() as tmp:
 f=Path(tmp)/'verify.cpp';f.write_text(source)
 exe=Path(tmp)/'verify'
 subprocess.run(['g++','-I',str(native),'-O2','-std=c++20',str(f),'-o',str(exe)],check=True)
 results=list(map(float,subprocess.check_output([exe],input=''.join(' '.join(map(str,c))+'\n' for c,_ in cases),text=True).splitlines()))
 assert len(results)==len(cases)
 error=max(abs(x-y) for x,(_,y) in zip(results,cases))
 assert error<1e-8
 print(json.dumps({'tests':len(cases),'maxAbsErrorPrizeUnits':error,'reference':'finish permutations and simultaneous bust examples'}))
