using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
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
        public IntPtr Handle;public string Title,Process,Class,Display;public int ZOrder,Area,Width,Height;public bool Visible,Minimized,Cloaked,Owned,ToolWindow,Popup;
    }
    static bool IsCloaked(IntPtr hwnd){int cloaked=0;return DwmGetWindowAttribute(hwnd,14,out cloaked,4)==0&&cloaked!=0;}
    internal static Rectangle[] CaptureCovers(IntPtr target,Rectangle viewport){
        var covers=new List<Rectangle>();
        bool found=false,complete=true;
        EnumWindows((window,data)=>{
            if(window==target){found=true;return false;}
            if(!IsWindowVisible(window)||IsIconic(window)||IsCloaked(window)||Guide.IsOverlay(window))return true;
            Bounds bounds;
            if(DwmGetWindowAttribute(window,9,out bounds,16)!=0){
                WindowRect fallback;
                if(!GetWindowRect(window,out fallback)){complete=false;return false;}
                bounds=new Bounds{Left=fallback.Left,Top=fallback.Top,Right=fallback.Right,Bottom=fallback.Bottom};
            }
            var cover=Rectangle.Intersect(viewport,Rectangle.FromLTRB(bounds.Left,bounds.Top,bounds.Right,bounds.Bottom));
            if(cover.Width>0&&cover.Height>0)covers.Add(cover);
            return true;
        },IntPtr.Zero);
        return found&&complete?covers.ToArray():null;
    }
    static bool SkippedWindow(string title,string cls,int area,int width,int height){
        string value=(title+" "+cls).ToLowerInvariant();
        return width<320||height<220||area<320*220||value.Contains("devtools")||value.Contains("developer tools")||value.Contains("notification")||value.Contains("gx corner")||value.Contains("sidebar");
    }
    static bool Eligible(WindowCandidate candidate){return candidate.Visible&&!candidate.Minimized&&!candidate.Cloaked&&!candidate.Owned&&!candidate.ToolWindow&&!candidate.Popup&&!String.IsNullOrWhiteSpace(candidate.Process)&&!SkippedWindow(candidate.Title,candidate.Class,candidate.Area,candidate.Width,candidate.Height);}
    static bool MatchesBrowserPage(string title,string page){
        if(String.IsNullOrWhiteSpace(page))return false;
        if(page.Equals("YouTube",StringComparison.OrdinalIgnoreCase)&&
            System.Text.RegularExpressions.Regex.IsMatch(title,@"\bYouTube Music\b",System.Text.RegularExpressions.RegexOptions.IgnoreCase))return false;
        return System.Text.RegularExpressions.Regex.IsMatch(title,@"(?<![\p{L}\p{N}])"+
            System.Text.RegularExpressions.Regex.Escape(page)+@"(?![\p{L}\p{N}])",System.Text.RegularExpressions.RegexOptions.IgnoreCase);
    }
    static bool OnDisplay(WindowCandidate window,string displayHint){
        if(String.IsNullOrWhiteSpace(displayHint))return true;
        var hint=displayHint.Trim().ToLowerInvariant();
        if(hint=="first"||hint=="primary")hint="1";
        else if(hint=="second")hint="2";
        else if(hint=="third")hint="3";
        return window.Display!=null&&window.Display.EndsWith("DISPLAY"+hint,StringComparison.OrdinalIgnoreCase);
    }
    internal static System.Collections.Generic.List<WindowCandidate> EquallyPlausibleCandidates(System.Collections.Generic.List<WindowCandidate> windows,IntPtr foreground,string process,string hint,string page=null,string displayHint=null){
        var candidates=windows.Where(Eligible).Where(w=>w.Process.Equals(process,StringComparison.OrdinalIgnoreCase)).Where(w=>OnDisplay(w,displayHint)).ToList();
        if(candidates.Count==0)return candidates;
        // In a browser, the window showing the requested page (its tab title) wins.
        if(new[]{"opera","chrome","msedge","brave"}.Contains(process,StringComparer.OrdinalIgnoreCase)&&!String.IsNullOrWhiteSpace(page)&&page.Length<=30){
            var pages=candidates.Where(w=>MatchesBrowserPage(w.Title,page)).ToList();
            if(pages.Count>0){
                candidates=pages;
                var noise=new System.Collections.Generic.HashSet<string>(new[]{"play","open","find","the","playlist","song","track","music","video","please","watch","using"},StringComparer.OrdinalIgnoreCase);
                foreach(var part in page.Split(' '))noise.Add(part);
                var query=System.Text.RegularExpressions.Regex.Matches(hint??"", @"[\p{L}\p{N}]{3,}").Cast<System.Text.RegularExpressions.Match>()
                    .Select(m=>m.Value).Where(word=>!noise.Contains(word)).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
                if(query.Length>0){
                    var matching=pages.Where(w=>query.All(word=>MatchesBrowserPage(w.Title,word))).ToList();
                    if(matching.Count>0)candidates=matching;
                }
            }
        }
        var front=candidates.FirstOrDefault(w=>w.Handle==foreground);if(front!=null)return new System.Collections.Generic.List<WindowCandidate>{front};
        var z=candidates.Min(w=>w.ZOrder);var recent=candidates.Where(w=>w.ZOrder==z).ToArray();if(recent.Length==1)return new System.Collections.Generic.List<WindowCandidate>{recent[0]};candidates=recent.ToList();
        if(!String.IsNullOrWhiteSpace(hint)){
            var words=System.Text.RegularExpressions.Regex.Matches(hint,@"[\p{L}\d]{3,}").Cast<System.Text.RegularExpressions.Match>().Select(m=>m.Value).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
            var named=candidates.Select(w=>new{Window=w,Score=words.Count(word=>w.Title.IndexOf(word,StringComparison.OrdinalIgnoreCase)>=0)}).Where(x=>x.Score>0).ToArray();
            if(named.Length>0){var best=named.Max(x=>x.Score);candidates=named.Where(x=>x.Score==best).Select(x=>x.Window).ToList();}
        }
        var largest=candidates.Max(w=>w.Area);return candidates.Where(w=>w.Area==largest).ToList();
    }
    internal static WindowCandidate SelectWindowCandidate(System.Collections.Generic.List<WindowCandidate> windows,IntPtr foreground,string process,string hint,string page=null,string displayHint=null){
        var candidates=EquallyPlausibleCandidates(windows,foreground,process,hint,page,displayHint);return candidates.Count==1?candidates[0]:null;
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
            string display="";try{display=Screen.FromHandle(hwnd).DeviceName;}catch(InvalidOperationException){}catch(ArgumentException){}
            windows.Add(new WindowCandidate{Handle=hwnd,Title=caption.ToString(),Process=name,Class=cls.ToString(),Display=display,ZOrder=z,Area=area,Width=width,Height=height,Visible=IsWindowVisible(hwnd),Minimized=IsIconic(hwnd),Cloaked=IsCloaked(hwnd),Owned=GetWindow(hwnd,4)!=IntPtr.Zero,ToolWindow=(style&0x80)!=0,Popup=(windowStyle&0x80000000u)!=0});
            return true;
        },IntPtr.Zero);
        return windows;
    }
    internal static IntPtr ExistingBrowserWindow(string process, bool operaGx){
        string mainClass=process.Equals("firefox",StringComparison.OrdinalIgnoreCase)?"MozillaWindowClass":"Chrome_WidgetWin_1";
        return SelectExistingBrowserWindow(EnumerateProcessWindows(process),GetForegroundWindow(),mainClass,
            w=>!operaGx||IsOperaGxWindow(w.Handle));
    }
    internal static IntPtr BrowserWindowForAddress(string process,bool operaGx,Uri requested){
        var foreground=GetForegroundWindow();
        var candidates=EnumerateProcessWindows(process).Where(w=>HandoffWindowEligible(w)&&!w.Minimized&&(!operaGx||IsOperaGxWindow(w.Handle)))
            .OrderBy(w=>w.Handle!=foreground).ThenBy(w=>w.ZOrder).Take(8).ToArray();
        foreach(var window in candidates){
            try{if(InputControl.BrowserAt(window.Handle,requested))return window.Handle;}
            catch(InvalidOperationException){}catch(UnauthorizedAccessException){}catch(System.ComponentModel.Win32Exception){}
        }
        return IntPtr.Zero;
    }
    static IntPtr SelectExistingBrowserWindow(System.Collections.Generic.IEnumerable<WindowCandidate> windows,
        IntPtr foreground,string mainClass,Func<WindowCandidate,bool> matchesBrowser){
        return windows.Where(w=>w.Visible&&!w.Cloaked&&!w.Owned&&!w.ToolWindow&&w.Class==mainClass&&
                !IsBrowserAuxiliaryWindow(w.Title)&&(w.Minimized||w.Width>=320&&w.Height>=220))
            .OrderBy(w=>w.Popup).ThenBy(w=>w.Handle!=foreground).ThenBy(w=>w.Minimized).ThenBy(w=>w.ZOrder)
            .Where(matchesBrowser).Select(w=>w.Handle).FirstOrDefault();
    }
    static bool IsBrowserAuxiliaryWindow(string title){
        return title.StartsWith("DevTools",StringComparison.OrdinalIgnoreCase)||
            title.StartsWith("Developer Tools",StringComparison.OrdinalIgnoreCase);
    }
    static bool IsOperaGxWindow(IntPtr hwnd){
        uint pid;GetWindowThreadProcessId(hwnd,out pid);
        try{
            using(var process=Process.GetProcessById((int)pid)){
                var module=process.MainModule;
                return module.FileName.IndexOf("Opera GX",StringComparison.OrdinalIgnoreCase)>=0||
                    (module.FileVersionInfo.ProductName??"").IndexOf("Opera GX",StringComparison.OrdinalIgnoreCase)>=0;
            }
        }catch(ArgumentException){}catch(InvalidOperationException){}catch(System.ComponentModel.Win32Exception){}
        return false;
    }
    // Keep the address-bar query in the local fingerprint so a playlist/search
    // change is detectable, without passing private query data to the agent.
    internal sealed class BrowserTabEvidence {
        public string window,title,url,revision,tabRevision;
        public string[] knownWindows;
        public bool foreground,matchesSite;
    }
    internal sealed class BrowserHandoff {
        public string status,window,title,url,evidence;
        public bool foreground,rebound,verified;
    }
    static string BrowserHost(Uri address){
        return address.Host.StartsWith("www.",StringComparison.OrdinalIgnoreCase)?address.Host.Substring(4):address.Host;
    }
    static bool ExpectedBrowserAddress(string value,out Uri address){
        return Uri.TryCreate(value,UriKind.Absolute,out address)&&address.Scheme==Uri.UriSchemeHttps&&
            address.UserInfo.Length==0&&address.HostNameType==UriHostNameType.Dns;
    }
    static string BrowserSiteTitle(Uri address){
        switch(BrowserHost(address).ToLowerInvariant()){
            case "youtube.com":return "YouTube";
            case "music.youtube.com":return "YouTube Music";
            case "open.spotify.com":return "Spotify";
            case "netflix.com":return "Netflix";
            case "disneyplus.com":return "Disney+";
            case "primevideo.com":return "Prime Video";
            default:return "";
        }
    }
    static string PreviewRevision(string value){
        using(var hash=SHA256.Create())
            return Convert.ToBase64String(hash.ComputeHash(Encoding.UTF8.GetBytes(value)),0,16);
    }
    static bool HandoffWindowEligible(WindowCandidate candidate){
        return candidate.Visible&&!candidate.Cloaked&&!candidate.Owned&&!candidate.ToolWindow&&
            candidate.Class=="Chrome_WidgetWin_1"&&!IsBrowserAuxiliaryWindow(candidate.Title)&&
            (candidate.Minimized||!SkippedWindow(candidate.Title,candidate.Class,candidate.Area,candidate.Width,candidate.Height));
    }
    static bool KnownBrowserTitle(string title,string site){
        if(String.IsNullOrEmpty(site))return false;
        var tabTitle=System.Text.RegularExpressions.Regex.Replace(title,@"\s*[-–—·|]\s*(?:Opera(?: GX)?|Google Chrome|(?:Personal - )?Microsoft\W*Edge|Brave)\s*$","",
            System.Text.RegularExpressions.RegexOptions.IgnoreCase).Trim();
        return tabTitle.Equals(site,StringComparison.OrdinalIgnoreCase)||
            new[]{" - "," – "," — "," · "," | "}.Any(separator=>tabTitle.EndsWith(separator+site,StringComparison.OrdinalIgnoreCase));
    }
    static bool SameBrowserOrigin(Uri actual,Uri expected){
        return actual.Port==expected.Port&&BrowserHost(actual).Equals(BrowserHost(expected),StringComparison.OrdinalIgnoreCase);
    }
    static Dictionary<string,BrowserTabEvidence> IndexedBrowserTabs(IEnumerable<BrowserTabEvidence> rows){
        return (rows??Enumerable.Empty<BrowserTabEvidence>()).Where(row=>row!=null&&!String.IsNullOrEmpty(row.window))
            .GroupBy(row=>row.window).ToDictionary(group=>group.Key,group=>group.First(),StringComparer.Ordinal);
    }
    static HashSet<string> KnownBrowserWindows(IEnumerable<BrowserTabEvidence> rows,Dictionary<string,BrowserTabEvidence> indexed){
        return new HashSet<string>(indexed.Keys.Concat((rows??Enumerable.Empty<BrowserTabEvidence>())
            .Where(row=>row!=null&&row.knownWindows!=null).SelectMany(row=>row.knownWindows)),StringComparer.Ordinal);
    }
    internal static BrowserTabEvidence[] CaptureOperaGxTabs(string expectedSiteUrl,string current,
        IEnumerable<BrowserTabEvidence> before,Func<IntPtr,string> address,Action check){
        Uri expected;
        if(!ExpectedBrowserAddress(expectedSiteUrl,out expected))throw new Exception("A browser handoff needs the requested HTTPS site.");
        var foreground=GetForegroundWindow();
        var candidates=EnumerateProcessWindows("opera").Where(HandoffWindowEligible).Where(w=>IsOperaGxWindow(w.Handle))
            .Select(w=>new{candidate=w,token=DisplayControl.WindowToken(w.Handle),front=w.Handle==foreground}).ToArray();
        // Never omit an existing window and then mistake it for a new one.
        if(candidates.Length>24)throw new Exception("Too many Opera GX windows to establish a safe playback handoff.");

        var old=IndexedBrowserTabs(before);
        var known=KnownBrowserWindows(before,old);
        var label=BrowserSiteTitle(expected);
        var probes=candidates.Where(w=>!w.candidate.Minimized).Select(w=>new {
            entry=w, row=new BrowserTabEvidence {
                window=w.token,revision=PreviewRevision(w.candidate.Title),foreground=w.front
            }
        }).Where(w=>{
                BrowserTabEvidence prior;
                bool exists=old.TryGetValue(w.entry.token,out prior);
                return w.entry.token==current||w.entry.front||MatchesBrowserPage(w.entry.candidate.Title,label)||
                    (before!=null&&(!known.Contains(w.entry.token)||exists&&prior.revision!=w.row.revision));
            }).OrderByDescending(w=>before!=null&&w.entry.front&&w.entry.token!=current)
            .ThenByDescending(w=>w.entry.token==current).ThenByDescending(w=>w.entry.front)
            .ThenBy(w=>known.Contains(w.entry.token)).Take(6).ToArray();
        foreach(var probe in probes){
            var entry=probe.entry;
            check();string value="";
            try{value=address(entry.candidate.Handle)??"";}
            catch(InvalidOperationException){}catch(UnauthorizedAccessException){}catch(System.ComponentModel.Win32Exception){}
            check();

            var row=probe.row;Uri actual;
            if(ExpectedBrowserAddress(value,out actual)){
                row.tabRevision=PreviewRevision(actual.AbsoluteUri);
                if(!SameBrowserOrigin(actual,expected))continue;
                row.matchesSite=true;
                row.url=actual.GetLeftPart(UriPartial.Path);
                if(row.url.Length>128)row.url=expected.GetLeftPart(UriPartial.Authority)+"/";
            }else{
                BrowserTabEvidence prior;
                // A title can corroborate an already verified origin on the
                // same window, but cannot prove a replacement window's site.
                if(entry.token!=current||!String.IsNullOrEmpty(value)||
                    !old.TryGetValue(entry.token,out prior)||
                    !HasExpectedOrigin(prior,expected)||!KnownBrowserTitle(entry.candidate.Title,label))continue;
                row.matchesSite=true;
            }
            row.title=entry.candidate.Title.Substring(0,Math.Min(80,entry.candidate.Title.Length));
            BrowserTabEvidence previous;
            if(before!=null&&entry.front&&entry.token!=current&&HasExpectedOrigin(row,expected)&&
                (!known.Contains(entry.token)||old.TryGetValue(entry.token,out previous)&&BrowserTabChanged(previous,row)))break;
        }
        // All pre-existing HWND tokens are kept even when only a few of their
        // address bars were inspected. That prevents false "new window" evidence.
        return probes.Select(probe=>probe.row).Concat(new[]{
            new BrowserTabEvidence{knownWindows=candidates.Select(w=>w.token).ToArray()}
        }).ToArray();
    }
    static bool BrowserTabChanged(BrowserTabEvidence before,BrowserTabEvidence after){
        return before.revision!=after.revision||
            !String.IsNullOrEmpty(before.tabRevision)&&!String.IsNullOrEmpty(after.tabRevision)&&before.tabRevision!=after.tabRevision;
    }
    static bool HasExpectedOrigin(BrowserTabEvidence page,Uri expected){
        Uri actual;
        return page.matchesSite&&ExpectedBrowserAddress(page.url,out actual)&&SameBrowserOrigin(actual,expected);
    }
    internal static BrowserHandoff ResolveBrowserHandoff(string current,string expectedSiteUrl,
        IEnumerable<BrowserTabEvidence> before,IEnumerable<BrowserTabEvidence> after){
        Uri expected;
        if(!ExpectedBrowserAddress(expectedSiteUrl,out expected))throw new Exception("A browser handoff needs the requested HTTPS site.");
        var previous=IndexedBrowserTabs(before);
        var known=KnownBrowserWindows(before,previous);
        var observed=(after??Enumerable.Empty<BrowserTabEvidence>()).Where(row=>row!=null&&!String.IsNullOrEmpty(row.window)).ToArray();
        var original=observed.FirstOrDefault(row=>row.window==current&&row.matchesSite);
        if(original!=null&&!HasExpectedOrigin(original,expected)&&
            (!previous.ContainsKey(current)||!HasExpectedOrigin(previous[current],expected)))original=null;
        if(before==null)return original==null?new BrowserHandoff{status="not-found"}:ConfirmedBrowserTab(original,"current-page",false);

        var alternatives=observed.Where(row=>row.window!=current&&HasExpectedOrigin(row,expected))
            .Where(row=>!known.Contains(row.window)||row.foreground&&previous.ContainsKey(row.window)&&BrowserTabChanged(previous[row.window],row))
            .ToArray();
        var active=alternatives.Where(row=>row.foreground).ToArray();
        // An unchanged or background window is never picked over a confirmed
        // foreground handoff. If two new windows appeared, require uniqueness.
        if(active.Length==1)return ConfirmedBrowserTab(active[0],previous.ContainsKey(active[0].window)?"changed-tab":"new-window",true);
        if(active.Length>1)return new BrowserHandoff{status="ambiguous"};
        if(original!=null&&(original.foreground||alternatives.Length==0))
            return ConfirmedBrowserTab(original,"current-page",false);
        if(alternatives.Length==1)return ConfirmedBrowserTab(alternatives[0],"new-window",true);
        return new BrowserHandoff{status=alternatives.Length>1?"ambiguous":"not-found"};
    }
    static BrowserHandoff ConfirmedBrowserTab(BrowserTabEvidence row,string evidence,bool rebound){
        return new BrowserHandoff{status=rebound?"rebound":"bound",window=row.window,title=row.title,url=row.url,
            foreground=row.foreground,evidence=evidence,rebound=rebound,verified=true};
    }
    internal static string WindowCaption(IntPtr hwnd){
        var text=new System.Text.StringBuilder(512);
        GetWindowText(hwnd,text,text.Capacity);
        return text.ToString();
    }
    internal static void TestWindowResolution(){
        const string resultsUrl="https://www.youtube.com/results?search_query=";
        var song=new Uri(resultsUrl+"too+little+too+late");
        if(!InputControl.MatchesBrowserQuery(new Uri(resultsUrl+"too%20little%20too%20late"),song)||
            InputControl.MatchesBrowserQuery(new Uri(resultsUrl+"too%2Blittle+too+late"),song)||
            InputControl.MatchesBrowserQuery(new Uri(resultsUrl+"other"),song)||
            InputControl.MatchesBrowserQuery(new Uri(resultsUrl+"too+little+too+late&search_query=other"),song))
            throw new Exception("YouTube search verification did not preserve the requested title.");
        if(!FocusAlreadySatisfied(new IntPtr(7),new IntPtr(7))||FocusAlreadySatisfied(new IntPtr(7),new IntPtr(8)))
            throw new Exception("Focus fixture: an already-foreground target was not treated as satisfied.");
        Func<long,string,int,int,WindowCandidate> row=(handle,title,z,area)=>new WindowCandidate{Handle=new IntPtr(handle),Title=title,Process="opera",Class="Chrome_WidgetWin_1",ZOrder=z,Area=area,Width=area/400,Height=400,Visible=true};
        var good=row(1,"Netflix",2,900000);var top=row(2,"YouTube",5,1100000);var dev=row(3,"DevTools - YouTube",0,800000);var minimized=row(4,"Paused tab",1,1000000);minimized.Minimized=true;
        var cloaked=row(5,"Hidden",1,800000);cloaked.Cloaked=true;var tiny=row(6,"GX sidebar app",0,60000);tiny.Width=200;tiny.Height=300;
        var all=new System.Collections.Generic.List<WindowCandidate>{good,top,dev,minimized,cloaked,tiny};
        if(SelectExistingBrowserWindow(all,IntPtr.Zero,good.Class,w=>true)!=good.Handle)
            throw new Exception("Browser fixture: direct navigation did not choose the existing main window.");
        if(SelectExistingBrowserWindow(all,top.Handle,good.Class,w=>true)!=top.Handle)
            throw new Exception("Browser fixture: direct navigation missed the foreground browser.");
        if(SelectExistingBrowserWindow(all,good.Handle,good.Class,w=>w==minimized)!=minimized.Handle)
            throw new Exception("Browser fixture: direct navigation did not reuse the minimized browser of the requested variant.");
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
        var ferry=row(9,"Ferry playlist - YouTube Music - Opera",9,900000);
        var musicHome=row(10,"YouTube Music - Opera",1,1200000);
        var unconnected=row(11,"Unrelated page - Opera",0,1200000);
        var youtube=row(12,"YouTube - Opera",2,1200000);
        var mediaWindows=new System.Collections.Generic.List<WindowCandidate>{ferry,musicHome,unconnected,youtube};
        if(SelectWindowCandidate(mediaWindows,unconnected.Handle,"opera","Play the Ferry playlist","YouTube Music")!=ferry)throw new Exception("Window fixture: the requested playlist window lost to another Opera window.");
        if(SelectWindowCandidate(mediaWindows,musicHome.Handle,"opera","Play on YouTube","YouTube")!=youtube)throw new Exception("Window fixture: the YouTube Music window incorrectly matched YouTube.");
        if(SelectWindowCandidate(mediaWindows,unconnected.Handle,"opera","Play on Spotify","Spotify")!=unconnected)throw new Exception("Window fixture: a missing page should preserve normal foreground fallback.");
        TestBrowserHandoffs();
    }
    static void TestBrowserHandoffs(){
        const string site="https://music.youtube.com/";
        const string original="window:9:1",preexisting="window:10:1",newWindow="window:11:1";
        Func<string,string,string,bool,BrowserTabEvidence> tab=(token,url,revision,front)=>new BrowserTabEvidence{
            window=token,url=url,revision=revision,title="Visible site",foreground=front,matchesSite=true
        };
        var originalBefore=tab(original,site,"old",true);
        var preexistingBefore=tab(preexisting,site,"other",false);
        var before=new[]{originalBefore,preexistingBefore};
        var landing=tab(original,site+"playlist","new",true);

        var same=ResolveBrowserHandoff(original,site,before,new[]{landing,preexistingBefore});
        if(!same.verified||same.rebound||same.window!=original)throw new Exception("Browser handoff fixture: same-window navigation lost its binding.");
        var oldForeground=tab(preexisting,site,"other",true);
        var sameBackground=tab(original,site,"old",false);
        var unchanged=ResolveBrowserHandoff(original,site,before,new[]{sameBackground,oldForeground});
        if(!unchanged.verified||unchanged.rebound||unchanged.window!=original)throw new Exception("Browser handoff fixture: unchanged foreground Opera window stole playback.");
        var switched=tab(preexisting,site+"watch","new",true);
        var changed=ResolveBrowserHandoff(original,site,before,new[]{sameBackground,switched});
        if(!changed.verified||!changed.rebound||changed.window!=preexisting||changed.evidence!="changed-tab")
            throw new Exception("Browser handoff fixture: a proven foreground tab change was missed.");
        var spawned=tab(newWindow,site+"playlist","spawned",true);
        var rebound=ResolveBrowserHandoff(original,site,before,new[]{sameBackground,oldForeground,spawned});
        if(!rebound.verified||!rebound.rebound||rebound.window!=newWindow||rebound.evidence!="new-window")
            throw new Exception("Browser handoff fixture: new verified window was missed.");
        var wrongSite=tab(newWindow,"https://www.youtube.com/","wrong-site",true);
        if(ResolveBrowserHandoff(original,site,before,new[]{wrongSite,oldForeground}).verified)
            throw new Exception("Browser handoff fixture: a wrong website or untouched tab was accepted.");
        var noAddress=tab(newWindow,"","title-only",true);
        if(ResolveBrowserHandoff(original,site,before,new[]{noAddress}).verified)
            throw new Exception("Browser handoff fixture: title-only evidence accepted a different window.");
        var knownOnly=new BrowserTabEvidence{knownWindows=new[]{original,preexisting,newWindow}};
        if(ResolveBrowserHandoff(original,site,new[]{originalBefore,knownOnly},new[]{spawned}).verified)
            throw new Exception("Browser handoff fixture: a known window without a prior URL was treated as new.");
        if(ResolveBrowserHandoff(original,site,before,new[]{tab(original,"","title-only",true)}).window!=original)
            throw new Exception("Browser handoff fixture: the known window could not retain its documented site.");
    }
    internal static IntPtr FindWindowForCommand(string target,string taskHint=null,string pageHint=null,string displayHint=null){
        if(target.StartsWith("window:"))return DisplayControl.Resolve(target);
        if(String.Equals(target,"Roblox",StringComparison.OrdinalIgnoreCase))target="RobloxPlayerBeta";
        if(String.Equals(target,"Opera GX",StringComparison.OrdinalIgnoreCase)||String.Equals(target,"Opera",StringComparison.OrdinalIgnoreCase)||String.Equals(target,"opera.exe",StringComparison.OrdinalIgnoreCase))target="opera";
        // Browsers by the names Settings uses: their windows belong to these processes.
        else if(String.Equals(target,"Chrome",StringComparison.OrdinalIgnoreCase)||String.Equals(target,"Google Chrome",StringComparison.OrdinalIgnoreCase))target="chrome";
        else if(String.Equals(target,"Edge",StringComparison.OrdinalIgnoreCase)||String.Equals(target,"Microsoft Edge",StringComparison.OrdinalIgnoreCase))target="msedge";
        else if(String.Equals(target,"Brave",StringComparison.OrdinalIgnoreCase))target="brave";
        var processWindows=EnumerateProcessWindows(target);
        if(processWindows.Count>0){
            var candidates=EquallyPlausibleCandidates(processWindows,GetForegroundWindow(),target,taskHint,pageHint,displayHint);
            if(candidates.Count==1)return candidates[0].Handle;
            var visible=candidates.Select(w=>new{token=DisplayControl.WindowToken(w.Handle),title=w.Title,process=w.Process}).ToArray();
            if(visible.Length>1)throw new Exception("AMBIGUOUS_WINDOWS:"+new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(visible));
            if(!String.IsNullOrWhiteSpace(displayHint))throw new Exception("I couldn’t find a matching "+target+" window on display "+displayHint+". Open the item on that screen and try again.");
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
    internal static bool FocusAlreadySatisfied(IntPtr target,IntPtr foreground){return target!=IntPtr.Zero&&target==foreground;}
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
            // SetForegroundWindow can return false for an idempotent request
            // even though the requested window already owns the foreground.
            // Trust the observed foreground state before reporting a denial.
            if(!FocusAlreadySatisfied(handle,GetForegroundWindow())&&!SetForegroundWindow(handle)&&!FocusAlreadySatisfied(handle,GetForegroundWindow()))
                throw new Exception("Windows declined the focus change.");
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
    // A translated caption can be anything. Filter by window class first, so that
    // opening Notepad does not query every process on the desktop on each poll.
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent,IntPtr after,string cls,string title);
    internal static bool IsNotepad(IntPtr window){
        if(!IsWindowVisible(window)||IsCloaked(window)||GetWindow(window,4)!=IntPtr.Zero)return false;
        var cls=new StringBuilder(64);GetClassName(window,cls,cls.Capacity);
        if(cls.ToString()!="Notepad")return false;
        try{return String.Equals(DisplayControl.WindowProcessName(window),"Notepad",StringComparison.OrdinalIgnoreCase);}
        catch(ArgumentException){return false;}catch(InvalidOperationException){return false;}
    }
    static IntPtr NotepadWindow(HashSet<IntPtr> skip){
        IntPtr window=IntPtr.Zero;
        while((window=FindWindowEx(IntPtr.Zero,window,"Notepad",null))!=IntPtr.Zero)
            if(!skip.Contains(window)&&IsNotepad(window))return window;
        return IntPtr.Zero;
    }
    static void OpenNotepad(){
        DisplayControl.CheckBrowseStop();
        var existing=new HashSet<IntPtr>();
        var window=NotepadWindow(existing);
        // Current Notepad can restore old tabs, and Ctrl+N can mean Bold.
        // On classic Notepad, launch another window instead of replacing a file.
        if(window!=IntPtr.Zero&&!InputControl.HasNotepadTabs(window)){
            do{existing.Add(window);window=NotepadWindow(existing);}while(window!=IntPtr.Zero);
        }
        bool running=window!=IntPtr.Zero;
        if(!running){
            using(Process.Start(new ProcessStartInfo(Path.Combine(Environment.SystemDirectory,"notepad.exe")){UseShellExecute=true})){}
            var wait=Stopwatch.StartNew();
            while((window=NotepadWindow(existing))==IntPtr.Zero){
                DisplayControl.CheckBrowseStop();
                if(wait.ElapsedMilliseconds>=4000)throw new Exception("I couldn't find the new Notepad window.");
                System.Threading.Thread.Sleep(45);
            }
        }
        if(!DisplayControl.Front(window)||!IsNotepad(window))throw new Exception("I couldn't bring Notepad forward.");
        InputControl.EnsureNotepadNewPage(window,running);
        WindowRect bounds;
        if(GetWindowRect(window,out bounds))Guide.Outline(Rectangle.FromLTRB(bounds.Left,bounds.Top,bounds.Right,bounds.Bottom),"Notepad","UI");
        Console.WriteLine(DisplayControl.WindowToken(window));
    }
    public static void Open(string target,string preferred=null) {
        if(String.Equals(target,"Notepad",StringComparison.OrdinalIgnoreCase)){OpenNotepad();return;}
        bool plusEditor=String.Equals(target,"Notepad++",StringComparison.OrdinalIgnoreCase);
        if(plusEditor){
            var current=GetForegroundWindow();
            if(current!=IntPtr.Zero&&String.Equals(DisplayControl.WindowProcessName(current),target,StringComparison.OrdinalIgnoreCase)){
                Console.WriteLine(DisplayControl.WindowToken(current));
                return;
            }
        }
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
        // A folder from an app group opens in File Explorer.
        else if(target.Length<=260&&Path.IsPathRooted(target)&&Directory.Exists(target)){
            path=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe");
            var folder=Path.GetFullPath(target).TrimEnd(Path.DirectorySeparatorChar);if(folder.EndsWith(":"))folder+="\\.";
            arguments="\""+folder+"\""; // no trailing backslash, so the closing quote is not escaped
        }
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
                if(plusEditor&&!name.Equals(target,StringComparison.OrdinalIgnoreCase))continue;
                if(!match)continue;
                Highlight(hwnd,32);Console.WriteLine(DisplayControl.WindowToken(hwnd));
                break;
            }
        }
    }
}




