using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Windows.Forms;

internal static class Destination {
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd,out uint id);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr hwnd,int attribute,out Bounds bounds,int size);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr hwnd,int attribute,out int value,int size);
    [StructLayout(LayoutKind.Sequential)] struct Bounds {public int Left,Top,Right,Bottom;}
    [StructLayout(LayoutKind.Sequential)] struct WindowRect {public int Left,Top,Right,Bottom;}
    sealed class Halo:Form {
        protected override bool ShowWithoutActivation {get{return true;}}
        protected override CreateParams CreateParams {get{var p=base.CreateParams;p.ExStyle |= 0x08000000|0x20|0x80;return p;}}
        public Halo(Rectangle area) {
            FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;TopMost=true;
            StartPosition=FormStartPosition.Manual;Bounds=area;BackColor=Color.FromArgb(139,123,255);
            var edge=new Region(new Rectangle(0,0,area.Width,area.Height));
            edge.Exclude(new Rectangle(3,3,Math.Max(1,area.Width-6),Math.Max(1,area.Height-6)));Region=edge;
        }
    }
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr hwnd,int command);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll",SetLastError=true)] static extern bool GetWindowRect(IntPtr hwnd,out WindowRect rect);
    delegate bool VisitWindow(IntPtr window,IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(VisitWindow visit,IntPtr data);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr hwnd);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr hwnd,uint command);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd,System.Text.StringBuilder title,int length);
    [DllImport("user32.dll",EntryPoint="GetWindowLongPtrW",CharSet=CharSet.Unicode)] static extern IntPtr GetWindowLongPtr(IntPtr hwnd,int index);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr hwnd,System.Text.StringBuilder data,int length);
    [DllImport("user32.dll",SetLastError=true)] static extern bool PostMessage(IntPtr hwnd,uint message,IntPtr wp,IntPtr lp);
    [DllImport("shlwapi.dll",CharSet=CharSet.Unicode)] static extern int AssocQueryString(uint flags,uint kind,string association,string verb,System.Text.StringBuilder output,ref uint length);

    internal sealed class WindowCandidate {
        public IntPtr Handle;public string Title,Process,Class;public int ZOrder,Area,Width,Height;public bool Visible,Minimized,Cloaked,Owned,ToolWindow,Popup;
    }
    static bool IsCloaked(IntPtr hwnd){int cloaked=0;return DwmGetWindowAttribute(hwnd,14,out cloaked,4)==0&&cloaked!=0;}
    static bool SkippedWindow(string title,string cls,int area,int width,int height){
        string value=(title+" "+cls).ToLowerInvariant();
        return width<320||height<220||area<320*220||value.Contains("devtools")||value.Contains("developer tools")||value.Contains("notification")||value.Contains("gx corner")||value.Contains("sidebar");
    }
    static bool Eligible(WindowCandidate candidate){return candidate.Visible&&!candidate.Minimized&&!candidate.Cloaked&&!candidate.Owned&&!candidate.ToolWindow&&!candidate.Popup&&!String.IsNullOrWhiteSpace(candidate.Process)&&!SkippedWindow(candidate.Title,candidate.Class,candidate.Area,candidate.Width,candidate.Height);}
    internal static System.Collections.Generic.List<WindowCandidate> EquallyPlausibleCandidates(System.Collections.Generic.List<WindowCandidate> windows,IntPtr foreground,string process,string hint){
        var candidates=windows.Where(Eligible).Where(w=>w.Process.Equals(process,StringComparison.OrdinalIgnoreCase)).ToList();
        if(candidates.Count==0)return candidates;
        var front=candidates.FirstOrDefault(w=>w.Handle==foreground);if(front!=null)return new System.Collections.Generic.List<WindowCandidate>{front};
        var z=candidates.Min(w=>w.ZOrder);var recent=candidates.Where(w=>w.ZOrder==z).ToArray();if(recent.Length==1)return new System.Collections.Generic.List<WindowCandidate>{recent[0]};candidates=recent.ToList();
        if(!String.IsNullOrWhiteSpace(hint)){
            var words=System.Text.RegularExpressions.Regex.Matches(hint,@"[\p{L}\d]{3,}").Cast<System.Text.RegularExpressions.Match>().Select(m=>m.Value).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
            var named=candidates.Select(w=>new{Window=w,Score=words.Count(word=>w.Title.IndexOf(word,StringComparison.OrdinalIgnoreCase)>=0)}).Where(x=>x.Score>0).ToArray();
            if(named.Length>0){var best=named.Max(x=>x.Score);candidates=named.Where(x=>x.Score==best).Select(x=>x.Window).ToList();}
        }
        var largest=candidates.Max(w=>w.Area);return candidates.Where(w=>w.Area==largest).ToList();
    }
    internal static WindowCandidate SelectWindowCandidate(System.Collections.Generic.List<WindowCandidate> windows,IntPtr foreground,string process,string hint){
        var candidates=EquallyPlausibleCandidates(windows,foreground,process,hint);return candidates.Count==1?candidates[0]:null;
    }
    static System.Collections.Generic.List<WindowCandidate> EnumerateProcessWindows(string process){
        var windows=new System.Collections.Generic.List<WindowCandidate>();int order=0;
        EnumWindows(delegate(IntPtr hwnd,IntPtr data){
            var z=order++;uint pid;GetWindowThreadProcessId(hwnd,out pid);string name="";
            try{using(var app=Process.GetProcessById((int)pid)){name=app.ProcessName;}}catch(ArgumentException){}catch(InvalidOperationException){}catch(System.ComponentModel.Win32Exception){}
            if(!name.Equals(process,StringComparison.OrdinalIgnoreCase))return true;
            var caption=new System.Text.StringBuilder(2048);GetWindowText(hwnd,caption,caption.Capacity);
            var cls=new System.Text.StringBuilder(256);GetClassName(hwnd,cls,cls.Capacity);
            WindowRect rect;GetWindowRect(hwnd,out rect);int width=Math.Max(0,rect.Right-rect.Left),height=Math.Max(0,rect.Bottom-rect.Top),area=width*height;
            var style=GetWindowLongPtr(hwnd,-20).ToInt64();
            var windowStyle=unchecked((uint)GetWindowLongPtr(hwnd,-16).ToInt64());
            windows.Add(new WindowCandidate{Handle=hwnd,Title=caption.ToString(),Process=name,Class=cls.ToString(),ZOrder=z,Area=area,Width=width,Height=height,Visible=IsWindowVisible(hwnd),Minimized=IsIconic(hwnd),Cloaked=IsCloaked(hwnd),Owned=GetWindow(hwnd,4)!=IntPtr.Zero,ToolWindow=(style&0x80)!=0,Popup=(windowStyle&0x80000000u)!=0});
            return true;
        },IntPtr.Zero);
        return windows;
    }
    internal static void TestWindowResolution(){
        Func<long,string,int,int,WindowCandidate> row=(handle,title,z,area)=>new WindowCandidate{Handle=new IntPtr(handle),Title=title,Process="opera",Class="Chrome_WidgetWin_1",ZOrder=z,Area=area,Width=area/400,Height=400,Visible=true};
        var good=row(1,"Netflix",2,900000);var top=row(2,"YouTube",5,1100000);var dev=row(3,"DevTools - YouTube",0,800000);var minimized=row(4,"Paused tab",1,1000000);minimized.Minimized=true;
        var cloaked=row(5,"Hidden",1,800000);cloaked.Cloaked=true;var tiny=row(6,"GX sidebar app",0,60000);tiny.Width=200;tiny.Height=300;
        var all=new System.Collections.Generic.List<WindowCandidate>{good,top,dev,minimized,cloaked,tiny};
        if(SelectWindowCandidate(all,top.Handle,"opera","Netflix")!=top)throw new Exception("Window fixture: foreground Opera window did not win.");
        if(SelectWindowCandidate(all,IntPtr.Zero,"opera","Netflix")!=good)throw new Exception("Window fixture: topmost main Opera window was not selected.");
        var recent=row(7,"YouTube",0,1050000);var olderNetflix=row(8,"Netflix",3,1250000);
        if(SelectWindowCandidate(new System.Collections.Generic.List<WindowCandidate>{recent,olderNetflix},IntPtr.Zero,"opera","Netflix")!=recent)throw new Exception("Window fixture: z-order was not preferred over a less recent title match.");
        if(SelectWindowCandidate(new System.Collections.Generic.List<WindowCandidate>{dev,minimized,cloaked,tiny},IntPtr.Zero,"opera","Netflix")!=null)throw new Exception("Window fixture: DevTools, minimized, cloaked and zero-size windows were not skipped.");
        dev.ZOrder=2;good.ZOrder=2;top.ZOrder=2;
        if(SelectWindowCandidate(new System.Collections.Generic.List<WindowCandidate>{good,top,dev},IntPtr.Zero,"opera","Netflix")!=good)throw new Exception("Window fixture: task title did not break a z-order tie.");
        good.Title="One Day at a Time · Netflix";
        if(SelectWindowCandidate(new System.Collections.Generic.List<WindowCandidate>{good},IntPtr.Zero,"opera","Netflix")!=good)throw new Exception("Window fixture: changing the active-tab title broke its bound window.");
        good.ZOrder=2;top.ZOrder=2;good.Title="Window A";top.Title="Window B";good.Area=top.Area=1100000;
        if(SelectWindowCandidate(new System.Collections.Generic.List<WindowCandidate>{good,top},IntPtr.Zero,"opera","")!=null)throw new Exception("Window fixture: equally plausible windows were not surfaced for user choice.");
        good.Area=900000;top.Area=1100000;
        if(SelectWindowCandidate(new System.Collections.Generic.List<WindowCandidate>{good,top},IntPtr.Zero,"opera","")!=top)throw new Exception("Window fixture: largest-main-window fallback failed.");
    }
    internal static IntPtr FindWindowForCommand(string target,string taskHint=null){
        if(target.StartsWith("window:"))return DisplayControl.Resolve(target);
        if(String.Equals(target,"Roblox",StringComparison.OrdinalIgnoreCase))target="RobloxPlayerBeta";
        if(String.Equals(target,"Opera GX",StringComparison.OrdinalIgnoreCase)||String.Equals(target,"Opera",StringComparison.OrdinalIgnoreCase)||String.Equals(target,"opera.exe",StringComparison.OrdinalIgnoreCase))target="opera";
        var processWindows=EnumerateProcessWindows(target);
        if(processWindows.Count>0){
            var selected=SelectWindowCandidate(processWindows,GetForegroundWindow(),target,taskHint);
            if(selected!=null)return selected.Handle;
            var visible=EquallyPlausibleCandidates(processWindows,GetForegroundWindow(),target,taskHint).Select(w=>new{token=DisplayControl.WindowToken(w.Handle),title=w.Title,process=w.Process}).ToArray();
            if(visible.Length>1)throw new Exception("AMBIGUOUS_WINDOWS:"+new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(visible));
            throw new Exception("No usable main window matches "+target+".");
        }
        var matches=new System.Collections.Generic.List<IntPtr>();
        EnumWindows(delegate(IntPtr hwnd,IntPtr data){
            if(!IsWindowVisible(hwnd) || IsIconic(hwnd)||IsCloaked(hwnd)||GetWindow(hwnd,4)!=IntPtr.Zero)return true;
            var caption=new System.Text.StringBuilder(2048);if(GetWindowText(hwnd,caption,caption.Capacity)==0)return true;
            bool match=String.Equals(caption.ToString(),target,StringComparison.OrdinalIgnoreCase);
            if(!match){
                uint pid;GetWindowThreadProcessId(hwnd,out pid);
                try{using(var app=Process.GetProcessById((int)pid)){match=String.Equals(app.ProcessName,target,StringComparison.OrdinalIgnoreCase);}}
                catch(ArgumentException){}catch(InvalidOperationException){}catch(System.ComponentModel.Win32Exception){}
            }
            if(match)matches.Add(hwnd);
            return true;
        },IntPtr.Zero);
        if(matches.Count==0)throw new Exception("No running window matches "+target+". Try its exact title.");
        if(matches.Count>1&&matches.Contains(GetForegroundWindow()))return GetForegroundWindow();
        if(matches.Count>1){
            var candidates=matches.Select(h=>{uint pid;GetWindowThreadProcessId(h,out pid);var title=new System.Text.StringBuilder(512);GetWindowText(h,title,512);return new{token=DisplayControl.WindowToken(h),title=title.ToString(),process=Process.GetProcessById((int)pid).ProcessName};}).ToArray();
            throw new Exception("AMBIGUOUS_WINDOWS:"+new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(candidates));
        }
        return matches[0];
    }
    internal sealed class Listed {
        public string token,title,process;
        public bool browser;
    }
    internal static System.Collections.Generic.List<Listed> ClosableWindows(){
        var list=new System.Collections.Generic.List<Listed>();
        var browsers=new System.Collections.Generic.HashSet<string>(StringComparer.OrdinalIgnoreCase){"opera","opera_gx","chrome","msedge","firefox","brave","vivaldi","zen","arc","waterfox","browser"};
        try{browsers.Add(Path.GetFileNameWithoutExtension(DefaultBrowser()));}catch(Exception){}
        var skip=new[]{"moon","MoonDesktop","ShellExperienceHost","StartMenuExperienceHost","SearchHost","TextInputHost","LockApp","dwm","sihost","SystemSettingsBroker"};
        EnumWindows(delegate(IntPtr h,IntPtr d){
            if(!IsWindowVisible(h)||GetWindow(h,4)!=IntPtr.Zero)return true;
            var caption=new System.Text.StringBuilder(2048);if(GetWindowText(h,caption,2048)==0)return true;
            uint pid;GetWindowThreadProcessId(h,out pid);
            try{using(var p=Process.GetProcessById((int)pid)){
                var name=p.ProcessName;
                var cls=new System.Text.StringBuilder(256);GetClassName(h,cls,256);
                if(skip.Contains(name,StringComparer.OrdinalIgnoreCase)||new[]{"Progman","WorkerW","Shell_TrayWnd","Shell_SecondaryTrayWnd"}.Contains(cls.ToString()))return true;
                list.Add(new Listed{token=DisplayControl.WindowToken(h),title=caption.ToString(),process=name,browser=browsers.Contains(name)});
            }}catch(ArgumentException){}catch(InvalidOperationException){}catch(System.ComponentModel.Win32Exception){}
            return true;
        },IntPtr.Zero);
        return list;
    }
    internal static void CloseListed(string token,string title){
        if(!ClosableWindows().Any(w=>w.token==token&&w.title==title))throw new Exception("The window list changed. Review the remaining windows.");
        Arrange("close",token);
    }
    internal static IntPtr VisibleTaskWindow(){
        var front=GetForegroundWindow();var rows=ClosableWindows();
        var item=rows.FirstOrDefault(w=>w.token==DisplayControl.WindowToken(front));
        if(item==null){
            uint pid;GetWindowThreadProcessId(front,out pid);
            using(var p=Process.GetProcessById((int)pid)){
                if(!p.ProcessName.Equals("moon",StringComparison.OrdinalIgnoreCase))throw new Exception("Bring the app you want me to inspect to the front.");
            }
            item=rows.FirstOrDefault(w=>!IsIconic(DisplayControl.Resolve(w.token)));
        }
        if(item==null)throw new Exception("No visible app to inspect.");
        return DisplayControl.Resolve(item.token);
    }
    internal static string DefaultBrowser(){
        const uint executable=2;
        uint length=0;AssocQueryString(0x1000,executable,"https","open",null,ref length);
        if(length>0 && length<=32768){
            var value=new System.Text.StringBuilder((int)length);
            if(AssocQueryString(0x1000,executable,"https","open",value,ref length)==0){
                string exe=value.ToString();
                string[] dispatchers={"OpenWith.exe","rundll32.exe","explorer.exe","ApplicationFrameHost.exe","LaunchWinApp.exe"};
                if(File.Exists(exe) && Path.GetExtension(exe).Equals(".exe",StringComparison.OrdinalIgnoreCase) &&
                    !dispatchers.Contains(Path.GetFileName(exe),StringComparer.OrdinalIgnoreCase))return exe;
            }
        }
        throw new Exception("Choose your HTTPS browser in Windows Settings > Apps > Default apps, or ask to open an installed browser by name.");
    }
    internal static void MarkClick(IntPtr window,int x,int y){
        var area=new Rectangle(x-13,y-13,26,26);
        using(var marker=new Halo(area))
        using(var ring=new System.Drawing.Drawing2D.GraphicsPath()){
            ring.AddEllipse(0,0,26,26);ring.AddEllipse(3,3,20,20);marker.Region=new Region(ring);
            marker.BackColor=Color.FromArgb(152,201,255);marker.Opacity=.88;marker.Show();
            for(int i=0;i<6;i++){Application.DoEvents();System.Threading.Thread.Sleep(22);}
        }
    }
    internal static void Highlight(IntPtr hwnd,int frames){
        Bounds b;if(DwmGetWindowAttribute(hwnd,9,out b,16)!=0)return;
        var area=Rectangle.FromLTRB(b.Left,b.Top,b.Right,b.Bottom);
        if(area.Width<12 || area.Height<12 || IsIconic(hwnd))return;
        using(var halo=new Halo(area)){
            halo.Opacity=.08;halo.BackColor=Color.FromArgb(124,179,252);halo.Show();
            for(int j=0;j<frames && IsWindowVisible(hwnd);j++){
                halo.Opacity=.08+.80*Math.Sin(Math.PI*j/frames);
                Application.DoEvents();System.Threading.Thread.Sleep(24);
            }
        }
    }
    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr h,uint msg,IntPtr w,IntPtr l,uint flags,uint ms,out IntPtr result);
    public static void PressControl(string target,string label){
        var window=FindWindowForCommand(target);
        var root=System.Windows.Automation.AutomationElement.FromHandle(window);
        var matches=root.FindAll(System.Windows.Automation.TreeScope.Descendants,
            new System.Windows.Automation.PropertyCondition(System.Windows.Automation.AutomationElement.NameProperty,label,System.Windows.Automation.PropertyConditionFlags.IgnoreCase))
            .Cast<System.Windows.Automation.AutomationElement>().Where(e=>!e.Current.IsOffscreen && e.Current.IsEnabled &&
                (e.Current.ControlType==System.Windows.Automation.ControlType.Button || e.Current.ControlType==System.Windows.Automation.ControlType.Hyperlink)).ToArray();
        if(matches.Length!=1)throw new Exception(matches.Length==0?"No visible button or link has that exact label.":"Multiple visible controls have that label.");
        Highlight(window,12);SetForegroundWindow(window);
        if(!InputControl.Click(window,matches[0]))throw new Exception("The visible target could not be clicked with the mouse.");
    }
    public static void Arrange(string action,string target){
        var handle=FindWindowForCommand(target);
        Highlight(handle,16);
        if(action=="highlight"){Console.WriteLine(DisplayControl.WindowToken(handle));return;}
        if(action=="close"){
            const uint wmClose=0x0010;
            if(!PostMessage(handle,wmClose,IntPtr.Zero,IntPtr.Zero))throw new Exception("Windows declined the close request.");
            for(int i=0;i<30;i++){
                if(!IsWindow(handle)||!IsWindowVisible(handle))return;
                System.Threading.Thread.Sleep(100);
            }
            throw new Exception("Requested close; "+target+" is still open. Check it for a save prompt. When you are ready, ask for the remaining action.");
        }
        if(action=="minimize")ShowWindowAsync(handle,6);
        else if(action=="maximize")ShowWindowAsync(handle,3);
        else if(action=="restore")ShowWindowAsync(handle,9);
        else if(action=="focus"){
            if(IsIconic(handle))ShowWindowAsync(handle,9);
            if(!SetForegroundWindow(handle))throw new Exception("Windows declined the focus change.");
        }else throw new Exception("Unknown window action.");
        for(int i=0;i<20;i++){
            bool verified=action=="focus"?GetForegroundWindow()==handle:action=="minimize"?IsIconic(handle):action=="maximize"?DisplayControl.Maximized(handle):!IsIconic(handle)&&!DisplayControl.Maximized(handle);
            if(verified){Console.WriteLine(DisplayControl.WindowToken(handle));return;}
            System.Threading.Thread.Sleep(70);
        }
        throw new Exception("Windows received the request, but the window state did not change as expected.");
    }
    internal static string NamedBrowser(string name){
        string exe;
        switch(name.ToLowerInvariant()){
            case "vivaldi":exe="vivaldi.exe";break;
            case "opera":exe="opera.exe";break;
            case "chrome":case "google chrome":exe="chrome.exe";break;
            case "edge":case "microsoft edge":exe="msedge.exe";break;
            case "brave":case "brave browser":exe="brave.exe";break;
            case "firefox":case "mozilla firefox":exe="firefox.exe";break;
            default:return null;
        }
        foreach(var root in new[]{Microsoft.Win32.Registry.CurrentUser,Microsoft.Win32.Registry.LocalMachine}){
            using(var key=root.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\"+exe)){
                var raw=key==null?null:key.GetValue(null) as string;
                if(String.IsNullOrWhiteSpace(raw))continue;
                var path=Environment.ExpandEnvironmentVariables(raw.Trim().Trim('"'));
                if(Path.IsPathRooted(path)&&File.Exists(path)&&String.Equals(Path.GetFileName(path),exe,StringComparison.OrdinalIgnoreCase))return path;
            }
        }
        return null;
    }
    internal static string OperaGxExecutable(){
        var local=Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        var roots=new[]{Path.Combine(local,"Programs","Opera GX"),Path.Combine(Environment.GetEnvironmentVariable("ProgramFiles")??@"C:\Program Files","Opera GX"),Path.Combine(Environment.GetEnvironmentVariable("ProgramFiles(x86)")??@"C:\Program Files (x86)","Opera GX")};
        foreach(var root in roots){var direct=Path.Combine(root,"opera.exe");if(File.Exists(direct))return direct;try{var real=Directory.GetDirectories(root).OrderByDescending(p=>p,StringComparer.OrdinalIgnoreCase).Select(p=>Path.Combine(p,"opera.exe")).FirstOrDefault(File.Exists);if(real!=null)return real;}catch{}}
        foreach(var hive in new[]{Microsoft.Win32.Registry.CurrentUser,Microsoft.Win32.Registry.LocalMachine})try{using(var key=hive.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\opera.exe")){var raw=key==null?null:key.GetValue(null) as string;var path=String.IsNullOrWhiteSpace(raw)?null:Environment.ExpandEnvironmentVariables(raw.Trim().Trim('"'));if(!String.IsNullOrEmpty(path)&&File.Exists(path)&&path.IndexOf("Opera GX",StringComparison.OrdinalIgnoreCase)>=0)return path;}}catch{}
        return null;
    }
    public static void Open(string target,string preferred=null) {
        string path=null;Uri uri=null;var previous=GetForegroundWindow();
        bool browser=String.Equals(target,"default browser",StringComparison.OrdinalIgnoreCase);
        string arguments="";
        var place=System.Text.RegularExpressions.Regex.Match(target,@"^Roblox place ([0-9]{1,20})$");
        if(place.Success){
            using(var key=Microsoft.Win32.Registry.ClassesRoot.OpenSubKey(@"roblox\shell\open\command"))
                path=key==null?"https://www.roblox.com/games/start?placeId="+place.Groups[1].Value:"roblox://placeId="+place.Groups[1].Value;
        }else if(String.Equals(target,"Minecraft Java",StringComparison.OrdinalIgnoreCase) || String.Equals(target,"Minecraft",StringComparison.OrdinalIgnoreCase)){
            path=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe");
            arguments=@"shell:AppsFolder\Microsoft.4297127D64EC6_8wekyb3d8bbwe!Minecraft";
        }else if(browser)path=DefaultBrowser();
        else if(Uri.TryCreate(target,UriKind.Absolute,out uri)){
            if((uri.Scheme!="https" && uri.Scheme!="http") || uri.Host.Length==0 || uri.UserInfo.Length!=0)throw new Exception("Use an HTTP or HTTPS website address.");
            path=uri.AbsoluteUri;
            if(!String.IsNullOrEmpty(preferred)){
                var exe=NamedBrowser(preferred);
                if(preferred.Equals("Opera GX",StringComparison.OrdinalIgnoreCase)){
                    var gx=OperaGxExecutable();if(gx!=null)exe=gx;
                }
                if(exe!=null){path=exe;arguments=uri.AbsoluteUri;}
            }
        }else{
            if(String.Equals(target,"Roblox",StringComparison.OrdinalIgnoreCase) || String.Equals(target,"Roblox Player",StringComparison.OrdinalIgnoreCase)){
                var root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),"AppData","Local","Roblox","Versions");
                using(var key=Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Classes\roblox-player\shell\open\command")){
                    string raw=key==null?"":Convert.ToString(key.GetValue(null));
                    var found=System.Text.RegularExpressions.Regex.Match(raw,"^\"([^\"]+)\"");
                    if(found.Success && File.Exists(found.Groups[1].Value) && String.Equals(Path.GetFileName(found.Groups[1].Value),"RobloxPlayerBeta.exe",StringComparison.OrdinalIgnoreCase))path=found.Groups[1].Value;
                }
                if(path==null && Directory.Exists(root))path=Directory.GetDirectories(root,"version-*").Select(dir=>Path.Combine(dir,"RobloxPlayerBeta.exe")).Where(File.Exists).OrderByDescending(File.GetLastWriteTimeUtc).FirstOrDefault();
            }
            if(path!=null && Path.GetFileName(path).Equals("RobloxPlayerBeta.exe",StringComparison.OrdinalIgnoreCase))arguments="--app";
            if(String.Equals(target,"Roblox",StringComparison.OrdinalIgnoreCase))target="RobloxPlayerBeta";
        if(String.Equals(target,"Opera GX",StringComparison.OrdinalIgnoreCase)){
                path=OperaGxExecutable()??NamedBrowser("Opera");
            }
            if(path==null)path=NamedBrowser(target);
            if(target.IndexOfAny(Path.GetInvalidFileNameChars())>=0 || target.Length>100)throw new Exception("Use an installed app name or a website address.");
            if(String.Equals(target,"Notepad",StringComparison.OrdinalIgnoreCase))path=Path.Combine(Environment.SystemDirectory,"notepad.exe");
            if(String.Equals(target,"Calculator",StringComparison.OrdinalIgnoreCase))path=Path.Combine(Environment.SystemDirectory,"calc.exe");
            foreach(var folder in new[]{Environment.SpecialFolder.Programs,Environment.SpecialFolder.CommonPrograms}){
                if(path!=null)break;
                var root=Environment.GetFolderPath(folder);
                if(Directory.Exists(root))path=Directory.EnumerateFiles(root,"*.lnk",SearchOption.AllDirectories).FirstOrDefault(f=>String.Equals(Path.GetFileNameWithoutExtension(f),target,StringComparison.OrdinalIgnoreCase));
            }
            if(path==null)throw new Exception("No Start menu app matches that name.");
        }
        using(var process=Process.Start(new ProcessStartInfo(path,arguments){UseShellExecute=true})){
            for(int i=0;i<24;i++){
                System.Threading.Thread.Sleep(100);
                var hwnd=GetForegroundWindow();uint pid;GetWindowThreadProcessId(hwnd,out pid);
                if(hwnd==IntPtr.Zero || (hwnd==previous && uri==null && !place.Success))continue;
                string name,title;
                try{using(var fg=Process.GetProcessById((int)pid)){name=fg.ProcessName;title=fg.MainWindowTitle;}}catch{continue;}
                bool match=process!=null && process.Id==(int)pid;
                if(place.Success)match |= name.Equals("RobloxPlayerBeta",StringComparison.OrdinalIgnoreCase);
                if(browser)match |= String.Equals(Path.GetFileNameWithoutExtension(path),name,StringComparison.OrdinalIgnoreCase);
                if(uri!=null && preferred!=null && Path.IsPathRooted(path))match |= String.Equals(name,Path.GetFileNameWithoutExtension(path),StringComparison.OrdinalIgnoreCase);
                else if(uri!=null)match |= new[]{"msedge","chrome","firefox","brave","opera","vivaldi"}.Contains(name,StringComparer.OrdinalIgnoreCase);
                else match |= name.Equals(target,StringComparison.OrdinalIgnoreCase)||title.IndexOf(target,StringComparison.OrdinalIgnoreCase)>=0;
                if(!match)continue;
                Highlight(hwnd,32);Console.WriteLine(DisplayControl.WindowToken(hwnd));
                break;
            }
        }
    }
}




