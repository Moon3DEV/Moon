//! Updates from Moon's private GitHub releases.
//!
//! The person signs in once with a code in the browser. The sign-in is encrypted by Windows and
//! never reaches the page. Downloads are checked against the size and SHA-256 that GitHub reports,
//! and nothing is installed until the person chooses to restart.
use reqwest::blocking::Client;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    ffi::OsString,
    fs,
    io::{Read, Write},
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::Command,
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        Mutex,
    },
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager};
use url::Url;

/// The client ID of the GitHub App "Moon3DEV-Moon-updates". It is public, not a secret.
const CLIENT_ID: &str = "Iv23ligEIHbSaqeMMr57";
const REPO: &str = "Moon3DEV/Moon";
const ASSET: &str = "Moon-x64-Setup.exe";
const MAX_SIZE: u64 = 400_000_000;
const CURRENT: &str = env!("CARGO_PKG_VERSION");
const SIGN_IN: &str = "Connect GitHub again to get updates.";
const APPLY: &str = "--apply-update";
const CHECK_EVERY: u64 = 4 * 60 * 60;

type R<T> = Result<T, String>;

struct Status {
    phase: &'static str,
    code: String,
    latest: String,
    percent: u64,
    message: String,
    error: bool,
}
struct Installer {
    version: String,
    file: PathBuf,
    sha: String,
}
#[derive(Debug)]
struct Release {
    version: String,
    asset: u64,
    size: u64,
    sha: String,
}

static STATUS: Mutex<Status> = Mutex::new(Status {
    phase: "idle",
    code: String::new(),
    latest: String::new(),
    percent: 0,
    message: String::new(),
    error: false,
});
static READY: Mutex<Option<Installer>> = Mutex::new(None);
static WORKING: AtomicBool = AtomicBool::new(false);
static SIGN_IN_RUN: AtomicU64 = AtomicU64::new(0);

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

// ---- Versions and replies ----

fn parts(version: &str) -> Option<[u64; 3]> {
    let mut out = [0; 3];
    let mut pieces = version.strip_prefix('v').unwrap_or(version).split('.');
    for slot in &mut out {
        let piece = pieces.next()?;
        if piece.is_empty() || piece.len() > 9 || !piece.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        *slot = piece.parse().ok()?;
    }
    pieces.next().is_none().then_some(out)
}
fn newer(candidate: &str, than: &str) -> bool {
    matches!((parts(candidate), parts(than)), (Some(a), Some(b)) if a > b)
}
fn release(v: &Value) -> R<Release> {
    let bad = "The newest version on GitHub is incomplete. Try again later.";
    let version = v["tag_name"].as_str().and_then(parts).ok_or(bad)?;
    let asset = v["assets"]
        .as_array()
        .and_then(|all| {
            all.iter()
                .find(|a| a["name"] == ASSET && a["state"] == "uploaded")
        })
        .ok_or(bad)?;
    let sha = asset["digest"]
        .as_str()
        .and_then(|d| d.strip_prefix("sha256:"))
        .filter(|d| d.len() == 64 && d.bytes().all(|b| b.is_ascii_hexdigit()))
        .ok_or(bad)?;
    Ok(Release {
        version: version.map(|n| n.to_string()).join("."),
        asset: asset["id"].as_u64().ok_or(bad)?,
        size: asset["size"]
            .as_u64()
            .filter(|n| (1..=MAX_SIZE).contains(n))
            .ok_or(bad)?,
        sha: sha.to_ascii_lowercase(),
    })
}

enum Poll {
    Wait(u64),
    Done,
    Stop(&'static str),
}
fn poll(reply: &Value, interval: u64) -> Poll {
    if reply["access_token"].is_string() {
        return Poll::Done;
    }
    match reply["error"].as_str().unwrap_or_default() {
        "authorization_pending" => Poll::Wait(interval),
        // GitHub asks for five more seconds each time.
        "slow_down" => Poll::Wait(reply["interval"].as_u64().unwrap_or(0).max(interval + 5)),
        "access_denied" => Poll::Stop("The GitHub sign-in was cancelled."),
        "expired_token" => Poll::Stop("The code expired. Try again."),
        _ => Poll::Stop("GitHub could not finish the sign-in. Try again."),
    }
}
fn account(grant: &Value, at: u64) -> R<Value> {
    let token = |key: &str| {
        grant[key]
            .as_str()
            .filter(|t| !t.is_empty() && t.bytes().all(|b| b.is_ascii_graphic()))
    };
    let expires = grant["expires_in"].as_u64().map(|n| at.saturating_add(n));
    if expires.is_some() && token("refresh_token").is_none() {
        return Err(SIGN_IN.into());
    }
    Ok(json!({
        "access": token("access_token").ok_or(SIGN_IN)?,
        "refresh": token("refresh_token"),
        "expires": expires,
    }))
}

// ---- What happened to the last update ----

/// Called once at start. Returns what to tell the person, and whether it went wrong.
fn settle(state: &mut Value, current: &str) -> Option<(String, bool)> {
    let target = state["target"].as_str()?.to_owned();
    let from = state["from"].as_str().unwrap_or_default().to_owned();
    let undo = state["undo"] == true;
    for key in ["target", "from", "undo"] {
        state.as_object_mut()?.remove(key);
    }
    if from == current {
        return Some((
            format!("Moon {target} could not be installed. You still have {current}."),
            true,
        ));
    }
    if undo {
        // Do not offer the version the person just left until they ask for it.
        state["skip"] = json!(from);
        state["previous"] = Value::Null;
        return Some((format!("Moon is back on {current}."), false));
    }
    state["previous"] = json!(from);
    Some((format!("Moon was updated to {current}."), false))
}
fn keep(file: &str, current: &str, previous: Option<&str>) -> bool {
    let Some(version) = file
        .strip_prefix("Moon-")
        .and_then(|n| n.strip_suffix(".exe"))
    else {
        return false;
    };
    version == current || Some(version) == previous || newer(version, current)
}

// ---- Files ----

fn root() -> R<PathBuf> {
    let root = PathBuf::from(std::env::var_os("LOCALAPPDATA").ok_or("Windows profile unavailable.")?)
        .join("Moon")
        .join("Updates");
    fs::create_dir_all(&root).map_err(|_| "Cannot open Moon's update folder.")?;
    Ok(root)
}
fn replace(path: &Path, bytes: &[u8]) -> R<()> {
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, bytes)
        .and_then(|_| fs::rename(&tmp, path))
        .map_err(|_| "Cannot save Moon's update settings.".into())
}
fn state() -> Value {
    root()
        .ok()
        .and_then(|r| fs::read(r.join("state.json")).ok())
        .and_then(|b| serde_json::from_slice::<Value>(&b).ok())
        .filter(Value::is_object)
        .unwrap_or_else(|| json!({}))
}
fn save_state(v: &Value) -> R<()> {
    replace(&root()?.join("state.json"), v.to_string().as_bytes())
}
fn account_file() -> R<PathBuf> {
    Ok(root()?.join("github.dpapi"))
}
fn load_account() -> Option<Value> {
    let bytes = fs::read(account_file().ok()?).ok()?;
    let open = crate::chatgpt::protect(&bytes, false).ok()?;
    serde_json::from_slice::<Value>(&open)
        .ok()
        .filter(|v| v["access"].is_string())
}
fn save_account(v: &Value) -> R<()> {
    let bytes = crate::chatgpt::protect(v.to_string().as_bytes(), true)
        .map_err(|_| "Windows could not store the GitHub sign-in.")?;
    replace(&account_file()?, &bytes)
}
fn forget_account() -> R<()> {
    match fs::remove_file(account_file()?) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
            Err("Cannot remove the GitHub sign-in.".into())
        }
        _ => Ok(()),
    }
}
fn hash(path: &Path) -> R<String> {
    let bad = |_| "Cannot read the downloaded installer.".to_string();
    let mut file = fs::File::open(path).map_err(bad)?;
    let mut sha = Sha256::new();
    let mut block = vec![0; 1 << 16];
    loop {
        let n = file.read(&mut block).map_err(bad)?;
        if n == 0 {
            return Ok(format!("{:x}", sha.finalize()));
        }
        sha.update(&block[..n]);
    }
}

/// Only a copy that Moon's own setup installed can be updated: not a portable or development copy.
fn installed() -> bool {
    crate::portable_root().is_none()
        && std::env::current_exe()
            .ok()
            .and_then(|exe| Some(exe.parent()?.join("unins000.exe").is_file()))
            .unwrap_or(false)
}

// ---- GitHub ----

fn client() -> R<Client> {
    Client::builder()
        .https_only(true)
        // Redirects are followed by hand, so the sign-in is never sent to the download server.
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(20))
        .timeout(Duration::from_secs(60))
        .user_agent("Moon")
        .build()
        .map_err(|_| "Unable to start HTTPS.".into())
}
fn offline(_: reqwest::Error) -> String {
    "Cannot reach GitHub. Check your connection.".into()
}
/// GitHub answers sign-in problems with status 200 and an `error` field.
fn sign_in_request(http: &Client, path: &str, fields: &[(&str, &str)]) -> R<Value> {
    let reply = http
        .post(format!("https://github.com/login/{path}"))
        .header("Accept", "application/json")
        .form(fields)
        .send()
        .map_err(offline)?;
    if !reply.status().is_success() {
        return Err("GitHub could not complete this request. Try again later.".into());
    }
    serde_json::from_reader(reply.take(100_000)).map_err(|_| "Incomplete GitHub reply.".into())
}
fn api(http: &Client, token: &str, path: &str) -> R<Value> {
    let reply = http
        .get(format!("https://api.github.com/repos/{REPO}/{path}"))
        .header("Accept", "application/vnd.github+json")
        .header("X-GitHub-Api-Version", "2022-11-28")
        .bearer_auth(token)
        .send()
        .map_err(offline)?;
    match reply.status().as_u16() {
        200 => serde_json::from_reader(reply.take(4_000_000))
            .map_err(|_| "Incomplete GitHub reply.".into()),
        401 => {
            let _ = forget_account();
            Err(SIGN_IN.into())
        }
        403 | 429 => Err("GitHub is limiting requests. Moon will try again later.".into()),
        404 => Err("This GitHub account cannot open Moon's downloads. Check that it has access to the project and that the update app is installed on it.".into()),
        _ => Err("GitHub could not complete this request. Try again later.".into()),
    }
}
fn token(http: &Client) -> R<String> {
    let mut saved = load_account().ok_or(SIGN_IN)?;
    if saved["expires"].as_u64().is_some_and(|at| at <= now() + 120) {
        let reply = sign_in_request(
            http,
            "oauth/access_token",
            &[
                ("client_id", CLIENT_ID),
                ("grant_type", "refresh_token"),
                ("refresh_token", saved["refresh"].as_str().ok_or(SIGN_IN)?),
            ],
        )?;
        if reply["error"].is_string() {
            forget_account()?;
            return Err(SIGN_IN.into());
        }
        // Both tokens change every time, and the old ones stop working.
        saved = account(&reply, now())?;
        save_account(&saved)?;
    }
    Ok(saved["access"].as_str().ok_or(SIGN_IN)?.to_owned())
}
fn download_host(url: &Url) -> bool {
    url.scheme() == "https"
        && url
            .host_str()
            .is_some_and(|h| h.ends_with(".githubusercontent.com"))
}
fn download(http: &Client, token: &str, r: &Release, to: &Path, progress: impl Fn(u64)) -> R<()> {
    let failed = "The download did not finish. Moon will try again later.";
    let mut reply = http
        .get(format!(
            "https://api.github.com/repos/{REPO}/releases/assets/{}",
            r.asset
        ))
        .header("Accept", "application/octet-stream")
        .bearer_auth(token)
        .send()
        .map_err(offline)?;
    if reply.status().is_redirection() {
        let next = reply
            .headers()
            .get("location")
            .and_then(|l| l.to_str().ok())
            .and_then(|l| Url::parse(l).ok())
            .filter(download_host)
            .ok_or(failed)?;
        reply = http.get(next).send().map_err(offline)?;
    }
    if !reply.status().is_success() {
        return Err(failed.into());
    }
    let part = to.with_extension("part");
    let result = (|| {
        let mut file =
            fs::File::create(&part).map_err(|_| "Cannot save the download. Check free space.")?;
        let mut sha = Sha256::new();
        let mut block = vec![0; 1 << 16];
        let (mut size, mut shown) = (0, u64::MAX);
        loop {
            let n = reply.read(&mut block).map_err(|_| failed)?;
            if n == 0 {
                break;
            }
            size += n as u64;
            if size > r.size {
                break;
            }
            sha.update(&block[..n]);
            file.write_all(&block[..n])
                .map_err(|_| "Cannot save the download. Check free space.")?;
            let percent = size * 100 / r.size;
            if percent != shown {
                shown = percent;
                progress(percent);
            }
        }
        file.sync_all().map_err(|_| failed)?;
        drop(file);
        if size < r.size {
            return Err(failed.to_string());
        }
        if size != r.size || format!("{:x}", sha.finalize()) != r.sha {
            return Err("The download did not match GitHub's checksum, so it was deleted.".into());
        }
        fs::rename(&part, to).map_err(|_| "Cannot save the download.".to_string())
    })();
    if result.is_err() {
        let _ = fs::remove_file(&part);
    }
    result
}

// ---- Work in the background ----

fn set(app: &AppHandle, change: impl FnOnce(&mut Status)) {
    change(&mut STATUS.lock().unwrap());
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.eval("window.dispatchEvent(new Event('moon-update'))");
    }
}
fn phase(app: &AppHandle, phase: &'static str, message: &str) {
    set(app, |s| {
        s.phase = phase;
        s.message = message.into();
        s.error = false;
        s.percent = 0;
        s.code.clear();
    });
}
fn resting() -> &'static str {
    if READY.lock().unwrap().is_some() {
        "ready"
    } else {
        "idle"
    }
}
struct Working;
impl Drop for Working {
    fn drop(&mut self) {
        WORKING.store(false, Ordering::SeqCst);
    }
}
fn work(app: &AppHandle, job: impl FnOnce(&AppHandle) -> R<()> + Send + 'static) -> R<()> {
    if WORKING.swap(true, Ordering::SeqCst) {
        return Err("Moon is already busy with updates.".into());
    }
    let running = Working;
    let app = app.clone();
    std::thread::spawn(move || {
        let result = job(&app);
        drop(running);
        if let Err(message) = result {
            phase(&app, resting(), &message);
            set(&app, |s| s.error = true);
        }
    });
    Ok(())
}

fn connect(app: &AppHandle) -> R<()> {
    let run = SIGN_IN_RUN.fetch_add(1, Ordering::SeqCst) + 1;
    phase(app, "signin", "Asking GitHub for a code…");
    let http = client()?;
    let start = sign_in_request(&http, "device/code", &[("client_id", CLIENT_ID)])?;
    let bad = "GitHub did not give a sign-in code. Try again later.";
    let device = start["device_code"].as_str().ok_or(bad)?;
    let code = start["user_code"]
        .as_str()
        .filter(|c| c.len() <= 20 && c.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-'))
        .ok_or(bad)?;
    let mut wait = start["interval"].as_u64().unwrap_or(5).clamp(1, 60);
    let deadline = now() + start["expires_in"].as_u64().unwrap_or(900).min(1800);
    set(app, |s| {
        s.code = code.into();
        s.message = "Enter this code on the GitHub page that opened in your browser.".into();
    });
    let page = Url::parse("https://github.com/login/device").map_err(|_| bad)?;
    crate::chatgpt::open_sign_in_browser(&page)?;
    let grant = loop {
        for _ in 0..wait {
            std::thread::sleep(Duration::from_secs(1));
            if SIGN_IN_RUN.load(Ordering::SeqCst) != run {
                phase(app, resting(), "Sign-in cancelled.");
                return Ok(());
            }
        }
        if now() > deadline {
            return Err("The code expired. Try again.".into());
        }
        let reply = match sign_in_request(
            &http,
            "oauth/access_token",
            &[
                ("client_id", CLIENT_ID),
                ("device_code", device),
                ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
            ],
        ) {
            Ok(reply) => reply,
            // A short connection problem should not end the sign-in.
            Err(_) => continue,
        };
        match poll(&reply, wait) {
            Poll::Wait(next) => wait = next.min(120),
            Poll::Done => break reply,
            Poll::Stop(message) => return Err(message.into()),
        }
    };
    save_account(&account(&grant, now())?)?;
    check(app, true)
}

/// `asked` is true when the person pressed a button, and false for Moon's own regular check.
fn check(app: &AppHandle, asked: bool) -> R<()> {
    phase(app, "checking", "Checking for a newer version…");
    let http = client()?;
    let token = token(&http)?;
    let found = release(&api(&http, &token, "releases/latest")?)?;
    let mut saved = state();
    if asked {
        saved["skip"] = Value::Null;
    }
    if !newer(&found.version, CURRENT) || saved["skip"] == found.version.as_str() {
        *READY.lock().unwrap() = None;
        set(app, |s| s.latest.clear());
        phase(app, "idle", "You have the newest version.");
        return save_state(&saved);
    }
    let ready = fetch(app, &http, &token, &found, &mut saved)?;
    *READY.lock().unwrap() = Some(ready);
    set(app, |s| s.latest = found.version.clone());
    phase(
        app,
        "ready",
        &format!("Moon {} is ready to install.", found.version),
    );
    Ok(())
}
/// Downloads one version unless the same file is already here.
fn fetch(
    app: &AppHandle,
    http: &Client,
    token: &str,
    found: &Release,
    saved: &mut Value,
) -> R<Installer> {
    let file = root()?.join(format!("Moon-{}.exe", found.version));
    if hash(&file).ok().as_deref() != Some(&found.sha) {
        phase(
            app,
            "downloading",
            &format!("Downloading Moon {}…", found.version),
        );
        download(http, token, found, &file, |percent| {
            set(app, |s| s.percent = percent)
        })?;
    }
    if !saved["hashes"].is_object() {
        saved["hashes"] = json!({});
    }
    saved["hashes"][&found.version] = json!(found.sha);
    save_state(saved)?;
    Ok(Installer {
        version: found.version.clone(),
        file,
        sha: found.sha.clone(),
    })
}
fn undo(app: &AppHandle) -> R<()> {
    let mut saved = state();
    let previous = saved["previous"]
        .as_str()
        .filter(|v| parts(v).is_some())
        .ok_or("There is no earlier version to go back to.")?
        .to_owned();
    phase(app, "checking", &format!("Getting Moon {previous}…"));
    let file = root()?.join(format!("Moon-{previous}.exe"));
    let known = saved["hashes"][&previous].as_str().map(str::to_owned);
    let earlier = match known {
        Some(sha) if hash(&file).is_ok_and(|h| h == sha) => Installer {
            version: previous,
            file,
            sha,
        },
        _ => {
            let http = client()?;
            let token = token(&http)?;
            let found = release(&api(&http, &token, &format!("releases/tags/v{previous}"))?)?;
            fetch(app, &http, &token, &found, &mut saved)?
        }
    };
    install(app, &earlier, true)
}

// ---- Installing ----

fn install_ready(app: &AppHandle) -> R<()> {
    let ready = READY.lock().unwrap();
    install(
        app,
        ready.as_ref().ok_or("No new version is ready yet.")?,
        false,
    )
}
fn install(app: &AppHandle, ready: &Installer, undo: bool) -> R<()> {
    if crate::skills::running() {
        return Err("Finish the current skill first.".into());
    }
    let root = root()?;
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    // Setup replaces Moon.exe, so a copy of it waits outside the install folder.
    let helper = root.join("MoonUpdater.exe");
    fs::copy(&exe, &helper).map_err(|_| "Moon could not prepare the update. Try again.")?;
    let mut saved = state();
    saved["target"] = json!(ready.version);
    saved["from"] = json!(CURRENT);
    saved["undo"] = json!(undo);
    save_state(&saved)?;
    Command::new(&helper)
        .arg(APPLY)
        .arg(std::process::id().to_string())
        .arg(&ready.file)
        .arg(&ready.sha)
        .arg(&exe)
        .current_dir(&root)
        .creation_flags(0x0800_0000)
        .spawn()
        .map_err(|_| {
            let mut saved = state();
            let _ = settle(&mut saved, CURRENT);
            let _ = save_state(&saved);
            "Moon could not start the update. Try again."
        })?;
    phase(app, "installing", "Restarting Moon…");
    let moon = app.clone();
    app.run_on_main_thread(move || crate::quit(moon))
        .map_err(|e| e.to_string())
}

/// Runs in the copied helper: waits for Moon to close, installs, and always opens Moon again.
pub fn apply_update() -> bool {
    let args: Vec<OsString> = std::env::args_os().skip(1).collect();
    if args.first().is_none_or(|a| a != APPLY) {
        return false;
    }
    if let [_, pid, setup, sha, moon] = args.as_slice() {
        let pid = pid.to_str().and_then(|p| p.parse().ok()).unwrap_or(0);
        if pid == 0 || !crate::skills::wait_for_exit(pid, 60_000) {
            return true;
        }
        let setup = Path::new(setup);
        if hash(setup).is_ok_and(|h| sha == h.as_str()) {
            let mut log = OsString::from("/LOG=");
            log.push(setup.with_file_name("setup.log"));
            let _ = Command::new(setup)
                .args([
                    "/VERYSILENT",
                    "/SUPPRESSMSGBOXES",
                    "/NORESTART",
                    "/FORCECLOSEAPPLICATIONS",
                ])
                .arg(log)
                .status();
        }
        let _ = Command::new(moon).spawn();
    }
    true
}

pub fn start(app: AppHandle) {
    if !installed() {
        return;
    }
    std::thread::spawn(move || {
        let mut saved = state();
        if let Some((message, error)) = settle(&mut saved, CURRENT) {
            let _ = save_state(&saved);
            phase(&app, "idle", &message);
            set(&app, |s| s.error = error);
        }
        if let Ok(files) = root().and_then(|r| fs::read_dir(r).map_err(|e| e.to_string())) {
            for file in files.flatten() {
                let name = file.file_name().to_string_lossy().into_owned();
                let old = name.ends_with(".part") || name.ends_with(".exe");
                if old && !keep(&name, CURRENT, saved["previous"].as_str()) {
                    let _ = fs::remove_file(file.path());
                }
            }
        }
        // Compare clock time, so a PC that was asleep checks soon after it wakes.
        std::thread::sleep(Duration::from_secs(45));
        let mut last = 0;
        loop {
            if now().abs_diff(last) >= CHECK_EVERY && !CLIENT_ID.is_empty() && load_account().is_some()
            {
                last = now();
                let _ = work(&app, |app| check(app, false));
            }
            std::thread::sleep(Duration::from_secs(300));
        }
    });
}

#[tauri::command]
pub async fn update_status() -> Value {
    let connected = load_account().is_some();
    let previous = state()["previous"].clone();
    let s = STATUS.lock().unwrap();
    json!({
        "version": CURRENT,
        "configured": !CLIENT_ID.is_empty(),
        "installed": installed(),
        "connected": connected,
        "previous": previous,
        "phase": s.phase,
        "code": s.code,
        "latest": s.latest,
        "percent": s.percent,
        "message": s.message,
        "error": s.error,
    })
}
#[tauri::command]
pub async fn update_action(window: tauri::Window, action: String) -> R<()> {
    if window.label() != "main" {
        return Err("Open Moon settings to manage updates.".into());
    }
    if CLIENT_ID.is_empty() {
        return Err("Automatic updates are not set up yet.".into());
    }
    if !installed() {
        return Err("Only an installed copy of Moon can update itself.".into());
    }
    let app = window.app_handle();
    match action.as_str() {
        "connect" => work(app, connect),
        "check" => work(app, |app| check(app, true)),
        "install" => work(app, install_ready),
        "undo" => work(app, undo),
        "cancel" => {
            SIGN_IN_RUN.fetch_add(1, Ordering::SeqCst);
            Ok(())
        }
        "disconnect" => {
            if WORKING.load(Ordering::SeqCst) {
                return Err("Moon is already busy with updates.".into());
            }
            forget_account()?;
            *READY.lock().unwrap() = None;
            set(app, |s| s.latest.clear());
            phase(app, "idle", "GitHub is disconnected.");
            Ok(())
        }
        _ => Err("Unknown update action.".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> Value {
        json!({"tag_name":"v0.45.100","assets":[
            {"name":"notes.txt","state":"uploaded","id":1,"size":5,"digest":null},
            {"name":ASSET,"state":"uploaded","id":7,"size":1000,"digest":format!("sha256:{}","A1".repeat(32))}]})
    }
    #[test]
    fn versions_compare_as_numbers() {
        assert!(newer("0.45.100", "0.45.96"));
        assert!(newer("v0.46.1", "0.45.900"));
        assert!(!newer("0.45.96", "0.45.96"));
        assert!(!newer("0.45.9", "0.45.10"));
        for bad in ["", "0.45", "0.45.1.2", "0.45.x", "0.45.-1", "../../x", "0.45.1-beta"] {
            assert!(parts(bad).is_none(), "{bad}");
        }
    }
    #[test]
    fn incomplete_releases_are_refused() {
        let good = release(&sample()).unwrap();
        assert_eq!((good.version.as_str(), good.asset, good.size), ("0.45.100", 7, 1000));
        assert_eq!(good.sha, "a1".repeat(32));
        for (key, value) in [
            ("digest", Value::Null),
            ("digest", json!("md5:00")),
            ("size", json!(0)),
            ("size", json!(MAX_SIZE + 1)),
            ("state", json!("starter")),
            ("name", json!("Other.exe")),
        ] {
            let mut bad = sample();
            bad["assets"][1][key] = value;
            assert!(release(&bad).is_err(), "{key}");
        }
    }
    #[test]
    fn sign_in_replies() {
        let wait = |v: Value| match poll(&v, 5) {
            Poll::Wait(n) => n,
            _ => 0,
        };
        assert_eq!(wait(json!({"error":"authorization_pending"})), 5);
        assert_eq!(wait(json!({"error":"slow_down"})), 10);
        assert_eq!(wait(json!({"error":"slow_down","interval":20})), 20);
        assert!(matches!(poll(&json!({"error":"access_denied"}), 5), Poll::Stop(_)));
        assert!(matches!(poll(&json!({}), 5), Poll::Stop(_)));
        assert!(matches!(poll(&json!({"access_token":"example"}), 5), Poll::Done));
    }
    #[test]
    fn account_keeps_both_new_tokens() {
        let saved = account(
            &json!({"access_token":"a","refresh_token":"b","expires_in":28800}),
            100,
        )
        .unwrap();
        assert_eq!(saved, json!({"access":"a","refresh":"b","expires":28900}));
        assert!(account(&json!({"access_token":"a","expires_in":10}), 0).is_err());
        assert!(account(&json!({"refresh_token":"b"}), 0).is_err());
        assert!(account(&json!({"access_token":"a\nb"}), 0).is_err());
    }
    #[test]
    fn last_update_is_reported_once() {
        let mut s = json!({"target":"0.45.101","from":"0.45.100","undo":false});
        let (text, error) = settle(&mut s, "0.45.101").unwrap();
        assert!(text.contains("updated to 0.45.101") && !error);
        assert_eq!(s["previous"], "0.45.100");
        assert!(settle(&mut s, "0.45.101").is_none());

        let mut s = json!({"target":"0.45.101","from":"0.45.100","undo":false,"previous":"0.45.99"});
        assert!(settle(&mut s, "0.45.100").unwrap().1);
        assert_eq!(s["previous"], "0.45.99");

        let mut s = json!({"target":"0.45.100","from":"0.45.101","undo":true,"previous":"0.45.100"});
        assert!(!settle(&mut s, "0.45.100").unwrap().1);
        assert_eq!((s["skip"].as_str(), s["previous"].as_str()), (Some("0.45.101"), None));
    }
    #[test]
    fn old_installers_are_removed() {
        let previous = Some("0.45.99");
        assert!(keep("Moon-0.45.100.exe", "0.45.100", previous));
        assert!(keep("Moon-0.45.99.exe", "0.45.100", previous));
        assert!(keep("Moon-0.45.101.exe", "0.45.100", previous));
        assert!(!keep("Moon-0.45.98.exe", "0.45.100", previous));
        assert!(!keep("Moon-0.45.101.part", "0.45.100", previous));
        assert!(!keep("MoonUpdater.exe", "0.45.100", previous));
    }
    #[test]
    fn downloads_only_come_from_github() {
        let ok = |u: &str| download_host(&Url::parse(u).unwrap());
        assert!(ok("https://release-assets.githubusercontent.com/x"));
        assert!(!ok("http://release-assets.githubusercontent.com/x"));
        assert!(!ok("https://githubusercontent.com.example.com/x"));
        assert!(!ok("https://examplegithubusercontent.com/x"));
    }
    /// Needs a token that can read the repo, so it only runs when asked for.
    #[test]
    #[ignore]
    fn real_release_downloads_and_matches() {
        let token = std::env::var("MOON_TEST_TOKEN").unwrap();
        let http = client().unwrap();
        let found = release(&api(&http, &token, "releases/latest").unwrap()).unwrap();
        let file = PathBuf::from(std::env::var_os("MOON_TEST_FILE").unwrap());
        download(&http, &token, &found, &file, |_| {}).unwrap();
        assert_eq!(hash(&file).unwrap(), found.sha);
        assert_eq!(fs::metadata(&file).unwrap().len(), found.size);
        let wrong = Release { sha: "0".repeat(64), ..found };
        let other = file.with_file_name("wrong.exe");
        assert!(download(&http, &token, &wrong, &other, |_| {}).is_err());
        assert!(!other.exists() && !other.with_extension("part").exists());
        println!("VERSION={}", wrong.version);
    }
}
