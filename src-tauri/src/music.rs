use serde_json::{json, Value};
use std::{
    fs,
    io::Read,
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    thread,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager};

const YT_DLP_PIN: &str = "2026.11.23";
const CREATE_NO_WINDOW: u32 = 0x08000000;

fn tool_root(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(crate::data_dir(app)?.join("music-tools").join("yt-dlp"))
}

fn safe_version(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 32
        && value
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-')
}

fn executable(app: &AppHandle) -> Result<(PathBuf, String), String> {
    let root = tool_root(app)?;
    if let Ok(version) = fs::read_to_string(root.join("current.txt")) {
        let version = version.trim();
        if safe_version(version) {
            let path = root.join(version).join("yt-dlp.exe");
            if path.is_file() {
                return Ok((path, version.to_string()));
            }
        }
    }
    if let Ok(current) = std::env::current_exe() {
        if let Some(parent) = current.parent() {
            let path = parent.join("yt-dlp.exe");
            if path.is_file() {
                return Ok((path, YT_DLP_PIN.to_string()));
            }
        }
    }
    let source = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap_or(Path::new("."))
        .join("third_party")
        .join("yt-dlp")
        .join(YT_DLP_PIN)
        .join("yt-dlp.exe");
    if source.is_file() {
        return Ok((source, YT_DLP_PIN.to_string()));
    }
    Err("The bundled yt-dlp search tool is missing. Reinstall Moon or use Update yt-dlp in Settings.".into())
}

fn run_process(mut command: Command, timeout: Duration) -> Result<(i32, Vec<u8>, Vec<u8>), String> {
    command
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .creation_flags(CREATE_NO_WINDOW);
    let mut child = command.spawn().map_err(|e| format!("Could not start the local search tool: {e}"))?;
    let stdout = child.stdout.take().ok_or("Could not read search output.")?;
    let stderr = child.stderr.take().ok_or("Could not read search diagnostics.")?;
    let out_reader = thread::spawn(move || {
        let mut bytes = Vec::new();
        let _ = std::io::BufReader::new(stdout).take(4_000_000).read_to_end(&mut bytes);
        bytes
    });
    let err_reader = thread::spawn(move || {
        let mut bytes = Vec::new();
        let _ = std::io::BufReader::new(stderr).take(256_000).read_to_end(&mut bytes);
        bytes
    });
    let start = Instant::now();
    loop {
        if let Some(status) = child.try_wait().map_err(|e| e.to_string())? {
            let out = out_reader.join().map_err(|_| "Search output reader stopped unexpectedly.")?;
            let err = err_reader.join().map_err(|_| "Search diagnostics reader stopped unexpectedly.")?;
            return Ok((status.code().unwrap_or(1), out, err));
        }
        if start.elapsed() >= timeout {
            let _ = child.kill();
            let _ = child.wait();
            let _ = out_reader.join();
            let _ = err_reader.join();
            return Err("yt-dlp search exceeded its 12-second limit.".into());
        }
        thread::sleep(Duration::from_millis(80));
    }
}

fn run_curl(url: &str, path: &Path) -> Result<(), String> {
    let mut cmd = Command::new("curl.exe");
    cmd.args([
        "--fail",
        "--location",
        "--silent",
        "--show-error",
        "--retry",
        "2",
        "--max-time",
        "60",
        "--user-agent",
        "Moon yt-dlp updater",
        "--output",
    ])
    .arg(path)
    .arg(url);
    let (code, _, err) = run_process(cmd, Duration::from_secs(65))?;
    if code != 0 {
        return Err(format!("Download failed (curl {code}): {}", String::from_utf8_lossy(&err).trim()));
    }
    Ok(())
}

fn checksum_from_list(contents: &str) -> Option<String> {
    contents.lines().find_map(|line| {
        let mut parts = line.split_whitespace();
        let hash = parts.next()?;
        let filename = parts.last()?.trim_start_matches('*');
        if filename == "yt-dlp.exe" && hash.len() == 64 && hash.bytes().all(|c| c.is_ascii_hexdigit()) {
            Some(hash.to_ascii_lowercase())
        } else {
            None
        }
    })
}

fn checksum_file(path: &Path) -> Result<String, String> {
    let mut cmd = Command::new("certutil.exe");
    cmd.args(["-hashfile", path.to_str().ok_or("Invalid update path.")?, "SHA256"]);
    let (code, out, err) = run_process(cmd, Duration::from_secs(10))?;
    if code != 0 {
        return Err(format!("Windows could not verify the yt-dlp download: {}", String::from_utf8_lossy(&err).trim()));
    }
    String::from_utf8_lossy(&out)
        .lines()
        .map(str::trim)
        .find(|line| line.len() == 64 && line.bytes().all(|c| c.is_ascii_hexdigit()))
        .map(str::to_ascii_lowercase)
        .ok_or_else(|| "Windows did not return a SHA-256 checksum for yt-dlp.".into())
}

fn search_blocking(app: AppHandle, query: String, limit: u8, enabled: bool) -> Result<Value, String> {
    if !enabled {
        return Err("Turn on “Use yt-dlp for search” in Settings > Music first.".into());
    }
    let query = query.trim();
    if query.is_empty() || query.chars().count() > 160 || query.chars().any(char::is_control) {
        return Err("Search text must be 1–160 characters without control characters.".into());
    }
    let limit = limit.clamp(5, 8);
    let (exe, version) = executable(&app)?;
    let mut cmd = Command::new(exe);
    cmd.args([
        "--ignore-config",
        "--flat-playlist",
        "--dump-single-json",
        "--skip-download",
        "--no-warnings",
        "--no-progress",
        "--no-cache-dir",
    ])
    .arg(format!("ytsearch{limit}:{query}"));
    let (code, stdout, stderr) = run_process(cmd, Duration::from_secs(12))?;
    if code != 0 {
        return Err(format!("yt-dlp returned {code}: {}", String::from_utf8_lossy(&stderr).trim().chars().take(240).collect::<String>()));
    }
    let payload: Value = serde_json::from_slice(&stdout).map_err(|_| "yt-dlp returned unreadable search metadata.".to_string())?;
    let mut items = Vec::new();
    if let Some(entries) = payload.get("entries").and_then(Value::as_array) {
        for (index, row) in entries.iter().take(usize::from(limit)).enumerate() {
            let title = row.get("title").and_then(Value::as_str).unwrap_or("").trim();
            let id = row.get("id").and_then(Value::as_str).unwrap_or("").trim();
            if title.is_empty() || id.is_empty() || id.len() > 80 || id.chars().any(char::is_control) {
                continue;
            }
            let url = row.get("webpage_url").and_then(Value::as_str)
                .or_else(|| row.get("original_url").and_then(Value::as_str))
                .filter(|url| url.starts_with("https://www.youtube.com/watch?v=") || url.starts_with("https://youtube.com/watch?v="))
                .map(str::to_string)
                .unwrap_or_else(|| format!("https://www.youtube.com/watch?v={id}"));
            let channel = row.get("channel").and_then(Value::as_str)
                .or_else(|| row.get("uploader").and_then(Value::as_str)).unwrap_or("");
            let duration = row.get("duration").and_then(Value::as_f64).map(|n| n.max(0.0) as u64);
            items.push(json!({
                "id": index + 1,
                "type": "video",
                "title": title.chars().take(180).collect::<String>(),
                "channel": channel.chars().take(120).collect::<String>(),
                "durationSeconds": duration,
                "link": url,
                "source": "yt-dlp",
                "isSponsored": false,
                "isShort": false
            }));
        }
    }
    Ok(json!({"version":version,"items":items,"downloadedMedia":false}))
}

fn update_blocking(app: AppHandle) -> Result<Value, String> {
    let root = tool_root(&app)?;
    fs::create_dir_all(&root).map_err(|e| e.to_string())?;
    let staging = root.join(format!("update-{}", std::process::id()));
    fs::create_dir_all(&staging).map_err(|e| e.to_string())?;
    let result = (|| {
        let api = staging.join("release.json");
        run_curl("https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest", &api)?;
        let release: Value = serde_json::from_slice(&fs::read(&api).map_err(|e| e.to_string())?)
            .map_err(|_| "GitHub returned invalid release metadata.".to_string())?;
        let tag = release.get("tag_name").and_then(Value::as_str).unwrap_or("").trim().trim_start_matches('v');
        if !safe_version(tag) {
            return Err("The latest yt-dlp release tag was not a safe version number.".into());
        }
        let base = format!("https://github.com/yt-dlp/yt-dlp/releases/download/{tag}");
        let exe = staging.join("yt-dlp.exe");
        let sums = staging.join("SHA2-256SUMS");
        let license = staging.join("LICENSE");
        let third_party = staging.join("THIRD_PARTY_LICENSES.txt");
        run_curl(&format!("{base}/yt-dlp.exe"), &exe)?;
        run_curl(&format!("{base}/SHA2-256SUMS"), &sums)?;
        run_curl(&format!("https://raw.githubusercontent.com/yt-dlp/yt-dlp/{tag}/LICENSE"), &license)?;
        run_curl(&format!("https://raw.githubusercontent.com/yt-dlp/yt-dlp/{tag}/THIRD_PARTY_LICENSES.txt"), &third_party)?;
        let expected = checksum_from_list(&fs::read_to_string(&sums).map_err(|e| e.to_string())?)
            .ok_or("The official release checksum list did not contain yt-dlp.exe.")?;
        if checksum_file(&exe)? != expected {
            return Err("The downloaded yt-dlp executable did not match the official release SHA-256.".into());
        }
        if fs::metadata(&exe).map_err(|e| e.to_string())?.len() < 10_000_000
            || fs::metadata(&license).map_err(|e| e.to_string())?.len() < 100
            || fs::metadata(&third_party).map_err(|e| e.to_string())?.len() < 100
        {
            return Err("The release executable or its license notices were incomplete.".into());
        }
        let mut version_cmd = Command::new(&exe);
        version_cmd.arg("--version");
        let (version_code, version_out, _) = run_process(version_cmd, Duration::from_secs(8))?;
        let actual_version = String::from_utf8_lossy(&version_out).trim().to_string();
        if version_code != 0 || actual_version.trim_start_matches('v') != tag {
            return Err(format!("The downloaded tool reports version {actual_version}, while GitHub lists {tag}."));
        }
        let target = root.join(tag);
        if target.exists() { fs::remove_dir_all(&target).map_err(|e| e.to_string())?; }
        fs::rename(&staging, &target).map_err(|e| format!("Could not activate yt-dlp {tag}: {e}"))?;
        let marker_tmp = root.join("current.txt.tmp");
        fs::write(&marker_tmp, tag).map_err(|e| e.to_string())?;
        let marker = root.join("current.txt");
        if marker.exists() { fs::remove_file(&marker).map_err(|e| e.to_string())?; }
        fs::rename(marker_tmp, marker).map_err(|e| e.to_string())?;
        Ok(json!({"version":tag,"updated":true,"verifiedSha256":expected,"source":"official yt-dlp GitHub release"}))
    })();
    if staging.exists() { let _ = fs::remove_dir_all(&staging); }
    result
}

#[tauri::command]
pub async fn youtube_dlp_search(app: AppHandle, query: String, limit: u8, enabled: bool) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || search_blocking(app, query, limit, enabled))
        .await.map_err(|e| format!("yt-dlp search worker failed: {e}"))?
}

#[tauri::command]
pub async fn youtube_dlp_update(app: AppHandle) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || update_blocking(app))
        .await.map_err(|e| format!("yt-dlp update worker failed: {e}"))?
}
