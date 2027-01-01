#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod safety;
mod skills;
mod coding;
mod usage;
mod games;
mod desktop_plan;
mod windows;
mod claude;
mod groq;
mod chatgpt;
mod updates;
mod playbooks;
mod music;
mod pdf;
mod pictures;
mod browser;
mod hotkeys;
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
use windows_sys::Win32::Foundation::RECT;
use windows_sys::Win32::Graphics::Gdi::{
    CombineRgn, CreateRectRgn, DeleteObject, ExtCreateRegion, SetWindowRgn, HRGN, RDH_RECTANGLES,
    RGNDATAHEADER, RGN_OR,
};

fn rounded_input_region([left, top, right, bottom, radius]: [i32; 5]) -> HRGN {
    if radius == 0 {
        return unsafe { CreateRectRgn(left, top, right, bottom) };
    }

    // Include each pixel that intersects the visible curve, including its
    // partially covered edge. GDI's rounded rectangle cuts through some of
    // these pixels, so a curved outline can appear jagged even at 100% DPI.
    let mut bands = Vec::<RECT>::with_capacity((radius * 2 + 1) as usize);
    for y in top..bottom {
        let distance = (top + radius - y - 1).max(y - (bottom - radius)).max(0);
        let inset = radius - (f64::from(radius * radius - distance * distance).sqrt().ceil() as i32);
        if let Some(band) = bands.last_mut() {
            if band.left == left + inset {
                band.bottom = y + 1;
                continue;
            }
        }
        bands.push(RECT { left: left + inset, top: y, right: right - inset, bottom: y + 1 });
    }

    let header_size = std::mem::size_of::<RGNDATAHEADER>();
    let bands_size = std::mem::size_of_val(bands.as_slice());
    let size = header_size + bands_size;
    let header = RGNDATAHEADER {
        dwSize: header_size as u32,
        iType: RDH_RECTANGLES,
        nCount: bands.len() as u32,
        nRgnSize: bands_size as u32,
        rcBound: RECT { left, top, right, bottom },
    };
    // RGNDATA has a flexible tail of RECTs. The header and rectangles are
    // four-byte aligned, so put them in one aligned buffer for the Win32 call.
    let mut data = vec![0u32; size.div_ceil(std::mem::size_of::<u32>())];
    let buffer = data.as_mut_ptr().cast::<u8>();
    unsafe {
        buffer.cast::<RGNDATAHEADER>().write(header);
        std::ptr::copy_nonoverlapping(bands.as_ptr(), buffer.add(header_size).cast::<RECT>(), bands.len());
        ExtCreateRegion(std::ptr::null(), size as u32, buffer.cast())
    }
}

// The HWND stays at its full logical size. Use the same rounded, pixel-aligned
// bounds as the painted surfaces so the rest of the window passes input through.
#[tauri::command]
fn shape(window: WebviewWindow, surfaces: Vec<[f64; 5]>) -> Result<Vec<[i32; 5]>, String> {
    if window.label() != "main" || surfaces.is_empty() || surfaces.len() > 12 {
        return Err("Invalid Moon window surfaces".into());
    }
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    let px = |value: f64| (value * scale).round() as i32;
    let mut bounds = Vec::with_capacity(surfaces.len());
    for [left, top, right, bottom, radius] in surfaces {
        if ![left, top, right, bottom, radius].iter().all(|v| v.is_finite())
            || !(0.0..=720.0).contains(&left) || !(0.0..=560.0).contains(&top)
            || !(left..=721.0).contains(&right) || !(top..=561.0).contains(&bottom)
            || !(0.0..=64.0).contains(&radius)
        {
            return Err("Invalid Moon window bounds".into());
        }
        let [left, top, right, bottom, radius] = [px(left), px(top), px(right), px(bottom), px(radius)];
        if right > left && bottom > top {
            bounds.push([left, top, right, bottom, radius.min((right - left) / 2).min((bottom - top) / 2)]);
        }
    }

    let hwnd = window.hwnd().map_err(|e| e.to_string())?.0;
    unsafe {
        let region = bounds.first().copied().map_or_else(
            || CreateRectRgn(0, 0, 0, 0),
            rounded_input_region,
        );
        if region.is_null() {
            return Err("Could not create Moon's window shape".into());
        }
        for &surface in bounds.iter().skip(1) {
            let part = rounded_input_region(surface);
            if part.is_null() {
                DeleteObject(region);
                return Err("Could not create a Moon surface".into());
            }
            let combined = CombineRgn(region, region, part, RGN_OR);
            DeleteObject(part);
            if combined == 0 {
                DeleteObject(region);
                return Err("Could not combine Moon's window surfaces".into());
            }
        }
        if SetWindowRgn(hwnd, region, 1) == 0 {
            DeleteObject(region);
            return Err("Could not apply Moon's window shape".into());
        }
        // Windows owns the region after a successful SetWindowRgn.
    }
    Ok(bounds)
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
    if updates::apply_update(){return;}
    skills::wait_for_parent();
    if let Some(root)=portable_root(){
        std::env::set_var("WEBVIEW2_USER_DATA_FOLDER",root.join("webview"));
        std::env::set_var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
            std::env::var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").unwrap_or_default()+" --disable-crash-reporter");
    }
    std::env::set_var("WEBVIEW2_DEFAULT_BACKGROUND_COLOR","00000000");
    tauri::Builder::default()
        .setup(|app| { windows::initialize(app.handle()); let main = app.get_webview_window("main").unwrap(); let _ = windows::suppress_native_frame(&main); main.set_title(env!("ASSISTANT_NAME"))?; safety::start(app.handle().clone()); hotkeys::start(app.handle().clone()); skills::start(); updates::start(app.handle().clone()); Ok(()) })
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
        .invoke_handler(tauri::generate_handler![portable_mode,moon_version,pdf::extract_pdf_text,pdf::save_summary_pdf,pictures::save_picture,browser::set_browser,hotkeys::set_mic_hotkey,music::youtube_dlp_search,music::youtube_dlp_update,playbooks::playbook_draft_save,playbooks::teach_draft_save,skills::skill_registry,skills::skill_run,skills::skill_cancel,skills::skill_elevate,skills::skill_history,skills::skill_save,skills::skill_clear_history,games::find_roblox,usage::api_usage,coding::code_connection,coding::start_coding,safety::listen,safety::mic_control,safety::microphones,owns_focus,safety::launch,safety::guide,safety::agent_begin,safety::away_begin,safety::agent_tool,safety::agent_end,safety::teach_start,safety::teach_events,safety::teach_stop,safety::alert_snapshot,safety::fullscreen_active,safety::monitor_music,safety::now_playing,safety::active_context,shape, windows::close_player,windows::close_tool_frame,windows::buddy,windows::dock_buddy,windows::move_island_display, windows::anchor,windows::move_window,windows::settle_island,windows::center_island, reveal, quit, safety::controls, safety::configure, safety::preview, safety::halt, safety::chat, safety::desktop,chatgpt::chatgpt_account,updates::update_status,updates::update_action,claude::provider_settings,claude::list_models, claude::save_key,claude::forget_key,claude::has_key,groq::groq_models,groq::groq_save_key,groq::groq_forget_key,groq::groq_has_key])
        .run(tauri::generate_context!())
        .expect("Moon could not start");
}


