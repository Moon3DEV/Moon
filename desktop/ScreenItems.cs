using System;
using System.Linq;
using System.Drawing;
using System.Collections.Generic;
using System.Diagnostics;
using System.Threading;
using System.Windows.Automation;
using NAudio.CoreAudioApi;

internal static partial class InputControl {
    static readonly System.Text.RegularExpressions.Regex SearchLabel=new System.Text.RegularExpressions.Regex(@"\b(search|pesquis\w*|recherch\w*)\b",System.Text.RegularExpressions.RegexOptions.IgnoreCase);
    sealed class VisibleNode{
        public string key,name,role,help,automation;
        public int[] box;
        public bool selected;
        internal AutomationElement element;
    }
    static string Clip(string text,int n){return String.IsNullOrEmpty(text)?"":text.Substring(0,Math.Min(n,text.Length));}
    static List<VisibleNode> VisibleNodes(Rectangle area,Point origin){
        var root=AutomationElement.FromHandle(bound);
        var types=new[]{ControlType.Edit,ControlType.Button,ControlType.Hyperlink,ControlType.ListItem,ControlType.DataItem,ControlType.TreeItem,ControlType.Image,ControlType.Text,ControlType.TabItem,ControlType.Slider};
        var condition=new OrCondition(types.Select(t=>(Condition)new PropertyCondition(AutomationElement.ControlTypeProperty,t)).ToArray());
        var rows=new List<VisibleNode>();
        foreach(AutomationElement e in root.FindAll(TreeScope.Descendants,condition)){
            try{
                var c=e.Current;if(c.IsOffscreen||!c.IsEnabled||c.IsPassword||String.IsNullOrWhiteSpace(c.Name))continue;
                var r=c.BoundingRectangle;if(r.IsEmpty)continue;
                var clipped=Rectangle.Intersect(new Rectangle(origin.x,origin.y,area.Width,area.Height),
                    Rectangle.FromLTRB((int)r.Left,(int)r.Top,(int)r.Right,(int)r.Bottom));
                if(clipped.Width<3||clipped.Height<3)continue;
                var key=String.Join(".",e.GetRuntimeId());rows.Add(new VisibleNode{key=key,name=Clip(c.Name,180),role=c.ControlType.ProgrammaticName.Replace("ControlType.",""),help=Clip(c.HelpText,100),automation=Clip(c.AutomationId,60),selected=Selected(e)==true,element=e,
                    box=new[]{clipped.Left-origin.x,clipped.Top-origin.y,clipped.Width,clipped.Height}});
                if(rows.Count>=240)break;
            }catch(ElementNotAvailableException){}
        }
        return rows;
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
    static object PlaybackInfo(){
        string title=null,artist=null,process=ProcessName();bool? playing=null,muted=null;
        try{
            var manager=Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager.RequestAsync().AsTask().GetAwaiter().GetResult();
            var matches=manager.GetSessions().Where(s=>s.SourceAppUserModelId.IndexOf(process,StringComparison.OrdinalIgnoreCase)>=0).ToArray();
            if(matches.Length==1){
                var s=matches[0];var meta=s.TryGetMediaPropertiesAsync().AsTask().GetAwaiter().GetResult();title=meta.Title;artist=meta.Artist;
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
        return new{title,artist,playing,muted};
    }
    static void ScreenItems(string op,Dictionary<string,object> arg){
        Rectangle area;Point origin=new Point();
        if(!GetClientRect(bound,out area)||area.Width<1||area.Height<1||area.Width>10000||area.Height>10000||!ClientToScreen(bound,ref origin))throw new Exception("Window geometry unavailable.");
        Func<string,string> str=k=>arg.ContainsKey(k)?Convert.ToString(arg[k]):"";
        if(op=="item-list"){
            var stamp=Title()+"|"+VisualStamp(area);var cached=stamp==str("stamp");
            var rows=cached?null:VisibleNodes(area,origin);Check();
            Output(new{stamp,cached,rows,title=Title(),url=BrowserAddress(),window=WindowToken(),width=area.Width,height=area.Height,playback=PlaybackInfo()});return;
        }
        var nodes=VisibleNodes(area,origin);
        if(op=="item-search"){
            var query=str("query");if(query.Length<1||query.Length>160||query.Any(char.IsControl))throw new Exception("Invalid search text.");
            var edits=nodes.Where(n=>n.role=="Edit"&&SearchLabel.IsMatch(n.name)&&!System.Text.RegularExpressions.Regex.IsMatch(n.name+" "+n.automation,"address|urlbar|omnibox|location bar",System.Text.RegularExpressions.RegexOptions.IgnoreCase)).ToArray();
            if(edits.Length==0){
                var links=nodes.Where(n=>(n.role=="Button"||n.role=="Hyperlink")&&SearchLabel.IsMatch(n.name)&&n.name.Length<18).ToArray();
                if(links.Length==1&&InvokeUnique(links[0].name)){
                    for(int attempt=0;attempt<4&&edits.Length==0;attempt++){
                        Delay(120);edits=VisibleNodes(area,origin).Where(n=>n.role=="Edit"&&SearchLabel.IsMatch(n.name)&&!System.Text.RegularExpressions.Regex.IsMatch(n.name+" "+n.automation,"address|urlbar|omnibox|location bar",System.Text.RegularExpressions.RegexOptions.IgnoreCase)).ToArray();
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
        var hit=nodes.SingleOrDefault(n=>n.key==str("key")&&n.name==str("name"));if(hit==null)throw new Exception("The selected item changed.");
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
                try{Send(new[]{MouseEvent(2)});Delay(18);}finally{Send(new[]{MouseEvent(4)});}
                if(i==0)Delay(45);
            }
            Output(Guide.Last());return;
        }
        if(!Click(bound,hit.element))throw new Exception("The selected item is covered or moved.");Output(Guide.Last());
    }
}
