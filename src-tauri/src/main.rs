#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod safety;
mod skills;
mod coding;
mod usage;
mod games;
mod desktop_plan;
mod windows;
mod claude;
mod playbooks;
#[tauri::command]
fn moon_version() -> String { env!("CARGO_PKG_VERSION").to_string() }
#[tauri::command]
fn owns_focus(window:WebviewWindow)->bool{
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetAncestor,GetForegroundWindow,GA_ROOTOWNER};
    window.hwnd().ok().is_some_and(|w|unsafe{
        let fg=GetForegroundWindow();!fg.is_null()&&(fg==w.0||GetAncestor(fg,GA_ROOTOWNER)==w.0)
    })
}
use tauri::{Manager, WebviewWindow, WindowEvent};
use windows_sys::Win32::Graphics::Gdi::{CreateRoundRectRgn, DeleteObject, SetWindowRgn};

// The OS clips both drawing and hit testing to this region. Transparent corners
// and the unused area around the collapsed pill belong to the app underneath.
#[tauri::command]
async fn shape(window: WebviewWindow, left: f64, top: f64, width: f64, height: f64, radius: f64, pixel_ratio:f64) -> Result<(), String> {
    if ![left, top, width, height, radius].iter().all(|v| v.is_finite())
        || !(0.0..=720.0).contains(&left) || !(0.0..=560.0).contains(&top)
        || !(1.0..=720.0).contains(&width) || !(1.0..=560.0).contains(&height)
        || !(0.0..=64.0).contains(&radius) {
        return Err("Invalid Moon window bounds".into());
    }
    if !pixel_ratio.is_finite() || !(0.25..=8.).contains(&pixel_ratio){return Err("Invalid display scale".into());}
    let scale=pixel_ratio;
    let px = |value: f64| (value * scale).round() as i32;
    let hwnd = window.hwnd().map_err(|e| e.to_string())?.0;
    unsafe {
        let region = CreateRoundRectRgn(px(left)-2, px(top)-2, px(left + width)+3, px(top + height)+3,
                                        px(radius * 2.0)+4, px(radius * 2.0)+4);
        if region.is_null() { return Err("Could not create Moon's window shape".into()); }
        if SetWindowRgn(hwnd, region, 1) == 0 {
            DeleteObject(region);
            return Err("Could not apply Moon's window shape".into());
        }
        // Windows owns the region after a successful SetWindowRgn.
    }
    Ok(())
}

#[tauri::command]
async fn reveal(window: WebviewWindow) -> Result<(), String> {
    #[link(name="dwmapi")]
    extern "system" {fn DwmSetWindowAttribute(hwnd:*mut std::ffi::c_void,id:u32,value:*const u32,size:u32)->i32;}
    let hwnd=window.hwnd().map_err(|e|e.to_string())?.0;
    unsafe{DwmSetWindowAttribute(hwnd,33,&1,4);DwmSetWindowAttribute(hwnd,34,&0xfffffffe,4);}
    window.show().map_err(|e| e.to_string())
}

#[tauri::command]
fn quit(app: tauri::AppHandle) { windows::flush(&app); safety::shutdown(); app.exit(0); }

fn portable_root()->Option<std::path::PathBuf>{
    let exe=std::env::current_exe().ok()?;
    let folder=exe.parent()?;
    folder.join("portable.flag").is_file().then(||folder.to_owned())
}
fn data_dir(app:&tauri::AppHandle)->Result<std::path::PathBuf,String>{
    if let Some(root)=portable_root(){return Ok(root.join("data"));}
    app.path().app_local_data_dir().map_err(|e|e.to_string())
}
#[tauri::command]
fn portable_mode()->bool{portable_root().is_some()}
fn main() {
    skills::wait_for_parent();
    if let Some(root)=portable_root(){
        std::env::set_var("WEBVIEW2_USER_DATA_FOLDER",root.join("webview"));
        std::env::set_var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
            std::env::var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").unwrap_or_default()+" --disable-crash-reporter");
    }
    std::env::set_var("WEBVIEW2_DEFAULT_BACKGROUND_COLOR","00000000");
    tauri::Builder::default()
        .setup(|app| { windows::initialize(app.handle()); app.get_webview_window("main").unwrap().set_title(env!("ASSISTANT_NAME"))?; safety::start(app.handle().clone()); skills::start(); Ok(()) })
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
                let _ = window.eval("window.dispatchEvent(new Event('moon-open'))");
            }
        }))
        .on_window_event(|window, event| {
            if let WindowEvent::ScaleFactorChanged{..}=event{let _=window.set_size(windows::logical_size(window.label()));}
            if let WindowEvent::Moved(pos)=event{windows::moved(window.label(),pos);}
            
            if let Some(frame)=window.label().strip_prefix("tool-"){
                if matches!(event,WindowEvent::Destroyed){
                    if let Some(main)=window.get_webview_window("main"){
                        let _=main.eval(&format!("forgetTool({})",serde_json::json!(frame)));
                    }
                }
            }
            if window.label()=="tool-music"&&matches!(event,WindowEvent::Destroyed){if let Some(main)=window.get_webview_window("main"){let _=main.eval("dispatchEvent(new Event('player-closed'))");}}
            if window.label()!="main"{return;}
            if let Some(view)=window.get_webview_window("main"){
                match event{
                    WindowEvent::CloseRequested{..}=>{windows::flush(window.app_handle());safety::shutdown();window.app_handle().exit(0);}
                    WindowEvent::Focused(false)=>{let _=view.eval("window.dispatchEvent(new Event('moon-blur'))");}
                    WindowEvent::ScaleFactorChanged{..}=>{let _=view.eval("window.dispatchEvent(new Event('moon-scale'))");}
                    _=>{}
                }
            }
        })
        .invoke_handler(tauri::generate_handler![portable_mode,moon_version,playbooks::playbook_draft_save,skills::skill_registry,skills::skill_run,skills::skill_cancel,skills::skill_elevate,skills::skill_history,skills::skill_save,skills::skill_clear_history,games::find_roblox,usage::api_usage,coding::code_connection,coding::start_coding,safety::listen,safety::mic_control,safety::microphones,owns_focus,safety::launch,safety::guide,safety::agent_begin,safety::agent_tool,safety::agent_resume,safety::agent_end,safety::monitor_music,safety::now_playing,safety::active_context,shape, windows::close_player,windows::close_tool_frame,windows::buddy,windows::dock_buddy,windows::move_island_display, windows::anchor,windows::move_window,windows::center_island, reveal, quit, safety::controls, safety::configure, safety::preview, safety::halt, safety::chat, safety::desktop,claude::provider_settings,claude::list_models, claude::save_key,claude::forget_key,claude::has_key])
        .run(tauri::generate_context!())
        .expect("Moon could not start");
}


