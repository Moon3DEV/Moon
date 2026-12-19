//! The microphone keybind from Settings → Controls: one key, or a key with Ctrl, Alt, Shift or Win.
//! It works anywhere in Windows, not only while Moon is focused. A background thread owns the
//! hotkey (Windows ties a hotkey to the thread that registers it) and tells the page when it fires.
use std::sync::{mpsc, Mutex, OnceLock};
use tauri::{AppHandle, Manager};
use windows_sys::Win32::System::Threading::GetCurrentThreadId;
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{RegisterHotKey, UnregisterHotKey};
use windows_sys::Win32::UI::WindowsAndMessaging::{GetMessageW, PeekMessageW, PostThreadMessageW, MSG, WM_APP, WM_HOTKEY};

const MIC: i32 = 1;
const MOD_NOREPEAT: u32 = 0x4000;

struct Hotkeys {
    thread: u32,
    /// The next binding to apply (None clears it) and where to send whether Windows accepted it.
    request: Mutex<Option<(Option<(u32, u32)>, mpsc::Sender<bool>)>>,
}
static HOTKEYS: OnceLock<Hotkeys> = OnceLock::new();

/// Starts the hotkey thread. Called once at setup.
pub fn start(app: AppHandle) {
    let (ready, thread) = mpsc::channel();
    std::thread::spawn(move || unsafe {
        let mut msg: MSG = std::mem::zeroed();
        PeekMessageW(&mut msg, std::ptr::null_mut(), 0, 0, 0); // gives this thread its message queue
        let _ = ready.send(GetCurrentThreadId());
        while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
            if msg.message == WM_HOTKEY && msg.wParam == MIC as usize {
                if let Some(main) = app.get_webview_window("main") {
                    let _ = main.eval("window.moonMicHotkey?.()");
                }
            } else if msg.message == WM_APP {
                let Some(hotkeys) = HOTKEYS.get() else { continue };
                let Some((binding, reply)) = hotkeys.request.lock().unwrap_or_else(|e| e.into_inner()).take() else { continue };
                UnregisterHotKey(std::ptr::null_mut(), MIC);
                let ok = match binding {
                    Some((modifiers, key)) => RegisterHotKey(std::ptr::null_mut(), MIC, modifiers | MOD_NOREPEAT, key) != 0,
                    None => true,
                };
                let _ = reply.send(ok);
            }
        }
    });
    if let Ok(thread) = thread.recv() {
        let _ = HOTKEYS.set(Hotkeys { thread, request: Mutex::new(None) });
    }
}

/// Whether a binding can be a hotkey: Alt 1, Ctrl 2, Shift 4, Win 8, and a Windows key code that is
/// not a modifier key itself. A key alone is allowed (F8, Pause), as the user asked.
fn valid(modifiers: u32, key: u32) -> bool {
    modifiers <= 15 && (1..=254).contains(&key) && ![16, 17, 18, 91, 92, 160, 161, 162, 163, 164, 165].contains(&key)
}

/// Sets the microphone keybind, or clears it when `key` is 0. Fails when another app already owns
/// the combination, so Settings can say so.
#[tauri::command]
pub fn set_mic_hotkey(modifiers: u32, key: u32) -> Result<(), String> {
    let binding = if key == 0 { None } else if valid(modifiers, key) { Some((modifiers, key)) } else { return Err("Use a key, with or without Ctrl, Alt, Shift or Win.".into()) };
    let hotkeys = HOTKEYS.get().ok_or("Keybinds are not ready yet.")?;
    let (reply, answer) = mpsc::channel();
    *hotkeys.request.lock().unwrap_or_else(|e| e.into_inner()) = Some((binding, reply));
    if unsafe { PostThreadMessageW(hotkeys.thread, WM_APP, 0, 0) } == 0 { return Err("Keybinds are not ready yet.".into()) }
    match answer.recv_timeout(std::time::Duration::from_secs(2)) {
        Ok(true) => Ok(()),
        Ok(false) => Err("Another app already uses that combination. Try a different one.".into()),
        Err(_) => Err("Windows did not answer. Try again.".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::valid;
    #[test]
    fn bindings() {
        assert!(valid(0, 119)); // F8 alone
        assert!(valid(2 | 4, 77)); // Ctrl+Shift+M
        assert!(!valid(2, 17)); // Ctrl by itself
        assert!(!valid(16, 77)); // unknown modifier
        assert!(!valid(0, 0));
    }
}
