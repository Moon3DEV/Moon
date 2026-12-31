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
    [DllImport("user32",EntryPoint="SendMessageW",CharSet=CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr window,uint message,UIntPtr wParam,IntPtr lParam);
    static void Send(Input[] events){if(SendInput((uint)events.Length,events,Marshal.SizeOf(typeof(Input)))!=events.Length)throw new Exception("Windows declined input to this window.");}
    static IntPtr FocusedControl(IntPtr window){
        var thread=GetWindowThreadProcessId(window,IntPtr.Zero);var info=new GuiThreadInfo{size=(uint)Marshal.SizeOf(typeof(GuiThreadInfo))};
        if(thread==0||!GetGUIThreadInfo(thread,ref info)||info.focus==IntPtr.Zero||GetAncestor(info.focus,2)!=window)return IntPtr.Zero;
        return info.focus;
    }
    static bool SendUnicodeToFocusedControl(IntPtr window,string text){
        const uint WM_UNICHAR=0x0109,UNICODE_NOCHAR=0xffff;
        var focus=FocusedControl(window);
        if(focus==IntPtr.Zero||GetForegroundWindow()!=window)return false;
        // WM_UNICHAR accepts Unicode code points directly, avoiding a keyboard-layout
        // round trip for Notepad text. Use SendInput if the focused control declines it.
        if(SendMessage(focus,WM_UNICHAR,new UIntPtr(UNICODE_NOCHAR),IntPtr.Zero).ToInt64()!=1)return false;
        for(int i=0;i<text.Length;){
            if(GetForegroundWindow()!=window)throw new Exception("The target window changed while I typed.");
            int codepoint;
            if(Char.IsSurrogate(text[i])){
                if(!Char.IsHighSurrogate(text[i])||i+1>=text.Length||!Char.IsLowSurrogate(text[i+1]))return false;
                codepoint=Char.ConvertToUtf32(text[i],text[i+1]);
            }else codepoint=text[i];
            // A processed WM_UNICHAR commonly returns zero; the support probe above is
            // the only result that indicates whether this path can be used.
            SendMessage(focus,WM_UNICHAR,new UIntPtr((uint)codepoint),IntPtr.Zero);
            i+=codepoint>0xffff?2:1;
        }
        return true;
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
    internal static void ClickScreenPoint(IntPtr hwnd,int x,int y){
        if(!View(hwnd).Contains(x,y))throw new Exception("Point outside the window.");
        var pt=new Point{x=x,y=y};
        if(GetForegroundWindow()!=hwnd||GetAncestor(WindowFromPoint(pt),2)!=hwnd)throw new Exception("Another window covers this target.");
        Guide.Glide(pt.x,pt.y);SetCursorPos(pt.x,pt.y);
        if(GetForegroundWindow()!=hwnd||GetAncestor(WindowFromPoint(pt),2)!=hwnd||System.Windows.Forms.Cursor.Position!=new System.Drawing.Point(pt.x,pt.y))throw new Exception("Target changed before the click.");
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
    static AutomationElement[] NotepadSurfaces(IntPtr window){
        var root=AutomationElement.FromHandle(window);
        var types=new OrCondition(new[]{
            new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Document),
            new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Edit)
        });
        return root.FindAll(TreeScope.Descendants,types).Cast<AutomationElement>()
            .Where(e=>!e.Current.IsOffscreen&&e.Current.IsEnabled&&!e.Current.IsPassword).ToArray();
    }
    static bool TryReadText(AutomationElement field,out string text){
        text="";object pattern;
        try{
            if(field.TryGetCurrentPattern(TextPattern.Pattern,out pattern)){
                text=((TextPattern)pattern).DocumentRange.GetText(100000);return true;
            }
            if(field.TryGetCurrentPattern(ValuePattern.Pattern,out pattern)){
                text=((ValuePattern)pattern).Current.Value??"";return true;
            }
        }catch(InvalidOperationException){}catch(ElementNotAvailableException){}catch(System.Runtime.InteropServices.COMException){}
        return false;
    }
    static bool ContainsText(AutomationElement field,string text){
        object pattern;
        try{
            if(field.TryGetCurrentPattern(TextPattern.Pattern,out pattern))
                return ((TextPattern)pattern).DocumentRange.FindText(text,false,false)!=null;
            if(field.TryGetCurrentPattern(ValuePattern.Pattern,out pattern))
                return (((ValuePattern)pattern).Current.Value??"").IndexOf(text,StringComparison.Ordinal)>=0;
        }catch(InvalidOperationException){}catch(ElementNotAvailableException){}catch(System.Runtime.InteropServices.COMException){}
        return false;
    }
    public static void EnsureNotepadNewPage(IntPtr window){
        if(GetForegroundWindow()!=window)throw new Exception("Notepad changed before I opened a new page.");
        AutomationElement[] fields=null;AutomationElement active=null;string value="";bool readable=false;
        for(int attempt=0;attempt<5;attempt++){
            fields=NotepadSurfaces(window);
            active=fields.FirstOrDefault(e=>e.Current.HasKeyboardFocus);
            if(active==null)active=fields.FirstOrDefault();
            if(active!=null&&(readable=TryReadText(active,out value)))break;
            Thread.Sleep(60);
        }
        if(readable&&String.IsNullOrWhiteSpace(value))return;
        if(GetForegroundWindow()!=window)throw new Exception("Notepad changed before I opened a new page.");
        Send(new[]{
            new Input{type=1,data=new Payload{key=new Keyboard{vk=0x11}}},
            new Input{type=1,data=new Payload{key=new Keyboard{vk=0x4e}}},
            new Input{type=1,data=new Payload{key=new Keyboard{vk=0x4e,flags=2}}},
            new Input{type=1,data=new Payload{key=new Keyboard{vk=0x11,flags=2}}}
        });
        for(int attempt=0;attempt<8;attempt++){
            if(GetForegroundWindow()!=window)throw new Exception("Notepad changed while I opened a new page.");
            fields=NotepadSurfaces(window);
            active=fields.FirstOrDefault(e=>e.Current.HasKeyboardFocus);
            if(active==null)active=fields.FirstOrDefault();
            if(active!=null&&TryReadText(active,out value)&&String.IsNullOrWhiteSpace(value))return;
            Thread.Sleep(60);
        }
        throw new Exception("I could not confirm a blank Notepad page.");
    }
    public static void Type(string windowName,string label,string text){
        if(text.Length==0||text.Length>1500||text.Any(char.IsControl))throw new Exception("Use a single line of text under 1,501 characters.");
        var window=Destination.FindWindowForCommand(windowName);
        var root=AutomationElement.FromHandle(window);
        bool notepad=String.Equals(windowName,"Notepad",StringComparison.OrdinalIgnoreCase);
        Condition requestedType;
        if(notepad)requestedType=new OrCondition(new[]{
            new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Document),
            new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Edit)
        });
        else requestedType=new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Edit);
        var candidates=root.FindAll(TreeScope.Descendants,requestedType).Cast<AutomationElement>()
            .Where(e=>!e.Current.IsOffscreen&&e.Current.IsEnabled&&!e.Current.IsPassword&&
            (label.Length==0||String.Equals(label,e.Current.Name,StringComparison.OrdinalIgnoreCase)||
            notepad&&e.Current.ControlType==ControlType.Document&&String.IsNullOrEmpty(e.Current.Name)&&String.Equals(label,"Notepad document",StringComparison.OrdinalIgnoreCase))).ToArray();
        AutomationElement[] fields;
        if(notepad){
            // Windows Notepad can expose its writing surface as a Document,
            // while other versions expose it as an Edit. Prefer the actual
            // document surface so tabs or auxiliary edits cannot win.
            var documents=candidates.Where(e=>e.Current.ControlType==ControlType.Document).ToArray();
            fields=documents.Length>0?documents:candidates.Where(e=>e.Current.ControlType==ControlType.Edit).ToArray();
        }else fields=candidates.Where(e=>e.Current.ControlType==ControlType.Edit).ToArray();
        if(fields.Length!=1){
            var surface=notepad?"Notepad document editor":"visible text field";
            throw new Exception(fields.Length==0?"Could not find a "+surface+" in the window.":"More than one "+surface+" matched in the window.");
        }
        var field=fields[0];
        if(notepad&&ContainsText(field,text))return;
        Destination.Highlight(window,12);
        var bounds=field.Current.BoundingRectangle;if(bounds.IsEmpty)throw new Exception("The text field has no visible click target.");
        if(GetForegroundWindow()!=window&&!SetForegroundWindow(window))throw new Exception("Could not focus the requested window.");
        ClickScreenPoint(window,(int)(bounds.X+bounds.Width/2),(int)(bounds.Y+bounds.Height/2));
        Thread.Sleep(80);
        if(GetForegroundWindow()!=window||!field.Current.HasKeyboardFocus)throw new Exception("Windows did not give that field keyboard focus. Click it and retry.");
        if(notepad&&SendUnicodeToFocusedControl(window,text))return;
        var keys=text.SelectMany(c=>new[]{new Input{type=1,data=new Payload{key=new Keyboard{scan=c,flags=4}}},new Input{type=1,data=new Payload{key=new Keyboard{scan=c,flags=6}}}}).ToArray();
        Send(keys);
    }
}



