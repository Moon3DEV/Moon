using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using System.Globalization;
using NAudio.CoreAudioApi;
using Windows.Media.Control;
internal static class Desktop {
    [DllImport("user32")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr value);
    static string coverKey;
    static System.Threading.Tasks.Task<string> coverTask;
    static string Cover(string key, Windows.Storage.Streams.IRandomAccessStreamReference thumbnail) {
        if (thumbnail == null) return null;
        if (key != coverKey && (coverTask == null || coverTask.IsCompleted)) {
            coverKey = key;
            coverTask = System.Threading.Tasks.Task.Run(async () => {
                try {
                    using (var stream = await thumbnail.OpenReadAsync().AsTask()) {
                        if (stream.Size > 4000000) return null;
                        using (var input = stream.AsStreamForRead())
                        using (var image = System.Drawing.Image.FromStream(input))
                        using (var preview = new System.Drawing.Bitmap(image,96,96))
                        using (var output = new MemoryStream()) {
                            preview.Save(output,System.Drawing.Imaging.ImageFormat.Jpeg);
                            return "data:image/jpeg;base64," + Convert.ToBase64String(output.ToArray());
                        }
                    }
                } catch { return null; }
            });
        }
        return key == coverKey && coverTask.IsCompleted ? coverTask.Result : null;
    }
    static void Print(object value){Console.WriteLine(new JavaScriptSerializer { MaxJsonLength=4000000 }.Serialize(value));Console.Out.Flush();}
    [STAThread] static int Main(string[] args) {
        Console.OutputEncoding = new System.Text.UTF8Encoding(false);
        try {
            if(args.Length==1 && args[0]=="--devices"){English.Devices();return 0;}
            if(args.Length==2 && args[0]=="--listen")return English.Listen(int.Parse(args[1]));
            if(args.Length==1 && args[0]=="--dictate")return English.Run(null,-1);
            if(args.Length==2 && args[0]=="--voice-test")return English.Run(Path.GetFullPath(args[1]),-1);
            SetThreadDpiAwarenessContext(new IntPtr(-4));
            if(args.Length==4 && args[0]=="--teach"){InputControl.Teach(args[1],args[2],args[3]);return 0;}
            if(args.Length==5 && args[0]=="--agent"){InputControl.Agent(args[1],args[2],args[3],args[4]);return 0;}
            if(args.Length==1 && args[0]=="--guide"){Guide.Run();return 0;}
            if(args.Length==3 && args[0]=="--read-page"){Inbox.Check("",args[2],args[1]);return 0;}
            if(args.Length==3 && args[0]=="--inbox"){Inbox.Check(args[1],args[2]);return 0;}
            if(args.Length==4 && args[0]=="--type"){InputControl.Type(args[1],args[2],args[3]);return 0;}
            if(args.Length==2 && args[0]=="--observe"){InputControl.Observe(args[1]);return 0;}
            if(args.Length==3 && args[0]=="--point"){InputControl.PointClick(args[1],args[2]);return 0;}
            if(args.Length==2 && args[0]=="--inspect"){InputControl.Inspect(args[1]);return 0;}
            if(args.Length==3 && args[0]=="--display"){DisplayControl.Move(args[1],args[2]);return 0;}
            if(args.Length==3 && args[0]=="--browse"){DisplayControl.Browse(args[1],args[2]);return 0;}
            if(args.Length==3 && args[0]=="--press"){Destination.PressControl(args[1],args[2]);return 0;}
            if(args.Length==1 && args[0]=="--active-context"){InputControl.ActiveContext();return 0;}
            if(args.Length==1 && args[0]=="--test-window-resolution"){Destination.TestWindowResolution();Console.WriteLine("PASS Opera window resolution fixtures.");return 0;}
            if(args.Length==2 && args[0]=="--test-screen-ocr"){InputControl.TestScreenOcr(args[1]);return 0;}
            if(args.Length==1 && args[0]=="--list-windows"){Print(Destination.ClosableWindows());return 0;}
            if(args.Length==3 && args[0]=="--close-listed"){Destination.CloseListed(args[1],args[2]);return 0;}
            if(args.Length==3 && args[0]=="--window"){Destination.Arrange(args[1],args[2]);return 0;}
            if(args.Length==2 && args[0]=="--open"){SetThreadDpiAwarenessContext(new IntPtr(-4));Destination.Open(args[1]);}
            else if(args.Length==1&&args[0]=="--screen")Screen(1);
            else if(args.Length==2&&args[0]=="--screen"&&args[1]=="--pointer")Screen(0);
            else if(args.Length==3&&args[0]=="--screen"&&args[1]=="--display"){
                int displayNumber;if(!Int32.TryParse(args[2],out displayNumber)||displayNumber<1||displayNumber>16)throw new Exception("Display number must be from 1 to 16.");
                Screen(displayNumber);
            }
            else if(args.Length == 2 && args[0] == "--media" &&
                (Array.IndexOf(new[]{"refresh","toggle","next","previous","watch","pause","resume","netflix-pause","netflix-resume"},args[1]) >= 0 || IsVolumeAction(args[1]))) Media(args[1]);
            else return 2;
            return 0;
        } catch(Exception ex) {
            if(args.Length==2 && args[0]=="--media" && args[1]=="watch")
                Print(new {playing=false,error="Windows media access is unavailable. Moon will retry."});
            Console.Error.WriteLine(ex.Message); return 1;
        }
    }
    public static void Screen(int displayNumber){
        SetThreadDpiAwarenessContext(new IntPtr(-4));
        var displays=System.Windows.Forms.Screen.AllScreens.OrderBy(s=>s.Primary?0:1).ThenBy(s=>s.DeviceName,StringComparer.OrdinalIgnoreCase).ToArray();
        Point? pointer=null;
        if(displayNumber==0){
            pointer=Guide.PointWithMoon();
            displayNumber=Array.FindIndex(displays,d=>d.Bounds.Contains(pointer.Value))+1;
            System.Threading.Thread.Sleep(80);
        }
        if(displayNumber<1||displayNumber>displays.Length)throw new Exception("Display "+displayNumber+" is unavailable. Found "+displays.Length+" display(s).");
        var display=displays[displayNumber-1];
        var rect=display.Bounds;
        using(var raw=new Bitmap(rect.Width,rect.Height))
        using(var g=Graphics.FromImage(raw)){
            g.CopyFromScreen(rect.Location,Point.Empty,rect.Size);
            int w=Math.Min(1440,rect.Width);
            using(var scaled=new Bitmap(raw,w,Math.Max(1,rect.Height*w/rect.Width)))
            using(var bytes=new MemoryStream()){scaled.Save(bytes,ImageFormat.Jpeg);Print(new { image=Convert.ToBase64String(bytes.ToArray()),displayName=display.DeviceName,displayNumber,pointer=pointer.HasValue?new {x=pointer.Value.X-rect.X,y=pointer.Value.Y-rect.Y}:null,width=rect.Width,height=rect.Height });}
        }
    }
    static GlobalSystemMediaTransportControlsSession ActiveSession(GlobalSystemMediaTransportControlsSessionManager manager){
        var current=manager.GetCurrentSession();
        if(current!=null && current.GetPlaybackInfo().PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing)return current;
        foreach(var session in manager.GetSessions())
            if(session.GetPlaybackInfo().PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing)return session;
        return current;
    }
    static long TimelineSampleTime(GlobalSystemMediaTransportControlsSessionTimelineProperties timeline){
        var now=DateTimeOffset.UtcNow;
        var updated=timeline.LastUpdatedTime;
        return (updated.Year>1970 && updated<=now ? updated : now).ToUnixTimeMilliseconds();
    }
    static bool IsVolumeAction(string action){
        if(action=="volume-up"||action=="volume-down")return true;
        int value;return action.StartsWith("volume-set-",StringComparison.Ordinal)&&Int32.TryParse(action.Substring("volume-set-".Length),NumberStyles.None,CultureInfo.InvariantCulture,out value)&&value>=0&&value<=100;
    }
    public static void Media(string action,string source=null){
        if(IsVolumeAction(action)){
            using(var devices=new MMDeviceEnumerator())using(var output=devices.GetDefaultAudioEndpoint(DataFlow.Render,Role.Multimedia)){
                var endpoint=output.AudioEndpointVolume;float value=endpoint.MasterVolumeLevelScalar;
                if(action=="volume-up")value=Math.Min(1f,value+0.05f);
                else if(action=="volume-down")value=Math.Max(0f,value-0.05f);
                else value=Int32.Parse(action.Substring("volume-set-".Length),CultureInfo.InvariantCulture)/100f;
                endpoint.MasterVolumeLevelScalar=value;if(value>0)endpoint.Mute=false;
                Print(new{ok=true,volume=(int)Math.Round(endpoint.MasterVolumeLevelScalar*100),muted=endpoint.Mute});return;
            }
        }
        var manager=GlobalSystemMediaTransportControlsSessionManager.RequestAsync().AsTask().GetAwaiter().GetResult();
        if(action=="watch"){
            var parent=new System.Threading.Thread(()=>{Console.In.ReadToEnd();Environment.Exit(0);});parent.IsBackground=true;parent.Start();
            using(var changed=new System.Threading.AutoResetEvent(false)){
                manager.CurrentSessionChanged+=(a,b)=>changed.Set();
                manager.SessionsChanged+=(a,b)=>changed.Set();
                GlobalSystemMediaTransportControlsSession attached=null;
                Windows.Foundation.TypedEventHandler<GlobalSystemMediaTransportControlsSession,PlaybackInfoChangedEventArgs> playback=(a,b)=>changed.Set();
                Windows.Foundation.TypedEventHandler<GlobalSystemMediaTransportControlsSession,MediaPropertiesChangedEventArgs> metadata=(a,b)=>changed.Set();
                Windows.Foundation.TypedEventHandler<GlobalSystemMediaTransportControlsSession,TimelinePropertiesChangedEventArgs> timeline=(a,b)=>changed.Set();
                for(;;){
                    try{
                        var session=ActiveSession(manager);
                        if(!Object.ReferenceEquals(session,attached)){
                            if(attached!=null){attached.PlaybackInfoChanged-=playback;attached.MediaPropertiesChanged-=metadata;attached.TimelinePropertiesChanged-=timeline;}
                            attached=session;
                            if(attached!=null){attached.PlaybackInfoChanged+=playback;attached.MediaPropertiesChanged+=metadata;attached.TimelinePropertiesChanged+=timeline;}
                        }
                        if(session==null)Print(new {playing=false});
                        else{
                            var state=session.GetPlaybackInfo();var controls=state.Controls;var t=session.GetTimelineProperties();
                            var info=session.TryGetMediaPropertiesAsync().AsTask().GetAwaiter().GetResult();
                            Print(new {cover=Cover(session.SourceAppUserModelId+"|"+info.Artist+"|"+info.Title,info.Thumbnail),title=info.Title,artist=info.Artist,source=session.SourceAppUserModelId,playing=state.PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing,
                                duration=(t.EndTime-t.StartTime).TotalSeconds,position=(t.Position-t.StartTime).TotalSeconds,sampledAt=TimelineSampleTime(t),rate=state.PlaybackRate??1.0,toggle=controls.IsPlayPauseToggleEnabled||(state.PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing?controls.IsPauseEnabled:controls.IsPlayEnabled),next=controls.IsNextEnabled,previous=controls.IsPreviousEnabled});
                        }
                    }catch{Print(new{playing=false});}
                    changed.WaitOne(1500);
                }
            }
        }
        var s=ActiveSession(manager);
        if(source!=null){var matches=new System.Collections.Generic.List<GlobalSystemMediaTransportControlsSession>();foreach(var session in manager.GetSessions())if(session.SourceAppUserModelId.IndexOf(source,StringComparison.OrdinalIgnoreCase)>=0)matches.Add(session);// Several players in one app (two browser tabs): the one that is playing, if only one is.
            if(matches.Count>1){var playing=matches.FindAll(m=>m.GetPlaybackInfo().PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing);if(playing.Count==1)matches=playing;}
            if(matches.Count!=1)throw new Exception(matches.Count==0?"No music is playing in this app.":"Cannot identify a unique media session for this app.");s=matches[0];}
        if(action.StartsWith("netflix-")){
            action=action.Substring(8);
            var matches=new System.Collections.Generic.List<GlobalSystemMediaTransportControlsSession>();
            foreach(var candidate in manager.GetSessions()){
                var item=candidate.TryGetMediaPropertiesAsync().AsTask().GetAwaiter().GetResult();
                if((candidate.SourceAppUserModelId+" "+item.Title+" "+item.Artist+" "+item.AlbumTitle).IndexOf("netflix",StringComparison.OrdinalIgnoreCase)>=0)matches.Add(candidate);
            }
            if(matches.Count!=1){Print(new{ok=false,error=matches.Count==0?"Windows did not identify a Netflix player. Start the show, or say pause playback to use the active player.":"More than one Netflix player is open."});return;}
            s=matches[0];
        }
        if(s==null){Print(new { ok=false,error="Windows has no active media session.",title="No active player",artist="Play a track in a Windows media app." });return;}
        var before=(action=="next"||action=="previous")?s.TryGetMediaPropertiesAsync().AsTask().GetAwaiter().GetResult():null;
        bool ok=true;
        if(action=="pause" || action=="resume"){
            var state=s.GetPlaybackInfo();bool pause=action=="pause";
            bool already=pause?state.PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Paused:state.PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
            if(!already)ok=pause?s.TryPauseAsync().AsTask().GetAwaiter().GetResult():s.TryPlayAsync().AsTask().GetAwaiter().GetResult();
        }
        if(action=="toggle"){
            var info=s.GetPlaybackInfo();
            bool wasPlaying=info.PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
            if(info.Controls.IsPlayPauseToggleEnabled)ok=s.TryTogglePlayPauseAsync().AsTask().GetAwaiter().GetResult();
            else if(wasPlaying && info.Controls.IsPauseEnabled)ok=s.TryPauseAsync().AsTask().GetAwaiter().GetResult();
            else if(!wasPlaying && info.Controls.IsPlayEnabled)ok=s.TryPlayAsync().AsTask().GetAwaiter().GetResult();
            else ok=false;
            action=wasPlaying?"pause":"resume";
        }
        if(action=="next")ok=s.TrySkipNextAsync().AsTask().GetAwaiter().GetResult();
        if(action=="previous")ok=s.TrySkipPreviousAsync().AsTask().GetAwaiter().GetResult();
        var p=s.TryGetMediaPropertiesAsync().AsTask().GetAwaiter().GetResult();var playState=s.GetPlaybackInfo();
        if(ok&&(action=="pause"||action=="resume"||before!=null)){
            bool verified=false;
            for(int attempt=0;attempt<12;attempt++){
                p=s.TryGetMediaPropertiesAsync().AsTask().GetAwaiter().GetResult();playState=s.GetPlaybackInfo();
                verified=before!=null?(p.Title!=before.Title||p.Artist!=before.Artist):
                    playState.PlaybackStatus==(action=="pause"?GlobalSystemMediaTransportControlsSessionPlaybackStatus.Paused:GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing);
                if(verified)break;
                System.Threading.Thread.Sleep(100);
            }
            if(!verified){Print(new{ok=false,error="The player received the command, but its playback change could not be verified."});return;}
        }
        var timelineNow=s.GetTimelineProperties(); Print(new {duration=(timelineNow.EndTime-timelineNow.StartTime).TotalSeconds,position=(timelineNow.Position-timelineNow.StartTime).TotalSeconds,sampledAt=TimelineSampleTime(timelineNow),rate=playState.PlaybackRate??1.0,source=s.SourceAppUserModelId,title=p.Title,artist=p.Artist,playing=playState.PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing,
            toggle=playState.Controls.IsPlayPauseToggleEnabled||(playState.PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing?playState.Controls.IsPauseEnabled:playState.Controls.IsPlayEnabled),next=playState.Controls.IsNextEnabled,previous=playState.Controls.IsPreviousEnabled,ok=ok});
    }
}





