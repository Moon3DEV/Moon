using System;
using System.IO;
using System.Linq;
using System.Drawing;
using System.Drawing.Imaging;
using System.Threading;
using System.Diagnostics;
using System.Windows.Forms;
using System.Windows.Automation;
using System.Runtime.InteropServices;
using System.Collections.Generic;
using System.Web.Script.Serialization;

internal static partial class InputControl {
    [DllImport("user32")] static extern bool PrintWindow(IntPtr w, IntPtr dc, uint flags);
    [DllImport("user32")] static extern short GetAsyncKeyState(int key);
    static string lease;
    static IntPtr bound;
    static void Check(bool focus=true){
        if(!File.Exists(lease)||DateTime.UtcNow-File.GetCreationTimeUtc(lease)>TimeSpan.FromMinutes(3)||GetAsyncKeyState(27)<0||(GetAsyncKeyState(17)<0&&GetAsyncKeyState(18)<0&&GetAsyncKeyState(8)<0))throw new Exception("Task stopped.");
        if(focus&&GetForegroundWindow()!=bound)throw new Exception("Focus changed. Task paused.");
    }
    static void Delay(int ms){for(int t=0;t<ms;t+=12){Check();Thread.Sleep(Math.Min(12,ms-t));}}
    static Input Key(int vk,bool up){return new Input{type=1,data=new Payload{key=new Keyboard{vk=(ushort)vk,flags=up?2u:0u}}};}
    static Input MouseEvent(uint flags,int data=0){return new Input{data=new Payload{mouse=new Mouse{flags=flags,data=unchecked((uint)data)}}};}
    static readonly JavaScriptSerializer Serializer=new JavaScriptSerializer{MaxJsonLength=3000000};
    static string Title(){return AutomationElement.FromHandle(bound).Current.Name;}
    static string WindowToken(){return DisplayControl.WindowToken(bound);}
    static string ProcessName(){return Process.GetProcessById(AutomationElement.FromHandle(bound).Current.ProcessId).ProcessName;}
    static void Output(object result){Console.WriteLine(Serializer.Serialize(result));}
    static bool LocalWorld(){
        var process=Process.GetProcessById(AutomationElement.FromHandle(bound).Current.ProcessId);
        if(!process.ProcessName.Equals("javaw",StringComparison.OrdinalIgnoreCase)||Title().IndexOf("singleplayer",StringComparison.OrdinalIgnoreCase)<0)return false;
        // A shared default log is ambiguous when multiple Java clients are running.
        if(Process.GetProcessesByName("javaw").Length!=1)return false;
        var path=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),@".minecraft\logs\latest.log");
        if(!File.Exists(path)||File.GetLastWriteTimeUtc(path)<process.StartTime.ToUniversalTime())return false;
        using(var f=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete)){
            f.Seek(Math.Max(0,f.Length-262144),SeekOrigin.Begin);using(var r=new StreamReader(f)){
                var log=r.ReadToEnd();int start=log.LastIndexOf("Starting integrated minecraft server",StringComparison.OrdinalIgnoreCase);
                return start>=0 && new[]{"Connecting to ","Stopping server","Started serving on ","Local game hosted on port"}.All(s=>log.LastIndexOf(s,StringComparison.OrdinalIgnoreCase)<start);
            }
        }
    }
    static bool? Selected(AutomationElement el){
        object pattern;if(el.Current.ControlType==ControlType.TabItem&&el.TryGetCurrentPattern(SelectionItemPattern.Pattern,out pattern))return ((SelectionItemPattern)pattern).Current.IsSelected;return null;
    }
    static void CloseOtherTab(string title){
        var root=AutomationElement.FromHandle(bound);
        var tabs=root.FindAll(TreeScope.Descendants,new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.TabItem)).Cast<AutomationElement>().Where(e=>!e.Current.IsOffscreen).ToArray();
        if(tabs.Count(t=>Selected(t)==true)!=1)throw new Exception("Cannot identify the active tab.");
        var match=tabs.Where(t=>t.Current.Name==title&&Selected(t)==false).ToArray();if(match.Length!=1)throw new Exception("Specify a unique inactive tab.");
        var buttons=match[0].FindAll(TreeScope.Descendants,new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Button)).Cast<AutomationElement>()
            .Where(b=>b.Current.IsEnabled&&new[]{"close","close tab","fechar","fechar separador"}.Contains(b.Current.Name.ToLowerInvariant())).ToArray();
        if(buttons.Length!=1)throw new Exception("The browser does not expose a unique close button for this tab.");
        var r=buttons[0].Current.BoundingRectangle;Guide.Outline(new System.Drawing.Rectangle((int)r.X,(int)r.Y,(int)r.Width,(int)r.Height),buttons[0].Current.Name,"mouse");Guide.Glide((int)(r.Left+r.Width/2),(int)(r.Top+r.Height/2));Delay(35);Check();if(Selected(match[0])!=false)throw new Exception("The active tab changed.");ClickScreenPoint(bound,(int)(r.Left+r.Width/2),(int)(r.Top+r.Height/2));
    }
    static object[] Tree(){
        try{
            var root=AutomationElement.FromHandle(bound);var types=new[]{ControlType.Edit,ControlType.Button,ControlType.Hyperlink,ControlType.Text,ControlType.ListItem,ControlType.TabItem,ControlType.Document};System.Drawing.Rectangle client;var origin=new Point();if(!GetClientRect(bound,out client)||!ClientToScreen(bound,ref origin))return new object[0];
            return root.FindAll(TreeScope.Descendants,new OrCondition(types.Select(t=>(Condition)new PropertyCondition(AutomationElement.ControlTypeProperty,t)).ToArray())).Cast<AutomationElement>()
            .Where(e=>!e.Current.IsOffscreen&&!e.Current.IsPassword&&e.Current.IsEnabled&&!String.IsNullOrWhiteSpace(e.Current.Name)).Take(100)
            .Select(e=>{var r=e.Current.BoundingRectangle;return (object)new{name=e.Current.Name.Substring(0,Math.Min(160,e.Current.Name.Length)),role=e.Current.ControlType.ProgrammaticName,focused=e.Current.HasKeyboardFocus,selected=Selected(e),x=r.IsEmpty?-1:Math.Max(0,Math.Min(1000,(int)((r.X-origin.x)*1000/client.Width))),y=r.IsEmpty?-1:Math.Max(0,Math.Min(1000,(int)((r.Y-origin.y)*1000/client.Height))),w=r.IsEmpty?0:Math.Max(0,Math.Min(1000,(int)(r.Width*1000/client.Width))),h=r.IsEmpty?0:Math.Max(0,Math.Min(1000,(int)(r.Height*1000/client.Height)))};}).ToArray();
        }catch(InvalidOperationException){return new object[0];}
    }
    static string BrowserAddress(){
        var process=ProcessName().ToLowerInvariant();
        if(!new[]{"chrome","msedge","opera","brave","vivaldi","firefox"}.Contains(process))return "";
        try{
            var root=AutomationElement.FromHandle(bound);
            foreach(string id in new[]{"addressEditBox","urlbar-input","view_1022"}){
                var el=root.FindFirst(TreeScope.Descendants,new PropertyCondition(AutomationElement.AutomationIdProperty,id));
                object pattern;
                if(el==null||el.Current.IsPassword||!el.TryGetCurrentPattern(ValuePattern.Pattern,out pattern))continue;
                Uri url;var value=((ValuePattern)pattern).Current.Value;
                if(Uri.TryCreate(value,UriKind.Absolute,out url)&&(url.Scheme=="https"||url.Scheme=="http")&&url.UserInfo.Length==0)
                    return url.GetLeftPart(UriPartial.Path);
            }
        }catch(InvalidOperationException){}catch(UnauthorizedAccessException){}
        return "";
    }
    internal static void ActiveContext(){
        bound=Destination.VisibleTaskWindow();
        Output(new{title=Title(),process=ProcessName(),window=WindowToken(),url=BrowserAddress()});
    }
    static void Snapshot(){
        Check();Rectangle client;if(!GetClientRect(bound,out client)||client.Width<=0||client.Height<=0||client.Width>10000||client.Height>10000)throw new Exception("Window is unavailable.");
        using(var raw=new Bitmap(client.Width,client.Height))using(var g=Graphics.FromImage(raw)){
            var dc=g.GetHdc();bool ok;try{ok=PrintWindow(bound,dc,3);}finally{g.ReleaseHdc(dc);}
            if(!ok)throw new Exception("This window declined capture.");
            int w=Math.Min(1024,raw.Width);using(var bmp=new Bitmap(raw,w,Math.Max(1,w*raw.Height/raw.Width)))using(var stream=new MemoryStream()){
                bmp.Save(stream,ImageFormat.Jpeg);var tree=Tree();var playback=PlaybackInfo();Check();Output(new{title=Title(),window=WindowToken(),process=ProcessName(),foreground=GetForegroundWindow()==bound,url=BrowserAddress(),controls=tree,playback,image=Convert.ToBase64String(stream.ToArray()),width=raw.Width,height=raw.Height});
            }
        }
    }
    static Point Position(int x,int y,int width,int height){
        Rectangle area;var pt=new Point();if(!GetClientRect(bound,out area)||area.Width!=width||area.Height!=height||!ClientToScreen(bound,ref pt)||x<0||x>1000||y<0||y>1000)throw new Exception("Window geometry changed.");
        pt.x+=(width-1)*x/1000;pt.y+=(height-1)*y/1000;
        if(GetAncestor(WindowFromPoint(pt),2)!=bound)throw new Exception("Target is covered.");return pt;
    }
    static void Aim(Point pt){
        Guide.Outline(new System.Drawing.Rectangle(pt.x-20,pt.y-14,40,28),"Click target","mouse");Guide.Glide(pt.x,pt.y);Delay(80);Check();if(GetAncestor(WindowFromPoint(pt),2)!=bound||!SetCursorPos(pt.x,pt.y))throw new Exception("Target moved.");
    }
    static void Press(int[] keys,int ms){var held=new List<int>();try{foreach(int k in keys){Check();Send(new[]{Key(k,false)});held.Add(k);}Delay(ms);}finally{held.Reverse();foreach(int k in held)Send(new[]{Key(k,true)});}}
    static bool InvokeUnique(string name,Action before=null){
        Check();var root=AutomationElement.FromHandle(bound);
        var matches=root.FindAll(TreeScope.Descendants,new PropertyCondition(AutomationElement.NameProperty,name,PropertyConditionFlags.IgnoreCase)).Cast<AutomationElement>()
            .Where(e=>e.Current.IsEnabled&&!e.Current.IsOffscreen&&!e.Current.IsPassword).Take(2).ToArray();
        if(matches.Length!=1)return false;
        var el=matches[0];var rect=el.Current.BoundingRectangle;
        System.Windows.Point point;if(!el.TryGetClickablePoint(out point))return false;
        if(!rect.IsEmpty)Guide.Outline(new System.Drawing.Rectangle((int)rect.X,(int)rect.Y,(int)rect.Width,(int)rect.Height),name,"mouse");
        Guide.Glide((int)point.X,(int)point.Y);Delay(35);Check();if(before!=null)before();
        ClickScreenPoint(bound,(int)point.X,(int)point.Y);return true;
    }
    static void VerifyDraft(string recipient,string text){
        var field=AutomationElement.FocusedElement;if(field==null||field.Current.ProcessId!=AutomationElement.FromHandle(bound).Current.ProcessId||field.Current.IsPassword)throw new Exception("Cannot verify the focused composer.");
        var label=field.Current.Name.Trim();if(!new[]{"Message @"+recipient,"Message "+recipient}.Any(s=>s.Equals(label,StringComparison.OrdinalIgnoreCase)))throw new Exception("Cannot confirm the recipient from the focused message field.");
        object v;string draft=null;if(field.TryGetCurrentPattern(ValuePattern.Pattern,out v))draft=((ValuePattern)v).Current.Value;
        else if(field.TryGetCurrentPattern(TextPattern.Pattern,out v))draft=((TextPattern)v).DocumentRange.GetText(-1);
        if(draft==null||draft.TrimEnd('\r','\n')!=text)throw new Exception("The draft differs from the approved text.");
    }
    public static void Agent(string op,string target,string json,string path){
        lease=path;Check(false);var arg=Serializer.Deserialize<Dictionary<string,object>>(json);Guide.Configure(arg);if(arg.ContainsKey("step"))Guide.Step(Convert.ToInt32(arg["step"]));
        Func<string,string> str=k=>arg.ContainsKey(k)?Convert.ToString(arg[k]):"";
        Func<string,int> num=k=>Convert.ToInt32(arg[k]);
        if(op=="bind"){
            var requestedWindow=arg.ContainsKey("window")?Convert.ToString(arg["window"]):target;
            bound=requestedWindow=="active"?Destination.VisibleTaskWindow():Destination.FindWindowForCommand(requestedWindow.Equals("Minecraft",StringComparison.OrdinalIgnoreCase)?"javaw":requestedWindow,str("task"));
            if(bound==IntPtr.Zero||ProcessName().Equals("moon",StringComparison.OrdinalIgnoreCase))throw new Exception("Name the app to use.");
            if(new[]{"cmd","powershell","pwsh","windowsterminal","regedit","mmc","wscript","cscript"}.Contains(ProcessName().ToLowerInvariant()))throw new Exception("Shell or system administration requires a manual handoff.");
            if(!DisplayControl.Front(bound))throw new Exception("Bring "+target+" to the front and retry.");Check();Output(new{window=WindowToken(),title=Title(),process=ProcessName()});return;
        }
        bound=DisplayControl.Resolve(target);
        if(op!="resume"&&GetForegroundWindow()!=bound&&!DisplayControl.Front(bound))throw new Exception("Could not re-focus the bound target window.");
        if(op=="resume"){if(new[]{"cmd","powershell","pwsh","windowsterminal","regedit","mmc","wscript","cscript"}.Contains(ProcessName().ToLowerInvariant()))throw new Exception("Shell or system administration requires a manual handoff.");
            if(!DisplayControl.Front(bound))throw new Exception("Cannot resume this window.");Check();return;}
        Check();if(op=="observe"){Snapshot();return;}
        if(op=="wait"){Delay(Math.Min(1500,Math.Max(50,num("ms"))));return;}
        var process=ProcessName().ToLowerInvariant();if(process.Contains("roblox")||Title().Equals("Roblox",StringComparison.OrdinalIgnoreCase))throw new Exception("Roblox observation only. Gameplay input is disabled.");
        bool game=process=="javaw"||process=="java";if(game&&(!LocalWorld()||!(op=="hold"||op=="holdMouse")))throw new Exception("Minecraft input requires a verified private single-player world.");
        if(op=="item-list"||op=="item-activate"||op=="item-search"){ScreenItems(op,arg);return;}
        if(op=="hold"||op=="holdMouse"){
            if(!game||!LocalWorld())throw new Exception("Single-player Minecraft only.");
            int ms=num("ms");if(ms<50||ms>2500)throw new Exception("Invalid hold duration.");
            if(op=="hold"){if(str("key")!="W")throw new Exception("Unsupported movement key.");Press(new[]{87},ms);}
            else{var p=System.Windows.Forms.Cursor.Position;var pt=new Point{x=p.X,y=p.Y};if(GetAncestor(WindowFromPoint(pt),2)!=bound)throw new Exception("Aim inside Minecraft.");Guide.Target(pt.x,pt.y);try{Check();Send(new[]{MouseEvent(2)});Delay(ms);}finally{Send(new[]{MouseEvent(4)});}}return;
        }
        if(op=="send"){if(process!="discord")throw new Exception("Unsupported message composer.");VerifyDraft(str("recipient"),str("text"));Action guard=()=>VerifyDraft(str("recipient"),str("text"));if(!InvokeUnique("Send Message",guard)&&!InvokeUnique("Send",guard)){VerifyDraft(str("recipient"),str("text"));Press(new[]{13},55);}Output(Guide.Last());return;}
        if(op=="key"){var chords=new Dictionary<string,int[]>{{"Ctrl+K",new[]{17,75}},{"Ctrl+L",new[]{17,76}},{"Ctrl+Tab",new[]{17,9}},{"Ctrl+W",new[]{17,87}},{"Tab",new[]{9}},{"Down",new[]{40}},{"Enter",new[]{13}}};if(!chords.ContainsKey(str("key")))throw new Exception("Unsupported shortcut.");if(process=="discord"&&str("key")=="Ctrl+K"&&InvokeUnique("Find or start a conversation"))return;Press(chords[str("key")],50);return;}
        if(op=="type"){var text=str("text");if(text.Length==0||text.Length>1000||text.Any(char.IsControl))throw new Exception("Type one line at a time.");
            var field=AutomationElement.FocusedElement;bool secret=false;System.Windows.Rect fieldRect=System.Windows.Rect.Empty;try{secret=field==null||field.Current.IsPassword||field.Current.IsOffscreen;fieldRect=field==null?System.Windows.Rect.Empty:field.Current.BoundingRectangle;if(fieldRect.IsEmpty)secret=true;}catch{secret=true;}if(!fieldRect.IsEmpty)Guide.Outline(new System.Drawing.Rectangle((int)fieldRect.X,(int)fieldRect.Y,(int)fieldRect.Width,(int)fieldRect.Height),secret?"Protected field":"Text field","keyboard");
            Guide.Mark(fieldRect.IsEmpty?System.Windows.Forms.Cursor.Position.X:(int)(fieldRect.X+fieldRect.Width/2),fieldRect.IsEmpty?System.Windows.Forms.Cursor.Position.Y:(int)(fieldRect.Y+fieldRect.Height/2),"type","keyboard",secret?"•••":text.Substring(0,Math.Min(12,text.Length)));
            foreach(char c in text){Check();Send(new[]{new Input{type=1,data=new Payload{key=new Keyboard{scan=c,flags=4}}},new Input{type=1,data=new Payload{key=new Keyboard{scan=c,flags=6}}}});Delay(12);}Output(Guide.Last());return;}
        if(op=="closeOtherTab"){if(!new[]{"chrome","msedge","opera","firefox","brave"}.Contains(process))throw new Exception("Select a browser.");CloseOtherTab(str("name"));Output(Guide.Last());return;}
        if(op=="navigate"){
            Uri url;if(!new[]{"chrome","msedge","opera","brave","firefox"}.Contains(process)||!Uri.TryCreate(str("url"),UriKind.Absolute,out url)||!(url.Scheme=="https"||url.Scheme=="http")||url.UserInfo.Length!=0)throw new Exception("Use an explicit HTTP or HTTPS URL in a browser.");
            Press(new[]{17,76},50);Delay(70);
            var address=AutomationElement.FocusedElement;System.Windows.Rect addressRect=System.Windows.Rect.Empty;try{if(address!=null&&!address.Current.IsPassword)addressRect=address.Current.BoundingRectangle;}catch{}if(!addressRect.IsEmpty){var rect=new System.Drawing.Rectangle((int)addressRect.X,(int)addressRect.Y,(int)addressRect.Width,(int)addressRect.Height);Guide.Outline(rect,"Address bar","keyboard");Guide.Glide((int)(addressRect.X+addressRect.Width/2),(int)(addressRect.Y+addressRect.Height/2));Guide.Mark((int)(addressRect.X+addressRect.Width/2),(int)(addressRect.Y+addressRect.Height/2),"type","keyboard",url.Host);}
            foreach(char c in url.AbsoluteUri){Check();Send(new[]{new Input{type=1,data=new Payload{key=new Keyboard{scan=c,flags=4}}},new Input{type=1,data=new Payload{key=new Keyboard{scan=c,flags=6}}}});}
            Press(new[]{13},45);Output(Guide.Last());return;
        }
        if(op=="clipboardRead"){var text=Clipboard.GetText();Output(new{text=text.Substring(0,Math.Min(text.Length,1800))});return;}
        if(op=="clipboard"){Clipboard.SetText(str("text"));return;}
        if(op=="media"){string action=str("action");if(!new[]{"pause","resume","next","previous"}.Contains(action))throw new Exception("Invalid media command.");Desktop.Media(action,process);return;}
        if(op=="volume"){Press(new[]{str("direction")=="up"?175:174},45);return;}
        if(op=="control"){if(!InvokeUnique(str("name")))throw new Exception("Cannot click a unique visible control.");Output(Guide.Last());return;}
        if(!new[]{"click","context","move","drag","scroll"}.Contains(op))throw new Exception("Unknown tool.");
        var point=Position(num("x"),num("y"),num("width"),num("height"));Aim(point);Check();
        if(op=="move")return;
        if(op=="scroll"){int ticks=Math.Max(-3,Math.Min(3,num("ticks")));Send(new[]{MouseEvent(0x800,ticks*120)});Output(Guide.Mark(point.x,point.y,"scroll","mouse",ticks>0?"Scroll up":"Scroll down"));return;}
        try{Send(new[]{MouseEvent(op=="context"?8u:2u)});if(op=="drag"){var end=Position(num("endX"),num("endY"),num("width"),num("height"));for(int i=1;i<=12;i++){Delay(15);var mid=new Point{x=point.x+(end.x-point.x)*i/12,y=point.y+(end.y-point.y)*i/12};if(GetAncestor(WindowFromPoint(mid),2)!=bound)throw new Exception("Drag left the target.");SetCursorPos(mid.x,mid.y);}Output(Guide.Mark(point.x,point.y,"drag","mouse","Drag",end.x,end.y));}else{Delay(50);Output(Guide.Mark(point.x,point.y,op=="context"?"right":"click","mouse",op=="context"?"Right click":"Click"));}}
        finally{Send(new[]{MouseEvent(op=="context"?16u:4u)});}
    }
}
