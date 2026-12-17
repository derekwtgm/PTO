    readonly Semaphore nativeSlots538=new Semaphore(3,3);
    void Live538(NetworkStream stream,Request r){
        if(r.Body.Length<1||r.Body.Length>512)throw new RequestError(400,"bad-state","Invalid simulator request.");
        string line=Encoding.ASCII.GetString(r.Body);
        if(!System.Text.RegularExpressions.Regex.IsMatch(line,@"\A[0-9 ]+\z"))throw new RequestError(400,"bad-state","Numeric fields required.");
        object response;
        if(!nativeSlots538.WaitOne(200))throw new RequestError(503,"busy","Solver capacity reached.");
        try{
            string file=Path.Combine(root,"solvers","eightmax-5.38","mwcli.exe");
            using(var dataFile=File.OpenRead(file))
            using(var hash=SHA256.Create()){
                if(BitConverter.ToString(hash.ComputeHash(dataFile)).Replace("-","").ToLowerInvariant()!="__HASH__")
                    throw new RequestError(503,"identity","Unexpected native executable.");
                var psi=new ProcessStartInfo(file,"--live538"){UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,RedirectStandardOutput=true};
                using(Process p=Process.Start(psi)){
                    try{
                        p.StandardInput.WriteLine(line);
                        p.StandardInput.Close();
                        if(!p.WaitForExit(1400)||p.ExitCode!=0)throw new RequestError(400,"solver-refusal","Invalid or expired solver request.");
                        string result=p.StandardOutput.ReadToEnd();
                        response=Tjson.DeserializeObject(result);
                    }finally{if(!p.HasExited)p.Kill();}
                }
            }
        }finally{nativeSlots538.Release();}
        JSON(stream,200,response);
    }
