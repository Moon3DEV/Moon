//! The browser Moon uses for websites and web music: Opera GX, Chrome, Edge or Brave, or the Windows
//! default browser. Settings chooses it (`set_browser`); Moon opens, browses and reads pages in it.
use std::sync::Mutex;

static CHOSEN: Mutex<&'static str> = Mutex::new("Opera GX");

/// The browsers the desktop helper can open and drive, with their process names.
const BROWSERS: [(&str, &str); 4] = [("Opera GX", "opera"), ("Chrome", "chrome"), ("Edge", "msedge"), ("Brave", "brave")];

/// The browser to use, by the name the desktop helper understands.
pub fn chosen() -> &'static str {
    *CHOSEN.lock().unwrap_or_else(|e| e.into_inner())
}

/// Which browser a Windows https handler (its ProgId) belongs to. Others (Firefox and the rest) are not
/// driven by the desktop helper, so Edge, which every Windows PC has, stands in for them.
fn from_prog_id(prog_id: &str) -> &'static str {
    let id = prog_id.to_ascii_lowercase();
    if id.starts_with("operagx") { "Opera GX" }
    else if id.starts_with("chrome") { "Chrome" }
    else if id.starts_with("brave") { "Brave" }
    else { "Edge" }
}

/// The ProgId of the user's default https handler, from the registry.
fn default_prog_id() -> Option<String> {
    use std::os::windows::process::CommandExt;
    let out = std::process::Command::new("reg")
        .args(["query", r"HKCU\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice", "/v", "ProgId"])
        .creation_flags(0x08000000)
        .output().ok()?;
    let text = String::from_utf8_lossy(&out.stdout);
    text.lines().find(|line| line.contains("ProgId")).and_then(|line| line.split_whitespace().last()).map(str::to_owned)
}

/// Sets the browser from Settings: "Opera GX", "Chrome", "Edge", "Brave" or "default". Returns the browser
/// used and its process name, so the page can recognise its windows.
#[tauri::command]
pub fn set_browser(choice: String) -> Result<(String, String), String> {
    let name = if choice.eq_ignore_ascii_case("default") {
        default_prog_id().as_deref().map(from_prog_id).unwrap_or("Edge")
    } else {
        BROWSERS.iter().map(|(name, _)| *name).find(|name| name.eq_ignore_ascii_case(&choice)).ok_or("Unknown browser.")?
    };
    *CHOSEN.lock().unwrap_or_else(|e| e.into_inner()) = name;
    let process = BROWSERS.iter().find(|(n, _)| *n == name).map(|(_, p)| *p).unwrap_or("msedge");
    Ok((name.to_owned(), process.to_owned()))
}

/// The browser an "open" target names: "browser" (or "web browser", "default browser") is the chosen one;
/// a browser named by the user is that browser. None when the target is not a browser.
pub fn named(target: &str) -> Option<&'static str> {
    match target.trim().to_ascii_lowercase().as_str() {
        "browser" | "web browser" | "default browser" | "my browser" => Some(chosen()),
        "opera gx" | "opera" | "opera-gx" => Some("Opera GX"),
        "chrome" | "google chrome" => Some("Chrome"),
        "edge" | "microsoft edge" => Some("Edge"),
        "brave" => Some("Brave"),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn default_browser_from_its_handler() {
        assert_eq!(from_prog_id("ChromeHTML"), "Chrome");
        assert_eq!(from_prog_id("MSEdgeHTM"), "Edge");
        assert_eq!(from_prog_id("OperaGXStable"), "Opera GX");
        assert_eq!(from_prog_id("BraveHTML"), "Brave");
        assert_eq!(from_prog_id("FirefoxURL-308046B0AF4A39CB"), "Edge");
    }
    #[test]
    fn names() {
        assert_eq!(named("Google Chrome"), Some("Chrome"));
        assert_eq!(named("browser"), Some(chosen()));
        assert_eq!(named("Spotify"), None);
    }
}
