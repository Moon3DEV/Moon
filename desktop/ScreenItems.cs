using System;
using System.Linq;
using System.Drawing;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Threading;
using System.IO;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Windows.Automation;
using NAudio.CoreAudioApi;
using Windows.Graphics.Imaging;
using Windows.Globalization;
using Windows.Media.Ocr;
using Windows.Storage.Streams;

internal static partial class InputControl {
    static readonly System.Text.RegularExpressions.Regex SearchLabel=new System.Text.RegularExpressions.Regex(@"\b(search|pesquis\w*|recherch\w*)\b",System.Text.RegularExpressions.RegexOptions.IgnoreCase);
    sealed class VisibleNode{
        public string key,name,role,help,automation,link;
        public int[] box;
        public bool selected,enabled;
        internal AutomationElement element;
    }
    static string Clip(string text,int n){return String.IsNullOrEmpty(text)?"":text.Substring(0,Math.Min(n,text.Length));}
    static bool Flag(Dictionary<string,object> args,string key){
        object value;
        return args.TryGetValue(key,out value)&&true.Equals(value);
    }
    static string ItemLanguage(Dictionary<string,object> args){
        object value;
        var language=args.TryGetValue("language",out value)?value as string:null;
        return new[]{"pt","en","fr"}.Contains(language)?language:"en";
    }
    static int[] CaptureBox(Rectangle r){return new[]{r.X,r.Y,r.Width,r.Height};}
    [DllImport("user32")] static extern uint GetDpiForWindow(IntPtr window);
    static Rectangle TaskPageCrop(Rectangle client,Dictionary<string,object> args){
        object value;
        var coordinates=args.TryGetValue("pageBox",out value)?value as IList:null;
        if(coordinates!=null&&coordinates.Count==4&&coordinates.Cast<object>().All(n=>n is int)){
            var box=new Rectangle((int)coordinates[0],(int)coordinates[1],(int)coordinates[2],(int)coordinates[3]);
            if(box.Width>=client.Width/3&&box.Height>=client.Height/3&&client.Contains(box))return box;
        }
        // The renderer pane is not always exposed by Opera accessibility.
        // Cut away the tab strip and address bar in physical pixels regardless.
        int top=Math.Min(client.Height/3,(int)Math.Round(96*Math.Max(96,GetDpiForWindow(bound))/96.0));
        return new Rectangle(0,top,client.Width,client.Height-top);
    }
    static readonly HashSet<ControlType> ItemTypes=new HashSet<ControlType>{
        ControlType.Edit,ControlType.Button,ControlType.Hyperlink,ControlType.ListItem,ControlType.DataItem,
        ControlType.TreeItem,ControlType.Image,ControlType.Text,ControlType.TabItem,ControlType.Slider
    };
    sealed class ScanBudget{
        readonly Stopwatch timer=Stopwatch.StartNew();
        readonly int maxNodes,maxMilliseconds;
        public int Visited{get;private set;}
        readonly bool standaloneBrowse;
        public ScanBudget(int nodes,int milliseconds,bool standaloneBrowse=false){this.standaloneBrowse=standaloneBrowse;maxNodes=nodes;maxMilliseconds=milliseconds;}
        public bool Exhausted{get{return Visited>=maxNodes||timer.ElapsedMilliseconds>=maxMilliseconds;}}
        public void Visit(){
            Visited++;
            if((Visited&15)==0){
                if(standaloneBrowse)DisplayControl.CheckBrowseStop();
                else Check(false);
            }
        }
    }
    sealed class ScanEdge{
        public readonly AutomationElement From;
        public readonly int Depth;
        public readonly bool Sibling;
        public ScanEdge(AutomationElement from,int depth,bool sibling){From=from;Depth=depth;Sibling=sibling;}
    }
    sealed class ScanNode{
        public AutomationElement Element;
        public AutomationElement.AutomationElementInformation Info;
    }
    static bool IsItemBrowser(string process){
        return new[]{"opera","chrome","msedge","brave","vivaldi","firefox"}.Contains(process,StringComparer.OrdinalIgnoreCase);
    }
    static bool IsBrowserChrome(ControlType type){
        return type==ControlType.Tab||type==ControlType.TabItem||type==ControlType.ToolBar||
            type==ControlType.MenuBar||type==ControlType.Menu||type==ControlType.StatusBar;
    }
    static CacheRequest ItemCache(bool includeLabels){
        var cache=new CacheRequest{TreeScope=TreeScope.Element,TreeFilter=Automation.ControlViewCondition};
        foreach(var property in new[]{AutomationElement.ControlTypeProperty,AutomationElement.IsOffscreenProperty,AutomationElement.BoundingRectangleProperty})
            cache.Add(property);
        if(includeLabels)foreach(var property in new[]{AutomationElement.NameProperty,AutomationElement.IsEnabledProperty,
            AutomationElement.IsPasswordProperty,AutomationElement.HelpTextProperty,AutomationElement.AutomationIdProperty})
            cache.Add(property);
        return cache;
    }
    static IEnumerable<ScanNode> ScanChildren(AutomationElement root,CacheRequest cache,ScanBudget budget,int maxDepth,
        Func<AutomationElement.AutomationElementInformation,bool> descend){
        var stack=new Stack<ScanEdge>();
        stack.Push(new ScanEdge(root,1,false));
        var walker=TreeWalker.ControlViewWalker;
        while(stack.Count>0&&!budget.Exhausted){
            var edge=stack.Pop();
            AutomationElement element;
            AutomationElement.AutomationElementInformation info;
            try{
                element=edge.Sibling?walker.GetNextSibling(edge.From,cache):walker.GetFirstChild(edge.From,cache);
                if(element==null)continue;
                budget.Visit();
                stack.Push(new ScanEdge(element,edge.Depth,true));
                info=element.Cached;
            }catch(ElementNotAvailableException){continue;}
            yield return new ScanNode{Element=element,Info=info};
            if(edge.Depth<maxDepth&&!budget.Exhausted&&descend(info))stack.Push(new ScanEdge(element,edge.Depth+1,false));
        }
    }
    static Rectangle VisibleBox(AutomationElement.AutomationElementInformation info,Rectangle viewport){
        var r=info.BoundingRectangle;
        if(r.IsEmpty||r.Width<=0||r.Height<=0)return Rectangle.Empty;
        return Rectangle.Intersect(viewport,Rectangle.FromLTRB((int)r.Left,(int)r.Top,(int)r.Right,(int)r.Bottom));
    }
    static string AccessibleLink(AutomationElement element){
        try{
            object pattern;if(element.TryGetCurrentPattern(ValuePattern.Pattern,out pattern)){
                var value=((ValuePattern)pattern).Current.Value;Uri url;
                if(Uri.TryCreate(value,UriKind.Absolute,out url)&&(url.Scheme=="http"||url.Scheme=="https")&&String.IsNullOrEmpty(url.UserInfo))return Clip(url.AbsoluteUri,600);
            }
            var help=element.Cached.HelpText;Uri helpUrl;
            if(Uri.TryCreate(help,UriKind.Absolute,out helpUrl)&&(helpUrl.Scheme=="http"||helpUrl.Scheme=="https")&&String.IsNullOrEmpty(helpUrl.UserInfo))return Clip(helpUrl.AbsoluteUri,600);
        }catch(ElementNotAvailableException){}catch(InvalidOperationException){}catch(UnauthorizedAccessException){}
        return "";
    }
    static AutomationElement BrowserDocument(AutomationElement root,Rectangle viewport,bool narrow,out Rectangle content){
        var cache=ItemCache(false);
        var budget=new ScanBudget(narrow?44:90,narrow?550:850);
        AutomationElement found=null;
        long bestArea=0;
        content=Rectangle.Empty;
        foreach(var node in ScanChildren(root,cache,budget,11,info=>!IsBrowserChrome(info.ControlType)&&info.ControlType!=ControlType.Document)){
            var info=node.Info;
            if(info.ControlType!=ControlType.Document||info.IsOffscreen)continue;
            var box=VisibleBox(info,viewport);
            long area=(long)box.Width*box.Height;
            if(area>bestArea){found=node.Element;bestArea=area;content=box;}
            if(area>=(long)viewport.Width*viewport.Height/2)return found;
        }
        return found;
    }
    static List<VisibleNode> VisibleNodes(Rectangle area,Point origin,bool browser,bool narrow,out bool limited,out int[] pageBox,string targetKey=null){
        var root=AutomationElement.FromHandle(bound);
        var viewport=new Rectangle(origin.x,origin.y,area.Width,area.Height);
        var content=Rectangle.Empty;
        var document=browser?BrowserDocument(root,viewport,narrow,out content):null;
        if(!content.IsEmpty)content.Offset(-origin.x,-origin.y);
        pageBox=content.IsEmpty?null:CaptureBox(content);
        var container=document??root;
        var pruneChrome=browser&&document==null;
        var budget=new ScanBudget(narrow?120:360,narrow?850:1800);
        var cache=ItemCache(true);
        var rows=new List<VisibleNode>();
        var keys=new HashSet<string>();
        foreach(var scan in ScanChildren(container,cache,budget,narrow?14:24,info=>{
            if(pruneChrome&&IsBrowserChrome(info.ControlType))return false;
            return !info.IsOffscreen||info.BoundingRectangle.IsEmpty;
        })){
            try{
                var c=scan.Info;
                var mediaMetadata=c.ControlType==ControlType.Image||browser&&c.ControlType==ControlType.Hyperlink;
                if(!ItemTypes.Contains(c.ControlType)||pruneChrome&&IsBrowserChrome(c.ControlType)||
                    c.IsOffscreen||c.IsPassword||!mediaMetadata&&(!c.IsEnabled||String.IsNullOrWhiteSpace(c.Name)))continue;
                var clipped=VisibleBox(c,viewport);
                if(clipped.Width<3||clipped.Height<3)continue;
                var element=scan.Element;
                var key=String.Join(".",element.GetRuntimeId());
                if(!keys.Add(key))continue;
                // Activation needs only the live target, within the original scan budget.
                if(targetKey!=null&&key!=targetKey){
                    if(keys.Count>=(narrow?75:180))break;
                    continue;
                }
                rows.Add(new VisibleNode{key=key,name=Clip(c.Name,180),role=c.ControlType.ProgrammaticName.Replace("ControlType.",""),help=Clip(c.HelpText,100),automation=Clip(c.AutomationId,60),link=c.ControlType==ControlType.Hyperlink?AccessibleLink(element):"",selected=c.ControlType==ControlType.TabItem&&Selected(element)==true,enabled=c.IsEnabled,element=element,
                    box=new[]{clipped.Left-origin.x,clipped.Top-origin.y,clipped.Width,clipped.Height}});
                if(targetKey!=null||rows.Count>=(narrow?75:180))break;
            }catch(ElementNotAvailableException){}
        }
        limited=budget.Exhausted||rows.Count>=(narrow?75:180);
        return rows;
    }
    static uint MixStamp(uint hash,string text){
        foreach(var ch in text??"")hash=unchecked((hash^ch)*16777619u);
        return unchecked((hash^255u)*16777619u);
    }
    static string PageStamp(string title,string url,Rectangle area,List<VisibleNode> nodes,bool narrow){
        var hash=MixStamp(MixStamp(2166136261u,title),url);
        foreach(var node in nodes){
            foreach(var value in new[]{node.key,node.name,node.role,node.help,node.automation,node.link,node.selected?"1":"0",node.enabled?"1":"0"})
                hash=MixStamp(hash,value);
            foreach(var point in node.box)hash=unchecked((hash^(uint)point)*16777619u);
        }
        return "page-"+(narrow?"n-":"")+area.Width+"x"+area.Height+"-"+hash.ToString("x8");
    }
    static string ItemBrowserAddress(bool narrow,bool includeQuery=false,bool standaloneBrowse=false){
        var root=AutomationElement.FromHandle(bound);
        var browserFields=new[]{"addressEditBox","urlbar-input","view_1022","addressBar","omnibox"};
        var fieldLabels=new[]{"Address and search bar","Address bar","Search or enter an address","Barra de endereços",
            "Barra de endereço e pesquisa","Introduzir termo de pesquisa ou endereço web","Pesquisar ou introduzir um endereço",
            "Barre d’adresse","Barre d'adresse","Rechercher ou saisir une adresse"};
        var cache=ItemCache(true);
        var budget=new ScanBudget(narrow?44:90,narrow?550:850,standaloneBrowse);
        foreach(var node in ScanChildren(root,cache,budget,11,info=>
            info.ControlType!=ControlType.Document&&info.ControlType!=ControlType.Tab&&info.ControlType!=ControlType.TabItem)){
            try{
                var c=node.Info;
                if(c.ControlType!=ControlType.Edit||c.IsOffscreen||c.IsPassword)continue;
                if(!browserFields.Contains(c.AutomationId,StringComparer.OrdinalIgnoreCase)&&
                    !fieldLabels.Contains(c.Name,StringComparer.OrdinalIgnoreCase))continue;
                object pattern;
                if(!node.Element.TryGetCurrentPattern(ValuePattern.Pattern,out pattern))continue;
                string text=((ValuePattern)pattern).Current.Value;
                if(System.Text.RegularExpressions.Regex.IsMatch(text??"", @"^[\p{L}\d-]+(?:\.[\p{L}\d-]+)+(?::\d+)?(?:[/?#][^\s]*)?$"))text="https://"+text;
                Uri url;
                if(Uri.TryCreate(text,UriKind.Absolute,out url)&&(url.Scheme=="http"||url.Scheme=="https")&&url.UserInfo.Length==0)
                    return includeQuery?url.AbsoluteUri:url.GetLeftPart(UriPartial.Path);
            }catch(ElementNotAvailableException){}
        }
        return "";
    }
    static string VisualStamp(Rectangle area){
        using(var raw=new Bitmap(area.Width,area.Height))using(var g=Graphics.FromImage(raw)){
            var dc=g.GetHdc();bool ok;try{ok=PrintWindow(bound,dc,3);}finally{g.ReleaseHdc(dc);}
            if(!ok)return Guid.NewGuid().ToString();
            using(var thumb=new Bitmap(raw,192,108)){
                uint hash=2166136261;for(int y=0;y<thumb.Height;y++)for(int x=0;x<thumb.Width;x++){
                    hash=unchecked((hash^(uint)thumb.GetPixel(x,y).ToArgb())*16777619);
                }return area.Width+"x"+area.Height+"-"+hash.ToString("x");
            }
        }
    }
    static OcrEngine ThumbnailOcrEngine(string language){
        try{
            var languages=OcrEngine.AvailableRecognizerLanguages.ToArray();
            var preferred=languages.FirstOrDefault(l=>l.LanguageTag.StartsWith(language,StringComparison.OrdinalIgnoreCase));
            if(preferred!=null){var engine=OcrEngine.TryCreateFromLanguage(preferred);if(engine!=null)return engine;}
            var english=languages.FirstOrDefault(l=>l.LanguageTag.StartsWith("en",StringComparison.OrdinalIgnoreCase));
            if(english!=null){var engine=OcrEngine.TryCreateFromLanguage(english);if(engine!=null)return engine;}
        }catch{}
        try{return OcrEngine.TryCreateFromUserProfileLanguages();}catch{return null;}
    }
    static OcrResult RecognizeCrop(Bitmap source,Rectangle crop,OcrEngine engine,bool thumbnail,out double scale){
        scale=1;
        if(engine==null)return null;
        try{
            double longer=Math.Max(crop.Width,crop.Height),target=thumbnail?Math.Max(400,Math.Min(800,longer)):Math.Min(2200,longer);
            scale=Math.Min(target,OcrEngine.MaxImageDimension)/longer;
            using(var tile=CaptureCrop(source,crop,Math.Max(1,(int)Math.Floor(crop.Width*scale)),Math.Max(1,(int)Math.Floor(crop.Height*scale))))
            using(var png=new MemoryStream()){
                tile.Save(png,ImageFormat.Png);var bytes=png.ToArray();
                using(var stream=new InMemoryRandomAccessStream()){
                    using(var writer=new DataWriter(stream.GetOutputStreamAt(0))){writer.WriteBytes(bytes);writer.StoreAsync().AsTask().GetAwaiter().GetResult();writer.DetachStream();}
                    stream.Seek(0);var decoder=BitmapDecoder.CreateAsync(stream).AsTask().GetAwaiter().GetResult();
                    using(var bitmap=decoder.GetSoftwareBitmapAsync(BitmapPixelFormat.Bgra8,BitmapAlphaMode.Ignore).AsTask().GetAwaiter().GetResult())
                        return engine.RecognizeAsync(bitmap).AsTask().GetAwaiter().GetResult();
                }
            }
        }catch(Exception){return null;}
    }
    static object[] ReadPageLines(Bitmap source,Rectangle crop,OcrEngine engine){
        double scale;
        var read=RecognizeCrop(source,crop,engine,false,out scale);
        if(read==null)return null;
        var rows=new List<object>();
        foreach(var line in read.Lines){
            var words=new List<OcrWord>();
            foreach(var word in line.Words){
                if(words.Count>0){
                    var previous=words[words.Count-1].BoundingRect;
                    if(word.BoundingRect.Left-previous.Right>Math.Max(24,Math.Max(previous.Height,word.BoundingRect.Height)*3)){
                        rows.Add(PageLine(words,crop,scale));
                        words.Clear();
                    }
                }
                words.Add(word);
            }
            if(words.Count>0)rows.Add(PageLine(words,crop,scale));
            if(rows.Count>=140)break;
        }
        return rows.Take(140).ToArray();
    }
    static object PageLine(List<OcrWord> words,Rectangle crop,double scale){
        int left=crop.Left+(int)Math.Floor(words.Min(w=>w.BoundingRect.Left)/scale);
        int top=crop.Top+(int)Math.Floor(words.Min(w=>w.BoundingRect.Top)/scale);
        int right=crop.Left+(int)Math.Ceiling(words.Max(w=>w.BoundingRect.Right)/scale);
        int bottom=crop.Top+(int)Math.Ceiling(words.Max(w=>w.BoundingRect.Bottom)/scale);
        return new{text=Clip(String.Join(" ",words.Select(w=>w.Text)),180),box=CaptureBox(Rectangle.FromLTRB(left,top,right,bottom))};
    }
    internal static void TestScreenOcr(string path){
        var engine=ThumbnailOcrEngine("en");
        if(engine==null)throw new Exception("No Windows OCR recognizer is installed.");
        using(var image=new Bitmap(path))
            Output(new{width=image.Width,height=image.Height,lines=ReadPageLines(image,new Rectangle(0,0,image.Width,image.Height),engine)});
    }
    // Read just the unique seek slider. A volume change is not playback progress.
    static double? SeekValue(List<VisibleNode> rows){
        if(rows==null)return null;
        var seek=rows.Where(n=>n.role=="Slider"&&System.Text.RegularExpressions.Regex.IsMatch(n.name??"",
            @"\b(seek|progress|timeline|reproduction|lecture|progresso|reprodução|avance)\b",
            System.Text.RegularExpressions.RegexOptions.IgnoreCase)).Take(2).ToArray();
        if(seek.Length!=1)return null;
        try{
            object pattern;
            if(seek[0].element.TryGetCurrentPattern(RangeValuePattern.Pattern,out pattern)){
                var value=((RangeValuePattern)pattern).Current.Value;
                if(!Double.IsNaN(value)&&!Double.IsInfinity(value))return value;
            }
        }catch(ElementNotAvailableException){}catch(InvalidOperationException){}catch(System.Runtime.InteropServices.COMException){}
        return null;
    }
    static object PlaybackInfo(){
        double? position=null;
        string title=null,artist=null,process=ProcessName();bool? playing=null,muted=null;
        try{
            var manager=Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager.RequestAsync().AsTask().GetAwaiter().GetResult();
            var matches=manager.GetSessions().Where(s=>s.SourceAppUserModelId.IndexOf(process,StringComparison.OrdinalIgnoreCase)>=0).ToArray();
            if(matches.Length==1){
                var s=matches[0];var meta=s.TryGetMediaPropertiesAsync().AsTask().GetAwaiter().GetResult();title=meta.Title;artist=meta.Artist;
                try{position=s.GetTimelineProperties().Position.TotalSeconds;}catch(Exception){}
                playing=s.GetPlaybackInfo().PlaybackStatus==Windows.Media.Control.GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
            }
        }catch(Exception){}
        try{using(var devices=new MMDeviceEnumerator())using(var output=devices.GetDefaultAudioEndpoint(DataFlow.Render,Role.Multimedia)){
            var volume=output.AudioEndpointVolume;
            if(volume.Mute||volume.MasterVolumeLevelScalar<=0)muted=true;
            else{
                var sessions=output.AudioSessionManager.Sessions;var flags=new List<bool>();
                for(int i=0;i<sessions.Count;i++){try{var session=sessions[i];using(var p=Process.GetProcessById((int)session.GetProcessID)){
                    if(String.Equals(p.ProcessName,process,StringComparison.OrdinalIgnoreCase)&&session.State==NAudio.CoreAudioApi.Interfaces.AudioSessionState.AudioSessionStateActive)
                        flags.Add(session.SimpleAudioVolume.Mute||session.SimpleAudioVolume.Volume<=0);
                }}catch(ArgumentException){}}
                if(flags.Count==1)muted=flags[0];
            }
        }}catch(Exception){}
        return new{title,artist,playing,muted,position};
    }
    static void ScreenItems(string op,Dictionary<string,object> arg){
        Rectangle area;Point origin=new Point();
        if(!GetClientRect(bound,out area)||area.Width<1||area.Height<1||area.Width>10000||area.Height>10000||!ClientToScreen(bound,ref origin))throw new Exception("Window geometry unavailable.");
        Func<string,string> str=k=>arg.ContainsKey(k)?Convert.ToString(arg[k]):"";
        object narrowed;
        var narrow=arg.TryGetValue("narrow",out narrowed)&&narrowed is bool&&(bool)narrowed;
        var browser=IsItemBrowser(ProcessName());
        if(op=="item-list"){
            bool limited=false;
            var title=Destination.WindowCaption(bound);
            var url=browser?ItemBrowserAddress(narrow,true):"";
            // Once the watch page and session match, a second clock sample
            // needs no tile geometry. Never return cached controls from this path.
            if(browser&&!narrow&&Flag(arg,"progressOnly")){
                var sample=PlaybackInfo();
                Check();
                Output(new{progressOnly=true,title,url,window=WindowToken(),playback=sample});
                return;
            }
            List<VisibleNode> rows=null;
            int[] pageBox=null;
            string stamp;
            if(browser||narrow){
                rows=VisibleNodes(area,origin,browser,narrow,out limited,out pageBox);
                stamp=PageStamp(title,url,area,rows,narrow);
            }else{
                stamp=title+"|"+VisualStamp(area);
                if(stamp!=str("stamp"))rows=VisibleNodes(area,origin,browser,narrow,out limited,out pageBox);
            }
            var cached=stamp==str("stamp");
            // A title lookup on a non-player page needs cards only. Playback verification
            // always requests its own fresh media sample after activation.
            Uri lookupPage;
            bool lookup=browser&&Flag(arg,"titleLookup")&&Uri.TryCreate(url,UriKind.Absolute,out lookupPage)
                &&lookupPage.Scheme=="https"&&lookupPage.IsDefaultPort&&lookupPage.UserInfo==""
                &&(lookupPage.Host=="www.youtube.com"||lookupPage.Host=="youtube.com")
                &&(lookupPage.AbsolutePath=="/"||lookupPage.AbsolutePath=="/results");
            var playback=(narrow&&browser)||lookup?null:PlaybackInfo();
            Check();
            Output(new{stamp,cached,rows=cached?null:rows,title,url,window=WindowToken(),width=area.Width,height=area.Height,pageBox,playback,seek=browser&&!narrow&&!lookup?SeekValue(rows):null,limited,accessibility=browser?(cached?"cached":rows!=null&&rows.Count>0?"available":"empty"):"not-browser"});return;
        }
        bool ignored;
        int[] ignoredPage;
        if(op=="item-ocr"){
            var input=Serializer.Deserialize<object[]>(str("tiles"))??new object[0];
            if(input.Length>25)throw new Exception("At most 25 visible thumbnail crops can be read at once.");
            var language=ItemLanguage(arg);
            var withImages=Flag(arg,"images");
            string capture;
            var title=Destination.WindowCaption(bound);
            var client=TaskClient(bound);
            var sample=browser?TaskPageCrop(new Rectangle(0,0,client.Width,client.Height),arg):Rectangle.Empty;
            using(var source=TaskClientCapture(client,browser,out capture,sample)){
                var engine=ThumbnailOcrEngine(language);
                var results=new List<object>();int imageCount=0;
                foreach(var raw in input){
                    var tile=raw as Dictionary<string,object>;if(tile==null||!tile.ContainsKey("box"))continue;
                    var coords=tile["box"] as IList;if(coords==null||coords.Count!=4)continue;
                    int x=Convert.ToInt32(coords[0]),y=Convert.ToInt32(coords[1]),w=Convert.ToInt32(coords[2]),h=Convert.ToInt32(coords[3]);
                    var crop=Rectangle.Intersect(new Rectangle(0,0,client.Width,client.Height),new Rectangle(x,y,w,h));
                    if(crop.Width<24||crop.Height<18)continue;
                    double scale;
                    var words=withImages?null:RecognizeCrop(source,crop,engine,true,out scale);
                    var text=words==null?"":Clip(words.Text,220);
                    string image=null;
                    if(withImages&&imageCount<3){image=EncodeCapture(source,crop,640,82);imageCount++;}
                    results.Add(new{id=tile.ContainsKey("id")?tile["id"]:null,text,confidence=String.IsNullOrWhiteSpace(text)?0.0:.6,image});
                    Check(false);
                }
                if(GetForegroundWindow()!=bound||TaskClient(bound)!=client||Destination.WindowCaption(bound)!=title)
                    throw new Exception("The target window changed while I read the thumbnails.");
                Output(new{results,language,capture,localOcr=engine!=null,reason=engine==null?"A Windows OCR language pack is unavailable.":""});return;
            }
        }
        var nodes=VisibleNodes(area,origin,browser,narrow,out ignored,out ignoredPage,browser&&op=="item-activate"?str("key"):null);
        if(op=="item-search"){
            var query=str("query");if(query.Length<1||query.Length>160||query.Any(char.IsControl))throw new Exception("Invalid search text.");
            var edits=nodes.Where(n=>n.role=="Edit"&&SearchLabel.IsMatch(n.name)&&!System.Text.RegularExpressions.Regex.IsMatch(n.name+" "+n.automation,"address|urlbar|omnibox|location bar",System.Text.RegularExpressions.RegexOptions.IgnoreCase)).ToArray();
            if(edits.Length==0){
                var links=nodes.Where(n=>(n.role=="Button"||n.role=="Hyperlink")&&SearchLabel.IsMatch(n.name)&&n.name.Length<18).ToArray();
                if(links.Length==1&&Click(bound,links[0].element)){
                    for(int attempt=0;attempt<(narrow?2:3)&&edits.Length==0;attempt++){
                        Delay(120);
                        nodes=VisibleNodes(area,origin,browser,true,out ignored,out ignoredPage);
                        edits=nodes.Where(n=>n.role=="Edit"&&SearchLabel.IsMatch(n.name)&&!System.Text.RegularExpressions.Regex.IsMatch(n.name+" "+n.automation,"address|urlbar|omnibox|location bar",System.Text.RegularExpressions.RegexOptions.IgnoreCase)).ToArray();
                    }
                }
            }
            if(edits.Length!=1)throw new Exception("No unique in-app search field is visible.");
            var field=edits[0].element;object pattern;
            if(!field.TryGetCurrentPattern(ValuePattern.Pattern,out pattern)||((ValuePattern)pattern).Current.IsReadOnly)throw new Exception("Search field cannot be edited.");
            var fr=field.Current.BoundingRectangle;if(fr.IsEmpty)throw new Exception("Search field has no visible click target.");
            var fx=(int)(fr.X+fr.Width/2);var fy=(int)(fr.Y+fr.Height/2);Guide.Outline(new System.Drawing.Rectangle((int)fr.X,(int)fr.Y,(int)fr.Width,(int)fr.Height),"Search field","mouse");Guide.Glide(fx,fy);Delay(35);Check();ClickScreenPoint(bound,fx,fy);
            if(!Automation.Compare(AutomationElement.FocusedElement,field))throw new Exception("Search field focus changed.");
            Guide.Mark(fx,fy,"type","keyboard",query.Substring(0,Math.Min(12,query.Length)));
            foreach(char c in query){Check();Send(new[]{new Input{type=1,data=new Payload{key=new Keyboard{scan=c,flags=4}}},new Input{type=1,data=new Payload{key=new Keyboard{scan=c,flags=6}}}});Delay(8);}Delay(75);
            if(!Automation.Compare(AutomationElement.FocusedElement,field)||((ValuePattern)pattern).Current.Value!=query)throw new Exception("Search text could not be verified.");
            var submit=nodes.Where(n=>n.role=="Button"&&System.Text.RegularExpressions.Regex.IsMatch(n.name,"^(search|pesquisar|rechercher)$",System.Text.RegularExpressions.RegexOptions.IgnoreCase)).ToArray();
            if(submit.Length==1){
                var box=submit[0].box;int sx=origin.x+box[0]+box[2]/2,sy=origin.y+box[1]+box[3]/2;Guide.Outline(new Rectangle(origin.x+box[0],origin.y+box[1],box[2],box[3]),submit[0].name,"mouse");Guide.Glide(sx,sy);Check();ClickScreenPoint(bound,sx,sy);Output(Guide.Last());return;
            }
            Press(new[]{13},50);Output(Guide.Last());return;
        }
        var hit=nodes.SingleOrDefault(n=>n.enabled&&n.key==str("key")&&n.name==str("name"));if(hit==null)throw new Exception("The selected item changed.");
        var b=hit.box;int cx=origin.x+b[0]+b[2]/2,cy=origin.y+b[1]+b[3]/2;Guide.Outline(new Rectangle(origin.x+b[0],origin.y+b[1],b[2],b[3]),hit.name,"UI");Guide.Glide(cx,cy);Delay(45);Check();
        if(str("method")=="invoke"){
            if(!Click(bound,hit.element))throw new Exception("The selected item is covered or moved.");Output(Guide.Last());return;
        }
        if(str("method")=="open"&&hit.role=="ListItem"){
            if(!Click(bound,hit.element))throw new Exception("The selected item is covered or moved.");Check();Press(new[]{13},50);Output(Guide.Last());return;
        }
        if(str("method")=="double"){
            System.Windows.Point pos;
            if(!hit.element.TryGetClickablePoint(out pos))throw new Exception("Target has no clickable point.");
            var pt=new Point{x=(int)pos.X,y=(int)pos.Y};Aim(pt);
            Guide.Mark(pt.x,pt.y,"double","mouse",hit.name);for(int i=0;i<2;i++){
                Check();var current=AutomationElement.FromPoint(pos);
                while(current!=null&&!Automation.Compare(current,hit.element))current=TreeWalker.ControlViewWalker.GetParent(current);
                if(current==null||GetAncestor(WindowFromPoint(pt),2)!=bound)throw new Exception("Target moved before the click.");
                try{Send(new[]{MouseEvent(2)});HeldDelay(18);}finally{Send(new[]{MouseEvent(4)});}
                if(i==0)Delay(45);
            }
            Output(Guide.Last());return;
        }
        if(!Click(bound,hit.element))throw new Exception("The selected item is covered or moved.");Output(Guide.Last());
    }
}
