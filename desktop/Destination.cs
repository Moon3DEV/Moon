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
    [StructLayout(LayoutKind.Sequential)] struct Bounds {public int Left,Top,Right,Bottom;}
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
    delegate bool VisitWindow(IntPtr window,IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(VisitWindow visit,IntPtr data);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr hwnd);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr hwnd,uint command);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd,System.Text.StringBuilder title,int length);
    [DllImport("user32.dll",SetLastError=true)] static extern bool PostMessage(IntPtr hwnd,uint message,IntPtr wp,IntPtr lp);
    [DllImport("shlwapi.dll",CharSet=CharSet.Unicode)] static extern int AssocQueryString(uint flags,uint kind,string association,string verb,System.Text.StringBuilder output,ref uint length);

    internal static IntPtr FindWindowForCommand(string target){
        if(target.StartsWith("window:"))return DisplayControl.Resolve(target);
        if(String.Equals(target,"Roblox",StringComparison.OrdinalIgnoreCase))target="RobloxPlayerBeta";
        if(String.Equals(target,"Opera GX",StringComparison.OrdinalIgnoreCase))target="opera";
        var matches=new System.Collections.Generic.List<IntPtr>();
        EnumWindows(delegate(IntPtr hwnd,IntPtr data){
            if(!IsWindowVisible(hwnd) || GetWindow(hwnd,4)!=IntPtr.Zero)return true;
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
        if(matches.Count>1)throw new Exception("Multiple windows match "+target+". Use the exact window title.");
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
    [DllImport("user32",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,System.Text.StringBuilder data,int length);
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




