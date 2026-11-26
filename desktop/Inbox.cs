using System;
using System.Diagnostics;
using System.Linq;
using System.Threading;
using System.Collections.Generic;
using System.Windows.Automation;
internal static class Inbox {
    static string Url(AutomationElement e){
        object value;
        return e.TryGetCurrentPattern(ValuePattern.Pattern,out value)?((ValuePattern)value).Current.Value:"";
    }
    static string Inspect(AutomationElement doc,bool gmail){
        var found=new List<string>();
        bool filtered=gmail && Uri.UnescapeDataString(Url(doc)).IndexOf("is:unread",StringComparison.OrdinalIgnoreCase)>=0;
        var rows=doc.FindAll(TreeScope.Descendants,new OrCondition(
            new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.DataItem),
            new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.ListItem),
            new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Custom)));
        foreach(AutomationElement row in rows){
            if(row.Current.IsOffscreen)continue;
            string name=(row.Current.Name??"").Trim();
            if(name.Length<4 || name.Length>500)continue;
            var legacy=row.GetCurrentPropertyValue(AutomationElement.HelpTextProperty) as string;
            bool messageRow=filtered && row.Current.ControlType==ControlType.DataItem;
            if(!messageRow && !System.Text.RegularExpressions.Regex.IsMatch(name+" "+legacy,@"\b(unread|non lu|não lid[oa]|ongelezen)\b",System.Text.RegularExpressions.RegexOptions.IgnoreCase))continue;
            if(!found.Contains(name))found.Add(name);
            if(found.Count==5)break;
        }
        if(found.Count>0)return "Visible unread items:\n"+String.Join("\n",found.Select(n=>"• "+n));
        var nodes=doc.FindAll(TreeScope.Descendants,new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Text));
        foreach(AutomationElement node in nodes){
            if(node.Current.IsOffscreen)continue;
            var n=node.Current.Name.Trim().ToLowerInvariant();
            if(filtered && (n.Contains("no messages matched your search")||n.Contains("nenhuma mensagem corresponde")||n.Contains("aucun message ne correspond")))return "Your unread inbox search returned no messages.";
        }
        return null;
    }
    public static void Check(string provider,string browser,string page=null){
        bool gmail=provider=="gmail";
        if(page==null && !gmail && provider!="outlook")throw new Exception("Choose Gmail or Outlook in the control panel.");
        string host=gmail?"mail.google.com":"outlook.live.com";
        Uri requested=null;
        if(page!=null){
            if(!Uri.TryCreate(page,UriKind.Absolute,out requested)||requested.Scheme!="https"||requested.UserInfo.Length!=0)throw new Exception("Use an HTTPS website address.");
            host=requested.Host;Destination.Open(requested.AbsoluteUri,browser);
        }else Destination.Open(gmail?"https://mail.google.com/mail/u/0/#search/in%3Ainbox%20is%3Aunread":"https://outlook.live.com/mail/0/inbox",browser);
        var timer=Stopwatch.StartNew();
        while(timer.Elapsed.TotalSeconds<10){
            try{
                var win=AutomationElement.FocusedElement;
                if(win!=null){
                    while(win!=null && win.Current.ControlType!=ControlType.Window)win=TreeWalker.ControlViewWalker.GetParent(win);
                    if(win!=null)foreach(AutomationElement doc in win.FindAll(TreeScope.Descendants,new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Document))){
                        Uri uri;if(!Uri.TryCreate(Url(doc),UriKind.Absolute,out uri)||uri.Scheme!="https"||uri.Host!=host||doc.Current.IsOffscreen)continue;
                        if(page!=null){
                            if(uri.AbsolutePath.TrimEnd('/')!=requested.AbsolutePath.TrimEnd('/'))continue;
                            var lines=doc.FindAll(TreeScope.Descendants,new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Text)).Cast<AutomationElement>()
                                .Where(n=>!n.Current.IsOffscreen && !n.Current.IsPassword).Select(n=>n.Current.Name.Trim()).Where(n=>n.Length>1).Distinct().Take(12).ToArray();
                            if(lines.Length>0){Console.WriteLine("Visible on "+host+":\n"+String.Join("\n",lines).Substring(0,Math.Min(1700,String.Join("\n",lines).Length)));return;}
                            continue;
                        }
                        var result=Inspect(doc,gmail);if(result!=null){Console.WriteLine(result);return;}
                    }
                }
            }catch(ElementNotAvailableException){}
            Thread.Sleep(500);
        }
        if(page!=null)throw new Exception("Opened the site, but could not read the requested page. Check the browser for sign-in or a redirect.");
        throw new Exception("Opened the inbox. I could not verify unread messages from the visible page. Check the selected account and sign in if prompted.");
    }
}


