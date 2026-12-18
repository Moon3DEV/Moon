//! Saves a Wikimedia Commons picture in Pictures\Moon\<topic>, with a text file beside it that
//! keeps where the picture came from, who made it and its license.
use serde_json::{json, Value};
use std::fs::{self, OpenOptions};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;
use url::Url;

const MAX_BYTES: u64 = 40 * 1024 * 1024;
const MAX_TEXT: usize = 400;

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn save_picture(
    url: String,
    title: String,
    topic: String,
    page: String,
    author: String,
    license: String,
    license_url: String,
    saved: String,
    confirmed: bool,
) -> Result<Value, String> {
    crate::safety::allow_saving_picture(confirmed)?;
    let url = picture_url(&url)?;
    let page = source_page(&page)?;
    let license_url = license_link(&license_url);
    let saved = if valid_date(&saved) { saved } else { String::new() };
    let title = clean_text(&title);
    let author = clean_text(&author);
    let license = clean_text(&license);
    let topic = file_name(&topic, "Pictures");
    let name = file_name(&title, "Picture");
    tauri::async_runtime::spawn_blocking(move || {
        let bytes = download(&url)?;
        let extension = image_extension(&bytes).ok_or("This file is not a picture Moon can save.")?;
        let folder = pictures_folder()?.join("Moon").join(&topic);
        fs::create_dir_all(&folder).map_err(|_| "Could not create the folder in Pictures.".to_string())?;
        let note = source_note(&title, &author, &license, license_url.as_deref(), &page, url.as_str(), &saved);
        let (file, text) = write_new(&folder, &name, extension, &bytes, &note)?;
        Ok(json!({
            "file": file.to_string_lossy(),
            "note": text.to_string_lossy(),
            "folder": folder.to_string_lossy(),
            "shown": format!("Pictures\\Moon\\{topic}"),
        }))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Only full pictures (upload.wikimedia.org) and smaller copies (thumb.wikimedia.org) from Wikimedia's own file servers.
fn picture_url(raw: &str) -> Result<Url, String> {
    let url = Url::parse(raw).map_err(|_| "This picture link is not valid.".to_string())?;
    let ok = url.scheme() == "https"
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none()
        && match url.host_str() {
            Some("upload.wikimedia.org") => url.path().starts_with("/wikipedia/commons/"),
            Some("thumb.wikimedia.org") => url.path().starts_with("/wikipedia/commons/thumb/"),
            _ => false,
        };
    if ok { Ok(url) } else { Err("Moon only saves pictures from Wikimedia Commons.".into()) }
}

fn source_page(raw: &str) -> Result<String, String> {
    let url = Url::parse(raw).map_err(|_| "The picture has no source page.".to_string())?;
    let ok = url.scheme() == "https"
        && url.port().is_none()
        && url.host_str() == Some("commons.wikimedia.org")
        && url.path().starts_with("/wiki/File:");
    if ok { Ok(url.to_string()) } else { Err("The picture has no Wikimedia Commons source page.".into()) }
}

fn license_link(raw: &str) -> Option<String> {
    let url = Url::parse(raw.trim()).ok()?;
    (matches!(url.scheme(), "https" | "http") && url.as_str().len() <= MAX_TEXT).then(|| url.to_string())
}

fn valid_date(v: &str) -> bool {
    let b = v.as_bytes();
    b.len() == 10 && b[4] == b'-' && b[7] == b'-' && b.iter().enumerate().all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit())
}

/// One line of plain text, no longer than `MAX_TEXT` characters.
fn clean_text(v: &str) -> String {
    let one_line = v.chars().map(|c| if c.is_control() { ' ' } else { c }).collect::<String>();
    one_line.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(MAX_TEXT).collect()
}

/// A name Windows accepts for a file or folder.
fn file_name(v: &str, fallback: &str) -> String {
    let cleaned = clean_text(v)
        .chars()
        .map(|c| if "<>:\"/\\|?*".contains(c) { ' ' } else { c })
        .collect::<String>();
    let mut name = cleaned.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(80).collect::<String>();
    name = name.trim_matches(|c: char| c == '.' || c == ' ').to_string();
    if name.is_empty() {
        return fallback.into();
    }
    let stem = name.split('.').next().unwrap_or("").trim().to_ascii_uppercase();
    let reserved = ["CON", "PRN", "AUX", "NUL"].contains(&stem.as_str())
        || (stem.len() == 4 && (stem.starts_with("COM") || stem.starts_with("LPT")) && stem.as_bytes()[3].is_ascii_digit());
    if reserved { format!("_{name}") } else { name }
}

/// The file type comes from the picture's first bytes, never from its link.
fn image_extension(b: &[u8]) -> Option<&'static str> {
    if b.starts_with(&[0xFF, 0xD8, 0xFF]) {
        Some("jpg")
    } else if b.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some("png")
    } else if b.starts_with(b"GIF87a") || b.starts_with(b"GIF89a") {
        Some("gif")
    } else if b.len() > 12 && &b[..4] == b"RIFF" && &b[8..12] == b"WEBP" {
        Some("webp")
    } else {
        None
    }
}

fn download(url: &Url) -> Result<Vec<u8>, String> {
    let http = reqwest::blocking::Client::builder()
        .https_only(true)
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(15))
        .timeout(Duration::from_secs(90))
        .user_agent("Moon/1.0 (Windows desktop assistant; saves Wikimedia Commons pictures)")
        .build()
        .map_err(|_| "Unable to start HTTPS.".to_string())?;
    let reply = http
        .get(url.clone())
        .send()
        .map_err(|_| "Could not reach Wikimedia. Check your connection.".to_string())?;
    if !reply.status().is_success() {
        return Err(format!("Wikimedia refused the download ({}).", reply.status().as_u16()));
    }
    if reply.content_length().is_some_and(|n| n > MAX_BYTES) {
        return Err("This picture is larger than 40 MB.".into());
    }
    let mut bytes = Vec::new();
    reply
        .take(MAX_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "The download stopped before the picture was complete.".to_string())?;
    if bytes.len() as u64 > MAX_BYTES {
        return Err("This picture is larger than 40 MB.".into());
    }
    Ok(bytes)
}

fn source_note(title: &str, author: &str, license: &str, license_url: Option<&str>, page: &str, file: &str, saved: &str) -> String {
    let or_unknown = |v: &str| if v.is_empty() { "Not given, see the source page".to_string() } else { v.to_string() };
    let mut note = format!("{}\r\n\r\n", if title.is_empty() { "Picture" } else { title });
    note += &format!("Author: {}\r\n", or_unknown(author));
    note += &format!("License: {}\r\n", or_unknown(license));
    if let Some(link) = license_url {
        note += &format!("License text: {link}\r\n");
    }
    note += &format!("Source page: {page}\r\n");
    note += &format!("Picture file: {file}\r\n");
    if !saved.is_empty() {
        note += &format!("Saved by Moon on {saved}\r\n");
    }
    note += "\r\nCheck the source page before you reuse this picture: it has the full credit and license terms.\r\n";
    note
}

/// Writes the picture and its note under names that are not taken yet, never replacing a file.
fn write_new(folder: &Path, name: &str, extension: &str, bytes: &[u8], note: &str) -> Result<(PathBuf, PathBuf), String> {
    for n in 1..=99 {
        let stem = if n == 1 { name.to_string() } else { format!("{name} ({n})") };
        let file = folder.join(format!("{stem}.{extension}"));
        let text = folder.join(format!("{stem} - source and license.txt"));
        if text.exists() {
            continue;
        }
        let mut out = match OpenOptions::new().write(true).create_new(true).open(&file) {
            Ok(out) => out,
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(_) => return Err("Could not save the picture in Pictures.".into()),
        };
        if out.write_all(bytes).and_then(|_| out.sync_all()).is_err() {
            drop(out);
            let _ = fs::remove_file(&file);
            return Err("Could not save the picture in Pictures.".into());
        }
        if fs::write(&text, note).is_err() {
            let _ = fs::remove_file(&file);
            return Err("Could not save the source and license file.".into());
        }
        return Ok((file, text));
    }
    Err("There are already too many pictures with this name.".into())
}

#[cfg(windows)]
fn pictures_folder() -> Result<PathBuf, String> {
    use std::os::windows::ffi::OsStringExt;
    use windows_sys::Win32::System::Com::CoTaskMemFree;
    use windows_sys::Win32::UI::Shell::{FOLDERID_Pictures, SHGetKnownFolderPath};
    let mut raw: *mut u16 = std::ptr::null_mut();
    // The real Pictures folder, also when it was moved, for example to OneDrive.
    let found = unsafe { SHGetKnownFolderPath(&FOLDERID_Pictures, 0, std::ptr::null_mut(), &mut raw) } >= 0 && !raw.is_null();
    let path = found.then(|| {
        let len = (0..).take_while(|&i| unsafe { *raw.add(i) } != 0).count();
        PathBuf::from(std::ffi::OsString::from_wide(unsafe { std::slice::from_raw_parts(raw, len) }))
    });
    if !raw.is_null() {
        unsafe { CoTaskMemFree(raw as *const _) };
    }
    path.or_else(|| std::env::var_os("USERPROFILE").map(|home| PathBuf::from(home).join("Pictures")))
        .ok_or("Could not find your Pictures folder.".into())
}

#[cfg(not(windows))]
fn pictures_folder() -> Result<PathBuf, String> {
    std::env::var_os("HOME").map(|home| PathBuf::from(home).join("Pictures")).ok_or("Could not find your Pictures folder.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_downloads_from_wikimedia_file_servers() {
        assert!(picture_url("https://upload.wikimedia.org/wikipedia/commons/a/ab/Cat.jpg").is_ok());
        assert!(picture_url("https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Cat.jpg/1600px-Cat.jpg").is_ok());
        assert!(picture_url("https://upload.wikimedia.org/wikipedia/commons/c/c6/Red_Panda.JPG?utm_source=commons.wikimedia.org&utm_content=original").is_ok());
        assert!(picture_url("https://thumb.wikimedia.org/wikipedia/commons/thumb/8/84/Example.svg/1920px-Example.svg.png?utm_content=thumbnail").is_ok());
        for bad in [
            "http://upload.wikimedia.org/wikipedia/commons/a/ab/Cat.jpg",
            "https://upload.wikimedia.org.evil.example/wikipedia/commons/a.jpg",
            "https://evil.example/wikipedia/commons/a.jpg",
            "https://user@upload.wikimedia.org/wikipedia/commons/a.jpg",
            "https://upload.wikimedia.org:8443/wikipedia/commons/a.jpg",
            "https://upload.wikimedia.org/other/a.jpg",
            "https://thumb.wikimedia.org/wikipedia/commons/a/ab/Cat.jpg",
            "https://upload.wikimedia.org/wikipedia/commons/../../other/a.jpg",
            "file:///C:/Windows/win.ini",
        ] {
            assert!(picture_url(bad).is_err(), "{bad}");
        }
        assert!(source_page("https://commons.wikimedia.org/wiki/File:Cat.jpg").is_ok());
        assert!(source_page("https://commons.wikimedia.org/wiki/Main_Page").is_err());
        assert!(source_page("https://example.com/wiki/File:Cat.jpg").is_err());
    }

    #[test]
    fn names_are_safe_for_windows() {
        assert_eq!(file_name("Cat: on a/mat?", "Picture"), "Cat on a mat");
        assert_eq!(file_name("  ...  ", "Picture"), "Picture");
        assert_eq!(file_name("CON", "Picture"), "_CON");
        assert_eq!(file_name("com1.txt", "Picture"), "_com1.txt");
        assert_eq!(file_name("Comet", "Picture"), "Comet");
        assert_eq!(file_name("..\\..\\Windows", "Picture"), "Windows");
        assert_eq!(file_name(&"a".repeat(300), "Picture").len(), 80);
        assert_eq!(clean_text("Line\none\t two"), "Line one two");
    }

    #[test]
    fn file_type_comes_from_the_picture_itself() {
        assert_eq!(image_extension(&[0xFF, 0xD8, 0xFF, 0xE0]), Some("jpg"));
        assert_eq!(image_extension(b"\x89PNG\r\n\x1a\n...."), Some("png"));
        assert_eq!(image_extension(b"GIF89a.."), Some("gif"));
        assert_eq!(image_extension(b"RIFF\0\0\0\0WEBPVP8 "), Some("webp"));
        assert_eq!(image_extension(b"<svg onload=alert(1)>"), None);
        assert_eq!(image_extension(b"MZ\x90\0"), None);
    }

    #[test]
    fn note_keeps_source_and_license() {
        let note = source_note("Cat", "Jane Doe", "CC BY-SA 4.0", Some("https://creativecommons.org/licenses/by-sa/4.0"), "https://commons.wikimedia.org/wiki/File:Cat.jpg", "https://upload.wikimedia.org/wikipedia/commons/a/ab/Cat.jpg", "2026-12-18");
        for part in ["Author: Jane Doe", "License: CC BY-SA 4.0", "License text: https://creativecommons.org", "Source page: https://commons.wikimedia.org/wiki/File:Cat.jpg", "Picture file: https://upload.wikimedia.org", "Saved by Moon on 2026-12-18"] {
            assert!(note.contains(part), "{part}");
        }
        assert!(source_note("", "", "", None, "p", "f", "").contains("License: Not given, see the source page"));
        assert!(valid_date("2026-12-18") && !valid_date("2026-12-1x") && !valid_date("18/12/2026"));
        assert_eq!(license_link("javascript:alert(1)"), None);
    }

    #[test]
    fn never_replaces_an_existing_picture() {
        let folder = std::env::temp_dir().join(format!("moon-pictures-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&folder).unwrap();
        let (first, first_note) = write_new(&folder, "Cat", "jpg", b"one", "note one").unwrap();
        let (second, second_note) = write_new(&folder, "Cat", "jpg", b"two", "note two").unwrap();
        assert_eq!(first.file_name().unwrap(), "Cat.jpg");
        assert_eq!(second.file_name().unwrap(), "Cat (2).jpg");
        assert_eq!(second_note.file_name().unwrap(), "Cat (2) - source and license.txt");
        assert_eq!(fs::read(&first).unwrap(), b"one");
        assert_eq!(fs::read_to_string(&first_note).unwrap(), "note one");
        let _ = fs::remove_dir_all(&folder);
    }
}
