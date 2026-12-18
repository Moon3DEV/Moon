use std::{fs, path::PathBuf, sync::{Mutex, atomic::{AtomicU64, Ordering}}, time::Duration};
use tauri::{AppHandle, Manager, PhysicalPosition, WebviewWindow};
use serde_json::{Value, json};


static POSITIONS: Mutex<Option<Value>> = Mutex::new(None);
static PLACED: Mutex<Vec<String>> = Mutex::new(Vec::new());
static REVISION: AtomicU64 = AtomicU64::new(0);
fn path(app:&AppHandle)->Option<PathBuf>{Some(crate::data_dir(app).ok()?.join("window-positions.json"))}

pub fn initialize(app:&AppHandle){
    let stored=path(app).and_then(|p|fs::read(p).ok()).and_then(|v|serde_json::from_slice(&v).ok()).filter(Value::is_object).unwrap_or(json!({}));
    *POSITIONS.lock().unwrap()=Some(stored);
    let app=app.clone();
    std::thread::spawn(move||{let mut saved=0;loop{
        let revision=REVISION.load(Ordering::Relaxed);
        std::thread::sleep(Duration::from_millis(600));
        if revision!=saved && revision==REVISION.load(Ordering::Relaxed){flush(&app);saved=revision;}
    }});
}
// Undocumented messages the Windows theme service uses to draw a caption.
const WM_NCUAHDRAWCAPTION: u32 = 0x00AE;
const WM_NCUAHDRAWFRAME: u32 = 0x00AF;

unsafe extern "system" fn frameless_proc(
    hwnd: windows_sys::Win32::Foundation::HWND, message: u32, wparam: usize, lparam: isize,
    _id: usize, _data: usize,
) -> isize {
    use windows_sys::Win32::UI::{
        Shell::DefSubclassProc,
        WindowsAndMessaging::{WM_NCACTIVATE, WM_NCPAINT},
    };
    match message {
        WM_NCPAINT | WM_NCUAHDRAWCAPTION | WM_NCUAHDRAWFRAME => 0,
        // Tauri still needs this message to track focus. An lparam of -1 tells
        // DefWindowProc to update the active state without repainting the frame.
        WM_NCACTIVATE => DefSubclassProc(hwnd, message, wparam, -1),
        _ => DefSubclassProc(hwnd, message, wparam, lparam),
    }
}

// An undecorated Tauri window keeps its WS_CAPTION style. Giving it a custom
// region turns off DWM frame rendering, so Windows can paint a classic title bar
// that shows through the transparent pixels around the island.
// Call this on the main thread, before the window is shown. The fault is only
// cosmetic, so a failure here must not stop Moon from starting.
pub fn suppress_native_frame(window: &WebviewWindow) -> Result<(), String> {
    let hwnd = window.hwnd().map_err(|e| e.to_string())?.0;
    let installed = unsafe {
        windows_sys::Win32::UI::Shell::SetWindowSubclass(hwnd, Some(frameless_proc), 1, 0)
    };
    if installed == 0 { return Err("Could not hide the native window frame.".into()); }
    Ok(())
}

pub fn moved(label:&str,pos:&PhysicalPosition<i32>){
    if !PLACED.lock().unwrap().iter().any(|v|v==label){return;}
    if pos.x<=-32000 || pos.y<=-32000{return;}
    if let Some(map)=POSITIONS.lock().unwrap().as_mut(){
        let point=json!([pos.x,pos.y]);
        if map[label]!=point{map[label]=point;REVISION.fetch_add(1,Ordering::Relaxed);}
    }
}
pub fn flush(app:&AppHandle){
    if let (Some(path),Some(data))=(path(app),POSITIONS.lock().unwrap().as_ref()){
        if let Some(parent)=path.parent(){let _=fs::create_dir_all(parent);}
        let tmp=path.with_extension("tmp");
        if fs::write(&tmp,data.to_string()).is_ok(){let _=fs::rename(tmp,path);}
    }
}

fn place(window:&WebviewWindow, main:&WebviewWindow)->Result<(),String>{
    let fallback=main.current_monitor().ok().flatten().or_else(||main.primary_monitor().ok().flatten()).ok_or("Display unavailable")?;
    let saved=POSITIONS.lock().unwrap().as_ref().and_then(|m|{
        let p=&m[window.label()];Some((i32::try_from(p[0].as_i64()?).ok()?,i32::try_from(p[1].as_i64()?).ok()?))
    });
    let size=window.outer_size().map_err(|e|e.to_string())?;
    let (w,h)=(size.width as i32,size.height as i32);
    let displays=window.available_monitors().map_err(|e|e.to_string())?;
    let found=saved.and_then(|(x,y)|displays.iter().find(|d|{
        let a=d.work_area();let cx=x+w/2;cx>=a.position.x && cx<a.position.x+a.size.width as i32 && y+20>=a.position.y && y+20<a.position.y+a.size.height as i32
    }).map(|d|(d,(x,y))));
    let (monitor,point)=found.unwrap_or_else(||{
        let a=fallback.work_area();let p=main.outer_position().unwrap_or(a.position);
        let point=if window.label()=="main"{(a.position.x+(a.size.width as i32-w)/2,a.position.y+(8.*fallback.scale_factor()) as i32)}
            else{(p.x+(main.outer_size().map(|s|s.width as i32).unwrap_or(w)-w)/2,p.y+(58.*fallback.scale_factor()) as i32)};
        (&fallback,point)
    });
    let a=monitor.work_area();let x=a.position.x;let y=a.position.y;
    let target=PhysicalPosition::new(point.0.clamp(x,(x+a.size.width as i32-w).max(x)),point.1.clamp(y,(y+a.size.height as i32-h).max(y)));
    window.set_position(target).map_err(|e|e.to_string())?;
    let mut placed=PLACED.lock().unwrap();if !placed.iter().any(|v|v==window.label()){placed.push(window.label().to_owned());}
    Ok(())
}
#[tauri::command]
pub async fn anchor(window:WebviewWindow)->Result<(),String>{place(&window,&window)}
#[tauri::command]
pub async fn center_island(window:WebviewWindow)->Result<(),String>{
    let m=window.current_monitor().map_err(|e|e.to_string())?.ok_or("Display unavailable")?;
    let a=m.work_area();let w=window.outer_size().map_err(|e|e.to_string())?.width as i32;
    window.set_position(PhysicalPosition::new(a.position.x+(a.size.width as i32-w)/2,a.position.y)).map_err(|e|e.to_string())?;
    tell(&window,Dock::Top,logical_size("main").width/2.);
    Ok(())
}
/// Where the island sits on its display: against one edge, or in a corner (against two).
#[derive(Clone,Copy,PartialEq,Debug)]
enum Dock{Top,Bottom,Left,Right,TopLeft,TopRight,BottomLeft,BottomRight}
impl Dock{
    const ALL:[Dock;8]=[Dock::Top,Dock::Bottom,Dock::Left,Dock::Right,Dock::TopLeft,Dock::TopRight,Dock::BottomLeft,Dock::BottomRight];
    fn name(self)->&'static str{
        match self{Dock::Top=>"top",Dock::Bottom=>"bottom",Dock::Left=>"left",Dock::Right=>"right",
            Dock::TopLeft=>"top-left",Dock::TopRight=>"top-right",Dock::BottomLeft=>"bottom-left",Dock::BottomRight=>"bottom-right"}
    }
    fn parse(name:&str)->Option<Dock>{Dock::ALL.into_iter().find(|d|d.name()==name)}
    /// The side it touches: (Some(false) left, Some(true) right) and (Some(false) top, Some(true) bottom).
    fn sides(self)->(Option<bool>,Option<bool>){
        match self{Dock::Top=>(None,Some(false)),Dock::Bottom=>(None,Some(true)),Dock::Left=>(Some(false),None),Dock::Right=>(Some(true),None),
            Dock::TopLeft=>(Some(false),Some(false)),Dock::TopRight=>(Some(true),Some(false)),
            Dock::BottomLeft=>(Some(false),Some(true)),Dock::BottomRight=>(Some(true),Some(true))}
    }
}
/// (left, top, right, bottom)
type Rect=(f64,f64,f64,f64);
/// Which edge or corner the island docks to when it is let go: the nearest edge, or a corner
/// when the island is within `near` of two edges. All values are physical pixels on screen.
fn choose_dock(area:Rect,island:Rect,near:f64)->Dock{
    let (l,t,r,b)=area;let (il,it,ir,ib)=island;
    let (side,side_gap)=if il-l<=r-ir{(false,il-l)}else{(true,r-ir)};
    let (level,level_gap)=if it-t<=b-ib{(false,it-t)}else{(true,b-ib)};
    match (side_gap<near&&level_gap<near,side,level){
        (true,false,false)=>Dock::TopLeft,(true,true,false)=>Dock::TopRight,
        (true,false,true)=>Dock::BottomLeft,(true,true,true)=>Dock::BottomRight,
        _ if level_gap<=side_gap=>if level{Dock::Bottom}else{Dock::Top},
        _=>if side{Dock::Right}else{Dock::Left},
    }
}
/// Where the window goes so the island sits against its dock, and where the island's centre is along
/// that edge in page pixels. The whole window always stays on the display (a window hanging off one
/// display would spill onto the next); the page moves the island inside the window instead.
fn dock_window(area:Rect,window:(f64,f64),scale:f64,dock:Dock,centre:(f64,f64))->((f64,f64),f64){
    let (l,t,r,b)=area;let (w,h)=window;
    let fit=|v:f64,lo:f64,hi:f64|v.clamp(lo,hi.max(lo));
    let (side,level)=dock.sides();
    let x=fit(match side{Some(false)=>l,Some(true)=>r-w,None=>centre.0-w/2.},l,r-w);
    let y=fit(match level{Some(false)=>t,Some(true)=>b-h,None=>centre.1-h/2.},t,b-h);
    let along=if matches!(dock,Dock::Left|Dock::Right){(centre.1-y)/scale}else{(centre.0-x)/scale};
    ((x,y),along)
}
/// Tells the page where its island is docked. The page lays the island out to match.
fn tell(window:&WebviewWindow,dock:Dock,along:f64){
    if window.label()=="main"{let _=window.eval(&format!("window.moonIslandDock?.('{}',{along:.1})",dock.name()));}
}
/// Docks the island. `island` is its box in the page (left, top, right, bottom); with no `dock`,
/// the nearest edge or corner is chosen, as after a drag.
fn dock_island(window:&WebviewWindow,island:[f64;4],dock:Option<Dock>)->Result<Dock,String>{
    let pos=window.outer_position().map_err(|e|e.to_string())?;
    let size=window.outer_size().map_err(|e|e.to_string())?;
    let scale=window.scale_factor().map_err(|e|e.to_string())?;
    let (x,y)=(pos.x as f64,pos.y as f64);
    let shown=(x+island[0]*scale,y+island[1]*scale,x+island[2]*scale,y+island[3]*scale);
    let centre=((shown.0+shown.2)/2.,(shown.1+shown.3)/2.);
    let monitor=window.monitor_from_point(centre.0,centre.1).map_err(|e|e.to_string())?
        .or(window.current_monitor().map_err(|e|e.to_string())?).ok_or("Display unavailable")?;
    let a=monitor.work_area();
    let area=(a.position.x as f64,a.position.y as f64,a.position.x as f64+a.size.width as f64,a.position.y as f64+a.size.height as f64);
    let dock=dock.unwrap_or_else(||choose_dock(area,shown,48.*scale));
    let ((x,y),along)=dock_window(area,(size.width as f64,size.height as f64),scale,dock,centre);
    let target=PhysicalPosition::new(x.round() as i32,y.round() as i32);
    if target!=pos{window.set_position(target).map_err(|e|e.to_string())?;}
    tell(window,dock,along);
    Ok(dock)
}
/// Keeps a whole window on its display: the player, tool windows and the buddy.
fn keep_on_screen(window:&WebviewWindow)->Result<(),String>{
    let pos=window.outer_position().map_err(|e|e.to_string())?;
    let size=window.outer_size().map_err(|e|e.to_string())?;
    let (w,h)=(size.width as i32,size.height as i32);
    let monitor=window.monitor_from_point((pos.x+w/2) as f64,(pos.y+h/2) as f64).map_err(|e|e.to_string())?
        .or(window.current_monitor().map_err(|e|e.to_string())?).ok_or("Display unavailable")?;
    let a=monitor.work_area();
    let x=pos.x.clamp(a.position.x,(a.position.x+a.size.width as i32-w).max(a.position.x));
    let y=pos.y.clamp(a.position.y,(a.position.y+a.size.height as i32-h).max(a.position.y));
    if (x,y)!=(pos.x,pos.y){window.set_position(PhysicalPosition::new(x,y)).map_err(|e|e.to_string())?;}
    Ok(())
}
fn settle(window:&WebviewWindow,island:Option<[f64;4]>)->Result<String,String>{
    match island{Some(island)=>dock_island(window,island,None).map(|d|d.name().to_owned()),None=>keep_on_screen(window).map(|_|String::new())}
}
/// Called after the page loads or the display changes: keeps the island docked where it was.
#[tauri::command]
pub async fn settle_island(window:WebviewWindow,island:[f64;4],dock:String)->Result<String,String>{
    dock_island(&window,island,Some(Dock::parse(&dock).unwrap_or(Dock::Top))).map(|d|d.name().to_owned())
}
/// Moves a window with the pointer. When the button is released the island docks to the nearest
/// edge or corner, and any other window is brought back on screen.
#[tauri::command]
pub async fn move_window(window:WebviewWindow,horizontal:bool,island:Option<[f64;4]>)->Result<String,String>{
    if !horizontal{
        window.start_dragging().map_err(|e|e.to_string())?;
        return tauri::async_runtime::spawn_blocking(move||{
            use windows_sys::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;
            // Windows moves the window until the button is released.
            let started=std::time::Instant::now();
            while unsafe{GetAsyncKeyState(1)}<0&&started.elapsed()<Duration::from_secs(120){std::thread::sleep(Duration::from_millis(15));}
            settle(&window,island)
        }).await.map_err(|e|e.to_string())?;
    }
    tauri::async_runtime::spawn_blocking(move||{
        use windows_sys::Win32::{Foundation::POINT,UI::{Input::KeyboardAndMouse::GetAsyncKeyState,WindowsAndMessaging::GetCursorPos}};
        let origin=window.outer_position().map_err(|e|e.to_string())?;
        let mut start=POINT{x:0,y:0};if unsafe{GetCursorPos(&mut start)}==0{return Err("Cursor unavailable".into());}
        let mut last=origin.x;
        while unsafe{GetAsyncKeyState(1)}<0{
            let mut cursor=start;if unsafe{GetCursorPos(&mut cursor)}==0{break}
            // The window may pass the screen edge while moving, so the island can reach a corner.
            // It is brought back on screen and docked when the button is released.
            let x=origin.x+cursor.x-start.x;
            if x!=last{window.set_position(PhysicalPosition::new(x,origin.y)).map_err(|e|e.to_string())?;last=x;}
            std::thread::sleep(Duration::from_millis(12));
        }
        settle(&window,island)
    }).await.map_err(|e|e.to_string())?
}

pub fn logical_size(label:&str)->tauri::LogicalSize<f64>{
    match label{
        "buddy"=>tauri::LogicalSize::new(152.,198.),
        "main"=>tauri::LogicalSize::new(720.,560.),
        "tool-music"=>tauri::LogicalSize::new(360.,202.),
        "tool-chess"=>tauri::LogicalSize::new(360.,432.),
        "tool-calculator"=>tauri::LogicalSize::new(360.,360.),
        _=>tauri::LogicalSize::new(360.,222.),
    }
}
#[tauri::command]
pub async fn move_island_display(window:WebviewWindow,display:String,player:Option<bool>,frame:Option<String>)->Result<(),String>{
    let mut displays=window.available_monitors().map_err(|e|e.to_string())?;
    displays.sort_by_key(|m|(m.position().x,m.position().y));
    let current=window.current_monitor().map_err(|e|e.to_string())?.ok_or("Current display unavailable")?;
    let target=if display=="current"{&current}else if display=="other"{
        let mut others=displays.iter().filter(|m|m.position()!=current.position());
        let dest=others.next().ok_or("Only one display is connected.")?;
        if others.next().is_some(){return Err("Which display number should I use?".into());}
        dest
    }else{display.parse::<usize>().ok().and_then(|i|i.checked_sub(1)).and_then(|i|displays.get(i)).ok_or("That display is unavailable.")?};
    let area=target.work_area();
    let tool=frame.as_deref().or_else(||if player==Some(true){Some("music")}else{None});
    let surface=if let Some(key)=tool{
        let title=match key{"music"=>"Music","chess"=>"Chess","calculator"=>"Calculator","notes"=>"Notes","timer"=>"Timer",_=>return Err("Unknown built-in tool.".into())};
        let label=format!("tool-{key}");
        if let Some(w)=window.app_handle().get_webview_window(&label){w}else{
            let size=logical_size(&label);let page=if key=="music"{"player.html"}else{"tool.html"};
            tauri::WebviewWindowBuilder::new(window.app_handle(),label.as_str(),tauri::WebviewUrl::App(page.into())).title(format!("Sophie · {title}")).inner_size(size.width,size.height).visible(false).focused(false).decorations(false).transparent(true).resizable(false).shadow(false).always_on_top(true).build().map_err(|e|e.to_string())?
        }
    }else{window};
    let width=(logical_size(surface.label()).width*target.scale_factor()).round() as i32;
    surface.set_position(PhysicalPosition::new(area.position.x+(area.size.width as i32-width)/2,area.position.y+(8.*target.scale_factor()).round() as i32)).map_err(|e|e.to_string())?;
    surface.show().map_err(|e|e.to_string())?;
    tell(&surface,Dock::Top,logical_size("main").width/2.);
    let expected=*target.position();
    tauri::async_runtime::spawn_blocking(move||{
        for _ in 0..15{
            if surface.is_visible().unwrap_or(false)&&surface.current_monitor().ok().flatten().is_some_and(|m|*m.position()==expected){return Ok(())}
            std::thread::sleep(std::time::Duration::from_millis(40));
        }
        Err("Could not verify the window on that display.".to_owned())
    }).await.map_err(|e|e.to_string())?
}
fn perch(window:&WebviewWindow,monitor:&tauri::Monitor)->Result<(),String>{
    let a=monitor.work_area();let scale=monitor.scale_factor();
    let x=window.outer_position().map(|p|p.x).unwrap_or(a.position.x+a.size.width as i32/2);
    window.set_position(PhysicalPosition::new(x.clamp(a.position.x,(a.position.x+a.size.width as i32-(152.*scale) as i32).max(a.position.x)),a.position.y+a.size.height as i32-(198.*scale).round() as i32)).map_err(|e|e.to_string())
}
#[tauri::command]
pub async fn dock_buddy(window:WebviewWindow)->Result<(),String>{
    if window.label()!="buddy"{return Err("Select the buddy first.".into());}
    perch(&window,&window.current_monitor().map_err(|e|e.to_string())?.ok_or("Display unavailable")?)
}
#[tauri::command]
pub async fn buddy(window:WebviewWindow,show:bool)->Result<(),String>{
    let app=window.app_handle();
    if let Some(pet)=app.get_webview_window("buddy"){
        if show{pet.eval("dispatchEvent(new Event('buddy-show'))").map_err(|e|e.to_string())?;return pet.show().map_err(|e|e.to_string());}
        return pet.hide().map_err(|e|e.to_string());
    }
    if !show{return Ok(());}
    let pet=tauri::WebviewWindowBuilder::new(app,"buddy",tauri::WebviewUrl::App("buddy.html".into()))
        .title("Moon buddy").inner_size(152.,198.).visible(false).focused(false).transparent(true).decorations(false).resizable(false).shadow(false).skip_taskbar(true).always_on_top(true).build().map_err(|e|e.to_string())?;
    let saved=POSITIONS.lock().unwrap().as_ref().is_some_and(|m|m["buddy"].is_array());
    place(&pet,&window)?;
    if !saved{perch(&pet,&window.current_monitor().map_err(|e|e.to_string())?.ok_or("Display unavailable")?)?;}
    pet.show().map_err(|e|e.to_string())
}

#[tauri::command]
pub async fn close_player(window:WebviewWindow)->Result<(),String>{
    if !window.label().starts_with("tool-"){return Err("Invalid player window".into());}
    window.close().map_err(|e|e.to_string())
}

#[tauri::command]
pub async fn close_tool_frame(window:WebviewWindow,frame:String)->Result<bool,String>{
    if window.label()!="main" || !matches!(frame.as_str(),"music"|"chess"|"timer"|"notes"|"calculator"){
        return Err("Unknown tool window.".into());
    }
    if let Some(tool)=window.get_webview_window(&format!("tool-{frame}")){
        tool.close().map_err(|e|e.to_string())?;
        tauri::async_runtime::spawn_blocking(move||{
            for _ in 0..20{
                if window.get_webview_window(&format!("tool-{frame}")).is_none(){return Ok(true)}
                std::thread::sleep(std::time::Duration::from_millis(40));
            }
            Err("Could not verify that the tool window closed.".to_owned())
        }).await.map_err(|e|e.to_string())?
    }else{Ok(false)}
}

#[cfg(test)]
mod dock_tests {
    use super::{choose_dock,dock_window,Dock};
    // A 1080p display at 100% with a 48 px taskbar, and Moon's 720 × 560 window.
    const AREA:(f64,f64,f64,f64)=(0.,0.,1920.,1032.);
    const WINDOW:(f64,f64)=(720.,560.);
    const NEAR:f64=48.;
    // An island 182 × 53 centred on (x, y).
    fn island(x:f64,y:f64)->(f64,f64,f64,f64){(x-91.,y-26.5,x+91.,y+26.5)}

    #[test]
    fn docks_to_the_nearest_edge() {
        assert_eq!(choose_dock(AREA,island(960.,40.),NEAR),Dock::Top);
        assert_eq!(choose_dock(AREA,island(960.,990.),NEAR),Dock::Bottom);
        assert_eq!(choose_dock(AREA,island(120.,500.),NEAR),Dock::Left);
        assert_eq!(choose_dock(AREA,island(1800.,500.),NEAR),Dock::Right);
        // Exactly as close to the top as to the left: the top wins, so the island stays level.
        assert_eq!(choose_dock(AREA,(200.,200.,382.,253.),NEAR),Dock::Top);
    }

    #[test]
    fn docks_to_a_corner_near_two_edges() {
        assert_eq!(choose_dock(AREA,island(110.,40.),NEAR),Dock::TopLeft);
        assert_eq!(choose_dock(AREA,island(1810.,40.),NEAR),Dock::TopRight);
        assert_eq!(choose_dock(AREA,island(110.,1000.),NEAR),Dock::BottomLeft);
        assert_eq!(choose_dock(AREA,island(1810.,1000.),NEAR),Dock::BottomRight);
        // Dragged past the corner.
        assert_eq!(choose_dock(AREA,island(-50.,-20.),NEAR),Dock::TopLeft);
    }

    #[test]
    fn the_window_stays_on_the_display_and_the_island_reaches_the_edge() {
        // Along the top, far from the sides: the window centres on the island.
        assert_eq!(dock_window(AREA,WINDOW,1.,Dock::Top,(960.,40.)),((600.,0.),360.));
        // Near the left of the top edge the window stops at the display edge and the island moves inside it.
        assert_eq!(dock_window(AREA,WINDOW,1.,Dock::Top,(100.,40.)),((0.,0.),100.));
        assert_eq!(dock_window(AREA,WINDOW,1.,Dock::Bottom,(1900.,990.)),((1200.,472.),700.));
        // On the sides the island's centre is given down the window.
        assert_eq!(dock_window(AREA,WINDOW,1.,Dock::Left,(30.,500.)),((0.,220.),280.));
        assert_eq!(dock_window(AREA,WINDOW,1.,Dock::Right,(1890.,1000.)),((1200.,472.),528.));
        assert_eq!(dock_window(AREA,WINDOW,1.,Dock::BottomRight,(1890.,1000.)).0,(1200.,472.));
        assert_eq!(dock_window(AREA,WINDOW,1.,Dock::TopLeft,(-40.,-40.)).0,(0.,0.));
    }

    #[test]
    fn works_at_other_scales_and_on_a_second_display() {
        // 150 %: the window is 1080 × 840 physical pixels; `along` is in page pixels.
        assert_eq!(dock_window(AREA,(1080.,840.),1.5,Dock::Top,(150.,40.)),((0.,0.),100.));
        // A display above the first one.
        let above=(0.,-1080.,1920.,-48.);
        assert_eq!(choose_dock(above,island(960.,-90.),NEAR),Dock::Bottom);
        assert_eq!(dock_window(above,WINDOW,1.,Dock::Bottom,(960.,-90.)),((600.,-608.),360.));
    }

    #[test]
    fn names_round_trip() {
        for dock in Dock::ALL{assert_eq!(Dock::parse(dock.name()),Some(dock));}
        assert_eq!(Dock::parse("middle"),None);
    }
}
