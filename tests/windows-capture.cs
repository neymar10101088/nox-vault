// Launch the real bounding-box overlay on top of an opaque fixture. No mouse or
// keyboard is injected into other programs, and no desktop content is put on disk.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

class CaptureCheck {
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr target,int key,int code,int data);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr handle);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point p);
    [DllImport("user32.dll")] static extern bool ScreenToClient(IntPtr handle, ref Point loc);
    [DllImport("user32.dll")] static extern IntPtr FindWindow(string name, string title);
    [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr hwnd, out int pid);
    static void Wait(int ms) {
        Stopwatch w=Stopwatch.StartNew();
        while(w.ElapsedMilliseconds<ms){Application.DoEvents();Thread.Sleep(12);}
    }
    static int ToClient(IntPtr handle, int x,int y) {
        var p=new Point(x,y);
        if(!ScreenToClient(handle,ref p))throw new Exception("DPI mapping");
        return (p.Y<<16)|(p.X&65535);
    }
    static void Trial(Form fixture,string file,bool cancel,bool en=false){
        using(var proc=new Process()){
            proc.StartInfo=new ProcessStartInfo(file,en?"snip-en":"snip"){CreateNoWindow=true,UseShellExecute=false,RedirectStandardOutput=true,WindowStyle=ProcessWindowStyle.Hidden};
            if(!proc.Start())throw new Exception("Native startup");
            var bytes=new MemoryStream();
            var receive=proc.StandardOutput.BaseStream.CopyToAsync(bytes);
            try{
                IntPtr h=IntPtr.Zero;
                for(int i=0;i<90;i++){
                    if(proc.HasExited)throw new Exception("Native exited early "+proc.ExitCode);
                    Wait(65);
                    h=FindWindow(null,en?"Nox Vault · Snip":"Nox Vault · 框选截图");
                    int pid;
                    GetWindowThreadProcessId(h,out pid);
                    if(h!=IntPtr.Zero&&pid==proc.Id&&IsWindowVisible(h))break;
                    h=IntPtr.Zero;
                }
                if(h==IntPtr.Zero)throw new Exception("Overlay did not appear");
                Wait(200);
                if(cancel){
                    PostMessage(h,0x100,27,0);
                }else{
                    int x=fixture.Left+55,y=fixture.Top+55;
                    int first=ToClient(h,x,y),last=ToClient(h,x+350,y+134);
                    PostMessage(h,0x201,1,first);
                    Wait(60);
                    PostMessage(h,0x200,1,last);
                    Wait(90);
                    // A cutout shows our own opaque window; cancel if another window covered it.
                    var center=WindowFromPoint(new Point(x+120,y+40));
                    if(center!=fixture.Handle && center!=h)throw new Exception("Test area covered");
                    PostMessage(h,0x202,0,last);
                }
                for(int i=0;i<100&&!proc.HasExited;i++)Wait(50);
                if(!proc.HasExited)throw new Exception("Overlay did not dismiss");
                receive.Wait(3000);
                if(cancel){
                    if(bytes.Length>0||proc.ExitCode!=2)throw new Exception("Cancellation wrote data");
                    Console.WriteLine("OK: Escape cancels without image bytes.");
                }else{
                    if(proc.ExitCode!=0)throw new Exception("Snip exit "+proc.ExitCode);
                    bytes.Position=0;
                    using(var pic=new Bitmap(bytes)){
                        if(pic.Width!=350||pic.Height!=134)throw new Exception("Expected 350x134. Actual "+pic.Size);
                        var pixel=pic.GetPixel(20,20);
                        if(Math.Abs(pixel.B-243)>6||Math.Abs(pixel.R-32)>6||Math.Abs(pixel.G-98)>6)throw new Exception("Overlay or incorrect crop "+pixel);
                        Console.WriteLine("OK: 350x134 physical pixels, no overlay, intended color.");
                    }
                }
            }finally{
                if(!proc.HasExited)proc.Kill();
                bytes.Dispose();
            }
        }
    }
    [STAThread] static int Main(string[] args){
        SetProcessDpiAwarenessContext(new IntPtr(-4));
        var monitor=Screen.PrimaryScreen.WorkingArea;
        try{
            using(var fixture=new Form()){
                fixture.StartPosition=FormStartPosition.Manual;
                fixture.Text="Nox Vault · 截图自检";
                fixture.FormBorderStyle=FormBorderStyle.None;
                fixture.TopMost=true;
                fixture.BackColor=Color.FromArgb(32,98,243);
                fixture.Bounds=new Rectangle(monitor.X+(monitor.Width-480)/2,monitor.Y+(monitor.Height-250)/2,480,250);
                fixture.Paint+=delegate(object sender,PaintEventArgs e){e.Graphics.DrawString("Nox Vault   /   Capture test",SystemFonts.MessageBoxFont,Brushes.White,116,112);};
                fixture.Show();
                Wait(400);
                Trial(fixture,args[0],true);
                Trial(fixture,args[0],false);
                Trial(fixture,args[0],true,true);
                Trial(fixture,args[0],false,true);
                fixture.Close();
            }
            return 0;
        }catch(Exception e){Console.Error.WriteLine(e.Message);return 1;}
    }
}
