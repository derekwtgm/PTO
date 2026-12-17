// An independent play-chip target. No reference to Workbench or the solver.
using System;
using System.Drawing;
using System.Windows.Forms;
using System.Threading;
using System.Runtime.InteropServices;
using System.Security.Cryptography;

sealed class ScreenTable : Form {
    [DllImport("kernel32.dll")] static extern ulong GetTickCount64();
    sealed class Row {
        public int table,hand,street,revision,paid,receipt,kind,size,priorHand,priorRevision,priorStreet;
        public int[] cards=new int[7];
        public int Target {get{return street==0?(hand%3==0?200:100):0;}}
        public int Bet {get{return street==0?100:0;}}
        public int Pot {get{return 2*paid+60+Target-Bet;}}
        public void Deal(){
            hand++;street=0;paid=110;
            var rng=new Random(table*37181+hand);
            for(int i=0;i<7;i++){
                int c;do{c=rng.Next(52);}while(Array.IndexOf(cards,c,0,i)>=0);
                cards[i]=c;
            }
        }
        public bool Apply(int[] a,ulong expires){
            // id, table, hand, revision, street, seat, action, raise-to
            if(a.Length!=8||a[0]<=receipt||a[1]!=table||a[2]!=hand||a[3]!=revision||
               a[4]!=street||a[5]!=0)return false;
            int op=a[6],amount=a[7];
            if(op==4){
                if(Target>Bet||amount<Target+100||amount>2500-paid+Bet)return false;
            }else if(amount!=0||(Target==Bet?op!=1:(op!=2&&op!=3)))return false;
            if(GetTickCount64()>=expires)return false;
            priorHand=hand;priorRevision=revision;priorStreet=street;
            paid+=(op==4?amount:op==2?Target:Bet)-Bet;
            kind=op;size=amount;receipt=a[0];revision++;
            // The small blind matches any bet. Reset chips after each scenario.
            if(op==3||street==3||paid==2500)Deal();else street++;
            return true;
        }
        public int[] Fields(){
            int[] f={68001,table,hand,revision,street,0,paid,Bet,Target,Pot,cards[0],cards[1],
                52,52,52,52,52,receipt,kind,size,priorHand,priorRevision,priorStreet,0};
            for(int j=0;j<(street==0?0:street+2);j++)f[12+j]=cards[2+j];
            return f;
        }
    }
    readonly Row[] rows;
    static string Card(int n){return n==52?"--":"23456789TJQKA"[n/4].ToString()+"cdhs"[n%4];}
    ScreenTable(int count){
        rows=new Row[count];
        Text="EightMax | Local play chips | Only seat 1 accepts input";
        AutoScaleMode=AutoScaleMode.None;FormBorderStyle=FormBorderStyle.FixedSingle;MaximizeBox=false;
        ClientSize=new Size(840,42*count+34);BackColor=Color.FromArgb(14,28,44);
        DoubleBuffered=true;
        for(int i=0;i<count;i++){rows[i]=new Row{table=i+1};rows[i].Deal();}
        Shown+=delegate{
            new Thread(ReadCommands){IsBackground=true}.Start();
        };
    }
    void ReadCommands(){
        try{
            string line;
            while((line=Console.ReadLine())!=null){
                string[] parts=line.Split('|');
                int[] a=Array.ConvertAll(parts[0].Split(' '),int.Parse);
                ulong until=ulong.Parse(parts[1]);
                Invoke((Action)delegate{if(rows[a[1]-1].Apply(a,until))Refresh();});
            }
        }catch{}
        if(!IsDisposed)try{BeginInvoke((Action)Close);}catch{}
    }
    protected override void OnPaint(PaintEventArgs e){
        base.OnPaint(e);var g=e.Graphics;
        g.DrawString("LOCAL TEST   /   Seat 1 BB    •    SB calls bets    •    25 BB independent hands    /    dark strips carry screen data",Font,Brushes.LightSkyBlue,10,7);
        foreach(Row r in rows){
            int y=32+(r.table-1)*42;int[] f=r.Fields();
            string[] streets={"Preflop","Flop","Turn","River"},actions={"waiting","check","call","fold","raise to " + r.size/100.0};
            string line=String.Format("T{0}    Hand {1}    {2}    {3} {4}    |    {5} {6} {7} {8} {9}    |    Pot {10:0.00} BB    |    Last #{11}  {12}",
                r.table,r.hand,streets[r.street],Card(f[10]),Card(f[11]),Card(f[12]),Card(f[13]),Card(f[14]),Card(f[15]),Card(f[16]),r.Pot/100.0,r.receipt,actions[r.kind]);
            g.DrawString(line,Font,Brushes.White,10,y);
            byte[] bytes=new byte[128];Buffer.BlockCopy(f,0,bytes,0,96);
            using(var h=SHA256.Create())h.ComputeHash(bytes,0,96).CopyTo(bytes,96);
            for(int j=0;j<128;j++){
                int b=bytes[j];
                using(var fill=new SolidBrush(Color.FromArgb(b,255-b,110)))g.FillRectangle(fill,10+j*6,y+20,6,6);
            }
        }
    }
    [STAThread] public static void Main(string[] args){
        int count;if(args.Length!=1||!int.TryParse(args[0],out count)||count<1||count>10)return;
        Application.Run(new ScreenTable(count));
    }
}
