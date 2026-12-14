using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Windows.Forms;

internal static partial class InputControl {
    static Rectangle TaskClient(IntPtr window){
        Rectangle size;
        var origin=new Point();
        if(!GetClientRect(window,out size)||size.Width<2||size.Height<2||
            size.Width>10000||size.Height>10000||(long)size.Width*size.Height>40000000||
            !ClientToScreen(window,ref origin))
            throw new Exception("The target window has no usable capture area.");
        return new Rectangle(origin.x,origin.y,size.Width,size.Height);
    }

    static bool HasCaptureDetail(Bitmap bitmap,Rectangle area){
        var first=bitmap.GetPixel(area.Left+area.Width/32,area.Top+area.Height/24);
        int different=0;
        for(int y=1;y<24;y++)for(int x=1;x<32;x++){
            var pixel=bitmap.GetPixel(area.Left+area.Width*x/32,area.Top+area.Height*y/24);
            if(Math.Abs(pixel.R-first.R)+Math.Abs(pixel.G-first.G)+Math.Abs(pixel.B-first.B)>20&&++different>=4)
                return true;
        }
        return false;
    }

    static Bitmap TaskClientCapture(Rectangle client,bool browser,out string method,Rectangle sample=default(Rectangle)){
        var bitmap=new Bitmap(client.Width,client.Height,PixelFormat.Format24bppRgb);
        if(sample.IsEmpty)sample=new Rectangle(0,0,client.Width,client.Height);
        try{
            using(var g=Graphics.FromImage(bitmap)){
                // Chromium uses a composed surface. A successful PrintWindow call
                // can still return a blank or stale page, so prefer the visible client.
                if(browser&&CopyVisibleClient(g,client)&&HasCaptureDetail(bitmap,sample)){
                    method="foreground client";
                    return bitmap;
                }
                g.Clear(Color.Black);
                var dc=g.GetHdc();bool painted;
                try{painted=PrintWindow(bound,dc,3);}finally{g.ReleaseHdc(dc);}
                Check(false);
                if(GetForegroundWindow()!=bound||TaskClient(bound)!=client)
                    throw new Exception("The target window changed during capture.");
                if(painted&&HasCaptureDetail(bitmap,sample)){
                    method="window render";
                    return bitmap;
                }
                if(!browser&&CopyVisibleClient(g,client)&&HasCaptureDetail(bitmap,sample)){
                    method="foreground client";
                    return bitmap;
                }
            }
            throw new Exception("Windows returned an empty or covered image for the target window.");
        }catch{
            bitmap.Dispose();
            throw;
        }
    }

    static bool CopyVisibleClient(Graphics g,Rectangle client){
        if(GetForegroundWindow()!=bound)return false;
        var before=Destination.CaptureCovers(bound,client);
        if(before==null)return false;
        try{g.CopyFromScreen(client.Location,System.Drawing.Point.Empty,client.Size,CopyPixelOperation.SourceCopy);}
        catch(System.ComponentModel.Win32Exception){return false;}
        var after=Destination.CaptureCovers(bound,client);
        Check(false);
        if(after==null||GetForegroundWindow()!=bound||TaskClient(bound)!=client)
            throw new Exception("The target window changed during capture.");

        using(var allowed=new Region()){
            allowed.MakeEmpty();
            foreach(var screen in Screen.AllScreens)allowed.Union(Rectangle.Intersect(client,screen.Bounds));
            foreach(var cover in before.Concat(after))allowed.Exclude(cover);
            allowed.Translate(-client.Left,-client.Top);
            using(var masked=new Region(new Rectangle(System.Drawing.Point.Empty,client.Size))){
                masked.Exclude(allowed);
                g.FillRegion(Brushes.Black,masked);
            }
        }
        return true;
    }

    static Bitmap CaptureCrop(Bitmap source,Rectangle crop,int width,int height){
        var scaled=new Bitmap(width,height,PixelFormat.Format24bppRgb);
        using(var g=Graphics.FromImage(scaled)){
            g.InterpolationMode=InterpolationMode.HighQualityBilinear;
            g.DrawImage(source,new Rectangle(0,0,width,height),crop,GraphicsUnit.Pixel);
        }
        return scaled;
    }

    static string EncodeCapture(Bitmap source,Rectangle crop,int longestSide,long quality){
        double scale=Math.Min(1.0,(double)longestSide/Math.Max(crop.Width,crop.Height));
        using(var image=CaptureCrop(source,crop,Math.Max(1,(int)Math.Round(crop.Width*scale)),Math.Max(1,(int)Math.Round(crop.Height*scale))))
        using(var stream=new MemoryStream()){
            var encoder=ImageCodecInfo.GetImageEncoders().First(e=>e.MimeType=="image/jpeg");
            using(var settings=new EncoderParameters(1)){
                settings.Param[0]=new EncoderParameter(Encoder.Quality,quality);
                image.Save(stream,encoder,settings);
            }
            return Convert.ToBase64String(stream.ToArray());
        }
    }
}
