using System;
using System.Drawing;
using System.Windows.Forms;
using System.Threading;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.IO;
using System.Diagnostics;
using System.Web.Script.Serialization;

sealed class ScreenTable : Form {
    [DllImport("kernel32.dll")] static extern ulong GetTickCount64();
    readonly int[][] rows;
    readonly string session;
    readonly Process engine;
    readonly JavaScriptSerializer json=new JavaScriptSerializer();
    public class Reply {public int v;public string session;public int[][] frames;}
    static string Card(int n){return n==52?"--":"23456789TJQKA"[n/4].ToString()+"cdhs"[n%4];}
    Reply Exchange(object request){
        engine.StandardInput.WriteLine(json.Serialize(request));
        engine.StandardInput.Flush();
        string line=engine.StandardOutput.ReadLine();
        if(line==null||line.Length>32768)throw new Exception("environment stopped");
        Reply r=json.Deserialize<Reply>(line);
        if(r.v!=1||r.session!=session||r.frames==null)throw new Exception("environment mismatch");
        return r;
    }
    ScreenTable(int count){
        session=Environment.GetEnvironmentVariable("EIGHTMAX_TEST_SESSION");
        int[] stacks=Array.ConvertAll(Environment.GetEnvironmentVariable("EIGHTMAX_STACKS").Split(','),int.Parse);
        string root=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"..",".."));
        engine=Process.Start(new ProcessStartInfo(Path.Combine(root,"runtime","node","node.exe"),"m69/environment.cjs"){
            WorkingDirectory=root,UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,RedirectStandardOutput=true});
        rows=Exchange(new{v=1,session=session,op="open",count=count,stacks=stacks}).frames;
        if(rows.Length!=count)throw new Exception("bad table count");
        for(int i=0;i<count;i++)if(rows[i].Length!=64||rows[i][1]!=i+1)throw new Exception("bad initial row");
        Text="EightMax | Local play chips | Eight controlled seats";
        AutoScaleMode=AutoScaleMode.None;FormBorderStyle=FormBorderStyle.FixedSingle;MaximizeBox=false;
        ClientSize=new Size(840,42*count+34);BackColor=Color.FromArgb(14,28,44);
        DoubleBuffered=true;
        Shown+=delegate{new Thread(ReadCommands){IsBackground=true}.Start();};
        FormClosed+=delegate{try{engine.StandardInput.Close();if(!engine.WaitForExit(250))engine.Kill();}catch{}};
    }
    void ReadCommands(){
        string[] names={"","check","call","fold","raise"};
        try{
            string line;
            while((line=Console.ReadLine())!=null){
                string[] parts=line.Split('|');
                int[] a=Array.ConvertAll(parts[0].Split(' '),int.Parse);
                ulong until=ulong.Parse(parts[1]);
                int[] row=rows[a[1]-1];
                if(a.Length!=8||row[2]!=a[2]||row[3]!=a[3]||row[4]!=a[4]||row[5]!=a[5]||a[0]<=row[17])continue;
                ulong now=GetTickCount64();
                if(now>=until||until-now>1500)continue;
                long deadline=DateTime.UtcNow.Ticks/10000-62135596800000L+(long)(until-now);
                var r=Exchange(new{v=1,session=session,op="apply",table=a[1],id=a[0],seat=a[5],action=names[a[6]],amount=a[7],expires=deadline,observed=row});
                if(r.frames.Length!=1||r.frames[0].Length!=64||r.frames[0][1]!=a[1])throw new Exception("wrong receipt");
                Invoke((Action)delegate{rows[a[1]-1]=r.frames[0];Refresh();});
            }
        }catch{}
        if(!IsDisposed)try{BeginInvoke((Action)Close);}catch{}
    }
    protected override void OnPaint(PaintEventArgs e){
        base.OnPaint(e);var g=e.Graphics;
        g.DrawString("LOCAL TEST   /   Eight seats    •    Independent hands    /    Each strip shows current state and prior receipt",Font,Brushes.LightSkyBlue,10,7);
        foreach(int[] f in rows){
            int y=32+(f[1]-1)*42;
            string[] streets={"Preflop","Flop","Turn","River"},actions={"waiting","check","call","fold","raise to " + f[19]/100.0};
            string line=String.Format("T{0}   H{1}   {2}   Seat {3}   {4} {5}    |   {6} {7} {8} {9} {10}    |   Pot {11:0.00} BB    |   #{12} {13} {14}",
                f[1],f[2],streets[f[4]],1+f[5],Card(f[10]),Card(f[11]),Card(f[12]),Card(f[13]),Card(f[14]),Card(f[15]),Card(f[16]),f[8]/100.0,f[17],actions[f[18]],f[58]==1?"ALL IN":"");
            g.DrawString(line,Font,Brushes.White,10,y);
            byte[] bytes=new byte[288];Buffer.BlockCopy(f,0,bytes,0,256);
            using(var h=SHA256.Create())h.ComputeHash(bytes,0,256).CopyTo(bytes,256);
            for(int j=0;j<288;j+=2){
                int b=bytes[j];
                using(var fill=new SolidBrush(Color.FromArgb(b,bytes[j+1],110)))g.FillRectangle(fill,10+j/2*5,y+20,5,6);
            }
        }
    }
    [STAThread] public static void Main(string[] args){
        int count;if(args.Length!=1||!int.TryParse(args[0],out count)||count<1||count>10)return;
        try{Application.Run(new ScreenTable(count));}catch{Environment.ExitCode=2;}
    }
}
