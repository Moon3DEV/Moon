using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Diagnostics;
using System.Windows.Forms;
using System.IO.MemoryMappedFiles;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;

internal sealed class Guide:Form {
    const int Edge=3, MapSize=8192, Header=64, SlotSize=128, Slots=48;
    const string MarkName="Local\\MoonCompanionGuidePoint";
    const string CaptureOverlay="MoonCompanionGuideOverlay";
    [DllImport("user32",CharSet=CharSet.Unicode)] static extern bool SetProp(IntPtr hwnd,string name,IntPtr data);
    [DllImport("user32",CharSet=CharSet.Unicode)] static extern IntPtr GetProp(IntPtr hwnd,string name);
    [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr hwnd,out uint pid);
    static readonly Color BorderBlue=Color.FromArgb(26,49,85);
    static readonly Stopwatch Motion=Stopwatch.StartNew();
    static int currentStep=1;
    static object lastMarker;
    readonly int kind;
    readonly Rectangle display;
    struct Event { public long ticks; public int x,y,step,type,method,x2,y2,rx,ry,rw,rh; public string label; }
    protected override bool ShowWithoutActivation{get{return true;}}
    protected override void OnHandleCreated(EventArgs e){
        base.OnHandleCreated(e);
        SetProp(Handle,CaptureOverlay,new IntPtr(1));
    }
    internal static bool IsOverlay(IntPtr hwnd){
        if(GetProp(hwnd,CaptureOverlay)==IntPtr.Zero)return false;
        uint id;
        GetWindowThreadProcessId(hwnd,out id);
        try{
            using(var writer=Process.GetProcessById((int)id))
            using(var reader=Process.GetCurrentProcess())
                return String.Equals(writer.MainModule.FileName,reader.MainModule.FileName,StringComparison.OrdinalIgnoreCase);
        }catch{return false;}
    }
    protected override CreateParams CreateParams{get{var p=base.CreateParams;p.ExStyle|=0x08000000|0x20|0x80|0x80000;return p;}}
    Guide(int kind,Rectangle area=default(Rectangle)){
        this.kind=kind;display=area;FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;TopMost=true;
        StartPosition=FormStartPosition.Manual;BackColor=Color.FromArgb(6,12,22);TransparencyKey=BackColor;DoubleBuffered=true;
        if(kind==-2)Size=new Size(194,36);else if(kind==-1)Size=new Size(28,32);else if(kind==-3){Bounds=area;Region=new Region(ClientRectangle);}else Size=new Size(45,45);
        if(kind==0){Bounds=area;var ring=new Region(ClientRectangle);ring.Exclude(Rectangle.Inflate(ClientRectangle,-Edge,-Edge));Region=ring;}
    }
    static GraphicsPath RoundRect(Rectangle r,int radius){var p=new GraphicsPath();int d=radius*2;p.AddArc(r.X,r.Y,d,d,180,90);p.AddArc(r.Right-d,r.Y,d,d,270,90);p.AddArc(r.Right-d,r.Bottom-d,d,d,0,90);p.AddArc(r.X,r.Bottom-d,d,d,90,90);p.CloseFigure();return p;}
    int countdown=4;
    internal static Point PointWithMoon(){
        using(var moon=new Guide(-4))
        using(var timer=new System.Windows.Forms.Timer{Interval=25}){
            moon.Size=new Size(194,46);
            var clock=Stopwatch.StartNew();
            Point point=System.Windows.Forms.Cursor.Position;
            Action follow=()=>{
                point=System.Windows.Forms.Cursor.Position;
                var area=Screen.FromPoint(point).Bounds;
                int x=point.X+22,y=point.Y+20;
                if(x+moon.Width>area.Right)x=point.X-moon.Width-16;
                if(y+moon.Height>area.Bottom)y=point.Y-moon.Height-16;
                moon.Location=new Point(Math.Max(area.Left,x),Math.Max(area.Top,y));
                int seconds=4-(int)(clock.ElapsedMilliseconds/1000);
                if(seconds!=moon.countdown){moon.countdown=seconds;moon.Invalidate();}
            };
            timer.Tick+=(o,e)=>{follow();if(moon.countdown<=0){timer.Stop();moon.Close();}};
            follow();timer.Start();Application.Run(moon);
            return point;
        }
    }
    protected override void OnPaint(PaintEventArgs e){
        var g=e.Graphics;g.SmoothingMode=SmoothingMode.AntiAlias;
        if(kind==0){int w=ClientSize.Width,h=ClientSize.Height,perimeter=2*(w+h);using(var b=new SolidBrush(BorderBlue))g.FillRectangle(b,ClientRectangle);if(SystemInformation.IsMenuAnimationEnabled){float head=(float)(Motion.Elapsed.TotalSeconds*760%perimeter);using(var p=new Pen(Color.FromArgb(115,165,245),Edge)){g.DrawArc(p,0,0,Math.Min(w,h),Math.Min(w,h),head%360,30);}}return;}
        if(kind==-4){
            using(var path=RoundRect(new Rectangle(1,1,191,43),21))
            using(var fill=new SolidBrush(Color.FromArgb(6,14,30)))
            using(var rim=new Pen(Color.FromArgb(92,151,235))){
                g.FillPath(fill,path);g.DrawPath(rim,path);
                using(var face=new LinearGradientBrush(new Rectangle(8,7,32,32),Color.White,Color.CornflowerBlue,55f))
                    g.FillEllipse(face,8,7,32,32);
                g.FillEllipse(fill,17,19,4,9);g.FillEllipse(fill,27,19,4,9);
                TextRenderer.DrawText(g,"I'm watching now",SystemFonts.MessageBoxFont,new Rectangle(43,3,121,22),Color.White,TextFormatFlags.VerticalCenter|TextFormatFlags.Left);
                TextRenderer.DrawText(g,"Point now   "+countdown+"s",SystemFonts.MessageBoxFont,new Rectangle(43,22,140,19),Color.LightBlue,TextFormatFlags.Left);
            }
            return;
        }
        if(kind==-3){PaintMarkers(g);return;}
        if(kind==-1){int style=0;bool glow=true;try{using(var m=MemoryMappedFile.OpenExisting(MarkName))using(var v=m.CreateViewAccessor()){style=v.ReadInt32(24);glow=v.ReadInt32(32)!=0;}}catch{}var r=new Rectangle(3,3,Math.Max(10,Width-6),Math.Max(10,Height-6));if(glow){using(var p=new Pen(Color.FromArgb(75,128,181,255),6))g.DrawEllipse(p,r);}using(var fill=new SolidBrush(Color.FromArgb(225,8,18,32)))using(var p=new Pen(Color.FromArgb(235,139,185,255),2)){if(style==1){g.FillEllipse(fill,r);g.DrawEllipse(p,r);}else if(style==2){g.DrawEllipse(p,r);g.DrawEllipse(p,new Rectangle(r.X+6,r.Y+6,r.Width-12,r.Height-12));}else{var a=new[]{new Point(2,2),new Point(r.Width-2,r.Height/2),new Point(r.Width/2,r.Height/2+2),new Point(r.Width/2+4,r.Height-2),new Point(r.Width/2-2,r.Height),new Point(r.Width/2-6,r.Height/2+4),new Point(2,r.Height-2)};g.FillPolygon(fill,a);g.DrawPolygon(p,a);}}return;}
        using(var ink=new Pen(Color.FromArgb(80,128,194),2))using(var shade=new SolidBrush(Color.FromArgb(10,23,44))){
            if(kind==-2){using(var p=RoundRect(new Rectangle(2,2,190,32),16)){g.FillPath(shade,p);g.DrawPath(ink,p);}using(var b=new SolidBrush(Color.FromArgb(138,185,251)))g.FillEllipse(b,13,14,7,7);TextRenderer.DrawText(g,"Sophie is working",SystemFonts.MessageBoxFont,new Rectangle(27,2,118,30),Color.FromArgb(219,232,252),TextFormatFlags.Left|TextFormatFlags.VerticalCenter);TextRenderer.DrawText(g,"Esc",SystemFonts.MessageBoxFont,new Rectangle(147,2,30,30),Color.FromArgb(146,170,202),TextFormatFlags.HorizontalCenter|TextFormatFlags.VerticalCenter);}
            else{var pts=new[]{new Point(2,2),new Point(19,15),new Point(12,16),new Point(15,25),new Point(10,27),new Point(7,18),new Point(3,21)};g.FillPolygon(shade,pts);g.DrawPolygon(ink,pts);}
        }
    }
    internal static void Configure(Dictionary<string,object> args){
        try{using(var map=MemoryMappedFile.OpenExisting(MarkName))using(var v=map.CreateViewAccessor()){
            Func<string,string> s=k=>args.ContainsKey(k)?Convert.ToString(args[k]):"";Func<string,bool> flag=k=>{bool value;return args.ContainsKey(k)&&Boolean.TryParse(s(k),out value)?value:true;};
            int style=s("cursorStyle")=="dot"?1:s("cursorStyle")=="ring"?2:0,size=28,fade=4000;
            int.TryParse(s("cursorSize"),out size);if(size<16||size>64)size=28;
            int.TryParse(s("markerFade"),out fade);if(fade<0||fade>10000)fade=4000;
            v.Write(24,style);v.Write(28,size);v.Write(32,flag("cursorGlow")?1:0);v.Write(36,flag("cursorTag")?1:0);v.Write(40,fade);
            v.Write(44,flag("showMarkers")?1:0);v.Write(48,s("reducedMotion")=="true"||s("reducedMotion")=="True"?1:0);
        }}catch{}
    }
    internal static void Step(int step){currentStep=Math.Max(1,Math.Min(99,step));}
    internal static void Target(int x,int y){try{using(var map=MemoryMappedFile.OpenExisting(MarkName))using(var v=map.CreateViewAccessor()){v.Write(0,x);v.Write(4,y);v.Write(8,DateTime.UtcNow.Ticks);}}catch{}}
    internal static void Glide(int x,int y){int sx=x-42,sy=y+26;bool reduced=false,active=false;try{using(var map=MemoryMappedFile.OpenExisting(MarkName))using(var v=map.CreateViewAccessor()){active=true;long stamp=v.ReadInt64(8);if(stamp>0&&DateTime.UtcNow.Ticks-stamp<TimeSpan.TicksPerSecond*2){sx=v.ReadInt32(0);sy=v.ReadInt32(4);}reduced=v.ReadInt32(48)!=0;}}catch{}if(!active)return;if(reduced){Target(x,y);return;}for(int i=1;i<=9;i++){double t=i/9.0;t=t*t*(3-2*t);Target((int)(sx+(x-sx)*t),(int)(sy+(y-sy)*t));System.Threading.Thread.Sleep(14);}}
    static Event Add(int x,int y,string type,string method,string label,int x2=0,int y2=0,Rectangle rect=default(Rectangle)){
        var e=new Event{ticks=DateTime.UtcNow.Ticks,x=x,y=y,step=currentStep,type=type=="double"?2:type=="right"?3:type=="drag"?4:type=="scroll"?5:type=="type"?6:type=="outline"?7:1,method=method=="browser"?1:method=="mouse"?2:0,label=(label??"").Substring(0,Math.Min(26,(label??"").Length)),x2=x2,y2=y2,rx=rect.X,ry=rect.Y,rw=rect.Width,rh=rect.Height};
        try{using(var map=MemoryMappedFile.OpenExisting(MarkName))using(var v=map.CreateViewAccessor()){
            int seq=v.ReadInt32(16)+1;int off=Header+(seq%Slots)*SlotSize;v.Write(16,seq);v.Write(off,e.ticks);v.Write(off+8,e.x);v.Write(off+12,e.y);v.Write(off+16,e.step);v.Write(off+20,e.type);v.Write(off+24,e.method);v.Write(off+28,e.x2);v.Write(off+32,e.y2);v.Write(off+36,e.rx);v.Write(off+40,e.ry);v.Write(off+44,e.rw);v.Write(off+48,e.rh);var b=Encoding.Unicode.GetBytes(e.label);v.WriteArray(off+52,b,0,Math.Min(52,b.Length));v.Write(0,x);v.Write(4,y);v.Write(8,e.ticks);
        }}catch{}return e;
    }
    internal static void Outline(Rectangle bounds,string label,string method="UI"){if(bounds.Width>0&&bounds.Height>0)Add(bounds.Left+bounds.Width/2,bounds.Top+bounds.Height/2,"outline",method,label,0,0,bounds);}
    internal static object Mark(int x,int y,string type,string method,string label,int x2=0,int y2=0){var e=Add(x,y,type,method,label,x2,y2);lastMarker=new{x=e.x,y=e.y,step=e.step,kind=type,method=method,label=e.label,x2=e.x2,y2=e.y2};return lastMarker;}
    internal static object Last(){return lastMarker;}
    static Event Read(MemoryMappedViewAccessor v,int off){var b=new byte[52];v.ReadArray(off+52,b,0,b.Length);return new Event{ticks=v.ReadInt64(off),x=v.ReadInt32(off+8),y=v.ReadInt32(off+12),step=v.ReadInt32(off+16),type=v.ReadInt32(off+20),method=v.ReadInt32(off+24),x2=v.ReadInt32(off+28),y2=v.ReadInt32(off+32),rx=v.ReadInt32(off+36),ry=v.ReadInt32(off+40),rw=v.ReadInt32(off+44),rh=v.ReadInt32(off+48),label=Encoding.Unicode.GetString(b).TrimEnd('\0')};}
    void PaintMarkers(Graphics g){
        try{using(var map=MemoryMappedFile.OpenExisting(MarkName))using(var v=map.CreateViewAccessor()){
            if(v.ReadInt32(44)==0)return;int fade=v.ReadInt32(40),seq=v.ReadInt32(16),size=Math.Max(20,Math.Min(64,v.ReadInt32(28)));bool reduced=v.ReadInt32(48)!=0,glow=v.ReadInt32(32)!=0,tag=v.ReadInt32(36)!=0;
            for(int i=Math.Max(1,seq-Slots+1);i<=seq;i++){var e=Read(v,Header+(i%Slots)*SlotSize);double age=(DateTime.UtcNow.Ticks-e.ticks)/(double)TimeSpan.TicksPerMillisecond;if(age<0||e.type==7&&age>650||e.type!=7&&fade>0&&age>fade)continue;float a=reduced?1f:fade==0?1f:(float)Math.Max(0,1-age/fade);if(a<=0)continue;int x=e.x-display.Left,y=e.y-display.Top;if(x<0||y<0||x>=Width||y>=Height)continue;var blue=Color.FromArgb((int)(a*230),139,185,255);
                if(e.type==7){var target=new Rectangle(e.rx-display.Left,e.ry-display.Top,e.rw,e.rh);using(var p=new Pen(blue,2))using(var path=RoundRect(target,8))g.DrawPath(p,path);string caption=e.label+" · "+(e.method==1?"browser":e.method==2?"mouse":"UI");var measured=TextRenderer.MeasureText(caption,SystemFonts.MessageBoxFont);var tagRect=new Rectangle(Math.Max(4,Math.Min(Width-measured.Width-14,target.X)),Math.Max(3,target.Y-25),Math.Min(Width-8,measured.Width+12),20);using(var fill=new SolidBrush(Color.FromArgb((int)(a*230),9,17,30)))using(var cap=RoundRect(tagRect,7))g.FillPath(fill,cap);TextRenderer.DrawText(g,caption,SystemFonts.MessageBoxFont,tagRect,Color.FromArgb((int)(a*255),222,235,255),TextFormatFlags.HorizontalCenter|TextFormatFlags.VerticalCenter|TextFormatFlags.EndEllipsis);continue;}
                if(e.type==4&&!reduced){using(var p=new Pen(blue,2))g.DrawLine(p,x,y,e.x2-display.Left,e.y2-display.Top);}if(e.type==5){using(var p=new Pen(blue,2)){g.DrawLine(p,x,y-9,x,y+9);g.DrawLine(p,x,y-9,x-4,y-4);g.DrawLine(p,x,y-9,x+4,y-4);g.DrawLine(p,x,y+9,x-4,y+4);g.DrawLine(p,x,y+9,x+4,y+4);}}
                int ripple=size+(reduced?0:(int)(Math.Min(age,420)/420*18));if(e.type!=5&&e.type!=6){using(var p=new Pen(blue,2)){if(glow&&!reduced&&e.type==1){using(var halo=new Pen(Color.FromArgb((int)(a*38),139,185,255),8))g.DrawEllipse(halo,x-ripple/2,y-ripple/2,ripple,ripple);}g.DrawEllipse(p,x-ripple/2,y-ripple/2,ripple,ripple);if(e.type==2)g.DrawEllipse(p,x-ripple/2+5,y-ripple/2+5,ripple-10,ripple-10);if(e.type==3)g.DrawRectangle(p,x+5,y-8,10,9);}}
                using(var b=new SolidBrush(Color.FromArgb((int)(a*245),8,15,26)))g.FillEllipse(b,x-8,y-8,16,16);TextRenderer.DrawText(g,e.step.ToString(),SystemFonts.MessageBoxFont,new Rectangle(x-8,y-8,16,16),Color.FromArgb((int)(a*255),230,240,255),TextFormatFlags.HorizontalCenter|TextFormatFlags.VerticalCenter|TextFormatFlags.NoPadding);
                if(e.type==6){var caret=new Rectangle(x+8,y-size/2,14,18);using(var b=new SolidBrush(Color.FromArgb((int)(a*240),9,17,30)))using(var p=RoundRect(caret,4))g.FillPath(b,p);using(var p=new Pen(blue,2)){g.DrawLine(p,x+15,y-size/2+4,x+15,y-size/2+14);g.DrawLine(p,x+11,y-size/2+4,x+19,y-size/2+4);g.DrawLine(p,x+11,y-size/2+14,x+19,y-size/2+14);}}
                if(tag&&e.label.Length>0){string s=e.label+" · "+(e.method==1?"browser":e.method==2?"mouse":"UI");var r=new Rectangle(x+12,y+8,Math.Min(220,TextRenderer.MeasureText(s,SystemFonts.MessageBoxFont).Width+10),21);using(var b=new SolidBrush(Color.FromArgb((int)(a*225),9,17,30)))using(var p=RoundRect(r,8)){g.FillPath(b,p);}TextRenderer.DrawText(g,s,SystemFonts.MessageBoxFont,r,Color.FromArgb((int)(a*255),220,235,255),TextFormatFlags.HorizontalCenter|TextFormatFlags.VerticalCenter|TextFormatFlags.EndEllipsis);}
            }
        }}catch{}
    }
    internal static void Run(){var forms=new List<Guide>();using(var pointer=new Guide(-1))using(var map=MemoryMappedFile.CreateOrOpen(MarkName,MapSize))using(var v=map.CreateViewAccessor())using(var timer=new Timer{Interval=32}){
        v.Write(8,0L);foreach(var s in Screen.AllScreens){forms.Add(new Guide(0,s.Bounds));forms.Add(new Guide(-3,s.Bounds));var badge=new Guide(-2);badge.Location=new Point(s.Bounds.Left+(s.Bounds.Width-badge.Width)/2,s.WorkingArea.Bottom-46);forms.Add(badge);}
        var input=System.Threading.Tasks.Task.Run(()=>Console.ReadLine());var start=DateTime.UtcNow;int last=-1;timer.Tick+=(o,e)=>{if(input.IsCompleted||DateTime.UtcNow-start>TimeSpan.FromMinutes(5)){Application.ExitThread();return;}var stamp=v.ReadInt64(8);if(stamp>0&&DateTime.UtcNow.Ticks-stamp<TimeSpan.TicksPerSecond*2){int size=Math.Max(16,Math.Min(64,v.ReadInt32(28)));pointer.Size=v.ReadInt32(24)==1?new Size(size,size):new Size(size,size+4);pointer.Location=new Point(v.ReadInt32(0)-pointer.Width/2,v.ReadInt32(4)-pointer.Height/2);if(!pointer.Visible)pointer.Show();}else if(pointer.Visible)pointer.Hide();int seq=v.ReadInt32(16);if(seq!=last||v.ReadInt32(44)!=0){last=seq;foreach(var f in forms)if(f.kind==-3)f.Invalidate();}};
        try{foreach(var f in forms)f.Show();timer.Start();Application.Run();}finally{foreach(var f in forms)f.Dispose();}
    }}
}
