using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

internal static class DisplayControl {
    delegate bool Visitor(IntPtr w,IntPtr data);
    [DllImport("user32")] static extern bool EnumWindows(Visitor callback,IntPtr data);
    [DllImport("user32")] static extern bool IsWindowVisible(IntPtr w);
    [DllImport("user32")] static extern IntPtr GetWindow(IntPtr w,uint command);
    [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr w,out int pid);
    [DllImport("user32")] static extern bool SetWindowPos(IntPtr w,IntPtr after,int x,int y,int width,int height,uint flags);
    [DllImport("user32")] static extern bool IsZoomed(IntPtr w);
    [DllImport("user32")] static extern bool IsIconic(IntPtr w);
    [DllImport("user32")] static extern bool ShowWindowAsync(IntPtr w,int mode);
    [DllImport("user32")] static extern bool SetForegroundWindow(IntPtr w);
    [DllImport("user32")] static extern IntPtr GetForegroundWindow();
    [StructLayout(LayoutKind.Sequential)] struct Rect{public int L,T,R,B;}
    [DllImport("user32")] static extern bool GetWindowRect(IntPtr w,out Rect rect);
    internal static bool Maximized(IntPtr w){return IsZoomed(w);}
    static int Pid(IntPtr w){int pid;GetWindowThreadProcessId(w,out pid);return pid;}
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
    static List<IntPtr> Windows(string exe){
        var windows=new List<IntPtr>();
        EnumWindows(delegate(IntPtr w,IntPtr data){
            if(!IsWindowVisible(w)||GetWindow(w,4)!=IntPtr.Zero)return true;
            try{using(var p=Process.GetProcessById(Pid(w))){if(p.ProcessName.Equals(exe,StringComparison.OrdinalIgnoreCase))windows.Add(w);}}catch(ArgumentException){}
            return true;
        },IntPtr.Zero);
        return windows;
    }
    internal static bool Front(IntPtr w){
        if(GetForegroundWindow()==w)return true;
        if(IsIconic(w)){ShowWindowAsync(w,9);Thread.Sleep(90);}
        if(GetForegroundWindow()!=w){SetForegroundWindow(w);Thread.Sleep(100);}
        if(GetForegroundWindow()!=w){
            try{System.Windows.Automation.AutomationElement.FromHandle(w).SetFocus();}catch(InvalidOperationException){}catch(UnauthorizedAccessException){}
            Thread.Sleep(100);
        }
        return GetForegroundWindow()==w;
    }
    public static void Browse(string address,string browser){
        Uri url;if(!Uri.TryCreate(address,UriKind.Absolute,out url)||!(url.Scheme=="https"||url.Scheme=="http")||url.UserInfo.Length!=0)throw new Exception("Use an HTTP or HTTPS website address.");
        string path=Destination.NamedBrowser(browser);
        if(String.Equals(browser,"Opera GX",StringComparison.OrdinalIgnoreCase)){
            var gx=Destination.OperaGxExecutable();if(gx!=null)path=gx;
        }
        if(path==null&&!String.IsNullOrWhiteSpace(browser)&&!browser.Equals("default browser",StringComparison.OrdinalIgnoreCase))throw new Exception("Could not find the requested browser: "+browser);
        if(path==null)path=Destination.DefaultBrowser();
        string name=System.IO.Path.GetFileNameWithoutExtension(path);
        var before=Windows(name);
        string flag=name.Equals("firefox",StringComparison.OrdinalIgnoreCase)?"-new-window ":"--new-window ";
        using(Process.Start(new ProcessStartInfo(path,flag+"\""+url.AbsoluteUri+"\""){UseShellExecute=true})){}
        for(int i=0;i<65;i++){
            Thread.Sleep(120);
            var fresh=Windows(name).Except(before).ToList();
            if(fresh.Count!=1)continue;
            if(!Front(fresh[0]))throw new Exception("The page opened in a new browser window, but Windows kept another app in front.");Destination.Highlight(fresh[0],16);Console.WriteLine(WindowToken(fresh[0]));return;
        }
        throw new Exception("The browser received the address, but its new window could not be identified.");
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

