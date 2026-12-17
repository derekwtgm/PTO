#include "solver.h"
#include <stdio.h>
#include <stdlib.h>
// Closed simulator study. Both ranges are uniform, one pot-sized bet, no raises.
int main(int argc,char **argv){
 if(argc!=6)return 2;
 GameCfg c={.nb=5,.pot=10,.stack=10,.maxBets=1,.gamma=3};
 for(int i=0;i<5;i++){
  char *end; long n=strtol(argv[i+1],&end,10);
  if(*end||end==argv[i+1]||n<0||n>=52)return 2;
  for(int j=0;j<i;j++)if(c.board[j]==n)return 2;
  c.board[i]=n;
 }
 for(int p=0;p<2;p++){
  for(int i=0;i<1326;i++)c.ranges[p][i]=1;
  c.nbet[2][p]=1;c.bet[2][p][0]=SZ_ALLIN;
 }
 const SolverVT *v=solver_vt_avx2(); v->init(1);
 char err[512]={0}; Game*g=v->build(&c,err,sizeof err);
 if(!g||!v->alloc(g,err,sizeof err)){fprintf(stderr,"%s",err);return 3;}
 double pct,chips;
 for(int i=0;i<500;i++)v->iterate(g);
 v->exploit(g,&pct,&chips);
 JB b; jb_init(&b);
 if(!v->node_info(g,NULL,0,1,&b,err,sizeof err)||b.failed)return 4;
 printf("{\"pct\":%.15g,\"node\":%s}\n",pct,b.s);
 jb_free(&b);v->free_game(g);
}
