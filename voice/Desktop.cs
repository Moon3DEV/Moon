using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using Windows.Media.Control;
internal static class Desktop {
    [DllImport("user32")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr value);
    static void Print(object value){Console.WriteLine(new JavaScriptSerializer { MaxJsonLength=4000000 }.Serialize(value));Console.Out.Flush();}
    public static void Screen(){
        SetThreadDpiAwarenessContext(new IntPtr(-4));
        var rect=System.Windows.Forms.Screen.PrimaryScreen.Bounds;
        using(var raw=new Bitmap(rect.Width,rect.Height))
        using(var g=Graphics.FromImage(raw)){
            g.CopyFromScreen(rect.Location,Point.Empty,rect.Size);
            int w=Math.Min(1440,rect.Width);
            using(var scaled=new Bitmap(raw,w,Math.Max(1,rect.Height*w/rect.Width)))
            using(var bytes=new MemoryStream()){scaled.Save(bytes,ImageFormat.Jpeg);Print(new { image=Convert.ToBase64String(bytes.ToArray()) });}
        }
    }
    public static void Media(string action){
        var manager=GlobalSystemMediaTransportControlsSessionManager.RequestAsync().AsTask().GetAwaiter().GetResult();
        if(action=="watch"){
            var parent=new System.Threading.Thread(()=>{Console.In.ReadToEnd();Environment.Exit(0);});parent.IsBackground=true;parent.Start();
            string last=null;
            for(;;){try{
                var session=manager.GetCurrentSession();
                bool playing=session!=null&&session.GetPlaybackInfo().PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
                var info=playing?session.TryGetMediaPropertiesAsync().AsTask().GetAwaiter().GetResult():null;
                string title=info==null?"":info.Title, artist=info==null?"":info.Artist, key=playing+"\n"+title+"\n"+artist;
                if(key!=last){var controls=session==null?null:session.GetPlaybackInfo().Controls;Print(new {playing=playing,title=title,artist=artist,toggle=controls!=null&&controls.IsPlayPauseToggleEnabled,next=controls!=null&&controls.IsNextEnabled,previous=controls!=null&&controls.IsPreviousEnabled});last=key;}
            }catch{if(last!="unavailable"){Print(new{playing=false});last="unavailable";}}
            System.Threading.Thread.Sleep(2000);}
        }
        var s=manager.GetCurrentSession();if(s==null){Print(new { title="No active player",artist="Play a track in a Windows media app." });return;}
        bool ok=true;
        if(action=="toggle")ok=s.TryTogglePlayPauseAsync().AsTask().GetAwaiter().GetResult();
        if(action=="next")ok=s.TrySkipNextAsync().AsTask().GetAwaiter().GetResult();
        if(action=="previous")ok=s.TrySkipPreviousAsync().AsTask().GetAwaiter().GetResult();
        var p=s.TryGetMediaPropertiesAsync().AsTask().GetAwaiter().GetResult();var state=s.GetPlaybackInfo();
        Print(new {title=p.Title,artist=p.Artist,playing=state.PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing,
            toggle=state.Controls.IsPlayPauseToggleEnabled,next=state.Controls.IsNextEnabled,previous=state.Controls.IsPreviousEnabled,ok=ok});
    }
}
