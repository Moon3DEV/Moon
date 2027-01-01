using System;
using System.Diagnostics;
using System.Drawing;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

internal static class DisplayControl {
    [DllImport("user32")] static extern bool IsWindowVisible(IntPtr w);
    [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr w,out int pid);
    [DllImport("user32")] static extern bool SetWindowPos(IntPtr w,IntPtr after,int x,int y,int width,int height,uint flags);
    [DllImport("user32")] static extern bool IsZoomed(IntPtr w);
    [DllImport("user32")] static extern bool IsIconic(IntPtr w);
    [DllImport("user32")] static extern bool ShowWindowAsync(IntPtr w,int mode);
    [DllImport("user32")] static extern bool SetForegroundWindow(IntPtr w);
    [DllImport("user32")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32")] static extern bool BringWindowToTop(IntPtr w);
    [DllImport("user32")] static extern IntPtr SetActiveWindow(IntPtr w);
    [DllImport("user32")] static extern IntPtr SetFocus(IntPtr w);
    [DllImport("user32")] static extern bool AttachThreadInput(uint attach,uint attachTo,bool attachState);
    [DllImport("kernel32")] static extern uint GetCurrentThreadId();
    [StructLayout(LayoutKind.Sequential)] struct Rect{public int L,T,R,B;}
    [DllImport("user32")] static extern bool GetWindowRect(IntPtr w,out Rect rect);
    internal static bool Maximized(IntPtr w){return IsZoomed(w);}
    static int Pid(IntPtr w){int pid;GetWindowThreadProcessId(w,out pid);return pid;}
    sealed class BrowseStopGuard {
        bool escapeWasDown,stopChordWasDown;
        static bool Down(int key){return GetAsyncKeyState(key)<0;}
        static bool StopChordDown(){return Down(17)&&Down(18)&&Down(8);}
        public BrowseStopGuard(){escapeWasDown=Down(27);stopChordWasDown=StopChordDown();}
        public void Check(){
            bool escapeDown=Down(27),stopChordDown=StopChordDown();
            bool escapePressed=escapeDown&&!escapeWasDown,stopChordPressed=stopChordDown&&!stopChordWasDown;
            escapeWasDown=escapeDown;stopChordWasDown=stopChordDown;
            if(escapePressed)throw new Exception("Stopped by Escape.");
            if(stopChordPressed)throw new Exception("Stopped by Ctrl+Alt+Backspace.");
        }
    }
    internal static string WindowProcessName(IntPtr w){using(var process=Process.GetProcessById(Pid(w)))return process.ProcessName;}
    internal static string WindowToken(IntPtr w){return "window:"+w.ToInt64()+":"+Pid(w);}
    internal static IntPtr Resolve(string name){
        if(!name.StartsWith("window:"))return Destination.FindWindowForCommand(name);
        var parts=name.Split(':');long id;int pid;
        if(parts.Length==3&&long.TryParse(parts[1],out id)&&int.TryParse(parts[2],out pid)){
            var handle=new IntPtr(id);
            if(IsWindowVisible(handle)&&Pid(handle)==pid)return handle;
        }
        throw new Exception("That window closed. Name the window you want to move.");
    }
    internal static bool Front(IntPtr w){
        if(GetForegroundWindow()==w)return true;
        if(!IsWindowVisible(w))return false;
        if(IsIconic(w)){ShowWindowAsync(w,9);Thread.Sleep(90);}
        if(SetForegroundWindow(w)){
            Thread.Sleep(80);
            if(GetForegroundWindow()==w)return true;
        }
        for(int attempt=0;attempt<3;attempt++){
            if(GetForegroundWindow()==w)return true;
            var foreground=GetForegroundWindow();
            int foregroundPid=0,targetPid=0;
            uint foregroundThread=foreground==IntPtr.Zero?0:GetWindowThreadProcessId(foreground,out foregroundPid);
            uint targetThread=GetWindowThreadProcessId(w,out targetPid);
            var currentThread=GetCurrentThreadId();
            bool attachedTarget=false,attachedForeground=false;
            try{
                if(targetThread!=0&&targetThread!=currentThread)attachedTarget=AttachThreadInput(currentThread,targetThread,true);
                if(foregroundThread!=0&&foregroundThread!=currentThread&&foregroundThread!=targetThread)attachedForeground=AttachThreadInput(currentThread,foregroundThread,true);
                BringWindowToTop(w);SetForegroundWindow(w);SetActiveWindow(w);SetFocus(w);
            }finally{
                if(attachedForeground)AttachThreadInput(currentThread,foregroundThread,false);
                if(attachedTarget)AttachThreadInput(currentThread,targetThread,false);
            }
            Thread.Sleep(110+attempt*70);
        }
        try{System.Windows.Automation.AutomationElement.FromHandle(w).SetFocus();}catch(InvalidOperationException){}catch(UnauthorizedAccessException){}
        Thread.Sleep(100);
        return GetForegroundWindow()==w;
    }
    public static void Browse(string address,string browser){
        Uri url;
        if(!Uri.TryCreate(address,UriKind.Absolute,out url)||!(url.Scheme=="https"||url.Scheme=="http")||url.UserInfo.Length!=0)
            throw new Exception("Use an HTTP or HTTPS website address.");
        var stopGuard=new BrowseStopGuard();
        bool gx=browser.Equals("Opera GX",StringComparison.OrdinalIgnoreCase);
        string path=gx?Destination.OperaGxExecutable():Destination.NamedBrowser(browser);
        if(path==null&&browser.Equals("default browser",StringComparison.OrdinalIgnoreCase))path=Destination.DefaultBrowser();
        string process=gx?"opera":System.IO.Path.GetFileNameWithoutExtension(path);
        var chosen=String.IsNullOrEmpty(process)?IntPtr.Zero:Destination.ExistingBrowserWindow(process,gx);
        stopGuard.Check();
        var elapsed=Stopwatch.StartNew();
        bool urlDispatched=false;
        if(chosen!=IntPtr.Zero&&GetForegroundWindow()!=chosen&&InputControl.BrowserAt(chosen,url)){
            Console.WriteLine(WindowToken(chosen));return;
        }
        if(chosen!=IntPtr.Zero){
            // A website handoff must not attach to the foreground game's input queue.
            if(IsIconic(chosen))ShowWindowAsync(chosen,9);
            for(int attempt=0;attempt<5&&GetForegroundWindow()!=chosen;attempt++){
                stopGuard.Check();
                SetForegroundWindow(chosen);
                Thread.Sleep(100);
            }
            if(GetForegroundWindow()==chosen){
                stopGuard.Check();
                if(!InputControl.BrowserAt(chosen,url))InputControl.NavigateBrowserInNewTab(chosen,url);
            }else if(!String.IsNullOrEmpty(path)){
                // Ask the already-installed browser to open the URL through its
                // normal instance handoff. This preserves its regular profile and
                // tabs, and avoids sending keys while another app owns focus.
                stopGuard.Check();
                using(Process.Start(new ProcessStartInfo(path,"\""+url.AbsoluteUri+"\""){UseShellExecute=true})){}
                urlDispatched=true;
            }else throw new Exception("Windows would not focus "+browser+", and its executable could not be resolved. No keyboard input was sent.");
        }else{
            if(path==null)throw new Exception("Could not find the requested browser: "+browser);
            // Let the browser use its normal profile and session when starting up.
            using(Process.Start(new ProcessStartInfo(path,"\""+url.AbsoluteUri+"\""){UseShellExecute=true})){}
            urlDispatched=true;
        }
        do{
            stopGuard.Check();
            if(urlDispatched){
                var matching=Destination.BrowserWindowForAddress(process,gx,url);
                if(matching!=IntPtr.Zero){Console.WriteLine(WindowToken(matching));return;}
            }else if(chosen==IntPtr.Zero)chosen=Destination.ExistingBrowserWindow(process,gx);
            if(!urlDispatched&&chosen!=IntPtr.Zero){
                if(!IsWindowVisible(chosen))throw new Exception("The selected browser window closed.");
                if(InputControl.BrowserAt(chosen,url)){
                    Console.WriteLine(WindowToken(chosen));
                    return;
                }
            }
            Thread.Sleep(250);
        }while(elapsed.Elapsed<TimeSpan.FromSeconds(15));
        throw new Exception("I couldn’t verify "+url.Host+" in "+browser+" within 15 seconds.");
    }
    // Keep the existing immediate cancellation check for other desktop helpers.
    // Browser navigation uses BrowseStopGuard so a key held before launch is ignored.
    internal static void CheckBrowseStop(){
        if(GetAsyncKeyState(27)<0||(GetAsyncKeyState(17)<0&&GetAsyncKeyState(18)<0&&GetAsyncKeyState(8)<0))
            throw new Exception("Task stopped.");
    }
    public static void Move(string target,string display){
        var w=Resolve(target);var current=Screen.FromHandle(w);
        var screens=Screen.AllScreens.OrderBy(s=>s.DeviceName).ToArray();
        var dest=display=="other"?screens.Where(s=>s.DeviceName!=current.DeviceName).ToArray():
            screens.Where(s=>s.DeviceName.EndsWith("DISPLAY"+display,StringComparison.OrdinalIgnoreCase)).ToArray();
        if(dest.Length!=1)throw new Exception(dest.Length>1?"Which display number should I use?":"That display is unavailable.");
        bool maximized=IsZoomed(w);
        if(maximized||IsIconic(w)){ShowWindowAsync(w,9);Thread.Sleep(140);}
        Rect rect;if(!GetWindowRect(w,out rect))throw new Exception("Could not read the window position.");
        var area=dest[0].WorkingArea;int width=Math.Min(area.Width,rect.R-rect.L),height=Math.Min(area.Height,rect.B-rect.T);
        if(!SetWindowPos(w,IntPtr.Zero,area.Left+(area.Width-width)/2,area.Top+(area.Height-height)/2,width,height,0x40))throw new Exception("Windows declined the display move.");
        if(maximized)ShowWindowAsync(w,3);
        Thread.Sleep(180);
        if(Screen.FromHandle(w).DeviceName!=dest[0].DeviceName)throw new Exception("The window stayed on its original display.");
        Front(w);Destination.Highlight(w,16);Console.WriteLine(WindowToken(w));
    }
}

