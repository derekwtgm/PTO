    [DllImport("kernel32.dll")] static extern ulong GetTickCount64();
    readonly object liveGate=new object();
    readonly Semaphore slots68=new Semaphore(3,3);
    readonly Dictionary<int,Process> workers68=new Dictionary<int,Process>();
    readonly HashSet<string> retired68=new HashSet<string>();
    string owner68,options69;
    int generation68,count68;
    bool running68,screen68;
    Process target68;
    long lease68;
    System.Threading.Timer watchdog68;
    class Ticket68 {
        public int id,kind,size;
        public ulong deadline;
        public int[] frame;
    }
    Ticket68[] tickets68;
    int[] high68;
    bool[] blocked68;
    public class LiveRequest68 {
        public string op,session,wire,mode;
        public int[] stacks,options;
        public int version,table,id,count;
        public long due;
    }
    static void Require68(bool ok,string code){
        if(!ok)throw new RequestError(409,code,"Live session refused: "+code);
    }
    static void Kill68(Process p){
        if(p!=null)try{if(!p.HasExited)p.Kill();}catch{}
    }
    void Cancel68(bool close){
        running68=false;
        foreach(Process p in workers68.Values)Kill68(p);
        workers68.Clear();
        if(tickets68!=null)Array.Clear(tickets68,0,tickets68.Length);
        if(close){
            if(owner68!=null)retired68.Add(owner68);
            owner68=null;
            Process prior=target68;
            if(prior!=null){
                // Keep the window available briefly to finish reading already dispatched receipts.
                ThreadPool.QueueUserWorkItem(delegate{Thread.Sleep(550);Kill68(prior);prior.Dispose();});
            }
            target68=null;
            if(watchdog68!=null)watchdog68.Dispose();watchdog68=null;
        }
    }
    void Shutdown68(){lock(liveGate){Cancel68(true);}}
    static long Millis68(){return DateTime.UtcNow.Ticks/10000-62135596800000L;}
    void Check68(LiveRequest68 q){
        Require68(q.session==owner68&&generation68==q.version&&running68&&!closing,"session-inactive");
        Require68(q.table>=1&&q.table<=count68&&!blocked68[q.table],"table-blocked");
    }
    string Exe68(){return Path.Combine(root,"native","live539","mwcli.exe");}
    static FileStream Pinned68(string path,string digest){
        FileStream file=File.OpenRead(path);
        try{
            using(var sha=SHA256.Create())Require68(Hex(sha.ComputeHash(file))==digest,"identity");
            return file;
        }catch{file.Dispose();throw;}
    }
    const string solver68="c889254705431a3cce3f25dc1aac380f4fabfe6d98d671d6423cdf59f66f5a9d";
    int[] RunningWorkers68(){
        var pids=new List<int>();
        foreach(Process p in workers68.Values)if(!p.HasExited)pids.Add(p.Id);
        return pids.ToArray();
    }
    object Control68(LiveRequest68 q){
        lock(liveGate){
            int[] interrupted=new int[0];
            Require68(q.session!=null&&System.Text.RegularExpressions.Regex.IsMatch(q.session,@"\A[0-9a-f-]{36}\z"),"session-id");
            if(q.op=="start"){
                Require68(!closing&&owner68==null&&!retired68.Contains(q.session)&&q.version==1,"session-busy");
                Require68((q.mode=="local"||q.mode=="integrated")&&q.count>=1&&q.count<=10,"unsupported-profile");
                if(input.Running){
                    var status=Obj(Tjson.DeserializeObject(input.Status()));
                    var driver=Obj(status["driver"]);
                    Require68(!driver.ContainsKey("armed")||!Convert.ToBoolean(driver["armed"]),"disarm-practice-first");
                    Require68(!driver.ContainsKey("estop")||driver["estop"]==null,"reset-driver-estop");
                }
                Require68(q.stacks!=null&&q.stacks.Length==8&&Array.TrueForAll(q.stacks,x=>x>=210&&x<=1000000),"stack-profile");
                Require68(q.options!=null&&q.options.Length==41&&Array.TrueForAll(q.options,x=>x>=0&&x<=10000)&&q.options[0]<=1,"model-profile");
                for(int i=2;i<=8;i++)Require68(q.options[i]<=q.options[i-1],"payout-order");
                for(int i=9;i<41;i+=4)Require68(q.options[i]+q.options[i+1]+q.options[i+2]+q.options[i+3]>0,"empty-range");
                options69=String.Join(" ",q.options);
                using(Pinned68(Exe68(),solver68)){}
                screen68=q.mode=="local";owner68=q.session;generation68=1;count68=q.count;
                tickets68=new Ticket68[count68+1];high68=new int[count68+1];blocked68=new bool[count68+1];
                try{
                    if(screen68){
                        string file=Path.Combine(root,"desktop","bin","EightMaxScreenTable.exe");
                        using(Pinned68(file,"__TARGET__")){
                            var info=new ProcessStartInfo(file,count68.ToString()){UseShellExecute=false,RedirectStandardInput=true,CreateNoWindow=true};
                            info.EnvironmentVariables["EIGHTMAX_TEST_SESSION"]=owner68;
                            info.EnvironmentVariables["EIGHTMAX_STACKS"]=String.Join(",",q.stacks);
                            using(Pinned68(Path.Combine(root,"m69","environment.cjs"),"__ADAPTER__"))
                            using(Pinned68(Path.Combine(root,"runtime","node","node.exe"),"__NODE__"))
                                target68=Process.Start(info);
                        }
                        Require68(target68.WaitForInputIdle(3000),"target-timeout");
                        CaptureService.ReadTestRow(target68,count68);
                    }
                    running68=true;lease68=(long)GetTickCount64();
                    watchdog68=new System.Threading.Timer(delegate{
                        lock(liveGate){if(owner68==q.session&&(long)GetTickCount64()-lease68>5500)Cancel68(true);}
                    },null,1000,1000);
                }catch{Cancel68(true);throw;}
            }else if(q.op=="stop"||q.op=="emergency"){
                interrupted=RunningWorkers68();
                retired68.Add(q.session);
                if(q.session==owner68||q.op=="emergency")Cancel68(true);
                if(q.op=="emergency")input.EmergencyStop("live emergency stop");
            }else{
                Require68(q.session==owner68,"session-ended");
                if(q.op=="cancel"){
                    int i=q.table;
                    Require68(q.version==generation68&&i>0&&i<=count68,"session-changed");
                    if(q.id>=high68[i]){
                        high68[i]=q.id;tickets68[i]=null;
                        Process p;
                        if(workers68.TryGetValue(i,out p)){Kill68(p);workers68.Remove(i);}
                    }
                }else if(q.op=="ping"){
                    Require68(q.version==generation68,"control-changed");
                    lease68=(long)GetTickCount64();
                    if(screen68&&target68.HasExited){Cancel68(true);Require68(false,"target-exited");}
                }else{
                    Require68(q.version>generation68&&(q.op=="pause"||q.op=="resume"),"stale-control");
                    Cancel68(false);generation68=q.version;running68=q.op=="resume";
                }
            }
            return new{running=running68,pids=RunningWorkers68(),interrupted=interrupted,version=generation68,workers=workers68.Count,screen=target68!=null,pid=target68==null?0:target68.Id};
        }
    }
    static string Recognize68(int[] f,int id,out int raise){
        int n=f[4]==0?0:f[4]+2,h=f[5],target=f[7];
        raise=f[6];
        Require68(f[2]>0&&f[3]>=0&&f[4]>=0&&f[4]<=3&&h>=0&&h<8&&f[9]>=0&&f[9]<8&&target>=0&&target<=8000000&&
            (raise==0||raise>target)&&f[59]==1,"invalid-state");
        var wire=new List<int>{id,h,n,target,raise};
        var seen=new HashSet<int>();
        for(int i=0;i<7;i++){
            int c=f[10+i];
            if(i>=n+2){Require68(c==52,"hidden-board");continue;}
            Require68(c>=0&&c<52&&seen.Add(c),"invalid-card");wire.Add(c);
        }
        int pot=0,live=0;
        for(int i=0;i<8;i++){
            int k=24+i*4,s=f[k],b=f[k+1],p=f[k+2],fold=f[k+3];
            Require68(s>=0&&s<=8000000&&p>=b&&p<=8000000&&b>=0&&b<=target&&(fold==0||fold==1),"invalid-stack");
            if(h==i)Require68(s>0&&fold==0&&(! (raise>0)||b+s>target),"inactive-seat");
            pot+=p;live+=1-fold;
            wire.AddRange(new int[]{s,b,p,fold});
        }
        Require68(pot==f[8]&&live>=2,"invalid-pot");
        return String.Join(" ",wire);
    }
    static bool Fresh68(LiveRequest68 q,Ticket68 t){
        long age=Millis68()-q.due;
        return age>=-5&&age<1500&&GetTickCount64()<t.deadline;
    }
    object Solve68(LiveRequest68 q){
        int i=q.table,raise=0;
        Ticket68 ticket=new Ticket68{id=q.id};
        Process target;string model;
        lock(liveGate){
            Check68(q);
            Require68(q.id>high68[i]&&tickets68[i]==null,"duplicate-request");
            long age=Millis68()-q.due;Require68(age>=-5&&age<1500,"expired");
            ticket.deadline=GetTickCount64()+(ulong)(1500-Math.Max(0L,age));
            high68[i]=q.id;tickets68[i]=ticket;target=target68;model=options69;
        }
        string line=q.wire;
        if(target!=null){
            ticket.frame=CaptureService.ReadTestRow(target,i);
            line=Recognize68(ticket.frame,q.id,out raise);
        }
        Require68(line!=null&&line.Length<=512&&line.StartsWith(q.id+" ")&&
            System.Text.RegularExpressions.Regex.IsMatch(line,@"\A[0-9 ]+\z"),"bad-state");
        line+=" "+model;
        Require68(slots68.WaitOne(220),"solver-capacity");
        try{
            using(Pinned68(Exe68(),solver68)){
                var psi=new ProcessStartInfo(Exe68(),"--live539"){UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,RedirectStandardOutput=true};
                using(var p=new Process{StartInfo=psi}){
                    lock(liveGate){
                        Check68(q);Require68(tickets68[i]==ticket&&Fresh68(q,ticket),"expired");
                        p.Start();workers68[i]=p;
                    }
                    try{
                        p.StandardInput.WriteLine(line);p.StandardInput.Close();
                        Require68(p.WaitForExit(1400)&&p.ExitCode==0,"solver-refusal");
                        var d=Obj(Tjson.DeserializeObject(p.StandardOutput.ReadToEnd()));
                        Require68((string)d["build"]=="d93991ba8df8340a"&&(int)d["id"]==q.id&&((bool)d["exact"]?((int)d["samples"]>0&&(int)d["samples"]<=990):((int)d["samples"]==16384||(int)d["samples"]==32768)),"result-identity");
                        int kind=Array.IndexOf(new string[]{"","check","call","fold","raise"},(string)d["type"]);
                        int amount=(int)d["amount"];
                        if(target!=null){
                            int j=24+ticket.frame[5]*4;int max=ticket.frame[j]+ticket.frame[j+1];bool facing=ticket.frame[7]>ticket.frame[j+1];
                            Require68(kind==4?raise>0&&amount>ticket.frame[7]&&amount<=max&&(amount>=raise||amount==max):amount==0&&(facing?(kind==2||kind==3):kind==1),"illegal-action");
                        }
                        lock(liveGate){
                            Check68(q);Require68(tickets68[i]==ticket&&Fresh68(q,ticket),"expired");
                            if(target==null)tickets68[i]=null;
                            else{ticket.kind=kind;ticket.size=amount;}
                        }
                        return new{decision=d,frame=ticket.frame,wire=line};
                    }finally{
                        lock(liveGate){Process currentWorker;if(workers68.TryGetValue(i,out currentWorker)&&currentWorker==p)workers68.Remove(i);}
                        Kill68(p);
                    }
                }
            }
        }finally{slots68.Release();}
    }
    object Commit68(LiveRequest68 q){
        int i=q.table;Ticket68 t;Process target;
        lock(liveGate){
            Check68(q);t=tickets68[i];target=target68;
            Require68(target!=null&&t!=null&&t.id==q.id&&t.kind>0,"no-pending-action");
        }
        int[] latest=CaptureService.ReadTestRow(target,i);
        lock(liveGate){
            Check68(q);Require68(tickets68[i]==t&&Fresh68(q,t),"expired");
            Require68(System.Linq.Enumerable.SequenceEqual(latest,t.frame),"changed-screen");
            tickets68[i]=null;blocked68[i]=true;
            input.DeliverTestAction(target,q.id,latest,t.kind,t.size,t.deadline);
        }
        // Once handed to the broker there is never a retry. Even a lost reply leaves this table fenced.
        try{
            ulong until=GetTickCount64()+450;
            do{
                Thread.Sleep(5);
                int[] a=CaptureService.ReadTestRow(target,i);
                if(a[17]!=q.id)continue;
                bool ok=a[3]==latest[3]+1&&a[18]==t.kind&&a[19]==t.size&&a[20]==latest[2]&&a[21]==latest[3]&&a[22]==latest[4]&&a[23]==latest[5]&&a[59]==1&&a[57]>latest[57];
                if(ok){
                    lock(liveGate){if(owner68==q.session&&target==target68)blocked68[i]=false;}
                    return new{sent=true,confirmed=true,receipt=a};
                }
                break;
            }while(GetTickCount64()<until);
        }catch{}
        return new{sent=true,confirmed=false};
    }
    void Live538(NetworkStream stream,Request r){
        object result;
        try{
            Require68(r.Body.Length<=2048,"bad-request");
            var q=Tjson.Deserialize<LiveRequest68>(Encoding.UTF8.GetString(r.Body));
            result=q.op=="solve"?Solve68(q):q.op=="commit"?Commit68(q):Control68(q);
        }catch(RequestError){throw;}
        catch(Exception e){throw new RequestError(503,"live-unavailable",e.Message);}
        string opt,connection;
        if(messages69<256&&!r.ViaProxy&&r.Headers.TryGetValue("X-EightMax-Live",out opt)&&opt=="69"&&
           (!r.Headers.TryGetValue("Connection",out connection)||connection.IndexOf("close",StringComparison.OrdinalIgnoreCase)<0)){
            if(!pooled69)pooled69=persistent69.WaitOne(0);
            keep69=pooled69;
        }
        JSON(stream,200,result);
    }
