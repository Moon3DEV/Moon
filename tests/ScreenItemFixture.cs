using System.Linq;
using System;
using System.IO;
using System.Windows.Forms;
using System.Threading.Tasks;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Collections.Generic;
using System.Web.Script.Serialization;
class ScreenItemFixture {
 [DllImport("user32")]static extern bool AllowSetForegroundWindow(int pid);
 [DllImport("user32")]static extern bool ShowWindow(IntPtr w,int mode);
 static string helper,lease;static readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=3000000};
 static string Q(string s){return "\""+s.Replace("\\","\\").Replace("\"","\\\"")+"\"";}
 static async Task<string> Tool(string op,string target,object args){
 var p=new Process();p.StartInfo=new ProcessStartInfo(helper,"--agent "+op+" "+Q(target)+" "+Q(json.Serialize(args))+" "+Q(lease)){UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true};p.Start();AllowSetForegroundWindow(p.Id);
 var o=await p.StandardOutput.ReadToEndAsync();var e=await p.StandardError.ReadToEndAsync();p.WaitForExit();if(p.ExitCode!=0)throw new Exception(op+": "+e);p.Dispose();return o;
 }
 [STAThread]static void Main(string[] argv){
  helper=argv[0];lease=argv[1]+".lease";File.WriteAllText(lease,"test");
  using(var f=new Form{Text="Sophie screen resolution fixture",Width=600,Height=290}){
   var query=new TextBox{AccessibleName="Search",Dock=DockStyle.Top};
   var tile=new Button{Text="Fairy Lofi Playlist",Dock=DockStyle.Fill,Visible=false};
   var submit=new Button{Text="Search",Dock=DockStyle.Bottom};submit.Click+=(s,e)=>{if(query.Text=="fairy playlist"){tile.Visible=true;tile.Focus();}};
   f.Controls.Add(tile);f.Controls.Add(submit);f.Controls.Add(query);
   query.KeyDown+=(s,e)=>{if(e.KeyCode==Keys.Enter&&query.Text=="fairy playlist"){tile.Visible=true;e.SuppressKeyPress=true;tile.Focus();}};
   tile.Click+=(s,e)=>{f.Text="Fairy Lofi Playlist - playing";tile.Text="Pause";};
   f.Shown+=async(s,e)=>{try{
    await Task.Delay(200);ShowWindow(f.Handle,5);f.Activate();await Task.Delay(200);
    var bind=json.Deserialize<Dictionary<string,object>>(await Tool("bind",f.Text,new{}));string token=(string)bind["window"];
    f.Activate();query.Focus();await Task.Delay(120);await Tool("item-search",token,new{query="fairy playlist"});await Task.Delay(150);
    var view=json.Deserialize<Dictionary<string,object>>(await Tool("item-list",token,new{stamp=""}));
    var rows=(System.Collections.ArrayList)view["rows"];
    var item=rows.Cast<Dictionary<string,object>>().Single(r=>(string)r["name"]=="Fairy Lofi Playlist");
    if(((System.Collections.ArrayList)item["box"]).Count!=4)throw new Exception("Missing item bounds");
    var unchanged=json.Deserialize<Dictionary<string,object>>(await Tool("item-list",token,new{stamp=view["stamp"]}));
    if(!(bool)unchanged["cached"])throw new Exception("Static fixture was not cached");
    await Tool("item-activate",token,new{key=item["key"],name=item["name"],method="invoke"});await Task.Delay(120);
    var changed=json.Deserialize<Dictionary<string,object>>(await Tool("item-list",token,new{stamp=view["stamp"]}));
    if((bool)changed["cached"]||!((string)changed["title"]).Contains("playing"))throw new Exception("Change not verified");
    bool refused=false;try{await Tool("item-activate",token,new{key=item["key"],name=item["name"],method="invoke"});}catch(Exception ex){refused=ex.Message.Contains("changed");}
    if(!refused)throw new Exception("Stale target accepted");
    File.WriteAllText(argv[1],"PASS native search, visible item bounds, cache reuse, selected tile activation, changed title and rejection of stale target.");
   }catch(Exception ex){File.WriteAllText(argv[1],ex.ToString());}finally{File.Delete(lease);f.Close();}};Application.Run(f);
  }
 }
}
