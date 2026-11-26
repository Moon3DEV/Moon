using System;
using System.IO;
using System.Windows.Forms;
using System.Threading.Tasks;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Collections.Generic;
using System.Web.Script.Serialization;
class AgentDiscordFixture {
 [DllImport("user32")]static extern bool AllowSetForegroundWindow(int pid);
 [DllImport("user32")]static extern bool ShowWindow(IntPtr w,int mode);
 static string helper,lease;static readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=3000000};
 static string Q(string s){return "\""+s.Replace("\\","\\").Replace("\"","\\\"")+"\"";}
 static async Task<string> Tool(string op,string target,object args){
 var p=new Process();p.StartInfo=new ProcessStartInfo(helper,"--agent "+op+" "+Q(target)+" "+Q(json.Serialize(args))+" "+Q(lease)){UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true};p.Start();AllowSetForegroundWindow(p.Id);
 var o=await p.StandardOutput.ReadToEndAsync();var e=await p.StandardError.ReadToEndAsync();p.WaitForExit();if(p.ExitCode!=0)throw new Exception(e);p.Dispose();return o;
 }
 [STAThread]static void Main(string[] argv){helper=argv[0];lease=argv[1]+".lease";File.WriteAllText(lease,"test");string delivery=null;
 using(var f=new Form{Text="Sophie offline Discord fixture",Width=620,Height=270,KeyPreview=true}){
 var search=new TextBox{AccessibleName="Quick switcher",Dock=DockStyle.Top,Visible=false};
 var maya=new Button{Text="Maya",AccessibleName="Maya",Dock=DockStyle.Top,Visible=false};
 var message=new TextBox{AccessibleName="Message @Maya",Dock=DockStyle.Bottom,Visible=false};
 var switcher=new Button{Text="Find or start a conversation",Dock=DockStyle.Top};switcher.Click+=(s,e)=>{search.Visible=true;search.Focus();};
 var send=new Button{Text="Send Message",Dock=DockStyle.Bottom,Visible=false};var chat=new Label{Dock=DockStyle.Fill};f.Controls.Add(chat);f.Controls.Add(maya);f.Controls.Add(search);f.Controls.Add(message);f.Controls.Add(switcher);f.Controls.Add(send);send.Click+=(s,e)=>{delivery=message.Text;chat.Text=delivery;message.Clear();};
 f.KeyDown+=(s,e)=>{if(e.Control&&e.KeyCode==Keys.K){search.Visible=true;search.Focus();e.SuppressKeyPress=true;}};
 search.TextChanged+=(s,e)=>maya.Visible=search.Text=="Maya";
 maya.Click+=(s,e)=>{maya.Visible=false;search.Visible=false;message.Visible=true;send.Visible=true;message.Focus();};
 message.KeyDown+=(s,e)=>{if(e.KeyCode==Keys.Enter){delivery=message.Text;chat.Text=delivery;message.Clear();e.SuppressKeyPress=true;}};
 f.Shown+=async(s,e)=>{try{await Task.Delay(200);ShowWindow(f.Handle,5);f.Activate();await Task.Delay(200);
 var bind=json.Deserialize<Dictionary<string,object>>(await Tool("bind",f.Text,new{}));var token=(string)bind["window"];
 var observation=json.Deserialize<Dictionary<string,object>>(await Tool("observe",token,new{}));if(((string)observation["image"]).Length<100)throw new Exception("No image");
 await Tool("key",token,new{key="Ctrl+K"});await Tool("type",token,new{text="Maya"});await Tool("control",token,new{name="Maya"});await Tool("type",token,new{text="I'll be late"});
 foreach(var wrong in new[]{new{recipient="Other",text="I'll be late"},new{recipient="Maya",text="Changed draft"}}){
   try{await Tool("send",token,wrong);throw new Exception("A mismatched message was accepted.");}catch(Exception ex){if(!(ex.Message.Contains("recipient")||ex.Message.Contains("draft differs")))throw;}
 }
 if(delivery!=null)throw new Exception("Delivery occurred before the exact approved envelope.");
 await Tool("send",token,new{recipient="Maya",text="I'll be late"});await Task.Delay(120);
 if(delivery!="I'll be late")throw new Exception("Fixture delivery did not verify.");File.WriteAllText(argv[1],"PASS local Windows Discord fixture verified from quick switcher through exact approved delivery.");
 }catch(Exception ex){File.WriteAllText(argv[1],ex.Message);}finally{File.Delete(lease);f.Close();}};Application.Run(f);}
 }
}

