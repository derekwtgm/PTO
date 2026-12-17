    public Action LiveStop;
    // No user-supplied HWND, cursor coordinates, executable, arbitrary text or seat override.
    public void DeliverTestAction(Process target,int id,int[] frame,int kind,int size,ulong until){
        if(target==null||target.HasExited||frame[5]<0||frame[5]>=8||kind<1||kind>4)throw new Exception("broker-refused");
        target.StandardInput.WriteLine(String.Join(" ",new int[]{id,frame[1],frame[2],frame[3],frame[4],frame[5],kind,size})+"|"+until);
        target.StandardInput.Flush();
    }
