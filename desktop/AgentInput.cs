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
        if(!File.Exists(lease)||DateTime.UtcNow-File.GetLastWriteTimeUtc(lease)>TimeSpan.FromMinutes(3)||GetAsyncKeyState(27)<0||(GetAsyncKeyState(17)<0&&GetAsyncKeyState(18)<0&&GetAsyncKeyState(8)<0))throw new Exception("Task stopped.");
        if(focus&&GetForegroundWindow()!=bound&&!DisplayControl.Front(bound))throw new Exception("Could not bring the bound app forward automatically. The task is still active; press Esc or Stop to cancel.");
    }
    static void Delay(int ms){for(int t=0;t<ms;t+=12){Check();Thread.Sleep(Math.Min(12,ms-t));}}
    static void CheckHeldInput(){
        Check(false);
        if(GetForegroundWindow()!=bound)throw new Exception("Focus changed while input was held.");
    }
    static void HeldDelay(int ms){for(int t=0;t<ms;t+=12){CheckHeldInput();Thread.Sleep(Math.Min(12,ms-t));}}
    static Input Key(int vk,bool up){return new Input{type=1,data=new Payload{key=new Keyboard{vk=(ushort)vk,flags=up?2u:0u}}};}
    static Input MouseEvent(uint flags,int data=0){return new Input{data=new Payload{mouse=new Mouse{flags=flags,data=unchecked((uint)data)}}};}
    static readonly JavaScriptSerializer Serializer=new JavaScriptSerializer{MaxJsonLength=3000000};
    static string Title(){return AutomationElement.FromHandle(bound).Current.Name;}
    static string WindowToken(){return DisplayControl.WindowToken(bound);}
    static string ProcessName(){return DisplayControl.WindowProcessName(bound);}
    static void BrowserContext(string target,Dictionary<string,object> args){
        object rawBefore;
        var before=args.TryGetValue("before",out rawBefore)?Serializer.Deserialize<Destination.BrowserTabEvidence[]>(Serializer.Serialize(rawBefore)):null;
        if(before!=null&&before.Length>8)throw new Exception("Invalid browser snapshot.");
        var site=args.ContainsKey("siteUrl")?Convert.ToString(args["siteUrl"]):"";
        var after=Destination.CaptureOperaGxTabs(site,target,before,window=>{
            bound=window;
            return ItemBrowserAddress(true,true);
        },()=>Check(false));
        if(before==null)Output(new{windows=after});
        else Output(Destination.ResolveBrowserHandoff(target,site,before,after));
    }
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
    // A long Discord chat fills the list before its message box, direct messages and newest messages.
    static IEnumerable<AutomationElement> Limit(this IEnumerable<AutomationElement> found,string process){
        if(!process.Equals("discord",StringComparison.OrdinalIgnoreCase))return found.Take(100);
        var all=found.ToArray();if(all.Length<=100)return all;
        var first=all.Where(e=>e.Current.ControlType==ControlType.Edit).Take(10)
            .Concat(all.Where(e=>e.Current.ControlType==ControlType.Hyperlink).Take(40)).ToArray();
        return first.Concat(all.Take(60).Except(first)).Concat(all.Skip(Math.Max(60,all.Length-40)).Except(first)).ToArray();
    }
    static object[] Tree(){
        try{
            var root=AutomationElement.FromHandle(bound);var types=new[]{ControlType.Edit,ControlType.Button,ControlType.Hyperlink,ControlType.Text,ControlType.ListItem,ControlType.TabItem,ControlType.Document};System.Drawing.Rectangle client;var origin=new Point();if(!GetClientRect(bound,out client)||!ClientToScreen(bound,ref origin))return new object[0];
            return root.FindAll(TreeScope.Descendants,new OrCondition(types.Select(t=>(Condition)new PropertyCondition(AutomationElement.ControlTypeProperty,t)).ToArray())).Cast<AutomationElement>()
            .Where(e=>!e.Current.IsOffscreen&&!e.Current.IsPassword&&e.Current.IsEnabled&&!String.IsNullOrWhiteSpace(e.Current.Name)).Limit(ProcessName())
            .Select(e=>{var r=e.Current.BoundingRectangle;return (object)new{name=e.Current.Name.Substring(0,Math.Min(160,e.Current.Name.Length)),role=e.Current.ControlType.ProgrammaticName,focused=e.Current.HasKeyboardFocus,selected=Selected(e),x=r.IsEmpty?-1:Math.Max(0,Math.Min(1000,(int)((r.X-origin.x)*1000/client.Width))),y=r.IsEmpty?-1:Math.Max(0,Math.Min(1000,(int)((r.Y-origin.y)*1000/client.Height))),w=r.IsEmpty?0:Math.Max(0,Math.Min(1000,(int)(r.Width*1000/client.Width))),h=r.IsEmpty?0:Math.Max(0,Math.Min(1000,(int)(r.Height*1000/client.Height)))};}).ToArray();
        }catch(InvalidOperationException){return new object[0];}
    }
    static string BrowserAddress(bool includeQuery=false){
        var process=ProcessName().ToLowerInvariant();
        if(!new[]{"chrome","msedge","opera","brave","vivaldi","firefox"}.Contains(process))return "";
        try{
            var root=AutomationElement.FromHandle(bound);
            foreach(string id in new[]{"addressEditBox","urlbar-input","view_1022"}){
                var el=root.FindFirst(TreeScope.Descendants,new PropertyCondition(AutomationElement.AutomationIdProperty,id));
                object pattern;
                if(el==null||el.Current.IsPassword||!el.TryGetCurrentPattern(ValuePattern.Pattern,out pattern))continue;
                Uri url;var value=((ValuePattern)pattern).Current.Value;
                if(includeQuery&&System.Text.RegularExpressions.Regex.IsMatch(value??"",@"^[\p{L}\d-]+(?:\.[\p{L}\d-]+)+(?::\d+)?(?:[/?#][^\s]*)?$"))
                    value="https://"+value;
                if(Uri.TryCreate(value,UriKind.Absolute,out url)&&(url.Scheme=="https"||url.Scheme=="http")&&url.UserInfo.Length==0)
                    return includeQuery?url.AbsoluteUri:url.GetLeftPart(UriPartial.Path);
            }
        }catch(InvalidOperationException){}catch(UnauthorizedAccessException){}
        return "";
    }
    internal static bool MatchesBrowserQuery(Uri current,Uri requested){
        if(requested.Query.Length==0||current.Query==requested.Query)return true;
        // Only YouTube result URLs use form encoding here. Split before decoding
        // so an encoded ampersand or literal plus stays part of the song title.
        if(requested.AbsolutePath!="/results"||
           (requested.Host!="www.youtube.com"&&requested.Host!="youtube.com"))return false;
        Func<string,string> decode=value=>Uri.UnescapeDataString(value.Replace("+"," "));
        var wanted=requested.Query.Substring(1).Split('&');
        var actual=current.Query.TrimStart('?').Split('&');
        if(actual.Length!=wanted.Length)return false;
        var seen=new HashSet<string>();
        foreach(var pair in wanted){
            int at=pair.IndexOf('=');
            if(at<1)return false;
            string key=pair.Substring(0,at);
            if((key!="search_query"&&key!="sp")||!seen.Add(key))return false;
            if(!actual.Any(p=>p.StartsWith(key+"=",StringComparison.Ordinal)&&
                decode(p.Substring(at+1))==decode(pair.Substring(at+1))))return false;
        }
        return seen.Contains("search_query");
    }
    internal static bool BrowserAt(IntPtr window,Uri requested){
        var saved=bound;bound=window;
        try{
            // Restrict YouTube address lookup to browser chrome, skipping the page and tab trees.
            bool youtube=requested.Host=="www.youtube.com"||requested.Host=="youtube.com";
            var address=youtube?ItemBrowserAddress(false,true,standaloneBrowse:lease==null):"";
            if(String.IsNullOrEmpty(address))address=BrowserAddress(true);
            Uri current;
            if(Uri.TryCreate(address,UriKind.Absolute,out current)){
                var actual=current.Host.StartsWith("www.",StringComparison.OrdinalIgnoreCase)?current.Host.Substring(4):current.Host;
                var expected=requested.Host.StartsWith("www.",StringComparison.OrdinalIgnoreCase)?requested.Host.Substring(4):requested.Host;
                if(!actual.Equals(expected,StringComparison.OrdinalIgnoreCase))return false;
                if(requested.AbsolutePath!="/"&&!current.AbsolutePath.TrimEnd('/').Equals(requested.AbsolutePath.TrimEnd('/'),StringComparison.Ordinal))return false;
                if(!MatchesBrowserQuery(current,requested))return false;
                if(requested.Fragment.Length!=0&&current.Fragment!=requested.Fragment)return false;
                return true;
            }
            if(requested.AbsolutePath!="/"||requested.Query.Length!=0||requested.Fragment.Length!=0)return false;
            string site;
            switch(requested.Host.ToLowerInvariant()){
                case "www.youtube.com":case "youtube.com":site="YouTube";break;
                case "music.youtube.com":site="YouTube Music";break;
                case "www.netflix.com":case "netflix.com":site="Netflix";break;
                case "www.instagram.com":case "instagram.com":site="Instagram";break;
                default:return false;
            }
            var title=System.Text.RegularExpressions.Regex.Replace(Destination.WindowCaption(window),@"\s*[-–—]\s*Opera(?: GX)?\s*$","",System.Text.RegularExpressions.RegexOptions.IgnoreCase);
            return title.Equals(site,StringComparison.OrdinalIgnoreCase)||
                new[]{" - "," – "," — "," · "," | "}.Any(separator=>title.EndsWith(separator+site,StringComparison.OrdinalIgnoreCase));
        }catch(InvalidOperationException){return false;}catch(UnauthorizedAccessException){return false;}
        finally{bound=saved;}
    }
    internal static void NavigateBrowserInNewTab(IntPtr window,Uri address){
        ConfirmNavigationFocus(window);
        Send(new[]{Key(17,false),Key(84,false),Key(84,true),Key(17,true)});
        var targetProcess=AutomationElement.FromHandle(window).Current.ProcessId;
        var focusWait=Stopwatch.StartNew();
        bool addressFocused=false;
        // The new tab focuses the address bar after its UI finishes opening.
        do{
            Thread.Sleep(100);
            ConfirmNavigationFocus(window);
            try{
                var field=AutomationElement.FocusedElement;
                if(field!=null){
                    var state=field.Current;
                    addressFocused=state.HasKeyboardFocus&&state.ControlType==ControlType.Edit&&
                        !state.IsPassword&&state.ProcessId==targetProcess;
                }
            }catch(ElementNotAvailableException){}
        }while(!addressFocused&&focusWait.ElapsedMilliseconds<1000);
        if(!addressFocused)throw new Exception("I couldn’t verify the new tab’s address bar. No address was typed.");

        var events=new List<Input>();
        foreach(char c in address.AbsoluteUri){
            events.Add(new Input{type=1,data=new Payload{key=new Keyboard{scan=c,flags=4}}});
            events.Add(new Input{type=1,data=new Payload{key=new Keyboard{scan=c,flags=6}}});
        }
        events.Add(Key(13,false));events.Add(Key(13,true));
        ConfirmNavigationFocus(window);
        Send(events.ToArray());
    }
    static void ConfirmNavigationFocus(IntPtr window){
        DisplayControl.CheckBrowseStop();
        if(lease!=null)Check(false);
        if(GetForegroundWindow()!=window)throw new Exception("Browser focus changed. I stopped before sending more keyboard input.");
    }
    static string[] VisibleText(){
        try{
            var root=AutomationElement.FromHandle(bound);var types=new[]{ControlType.Text,ControlType.ListItem,ControlType.Document,ControlType.Hyperlink,ControlType.TabItem};
            return root.FindAll(TreeScope.Descendants,new OrCondition(types.Select(t=>(Condition)new PropertyCondition(AutomationElement.ControlTypeProperty,t)).ToArray())).Cast<AutomationElement>()
                .Where(e=>!e.Current.IsOffscreen&&!e.Current.IsPassword&&!String.IsNullOrWhiteSpace(e.Current.Name)).Select(e=>{var name=e.Current.Name.Trim();return name.Substring(0,Math.Min(240,name.Length));}).Distinct(StringComparer.Ordinal).Take(120).ToArray();
        }catch(InvalidOperationException){return new string[0];}catch(UnauthorizedAccessException){return new string[0];}
    }
    static object AwaySend(string recipient,string text){
        if(!ProcessName().StartsWith("discord",StringComparison.OrdinalIgnoreCase))throw new Exception("Away Chat is limited to the Discord desktop app.");
        if(String.IsNullOrWhiteSpace(recipient)||recipient.Length>80||recipient.Any(Char.IsControl)||String.IsNullOrWhiteSpace(text)||text.Length>500||text.Any(Char.IsControl))throw new Exception("Invalid Away reply.");
        var root=AutomationElement.FromHandle(bound);
        var fields=root.FindAll(TreeScope.Descendants,new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Edit)).Cast<AutomationElement>()
            .Where(e=>e.Current.IsEnabled&&!e.Current.IsOffscreen&&!e.Current.IsPassword&&(e.Current.Name.Equals("Message @"+recipient,StringComparison.OrdinalIgnoreCase)||e.Current.Name.Equals("Message "+recipient,StringComparison.OrdinalIgnoreCase))).Take(2).ToArray();
        if(fields.Length!=1)throw new Exception("I cannot verify a unique one-to-one composer for the allowed Discord contact.");
        Check(false);
        object pattern;if(!fields[0].TryGetCurrentPattern(ValuePattern.Pattern,out pattern))throw new Exception("Discord did not expose a safe text-entry control.");
        var field=(ValuePattern)pattern;field.SetValue(text);if(field.Current.Value!=text)throw new Exception("The reply draft did not match the reviewed text.");
        var rect=fields[0].Current.BoundingRectangle;if(!rect.IsEmpty){Guide.Outline(new System.Drawing.Rectangle((int)rect.X,(int)rect.Y,(int)rect.Width,(int)rect.Height),"Discord reply draft","UI");Guide.Glide((int)(rect.X+rect.Width/2),(int)(rect.Y+rect.Height/2));}
        Guide.Mark(rect.IsEmpty?0:(int)(rect.X+rect.Width/2),rect.IsEmpty?0:(int)(rect.Y+rect.Height/2),"type","UI",text.Substring(0,Math.Min(12,text.Length)));
        var buttons=root.FindAll(TreeScope.Descendants,new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Button)).Cast<AutomationElement>()
            .Where(e=>e.Current.IsEnabled&&!e.Current.IsOffscreen&&(e.Current.Name.Equals("Send Message",StringComparison.OrdinalIgnoreCase)||e.Current.Name.Equals("Send",StringComparison.OrdinalIgnoreCase))).Take(2).ToArray();
        if(buttons.Length!=1)throw new Exception("Discord did not expose one unambiguous Send button; the reply was left as a draft.");
        var buttonRect=buttons[0].Current.BoundingRectangle;if(!buttonRect.IsEmpty)Guide.Outline(new System.Drawing.Rectangle((int)buttonRect.X,(int)buttonRect.Y,(int)buttonRect.Width,(int)buttonRect.Height),"Send","UI");
        Guide.Glide(buttonRect.IsEmpty?0:(int)(buttonRect.X+buttonRect.Width/2),buttonRect.IsEmpty?0:(int)(buttonRect.Y+buttonRect.Height/2));
        var before=VisibleText();Check(false);
        object invoke;if(!buttons[0].TryGetCurrentPattern(InvokePattern.Pattern,out invoke))throw new Exception("Discord's Send button cannot be invoked through UI Automation; the reply was left as a draft.");
        ((InvokePattern)invoke).Invoke();Thread.Sleep(160);
        var after=VisibleText();var sent=after.Any(line=>line.IndexOf(text,StringComparison.Ordinal)>=0&&!before.Contains(line));
        return new{sent=true,verified=sent,recipient,marker=Guide.Mark(buttonRect.IsEmpty?0:(int)(buttonRect.X+buttonRect.Width/2),buttonRect.IsEmpty?0:(int)(buttonRect.Y+buttonRect.Height/2),"click","UI","Send")};
    }
    internal static void ActiveContext(){
        bound=Destination.VisibleTaskWindow();
        Output(new{title=Title(),process=ProcessName(),window=WindowToken(),url=BrowserAddress()});
    }
    static void Snapshot(Dictionary<string,object> args){
        Check();
        var process=ProcessName();
        bool browser=IsItemBrowser(process),page=browser&&Flag(args,"page"),narrow=page||Flag(args,"narrow");
        for(int attempt=0;attempt<2;attempt++){
            Check();
            var client=TaskClient(bound);
            var viewport=new Rectangle(0,0,client.Width,client.Height);
            var content=browser?TaskPageCrop(viewport,args):viewport;
            var region=page?content:viewport;
            var title=Destination.WindowCaption(bound);
            string capture;
            using(var raw=TaskClientCapture(client,browser,out capture,content)){
                var engine=page&&!Flag(args,"skipOcr")?ThumbnailOcrEngine(ItemLanguage(args)):null;
                var pageLines=engine!=null?ReadPageLines(raw,region,engine):null;
                var image=EncodeCapture(raw,region,page?1600:1280,82);
                var tree=narrow?new object[0]:Tree();
                var playback=narrow?null:PlaybackInfo();
                var address=narrow?"":BrowserAddress();
                Check(false);
                if(GetForegroundWindow()!=bound)
                    throw new Exception("The target window changed while I read it.");
                var currentClient=TaskClient(bound);
                var currentTitle=Destination.WindowCaption(bound);
                if(currentClient!=client||currentTitle!=title){
                    if(attempt==0){Thread.Sleep(150);continue;}
                    throw new Exception("The target window changed while I read it.");
                }
                Output(new{title,window=WindowToken(),process,foreground=true,url=address,controls=tree,playback,image,
                    width=client.Width,height=client.Height,capture,pageBox=page?CaptureBox(region):null,pageLines,localOcr=engine!=null});
                return;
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
    static void Press(int[] keys,int ms){
        Check();
        var held=new List<int>();
        try{
            foreach(int k in keys){CheckHeldInput();Send(new[]{Key(k,false)});held.Add(k);}
            HeldDelay(ms);
        }finally{
            held.Reverse();
            if(held.Count>0)Send(held.Select(k=>Key(k,true)).ToArray());
        }
    }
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
    static bool InvokeDiscordSend(Action before){
        Check();var root=AutomationElement.FromHandle(bound);var field=AutomationElement.FocusedElement;
        if(field==null||field.Current.ProcessId!=root.Current.ProcessId||field.Current.IsPassword)throw new Exception("Cannot verify the focused composer.");
        var composer=field.Current.BoundingRectangle;if(composer.IsEmpty)return false;
        var names=new[]{"Send Message","Send","Send Now","Enviar mensagem","Enviar","Envoyer le message","Envoyer","Nachricht senden","Senden","Invia messaggio","Invia","Verzenden","Verstuur","Wyślij wiadomość","Wyślij","Отправить сообщение","Отправить","メッセージを送信","送信","发送消息","发送","傳送訊息","傳送","메시지 보내기","보내기"};
        var buttons=root.FindAll(TreeScope.Descendants,new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Button)).Cast<AutomationElement>()
            .Where(e=>e.Current.IsEnabled&&!e.Current.IsOffscreen&&!e.Current.IsPassword&&names.Contains(e.Current.Name.Trim(),StringComparer.OrdinalIgnoreCase))
            .Where(e=>{var r=e.Current.BoundingRectangle;if(r.IsEmpty)return false;var cx=r.Left+r.Width/2;var cy=r.Top+r.Height/2;
                return Math.Abs(cy-(composer.Top+composer.Height/2))<=Math.Max(42,composer.Height)&&cx>=composer.Left-24&&cx<=composer.Right+280;})
            .Take(2).ToArray();
        if(buttons.Length!=1)return false;
        var button=buttons[0];System.Windows.Point point;if(!button.TryGetClickablePoint(out point))return false;
        var rect=button.Current.BoundingRectangle;if(!rect.IsEmpty)Guide.Outline(new System.Drawing.Rectangle((int)rect.X,(int)rect.Y,(int)rect.Width,(int)rect.Height),button.Current.Name,"mouse");
        Guide.Glide((int)point.X,(int)point.Y);Delay(35);Check();before();
        ClickScreenPoint(bound,(int)point.X,(int)point.Y);return true;
    }
    static string ComposerDraft(string recipient){
        var field=AutomationElement.FocusedElement;if(field==null||field.Current.ProcessId!=AutomationElement.FromHandle(bound).Current.ProcessId||field.Current.IsPassword)throw new Exception("Cannot verify the focused composer.");
        var label=field.Current.Name.Trim();var name=recipient.Trim().TrimStart('@');if(!new[]{"Message @"+name,"Message "+name,"Conversar em @"+name,"Conversar em "+name,"Conversar com @"+name,"Conversar com "+name,"Mensagem para @"+name,"Mensagem para "+name,"Enviar mensagem para @"+name,"Enviar mensagem para "+name}.Any(s=>s.Equals(label,StringComparison.OrdinalIgnoreCase)))throw new Exception("Cannot confirm the recipient from the focused message field.");
        object v;string draft=null;if(field.TryGetCurrentPattern(ValuePattern.Pattern,out v))draft=((ValuePattern)v).Current.Value;
        else if(field.TryGetCurrentPattern(TextPattern.Pattern,out v))draft=((TextPattern)v).DocumentRange.GetText(-1);
        if(draft==null)return null;
        // Rich-text controls can append non-ASCII spacing characters to their
        // reported value even though the visible composer is empty.
        draft=draft.TrimEnd();
        // Discord may expose its empty placeholder through either UIA pattern.
        // Treat only exact known labels as empty; preserve any actual draft.
        var placeholderLabels=new[]{label,"Message @"+name,"Message "+name,"Conversar em @"+name,"Conversar em "+name,"Conversar com @"+name,"Conversar com "+name,"Mensagem para @"+name,"Mensagem para "+name,"Enviar mensagem para @"+name,"Enviar mensagem para "+name};
        if(ComposerText.IsEmpty(draft,placeholderLabels))return "";
        return draft;
    }
    static void VerifyDraft(string recipient,string text){
        if(ComposerDraft(recipient)!=text)throw new Exception("The draft differs from the approved text.");
    }
    // Returns what is left to type, so a repeated or interrupted step never doubles the message.
    static string RemainingDraft(string recipient,string text){
        var existing=ComposerDraft(recipient);
        if(existing==null)throw new Exception("Discord did not let me read its message box.");
        if(existing.Trim().Length==0)return text;
        if(!text.StartsWith(existing,StringComparison.Ordinal))throw new Exception("There is already other text in that message box. I left it alone. Please clear it first.");
        if(existing.Length<text.Length)Press(new[]{35},40);
        return text.Substring(existing.Length);
    }
    static void ConfirmDraft(string recipient,string text){
        for(int i=0;i<12&&ComposerDraft(recipient)!=text;i++)Delay(60);
        VerifyDraft(recipient,text);
    }
    public static void Agent(string op,string target,string json,string path){
        lease=path;Check(false);var arg=Serializer.Deserialize<Dictionary<string,object>>(json);Guide.Configure(arg);if(arg.ContainsKey("step"))Guide.Step(Convert.ToInt32(arg["step"]));
        bool away=arg.ContainsKey("away")&&Convert.ToBoolean(arg["away"]);
        Func<string,string> str=k=>arg.ContainsKey(k)?Convert.ToString(arg[k]):"";
        Func<string,int> num=k=>Convert.ToInt32(arg[k]);
        if(op=="bind"){
            var requestedWindow=arg.ContainsKey("window")?Convert.ToString(arg["window"]):target;
            bound=requestedWindow=="active"?Destination.VisibleTaskWindow():Destination.FindWindowForCommand(requestedWindow.Equals("Minecraft",StringComparison.OrdinalIgnoreCase)?"javaw":requestedWindow,str("task"),str("site"),str("displayHint"));
            if(bound==IntPtr.Zero||ProcessName().Equals("moon",StringComparison.OrdinalIgnoreCase))throw new Exception("Name the app to use.");
            if(new[]{"cmd","powershell","pwsh","windowsterminal","regedit","mmc","wscript","cscript"}.Contains(ProcessName().ToLowerInvariant()))throw new Exception("Shell or system administration requires a manual handoff.");
            if(away){Check(false);Output(new{window=WindowToken(),title=Title(),process=ProcessName(),foreground=GetForegroundWindow()==bound});return;}
            if(!DisplayControl.Front(bound))throw new Exception("I couldn't bring “"+Title()+"” forward automatically after retrying, so I did not act. Your request is still in the chat; you don't need to move the mouse or repeat it.");
            Check();var processName=ProcessName();
            var url=IsItemBrowser(processName)?ItemBrowserAddress(false):"";
            Check();Output(new{window=WindowToken(),title=Destination.WindowCaption(bound),process=processName,url});return;
        }
        if(op=="browser-context"&&!away){BrowserContext(target,arg);return;}
        bound=DisplayControl.Resolve(target);
        if(away&&op=="observe-text"){
            Check(false);var controls=Tree();Output(new{title=Title(),process=ProcessName(),window=WindowToken(),url=BrowserAddress(),foreground=GetForegroundWindow()==bound,pageText=VisibleText(),controls});return;
        }
        if(away&&op=="away-send"){Check(false);Output(AwaySend(str("recipient"),str("text")));return;}
        if(away)throw new Exception("Away mode only allows passive observation and approved Discord replies.");
        // A watch check must never bring the old tab forward over a new player.
        if(op=="item-list"&&Flag(arg,"watchProbe")){
            Check(false);
            if(GetForegroundWindow()!=bound||!IsItemBrowser(ProcessName())){
                Output(new{watchPending=true});return;
            }
            var caption=Destination.WindowCaption(bound);
            var address=ItemBrowserAddress(false,true);
            Uri page;
            if(!Uri.TryCreate(address,UriKind.Absolute,out page)||page.Scheme!="https"||
               (page.Host!="www.youtube.com"&&page.Host!="youtube.com"&&page.Host!="music.youtube.com")||
               page.AbsolutePath!="/watch"){
                Output(new{watchPending=true});return;
            }
            var media=PlaybackInfo();
            Check(false);
            if(GetForegroundWindow()!=bound||Destination.WindowCaption(bound)!=caption){
                Output(new{watchPending=true});return;
            }
            Output(new{watchProbe=true,window=WindowToken(),title=caption,url=address,playback=media});
            return;
        }
        if(op!="resume"&&GetForegroundWindow()!=bound&&!DisplayControl.Front(bound))throw new Exception("Could not re-focus the bound target window.");
        if(op=="resume"){if(new[]{"cmd","powershell","pwsh","windowsterminal","regedit","mmc","wscript","cscript"}.Contains(ProcessName().ToLowerInvariant()))throw new Exception("Shell or system administration requires a manual handoff.");
            if(!DisplayControl.Front(bound))throw new Exception("Cannot resume this window.");Check();return;}
        Check();if(op=="observe"){Snapshot(arg);return;}
        if(op=="wait"){Delay(Math.Min(1500,Math.Max(50,num("ms"))));return;}
        var process=ProcessName().ToLowerInvariant();if(process.Contains("roblox")||Destination.WindowCaption(bound).Equals("Roblox",StringComparison.OrdinalIgnoreCase))throw new Exception("Roblox observation only. Gameplay input is disabled.");
        bool game=process=="javaw"||process=="java";if(game&&(!LocalWorld()||!(op=="hold"||op=="holdMouse")))throw new Exception("Minecraft input requires a verified private single-player world.");
        if(op=="item-list"||op=="item-activate"||op=="item-search"||op=="item-ocr"){ScreenItems(op,arg);return;}
        if(op=="hold"||op=="holdMouse"){
            if(!game||!LocalWorld())throw new Exception("Single-player Minecraft only.");
            int ms=num("ms");if(ms<50||ms>2500)throw new Exception("Invalid hold duration.");
            if(op=="hold"){if(str("key")!="W")throw new Exception("Unsupported movement key.");Press(new[]{87},ms);}
            else{var p=System.Windows.Forms.Cursor.Position;var pt=new Point{x=p.X,y=p.Y};if(GetAncestor(WindowFromPoint(pt),2)!=bound)throw new Exception("Aim inside Minecraft.");Guide.Target(pt.x,pt.y);Check();try{Send(new[]{MouseEvent(2)});HeldDelay(ms);}finally{Send(new[]{MouseEvent(4)});}}return;
        }
        if(op=="send"){if(process!="discord")throw new Exception("Unsupported message composer.");VerifyDraft(str("recipient"),str("text"));Action guard=()=>VerifyDraft(str("recipient"),str("text"));if(!InvokeDiscordSend(guard)){VerifyDraft(str("recipient"),str("text"));Press(new[]{13},55);}Output(Guide.Last());return;}
        if(op=="key"){var chords=new Dictionary<string,int[]>{{"Ctrl+K",new[]{17,75}},{"Ctrl+L",new[]{17,76}},{"Ctrl+Tab",new[]{17,9}},{"Ctrl+W",new[]{17,87}},{"Tab",new[]{9}},{"Down",new[]{40}},{"Enter",new[]{13}}};if(!chords.ContainsKey(str("key")))throw new Exception("Unsupported shortcut.");if(process=="discord"&&str("key")=="Ctrl+K"&&InvokeUnique("Find or start a conversation"))return;Press(chords[str("key")],50);return;}
        if(op=="type"){var text=str("text");if(text.Length==0||text.Length>1000||text.Any(char.IsControl))throw new Exception("Type one line at a time.");
            var field=AutomationElement.FocusedElement;bool secret=false;System.Windows.Rect fieldRect=System.Windows.Rect.Empty;try{secret=field==null||field.Current.IsPassword||field.Current.IsOffscreen;fieldRect=field==null?System.Windows.Rect.Empty:field.Current.BoundingRectangle;if(fieldRect.IsEmpty)secret=true;}catch{secret=true;}if(!fieldRect.IsEmpty)Guide.Outline(new System.Drawing.Rectangle((int)fieldRect.X,(int)fieldRect.Y,(int)fieldRect.Width,(int)fieldRect.Height),secret?"Protected field":"Text field","keyboard");
            Guide.Mark(fieldRect.IsEmpty?System.Windows.Forms.Cursor.Position.X:(int)(fieldRect.X+fieldRect.Width/2),fieldRect.IsEmpty?System.Windows.Forms.Cursor.Position.Y:(int)(fieldRect.Y+fieldRect.Height/2),"type","keyboard",secret?"•••":text.Substring(0,Math.Min(12,text.Length)));
            bool message=process=="discord"&&str("recipient").Length>0;
            foreach(char c in message?RemainingDraft(str("recipient"),text):text){Check();Send(new[]{new Input{type=1,data=new Payload{key=new Keyboard{scan=c,flags=4}}},new Input{type=1,data=new Payload{key=new Keyboard{scan=c,flags=6}}}});Delay(12);}
            if(message)ConfirmDraft(str("recipient"),text);Output(Guide.Last());return;}
        if(op=="closeOtherTab"){if(!new[]{"chrome","msedge","opera","firefox","brave"}.Contains(process))throw new Exception("Select a browser.");CloseOtherTab(str("name"));Output(Guide.Last());return;}
        if(op=="navigate"){
            Uri url;if(!new[]{"chrome","msedge","opera","brave","firefox"}.Contains(process)||!Uri.TryCreate(str("url"),UriKind.Absolute,out url)||!(url.Scheme=="https"||url.Scheme=="http")||url.UserInfo.Length!=0)throw new Exception("Use an explicit HTTP or HTTPS URL in a browser.");
            if(arg.ContainsKey("newTab")&&true.Equals(arg["newTab"])){NavigateBrowserInNewTab(bound,url);return;}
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
        try{Send(new[]{MouseEvent(op=="context"?8u:2u)});if(op=="drag"){var end=Position(num("endX"),num("endY"),num("width"),num("height"));for(int i=1;i<=12;i++){HeldDelay(15);var mid=new Point{x=point.x+(end.x-point.x)*i/12,y=point.y+(end.y-point.y)*i/12};if(GetAncestor(WindowFromPoint(mid),2)!=bound)throw new Exception("Drag left the target.");SetCursorPos(mid.x,mid.y);}Output(Guide.Mark(point.x,point.y,"drag","mouse","Drag",end.x,end.y));}else{HeldDelay(50);Output(Guide.Mark(point.x,point.y,op=="context"?"right":"click","mouse",op=="context"?"Right click":"Click"));}}
        finally{Send(new[]{MouseEvent(op=="context"?16u:4u)});}
    }
}
