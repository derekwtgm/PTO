    // Only for our fixed-size, unscaled play-chip fixture. Do not fall back to the desktop.
    public static int[] ReadTestRow(Process proc,int table){
        proc.Refresh();IntPtr window=proc.MainWindowHandle;uint pid;
        if(window==IntPtr.Zero||GetWindowThreadProcessId(window,out pid)==0||pid!=proc.Id||
           proc.HasExited||!IsWindowVisible(window)||IsIconic(window))throw new Exception("target-disconnected");
        int y=55+(table-1)*42;
        byte[] b=new byte[288];
        using(var frame=new Bitmap(840,454,PixelFormat.Format32bppRgb)){
            using(var g=Graphics.FromImage(frame)){
                IntPtr dc=g.GetHdc();
                try{if(!PrintWindow(window,dc,1))throw new Exception("capture-failed");}
                finally{g.ReleaseHdc(dc);}
            }
            for(int j=0;j<b.Length;j+=2){
                Color c=frame.GetPixel(12+j/2*5,y);
                if(c.B!=110)throw new Exception("uncertain-pixel");
                b[j]=c.R;b[j+1]=c.G;
            }
        }
        using(var h=System.Security.Cryptography.SHA256.Create()){
            byte[] digest=h.ComputeHash(b,0,256);
            for(int j=0;j<32;j++)if(b[256+j]!=digest[j])throw new Exception("frame-checksum");
        }
        int[] f=new int[64];Buffer.BlockCopy(b,0,f,0,256);
        if(proc.HasExited||f[0]!=69001||f[1]!=table||f[5]<0||f[5]>=8||f[59]!=1)throw new Exception("wrong-target");
        return f;
    }
