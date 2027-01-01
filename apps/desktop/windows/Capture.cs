// One operation per process. The selected area is the only screen content read.
// No clipboard, file, network, or long-lived input hooks are used.
using System;
using System.IO;
using System.Text;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Windows.Media.Ocr;
using Windows.Globalization;
using Windows.Graphics.Imaging;
using Windows.Storage.Streams;

class Capture {
    public static bool English;
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("dwmapi.dll")] static extern int DwmFlush();

    [STAThread]
    static int Main(string[] args) {
        try {
            if(args.Length!=1) return 1;
            if(args[0]=="ocr"){
                string text=ReadImage().GetAwaiter().GetResult();
                if(String.IsNullOrWhiteSpace(text))return 3;
                byte[] bytes=Encoding.UTF8.GetBytes(text);
                Console.OpenStandardOutput().Write(bytes,0,bytes.Length);
                return 0;
            }
            if(args[0]!="snip" && args[0]!="snip-en")return 1;
            English=args[0]=="snip-en";
            try { if(!SetProcessDpiAwarenessContext(new IntPtr(-4))) SetProcessDPIAware(); }
            catch(EntryPointNotFoundException){ SetProcessDPIAware(); }
            Application.EnableVisualStyles();
            Rectangle rect;
            using (var overlay = new SelectArea()){
                Application.Run(overlay);
                rect=overlay.Selection;
            }
            if(rect.Width<5 || rect.Height<5)return 2;
            if((long)rect.Width*rect.Height>75000000L)return 4;
            DwmFlush();
            System.Threading.Thread.Sleep(55);
            using(var bmp=new Bitmap(rect.Width,rect.Height,PixelFormat.Format24bppRgb)){
                using(var g=Graphics.FromImage(bmp)){
                    g.CopyFromScreen(rect.X,rect.Y,0,0,rect.Size,CopyPixelOperation.SourceCopy);
                }
                using(var stream=new MemoryStream()){
                    bmp.Save(stream,ImageFormat.Png);
                    if(stream.Length>8*1024*1024){
                        stream.SetLength(0);
                        bmp.Save(stream,ImageFormat.Jpeg);
                    }
                    if(stream.Length>8*1024*1024)return 4;
                    stream.WriteTo(Console.OpenStandardOutput());
                }
            }
            return 0;
        }catch(Exception){return 1;}
    }

    static async Task<T> Complete<T>(Windows.Foundation.IAsyncOperation<T> operation){
        var completion=new TaskCompletionSource<T>(TaskCreationOptions.RunContinuationsAsynchronously);
        operation.Completed=(op,status)=>{
            try{ completion.TrySetResult(op.GetResults()); }
            catch(Exception error){ completion.TrySetException(error); }
        };
        return await completion.Task;
    }
    static async Task<string> ReadImage(){
        byte[] bytes;
        using(var data=new MemoryStream()){
            Console.OpenStandardInput().CopyTo(data);
            if(data.Length>8*1024*1024||data.Length<20)throw new InvalidDataException();
            bytes=data.ToArray();
        }
        using (var stream=new InMemoryRandomAccessStream()){
            using (var writer=new DataWriter(stream)){
                writer.WriteBytes(bytes);
                await Complete<uint>(writer.StoreAsync());
                writer.DetachStream();
            }
            stream.Seek(0);
            var decoder=await Complete(BitmapDecoder.CreateAsync(stream));
            if((long)decoder.PixelWidth*decoder.PixelHeight>50000000L)throw new InvalidDataException();
            var limit=Math.Min(3200,OcrEngine.MaxImageDimension);
            double scale=Math.Min(2.0, (double)limit/Math.Max(decoder.PixelWidth,decoder.PixelHeight));
            var transform=new BitmapTransform{
                ScaledWidth=(uint)Math.Max(1,decoder.PixelWidth*scale),
                ScaledHeight=(uint)Math.Max(1,decoder.PixelHeight*scale)
            };
            using(var bitmap=await Complete(decoder.GetSoftwareBitmapAsync(BitmapPixelFormat.Bgra8,BitmapAlphaMode.Ignore,transform,ExifOrientationMode.RespectExifOrientation,ColorManagementMode.DoNotColorManage))){
                var engine=OcrEngine.TryCreateFromLanguage(new Language("zh-Hans-CN"))??OcrEngine.TryCreateFromUserProfileLanguages();
                if(engine==null)throw new InvalidOperationException();
                var result=await Complete(engine.RecognizeAsync(bitmap));
                return String.Join("\n",result.Lines.Select(line=>line.Text).ToArray());
            }
        }
    }
}

sealed class SelectArea : Form {
    Point start, end;
    bool drawing,finishing,armed;
    public Rectangle Selection { get; private set; }
    Rectangle Rect {get{return Rectangle.FromLTRB(Math.Min(start.X,end.X),Math.Min(start.Y,end.Y),Math.Max(start.X,end.X),Math.Max(start.Y,end.Y));}}
    readonly Hint pill;
    public SelectArea() {
        Text=global::Capture.English?"Nox Vault · Snip":"Nox Vault · 框选截图";
        StartPosition=FormStartPosition.Manual;
        FormBorderStyle=FormBorderStyle.None;
        AutoScaleMode=AutoScaleMode.None;
        Bounds=SystemInformation.VirtualScreen;
        BackColor=Color.FromArgb(20,9,35);
        ShowInTaskbar=false;
        TopMost=true;
        KeyPreview=true;
        DoubleBuffered=true;
        Cursor=Cursors.Cross;
        Opacity=.44;
        TransparencyKey=Color.Magenta;
        pill=new Hint();
        var timer=new Timer{Interval=120000};
        timer.Tick+=delegate{timer.Stop();Cancel();};
        FormClosed+=delegate{timer.Dispose();pill.Dispose();};
        timer.Start();
    }
    protected override void OnShown(EventArgs e){
        base.OnShown(e);
        Bounds=SystemInformation.VirtualScreen;
        pill.Show(this);
        pill.UpdateHint(Cursor.Position,Rectangle.Empty);
        Activate();
        Focus();
        // Showing the non-activating hint can briefly deactivate the overlay on Windows.
        // Arm focus-loss cancellation once that transition is complete.
        var warmup=new Timer{Interval=320};
        warmup.Tick+=delegate{warmup.Stop();armed=true;};
        FormClosed+=delegate{warmup.Dispose();};
        warmup.Start();
    }
    protected override void OnKeyDown(KeyEventArgs e){if(e.KeyCode==Keys.Escape)Cancel();base.OnKeyDown(e);}
    protected override void OnDeactivate(EventArgs e){base.OnDeactivate(e);if(!finishing && (drawing || armed) && IsHandleCreated)BeginInvoke((Action)(()=>{if(!finishing && Form.ActiveForm!=this)Cancel();}));}
    protected override void OnMouseDown(MouseEventArgs e){
        if(e.Button==MouseButtons.Right){Cancel();return;}
        if(e.Button!=MouseButtons.Left)return;
        start=end=e.Location;
        drawing=true;
        Capture=true;
        Invalidate();
    }
    protected override void OnMouseMove(MouseEventArgs e){
        if(drawing){end=e.Location;Invalidate();}
        pill.UpdateHint(PointToScreen(e.Location),drawing ? Rect:Rectangle.Empty);
    }
    protected override void OnMouseUp(MouseEventArgs e){
        if(!drawing||e.Button!=MouseButtons.Left)return;
        end=e.Location;
        if(Rect.Width<5||Rect.Height<5){
            drawing=false;
            Capture=false;
            Invalidate();
            return;
        }
        Selection=RectangleToScreen(Rect);
        Cancel();
    }
    void Cancel(){if(finishing)return;finishing=true;Capture=false;pill.Hide();Close();}
    protected override void OnPaint(PaintEventArgs e){
        base.OnPaint(e);
        if(!drawing)return;
        var r=Rect;
        e.Graphics.FillRectangle(Brushes.Magenta,r);
        using(var pen=new Pen(Color.FromArgb(107,249,211),4))e.Graphics.DrawRectangle(pen,r);
        int[] xs={r.Left,r.Right}, ys={r.Top,r.Bottom};
        foreach(int x in xs)foreach(int y in ys)e.Graphics.FillRectangle(Brushes.White,x-4,y-4,9,9);
    }
}
sealed class Hint : Form{
    string label="";
    public Hint(){
        StartPosition=FormStartPosition.Manual;
        FormBorderStyle=FormBorderStyle.None;
        AutoScaleMode=AutoScaleMode.None;
        ShowInTaskbar=false;TopMost=true;DoubleBuffered=true;
        BackColor=Color.FromArgb(38,26,62);ForeColor=Color.White;
        Font=new Font("Microsoft YaHei UI",10,FontStyle.Bold);
        Size=new Size(global::Capture.English?448:384,45);
        Location=new Point(-20000,-20000);
    }
    protected override bool ShowWithoutActivation{get{return true;}}
    protected override CreateParams CreateParams{
        get{var p=base.CreateParams;p.ExStyle|=0x08000000|0x00000020|0x00080000;return p;}
    }
    protected override void OnHandleCreated(EventArgs e){base.OnHandleCreated(e);Opacity=.98;}
    public void UpdateHint(Point mouse,Rectangle r){
        var b=Screen.FromPoint(mouse).Bounds;
        var next=global::Capture.English ? (r.Width>0 ? r.Width+" × "+r.Height+" px    ·    Release to capture    ·    Esc to cancel" : "Nox   /   Drag to capture    ·    Esc or right-click to cancel") : r.Width>0 ? r.Width+" × "+r.Height+" px    ·    松开截取    ·    Esc 取消" : "Nox    /    拖动框选屏幕    ·    Esc 或右键取消";
        if(next!=label){label=next;Invalidate();}
        int y=b.Top+30;
        if(mouse.Y<b.Top+98)y=b.Bottom-Height-42;
        Location=new Point(b.Left+(b.Width-Width)/2,y);
    }
    protected override void OnPaint(PaintEventArgs e){
        base.OnPaint(e);
        using(var g=new GraphicsPath()){
            var w=Width;var h=Height;
            g.AddArc(0,0,24,24,180,90);g.AddArc(w-24,0,24,24,270,90);
            g.AddArc(w-24,h-24,24,24,0,90);g.AddArc(0,h-24,24,24,90,90);g.CloseFigure();
            var old=Region;Region=new Region(g);if(old!=null)old.Dispose();
        }
        TextRenderer.DrawText(e.Graphics,label,Font,ClientRectangle,ForeColor,TextFormatFlags.HorizontalCenter|TextFormatFlags.VerticalCenter|TextFormatFlags.NoPadding);
    }
}
