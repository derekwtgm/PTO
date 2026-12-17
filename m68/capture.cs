    // Only for our fixed-size, unscaled play-chip fixture. Do not fall back to the desktop.
    public static int[] ReadTestRow(Process proc,int table){
        proc.Refresh();IntPtr window=proc.MainWindowHandle;uint pid;
        if(window==IntPtr.Zero||GetWindowThreadProcessId(window,out pid)==0||pid!=proc.Id||
           proc.HasExited||!IsWindowVisible(window)||IsIconic(window))throw new Exception("target-disconnected");
        int y=55+(table-1)*42;
        byte[] b=new byte[128];
        using(var frame=new Bitmap(840,454,PixelFormat.Format32bppRgb)){
            using(var g=Graphics.FromImage(frame)){
                IntPtr dc=g.GetHdc();
                try{if(!PrintWindow(window,dc,1))throw new Exception("capture-failed");}
                finally{g.ReleaseHdc(dc);}
            }
            for(int j=0;j<b.Length;j++){
                Color c=frame.GetPixel(13+j*6,y);
                if(c.B!=110||c.G!=255-c.R)throw new Exception("uncertain-pixel");
                b[j]=c.R;
            }
        }
        using(var h=System.Security.Cryptography.SHA256.Create()){
            byte[] digest=h.ComputeHash(b,0,96);
            for(int j=0;j<32;j++)if(b[96+j]!=digest[j])throw new Exception("frame-checksum");
        }
        int[] f=new int[24];Buffer.BlockCopy(b,0,f,0,96);
        if(proc.HasExited||f[0]!=68001||f[1]!=table||f[5]!=0||f[23]!=0)throw new Exception("wrong-target");
        return f;
    }
