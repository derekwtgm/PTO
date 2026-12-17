    // Restrict connection reuse to successful live calls from the authenticated
    // dashboard. Every subsequent message passes ReadRequest and Route again.
    // At most four of the eight ordinary slots can be held by persistent peers.
    readonly Semaphore persistent69=new Semaphore(4,4);
    [ThreadStatic] static bool pooled69;
    [ThreadStatic] static bool keep69;
    [ThreadStatic] static int messages69;
    long reused69;
    void Serve(TcpClient client,Action release){
        pooled69=false;keep69=false;messages69=0;
        try{
            using(client){
                client.NoDelay=true;
                NetworkStream stream=client.GetStream();
                while(!closing){
                    Request r=null;
                    string id=requests.NextId();
                    lastStatus=0;lastCode=null;lastReason=null;keep69=false;
                    Stopwatch watch=Stopwatch.StartNew();
                    SlotHolder holder=currentHolder;
                    if(holder!=null)holder.Phase="read";
                    try{
                        r=ReadRequest(stream);r.Id=id;
                        if(holder!=null){holder.Path=r.Path;holder.Phase="route";}
                        if(++messages69>1)Interlocked.Increment(ref reused69);
                        Route(stream,r);
                    }catch(RequestError e){
                        keep69=false;
                        if(r==null&&e.Method!=null)r=new Request{Method=e.Method,Path=e.Path,Id=id};
                        try{Fail(stream,r,e.Status,e.Code,e.Message+(e.HeaderNames!=null?" [headers: "+e.HeaderNames+"]":""));}catch{}
                    }catch(IOException){keep69=false;lastStatus=0;lastCode="connection-lost";}
                    catch(Exception e){
                        keep69=false;
                        bool validation=!(e is NullReferenceException||e is InvalidCastException||e is IndexOutOfRangeException||e is ObjectDisposedException||e is OutOfMemoryException);
                        try{Fail(stream,r,validation?400:500,validation?"invalid-request":"internal-error",validation?e.Message:"Unexpected "+e.GetType().Name+" in the desktop host.");}catch{}
                    }
                    bool more=keep69&&lastStatus==200&&!closing;
                    double ms=watch.Elapsed.TotalMilliseconds;
                    if(holder!=null)holder.Phase=more?"idle":"close";
                    try{stream.Flush();if(!more)client.Client.Shutdown(SocketShutdown.Send);}catch{more=false;}
                    if(!more)release();
                    Stopwatch logWatch=Stopwatch.StartNew();
                    try{requests.Add(id,r==null?null:r.Method,r==null?null:r.Path,r==null?null:r.Step,lastStatus,lastCode,lastReason,ms);}catch{}
                    NoteLogMs(logWatch.Elapsed.TotalMilliseconds);
                    if(!more){
                        try{client.Client.ReceiveTimeout=500;byte[] sink=new byte[4096];int total=0;
                            while(total<MaxJob){int n=client.Client.Receive(sink);if(n<=0)break;total+=n;}}catch{}
                        break;
                    }
                    if(!client.Client.Poll(3000000,SelectMode.SelectRead)||client.Available==0)break;
                }
            }
        }catch(IOException){}catch(SocketException){}catch(ObjectDisposedException){}
        finally{
            if(pooled69)persistent69.Release();
            pooled69=false;keep69=false;messages69=0;release();
        }
    }
