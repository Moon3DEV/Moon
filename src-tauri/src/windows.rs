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
    orient(&window,false);
    let m=window.current_monitor().map_err(|e|e.to_string())?.ok_or("Display unavailable")?;
    let a=m.work_area();let w=window.outer_size().map_err(|e|e.to_string())?.width as i32;
    window.set_position(PhysicalPosition::new(a.position.x+(a.size.width as i32-w)/2,a.position.y+(8.*m.scale_factor()).round() as i32)).map_err(|e|e.to_string())
}
/// Tells the page whether the island's panels open upwards. The page mirrors itself to match.
fn orient(window:&WebviewWindow,up:bool){
    if window.label()=="main"{let _=window.eval(&format!("window.moonIslandUp?.({up})"));}
}
/// Where the window goes so the island keeps its place on screen, and whether its panels open upwards.
/// All values are physical pixels. `island_top` and `island_bottom` are the island on screen, `gap` is the
/// distance from the island to the window edge it sits against, and `area` is the display's work area (top, bottom).
fn placement(area:(f64,f64),height:f64,island_top:f64,island_bottom:f64,gap:f64)->(f64,bool){
    let (top,bottom)=area;
    let down=island_top-gap;
    let up=island_bottom+gap-height;
    let opens_up=if down>=top&&down+height<=bottom{false}
        else if up>=top&&up+height<=bottom{true}
        else{island_bottom-top>bottom-island_top};
    let y=if opens_up{up}else{down};
    (y.clamp(top,(bottom-height).max(top)),opens_up)
}
/// Keeps the whole window on its display. For the island, also chooses whether its panels open
/// up or down, so a panel never ends up below the taskbar or off the screen.
fn keep_on_screen(window:&WebviewWindow,island:Option<[f64;2]>,up:bool)->Result<bool,String>{
    let pos=window.outer_position().map_err(|e|e.to_string())?;
    let size=window.outer_size().map_err(|e|e.to_string())?;
    let (w,h)=(size.width as f64,size.height as f64);
    let scale=window.scale_factor().map_err(|e|e.to_string())?;
    let (top,bottom)=match island{Some([t,b])=>(pos.y as f64+t*scale,pos.y as f64+b*scale),None=>(pos.y as f64,pos.y as f64+h)};
    let monitor=window.monitor_from_point(pos.x as f64+w/2.,(top+bottom)/2.).map_err(|e|e.to_string())?
        .or(window.current_monitor().map_err(|e|e.to_string())?).ok_or("Display unavailable")?;
    let a=monitor.work_area();
    let (left,right)=(a.position.x as f64,a.position.x as f64+a.size.width as f64);
    let area=(a.position.y as f64,a.position.y as f64+a.size.height as f64);
    let x=(pos.x as f64).clamp(left,(right-w).max(left));
    let (y,opens_up)=match island{
        // In the mirrored page the island sits as far from the bottom edge as it does from the top.
        Some([t,b])=>placement(area,h,top,bottom,if up{h-b*scale}else{t*scale}),
        None=>((pos.y as f64).clamp(area.0,(area.1-h).max(area.0)),false),
    };
    let target=PhysicalPosition::new(x.round() as i32,y.round() as i32);
    if island.is_some(){orient(window,opens_up);}
    if target!=pos{window.set_position(target).map_err(|e|e.to_string())?;}
    Ok(opens_up)
}
/// Called after the page loads or the island changes display or size: keeps it on screen.
#[tauri::command]
pub async fn settle_island(window:WebviewWindow,top:f64,bottom:f64,up:bool)->Result<bool,String>{
    keep_on_screen(&window,Some([top,bottom]),up)
}
#[tauri::command]
pub async fn move_window(window:WebviewWindow,horizontal:bool,island:Option<[f64;2]>,up:Option<bool>)->Result<bool,String>{
    let up=up.unwrap_or(false);
    if !horizontal{
        window.start_dragging().map_err(|e|e.to_string())?;
        return tauri::async_runtime::spawn_blocking(move||{
            use windows_sys::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;
            // Windows moves the window until the button is released. Then bring it back on screen.
            let started=std::time::Instant::now();
            while unsafe{GetAsyncKeyState(1)}<0&&started.elapsed()<Duration::from_secs(120){std::thread::sleep(Duration::from_millis(15));}
            keep_on_screen(&window,island,up)
        }).await.map_err(|e|e.to_string())?;
    }
    tauri::async_runtime::spawn_blocking(move||{
        use windows_sys::Win32::{Foundation::POINT,UI::{Input::KeyboardAndMouse::GetAsyncKeyState,WindowsAndMessaging::GetCursorPos}};
        let origin=window.outer_position().map_err(|e|e.to_string())?;
        let mut start=POINT{x:0,y:0};if unsafe{GetCursorPos(&mut start)}==0{return Err("Cursor unavailable".into());}
        let mut last=origin.x;
        while unsafe{GetAsyncKeyState(1)}<0{
            let mut cursor=start;if unsafe{GetCursorPos(&mut cursor)}==0{break}
            let mut x=origin.x+cursor.x-start.x;
            let m=window.monitor_from_point(cursor.x as f64,cursor.y as f64).map_err(|e|e.to_string())?;
            let y=if let Some(m)=m{let a=m.work_area();let size=window.outer_size().map_err(|e|e.to_string())?;x=x.clamp(a.position.x,(a.position.x+a.size.width as i32-size.width as i32).max(a.position.x));
                origin.y.clamp(a.position.y,(a.position.y+a.size.height as i32-size.height as i32).max(a.position.y))}else{origin.y};
            if x!=last{window.set_position(PhysicalPosition::new(x,y)).map_err(|e|e.to_string())?;last=x;}
            std::thread::sleep(Duration::from_millis(12));
        }
        keep_on_screen(&window,island,up)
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
    orient(&surface,false);
    let width=(logical_size(surface.label()).width*target.scale_factor()).round() as i32;
    surface.set_position(PhysicalPosition::new(area.position.x+(area.size.width as i32-width)/2,area.position.y+(8.*target.scale_factor()).round() as i32)).map_err(|e|e.to_string())?;
    surface.show().map_err(|e|e.to_string())?;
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
mod placement_tests {
    use super::placement;
    // A 1080p display at 100% with a 48 px taskbar, and Moon's 560 px window.
    const AREA:(f64,f64)=(0.,1032.);
    const H:f64=560.;

    #[test]
    fn opens_down_when_the_panel_fits_below() {
        assert_eq!(placement(AREA,H,8.,59.,4.),(4.,false));
        assert_eq!(placement(AREA,H,400.,451.,4.),(396.,false));
    }

    #[test]
    fn opens_up_near_the_bottom_and_keeps_the_island_in_place() {
        // The island at 900 px: a panel below would end under the taskbar.
        let (y,up)=placement(AREA,H,900.,951.,4.);
        assert!(up);
        assert_eq!(y,951.+4.-H);
        assert!(y>=AREA.0&&y+H<=AREA.1);
    }

    #[test]
    fn never_leaves_the_screen() {
        // Dragged past the bottom edge.
        let (y,up)=placement(AREA,H,1020.,1071.,4.);
        assert!(up);
        assert_eq!(y,AREA.1-H);
        // Dragged above the top edge.
        let (y,up)=placement(AREA,H,-40.,11.,4.);
        assert!(!up);
        assert_eq!(y,0.);
        // A display shorter than the window keeps the window's top on screen.
        let (y,_)=placement((0.,500.),H,200.,251.,4.);
        assert_eq!(y,0.);
    }

    #[test]
    fn works_on_a_second_display_above_the_first() {
        let area=(-1080.,-48.);
        assert_eq!(placement(area,H,-1072.,-1021.,4.),(-1076.,false));
        let (y,up)=placement(area,H,-150.,-99.,4.);
        assert!(up);
        assert!(y>=area.0&&y+H<=area.1);
    }
}
