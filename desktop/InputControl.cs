using System;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Automation;
internal static partial class InputControl {
    [DllImport("user32")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32")] static extern bool SetCursorPos(int x,int y);
    [StructLayout(LayoutKind.Sequential)] struct Point {public int x,y;}
    [DllImport("user32")] static extern IntPtr WindowFromPoint(Point point);
    [DllImport("user32")] static extern IntPtr GetAncestor(IntPtr window,uint flag);
    [StructLayout(LayoutKind.Sequential)] struct Keyboard {public ushort vk,scan;public uint flags,time;public UIntPtr extra;}
    [StructLayout(LayoutKind.Sequential)] struct Mouse {public int x,y;public uint data,flags,time;public UIntPtr extra;}
    [StructLayout(LayoutKind.Explicit)] struct Payload {[FieldOffset(0)] public Mouse mouse;[FieldOffset(0)] public Keyboard key;}
    [StructLayout(LayoutKind.Sequential)] struct Input {public uint type;public Payload data;}
    [DllImport("user32",SetLastError=true)] static extern uint SendInput(uint count,Input[] inputs,int size);
    [StructLayout(LayoutKind.Sequential)] struct GuiThreadInfo {public uint size,flags;public IntPtr active,focus,capture,menuOwner,moveSize,caret;public System.Drawing.Rectangle caretRect;}
    [DllImport("user32",SetLastError=true)] static extern bool GetGUIThreadInfo(uint thread,ref GuiThreadInfo info);
    [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr window,IntPtr process);
    static void Send(Input[] events){if(SendInput((uint)events.Length,events,Marshal.SizeOf(typeof(Input)))!=events.Length)throw new Exception("Windows declined input to this window.");}
    static IntPtr FocusedControl(IntPtr window){
        var thread=GetWindowThreadProcessId(window,IntPtr.Zero);var info=new GuiThreadInfo{size=(uint)Marshal.SizeOf(typeof(GuiThreadInfo))};
        if(thread==0||!GetGUIThreadInfo(thread,ref info)||info.focus==IntPtr.Zero||GetAncestor(info.focus,2)!=window)return IntPtr.Zero;
        return info.focus;
    }
    public static bool Click(IntPtr window,AutomationElement el){
        try{return ClickAtPoint(window,el);}
        catch(UnauthorizedAccessException){return false;}
        catch(System.ComponentModel.Win32Exception){return false;}
        catch(InvalidOperationException){return false;}
    }
    static bool ClickAtPoint(IntPtr window,AutomationElement el){
        System.Windows.Point p;if(!el.TryGetClickablePoint(out p))return false;
        var pt=new Point{x=(int)Math.Round(p.X),y=(int)Math.Round(p.Y)};
        if(GetForegroundWindow()!=window || GetAncestor(WindowFromPoint(pt),2)!=window)return false;
        var bounds=el.Current.BoundingRectangle;Guide.Outline(new System.Drawing.Rectangle((int)bounds.X,(int)bounds.Y,(int)bounds.Width,(int)bounds.Height),el.Current.Name,"mouse");
        Guide.Glide(pt.x,pt.y);var start=System.Windows.Forms.Cursor.Position;
        for(int i=1;i<=8;i++){
            if(lease!=null)Check();if(GetForegroundWindow()!=window)return false;
            double f=i/8.0;f=f*f*(3-2*f);
            if(!SetCursorPos((int)Math.Round(start.X+(pt.x-start.X)*f),(int)Math.Round(start.Y+(pt.y-start.Y)*f)))return false;
            Thread.Sleep(14);
        }
        if(lease!=null)Check();if(GetForegroundWindow()!=window)return false;
        var hit=AutomationElement.FromPoint(p);
        while(hit!=null&&!Automation.Compare(hit,el))hit=TreeWalker.ControlViewWalker.GetParent(hit);
        if(hit==null)return false;if(lease!=null)Check();
        Guide.Mark(pt.x,pt.y,"click","mouse",el.Current.Name);Send(new[]{new Input{data=new Payload{mouse=new Mouse{flags=2}}},new Input{data=new Payload{mouse=new Mouse{flags=4}}}});
        return true;
    }
    [DllImport("user32")] static extern bool GetClientRect(IntPtr hwnd,out System.Drawing.Rectangle bounds);
    [DllImport("user32")] static extern bool ClientToScreen(IntPtr hwnd,ref Point point);
    static System.Drawing.Rectangle View(IntPtr hwnd){
        System.Drawing.Rectangle bounds;var pt=new Point();
        if(!GetClientRect(hwnd,out bounds)||!ClientToScreen(hwnd,ref pt)||bounds.Width<2||bounds.Height<2)throw new Exception("Window unavailable.");
        return System.Drawing.Rectangle.Intersect(new System.Drawing.Rectangle(pt.x,pt.y,bounds.Width,bounds.Height),System.Windows.Forms.Screen.FromHandle(hwnd).Bounds);
    }
    public static void Observe(string target){
        var hwnd=Destination.FindWindowForCommand(target);DisplayControl.Front(hwnd);
        if(GetForegroundWindow()!=hwnd)throw new Exception("Bring the requested window to the front.");
        var area=View(hwnd);int w=Math.Min(1120,area.Width),h=Math.Max(1,w*area.Height/area.Width);
        using(var raw=new System.Drawing.Bitmap(area.Width,area.Height))
        using(var graphics=System.Drawing.Graphics.FromImage(raw))
        using(var bytes=new System.IO.MemoryStream()){
            graphics.CopyFromScreen(area.Location,System.Drawing.Point.Empty,area.Size);
            using(var scaled=new System.Drawing.Bitmap(raw,w,h)){scaled.Save(bytes,System.Drawing.Imaging.ImageFormat.Jpeg);}
            Console.WriteLine(new System.Web.Script.Serialization.JavaScriptSerializer{MaxJsonLength=4000000}.Serialize(new {image=Convert.ToBase64String(bytes.ToArray()),w,h,stamp=String.Join(",",area.X,area.Y,area.Width,area.Height)}));
        }
    }
    public static void PointClick(string target,string coords){
        var hwnd=Destination.FindWindowForCommand(target);var area=View(hwnd);var parts=coords.Split(',');
        if(parts.Length!=6||String.Join(",",parts.Take(4))!=String.Join(",",area.X,area.Y,area.Width,area.Height))throw new Exception("Window moved; inspect it again.");
        int x=int.Parse(parts[4]),y=int.Parse(parts[5]);if(x<0||x>1000||y<0||y>1000)throw new Exception("Point outside the window.");
        var pt=new Point{x=area.Left+(area.Width-1)*x/1000,y=area.Top+(area.Height-1)*y/1000};
        ClickScreenPoint(hwnd,pt.x,pt.y);
    }
    internal static void ClickScreenPoint(IntPtr hwnd,int x,int y,IntPtr expected=default(IntPtr)){
        if(!View(hwnd).Contains(x,y))throw new Exception("Point outside the window.");
        var pt=new Point{x=x,y=y};
        if(GetForegroundWindow()!=hwnd||GetAncestor(WindowFromPoint(pt),2)!=hwnd)throw new Exception("Another window covers this target.");
        Guide.Glide(pt.x,pt.y);SetCursorPos(pt.x,pt.y);
        var hit=WindowFromPoint(pt);
        if(GetForegroundWindow()!=hwnd||GetAncestor(hit,2)!=hwnd||(expected!=IntPtr.Zero&&hit!=expected)||System.Windows.Forms.Cursor.Position!=new System.Drawing.Point(pt.x,pt.y))throw new Exception("Target changed before the click.");
        DisplayControl.CheckBrowseStop();
        Guide.Mark(pt.x,pt.y,"click","mouse","Click");
        Send(new[]{new Input{data=new Payload{mouse=new Mouse{flags=2}}},new Input{data=new Payload{mouse=new Mouse{flags=4}}}});
    }
    public static void Inspect(string name){
        var root=AutomationElement.FromHandle(Destination.FindWindowForCommand(name));
        bool notepad=String.Equals(name,"Notepad",StringComparison.OrdinalIgnoreCase);
        var supportedTypes=new[]{ControlType.Edit,ControlType.Button,ControlType.Hyperlink,ControlType.Text};
        if(notepad)supportedTypes=supportedTypes.Concat(new[]{ControlType.Document}).ToArray();
        var supported=new OrCondition(supportedTypes.Select(t=>(Condition)new PropertyCondition(AutomationElement.ControlTypeProperty,t)).ToArray());
        var rows=root.FindAll(TreeScope.Descendants,supported).Cast<AutomationElement>()
            .Where(e=>!e.Current.IsOffscreen && e.Current.IsEnabled && !e.Current.IsPassword &&
                (!String.IsNullOrEmpty(e.Current.Name)||notepad&&e.Current.ControlType==ControlType.Document) &&
                (String.IsNullOrEmpty(e.Current.Name)||e.Current.Name.Length<=120))
            .Take(70).Select(e=>new{name=String.IsNullOrEmpty(e.Current.Name)&&notepad&&e.Current.ControlType==ControlType.Document?"Notepad document":e.Current.Name,
                action=e.Current.ControlType==ControlType.Edit||e.Current.ControlType==ControlType.Document?"type":e.Current.ControlType==ControlType.Text?"observe":"click"}).ToArray();
        Console.WriteLine(new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(rows));
    }
    [DllImport("user32",CharSet=CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent,IntPtr after,string cls,string title);
    [DllImport("user32")] static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32")] static extern bool IsWindowEnabled(IntPtr hwnd);
    [DllImport("user32",EntryPoint="SendMessageTimeoutW",CharSet=CharSet.Unicode)]
    static extern IntPtr ReadEditor(IntPtr hwnd,uint msg,IntPtr count,System.Text.StringBuilder buffer,uint flags,uint ms,out IntPtr result);
    [DllImport("user32",EntryPoint="SendMessageTimeoutW",CharSet=CharSet.Unicode)]
    static extern IntPtr WriteEditor(IntPtr hwnd,uint msg,IntPtr undo,string text,uint flags,uint ms,out IntPtr result);

    internal static bool HasNotepadTabs(IntPtr window){
        return FindWindowEx(window,IntPtr.Zero,"NotepadTextBox",null)!=IntPtr.Zero;
    }
    static IntPtr NotepadEditor(IntPtr window){
        // Only a Notepad document. Never pick an Edit belonging to Find or a dialog.
        var box=IntPtr.Zero;
        while((box=FindWindowEx(window,box,"NotepadTextBox",null))!=IntPtr.Zero){
            if(!IsWindowVisible(box))continue;
            var editor=FindWindowEx(box,IntPtr.Zero,"RichEditD2DPT",null);
            if(IsWindowVisible(editor)&&IsWindowEnabled(editor))return editor;
        }
        if(HasNotepadTabs(window))return IntPtr.Zero;
        var classic=FindWindowEx(window,IntPtr.Zero,"Edit",null);
        return IsWindowVisible(classic)&&IsWindowEnabled(classic)?classic:IntPtr.Zero;
    }
    static IntPtr WaitForEditor(IntPtr window,IntPtr previous){
        var wait=System.Diagnostics.Stopwatch.StartNew();
        do{
            DisplayControl.CheckBrowseStop();
            if(GetForegroundWindow()!=window)throw new Exception("Notepad lost focus before the page was ready.");
            var editor=NotepadEditor(window);
            if(editor!=IntPtr.Zero&&editor!=previous)return editor;
            Thread.Sleep(35);
        }while(wait.ElapsedMilliseconds<1800);
        throw new Exception("I couldn't confirm the new Notepad editor.");
    }
    // Check the length first, so that a prefix (including a truncated surrogate)
    // can never pass as an empty page or an exact match.
    static bool NotepadMatches(IntPtr editor,string expected){
        const uint WM_GETTEXT=13,WM_GETTEXTLENGTH=14,SMTO_ABORTIFHUNG=2;
        IntPtr count;
        if(ReadEditor(editor,WM_GETTEXTLENGTH,IntPtr.Zero,null,SMTO_ABORTIFHUNG,300,out count)==IntPtr.Zero)
            throw new Exception("Notepad didn't confirm its text length.");
        if(count.ToInt64()!=expected.Length)return false;
        if(expected.Length==0)return true;
        var buffer=new System.Text.StringBuilder(expected.Length+2);
        if(ReadEditor(editor,WM_GETTEXT,(IntPtr)buffer.Capacity,buffer,SMTO_ABORTIFHUNG,300,out count)==IntPtr.Zero)
            throw new Exception("Notepad didn't confirm its text.");
        return count.ToInt64()==expected.Length&&buffer.ToString()==expected;
    }
    public static void EnsureNotepadNewPage(IntPtr window,bool alreadyOpen){
        var editor=WaitForEditor(window,IntPtr.Zero);
        if(!alreadyOpen&&NotepadMatches(editor,""))return;
        var root=AutomationElement.FromHandle(window);
        var add=root.FindFirst(TreeScope.Descendants,new AndCondition(
            new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Button),
            new PropertyCondition(AutomationElement.AutomationIdProperty,"AddButton")));
        DisplayControl.CheckBrowseStop();
        if(add==null||!add.Current.IsEnabled||add.Current.IsOffscreen)
            throw new Exception("I couldn't find New Tab in Notepad. I left the current page alone.");
        // WinUI reports no clickable point for AddButton even when its visible
        // rectangle is valid. ClickScreenPoint checks ownership on both sides of the move.
        var rect=add.Current.BoundingRectangle;
        if(rect.IsEmpty||rect.Width<2||rect.Height<2)throw new Exception("New Tab isn't visible.");
        ClickScreenPoint(window,(int)(rect.X+rect.Width/2),(int)(rect.Y+rect.Height/2));
        var next=WaitForEditor(window,editor);
        if(!NotepadMatches(next,""))throw new Exception("The new Notepad page isn't empty.");
    }
    static void TypeNotepad(string label,string text){
        bool boundWindow=label.StartsWith("window:",StringComparison.Ordinal);
        var window=GetForegroundWindow();
        if(boundWindow&&(window==IntPtr.Zero||DisplayControl.WindowToken(window)!=label))
            throw new Exception("The requested Notepad window changed. I didn't type.");
        if(!Destination.IsNotepad(window)||GetForegroundWindow()!=window)
            throw new Exception("The requested Notepad window is no longer in front.");
        var editor=WaitForEditor(window,IntPtr.Zero);
        if(!boundWindow&&label.Length!=0&&label!="Notepad document"&&
            !String.Equals(AutomationElement.FromHandle(editor).Current.Name,label,StringComparison.OrdinalIgnoreCase))
            throw new Exception("The requested field isn't the Notepad editor.");
        if(NotepadMatches(editor,text))return;
        if(!NotepadMatches(editor,""))throw new Exception("This Notepad page already has text. I left it alone.");
        var bounds=View(editor);
        int x=bounds.Left+bounds.Width/2,y=bounds.Top+bounds.Height/2;
        if(WindowFromPoint(new Point{x=x,y=y})!=editor)throw new Exception("Another window covers the Notepad editor.");
        DisplayControl.CheckBrowseStop();
        Guide.Outline(bounds,"Notepad","mouse");
        ClickScreenPoint(window,x,y,editor);
        for(int i=0;i<8&&FocusedControl(window)!=editor;i++)Thread.Sleep(20);
        DisplayControl.CheckBrowseStop();
        if(GetForegroundWindow()!=window||NotepadEditor(window)!=editor||FocusedControl(window)!=editor||!NotepadMatches(editor,""))
            throw new Exception("The Notepad page changed before I could write.");
        // One undoable Unicode edit, addressed to the verified control. A timeout
        // is ambiguous, so never fall back to typing a second copy.
        const uint EM_REPLACESEL=0x00c2,SMTO_ABORTIFHUNG=2;
        IntPtr result;
        Guide.Mark(x,y,"type","keyboard","Notepad");
        DisplayControl.CheckBrowseStop();
        WriteEditor(editor,EM_REPLACESEL,(IntPtr)1,text,SMTO_ABORTIFHUNG,500,out result);
        if(GetForegroundWindow()!=window||NotepadEditor(window)!=editor||!NotepadMatches(editor,text))
            throw new Exception("I couldn't verify the exact text in Notepad. I didn't repeat it.");
    }
    public static void Type(string windowName,string label,string text){
        if(text.Length==0||text.Length>1500||text.Any(char.IsControl))throw new Exception("Use a single line of text under 1,501 characters.");
        if(String.Equals(windowName,"Notepad",StringComparison.OrdinalIgnoreCase)){TypeNotepad(label,text);return;}
        var window=Destination.FindWindowForCommand(windowName);
        var root=AutomationElement.FromHandle(window);
        var requestedType=new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Edit);
        var fields=root.FindAll(TreeScope.Descendants,requestedType).Cast<AutomationElement>()
            .Where(e=>!e.Current.IsOffscreen&&e.Current.IsEnabled&&!e.Current.IsPassword&&
            (label.Length==0||String.Equals(label,e.Current.Name,StringComparison.OrdinalIgnoreCase))).ToArray();
        if(fields.Length!=1)throw new Exception(fields.Length==0?"Could not find a visible text field in the window.":"More than one visible text field matched in the window.");
        var field=fields[0];
        Destination.Highlight(window,12);
        var bounds=field.Current.BoundingRectangle;if(bounds.IsEmpty)throw new Exception("The text field has no visible click target.");
        if(GetForegroundWindow()!=window&&!DisplayControl.Front(window))throw new Exception("Could not focus the requested window.");
        ClickScreenPoint(window,(int)(bounds.X+bounds.Width/2),(int)(bounds.Y+bounds.Height/2));
        Thread.Sleep(80);
        if(GetForegroundWindow()!=window||!field.Current.HasKeyboardFocus)throw new Exception("Windows did not give that field keyboard focus. Click it and retry.");
        ValuePattern valuePattern=null;object valueObject;
        if(field.TryGetCurrentPattern(ValuePattern.Pattern,out valueObject))valuePattern=(ValuePattern)valueObject;
        var beforeText=valuePattern==null?null:valuePattern.Current.Value;
        var keys=text.SelectMany(c=>new[]{new Input{type=1,data=new Payload{key=new Keyboard{scan=c,flags=4}}},new Input{type=1,data=new Payload{key=new Keyboard{scan=c,flags=6}}}}).ToArray();
        Send(keys);
        if(valuePattern!=null&&String.IsNullOrEmpty(beforeText)&&!String.Equals(valuePattern.Current.Value,text,StringComparison.Ordinal))
            throw new Exception("I couldn't verify the exact text in that field. I didn't type it again.");
    }
}



