use windows_sys::Win32::Security::Credentials::*;
use serde_json::Value;
static SESSION_KEY: std::sync::Mutex<Option<String>>=std::sync::Mutex::new(None);
// Keep the original target so all Sophia and Moon builds share the same per-user vault entry.
fn target()->Vec<u16>{"Sophia/Anthropic".encode_utf16().chain(Some(0)).collect()}
fn valid(key:&str)->bool{key.starts_with("sk-ant-") && (16..=1024).contains(&key.len()) && key.bytes().all(|b|b.is_ascii_alphanumeric()||b"-_.".contains(&b))}
#[tauri::command]
pub fn save_key(key:String)->Result<(),String>{
    let key=key.trim(); if !valid(key){return Err("Enter an Anthropic API key beginning with sk-ant-.".into())}
    if crate::portable_mode(){*SESSION_KEY.lock().unwrap()=Some(key.to_owned());return Ok(());}
    let mut name=target();let value=CREDENTIALW{Type:CRED_TYPE_GENERIC,TargetName:name.as_mut_ptr(),Persist:CRED_PERSIST_LOCAL_MACHINE,CredentialBlobSize:key.len() as u32,CredentialBlob:key.as_ptr() as *mut u8,..Default::default()};
    if unsafe{CredWriteW(&value,0)}==0{return Err("Windows Credential Manager could not save the key.".into())}Ok(())
}
fn read_saved()->Result<Option<String>,String>{
    if crate::portable_mode(){return Ok(SESSION_KEY.lock().unwrap().clone());}
    let mut ptr=std::ptr::null_mut();
    if unsafe{CredReadW(target().as_ptr(),CRED_TYPE_GENERIC,0,&mut ptr)}==0{
        return if std::io::Error::last_os_error().raw_os_error()==Some(1168){Ok(None)}
            else{Err("Windows Credential Manager is unavailable for this account.".into())};
    }
    let key=unsafe{let c=&*ptr;let k=if !c.CredentialBlob.is_null() && c.CredentialBlobSize<=1024{String::from_utf8_lossy(std::slice::from_raw_parts(c.CredentialBlob,c.CredentialBlobSize as usize)).into_owned()}else{String::new()};CredFree(ptr.cast());k};
    if valid(&key){Ok(Some(key))}else{Err("Replace the saved Claude key in AI model settings.".into())}
}
pub fn read()->Result<String,String>{
    read_saved()?.ok_or_else(||"Save your Claude API key in AI model settings.".into())
}
#[tauri::command]
pub fn has_key()->Result<bool,String>{Ok(read_saved()?.is_some())}
#[tauri::command]
pub async fn list_models()->Result<Vec<Value>,String>{
    use std::{io::Write,os::windows::process::CommandExt,process::{Command,Stdio}};
    tauri::async_runtime::spawn_blocking(||{
        let key=read()?;let exe=std::path::PathBuf::from(std::env::var_os("SystemRoot").ok_or("Missing Windows folder")?).join("System32/curl.exe");
        let mut rows=Vec::new();let mut url="https://api.anthropic.com/v1/models?limit=100".to_string();
        for _ in 0..20{
            let mut child=Command::new(&exe).args(["-q","--silent","--proto","=https","--max-time","12","--config","-","-H","anthropic-version: 2023-06-01",&url]).env_remove("SSLKEYLOGFILE").stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).creation_flags(0x08000000).spawn().map_err(|_|"Could not start model lookup.")?;
            let result=child.stdin.take().unwrap().write_all(format!("header = \"x-api-key: {key}\"\n").as_bytes());
            let output=child.wait_with_output().map_err(|_|"Model lookup failed.")?;
            if result.is_err()||!output.status.success(){return Err("Unable to reach Anthropic.".into())}
            let page:Value=serde_json::from_slice(&output.stdout).map_err(|_|"Unexpected model list.")?;
            for item in page["data"].as_array().ok_or("Could not load models. Check the saved key and its access.")?{
                if let Some(id)=item["id"].as_str(){rows.push(serde_json::json!({"id":id,"name":item["display_name"].as_str().unwrap_or(id)}))}
            }
            if page["has_more"]!=true{return Ok(rows)}
            let cursor=page["last_id"].as_str().filter(|s|s.bytes().all(|b|b.is_ascii_alphanumeric()||b"._-".contains(&b))).ok_or("Invalid model cursor.")?;
            url=format!("https://api.anthropic.com/v1/models?limit=100&after_id={cursor}");
        }Err("Model list exceeds the supported size.".into())
    }).await.map_err(|e|e.to_string())?
}
#[tauri::command]
pub fn forget_key()->Result<(),String>{
    if crate::portable_mode(){*SESSION_KEY.lock().unwrap()=None;return Ok(());}if unsafe{CredDeleteW(target().as_ptr(),CRED_TYPE_GENERIC,0)}==0 && std::io::Error::last_os_error().raw_os_error()!=Some(1168){return Err("Windows could not remove the key.".into())}Ok(())}
// Both header and JSON travel over stdin. No secret is placed in a process argument.
pub fn config(key:&str,body:&Value)->String{
    let escaped=body.to_string().replace('\\',"\\\\").replace('"',"\\\"");
    format!("header = \"x-api-key: {key}\"\ndata-binary = \"{escaped}\"\n")
}
pub fn reply(v:&Value)->Result<String,String>{
    if let Some(err)=v.pointer("/error/type").and_then(Value::as_str){return Err(match err{
        "authentication_error"=>"Claude rejected the key. Replace it in Safety.",
        "permission_error"|"not_found_error"=>"Your key cannot use this model. Check the model ID in Safety.",
        "rate_limit_error"=>"Claude’s rate limit was reached. Try again later.",
        "invalid_request_error"=>"Claude declined the request. Check your API balance and model ID.",
        _=>"Claude is unavailable. Try again later."
    }.into())}
    let text=v["content"].as_array().into_iter().flatten().filter(|b|b["type"]=="text").filter_map(|b|b["text"].as_str()).collect::<Vec<_>>().join("\n");
    if text.trim().is_empty(){Err("Claude returned no text.".into())}else{Ok(text)}
}

use std::{fs, io::ErrorKind, path::Path};


fn validate_preferences(prefs: &Value) -> Result<Value, String> {
    let provider = prefs["provider"].as_str().filter(|v| ["device", "claude", "code", "chatgpt", "groq"].contains(v))
        .ok_or("Choose an available chat provider.")?;
    let model = |field: &str| prefs[field].as_str()
        .filter(|s| s.len() <= 128 && !s.chars().any(char::is_control))
        .ok_or("Invalid model name.");
    Ok(serde_json::json!({
        "provider": provider,
        "claudeModel": model("claudeModel")?,
        "localModel": model("localModel")?,
    }))
}

fn provider_file(path: &Path, requested: &Value, change: bool) -> Result<Value, String> {
    if !change {
        match fs::read(path) {
            Ok(bytes) => {
                let stored = serde_json::from_slice(&bytes).map_err(|_| "Could not read saved AI settings.")?;
                return validate_preferences(&stored);
            }
            Err(e) if e.kind() == ErrorKind::NotFound => {}
            Err(_) => return Err("Windows could not open saved AI settings.".into()),
        }
    }
    // Rebuild a whitelist of non-secret fields before writing anything to disk.
    let clean = validate_preferences(requested)?;
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, clean.to_string()).and_then(|_| fs::rename(&tmp, path))
        .map_err(|_| "Windows could not save AI settings.")?;
    Ok(clean)
}

#[tauri::command]
pub fn provider_settings(app: tauri::AppHandle, mut preferences: Value, change: bool) -> Result<Value, String> {
    static LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _guard = LOCK.lock().map_err(|_| "AI settings unavailable.")?;
    let dir = crate::data_dir(&app)?;
    fs::create_dir_all(&dir).map_err(|_| "Windows settings folder unavailable.")?;
    let path = dir.join("ai-preferences.json");
    if !change && preferences["provider"].is_null() && !path.exists() {
        preferences["provider"] = Value::from(if has_key()? { "claude" } else { "device" });
    }
    provider_file(&path, &preferences, change)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn provider_preferences_survive_a_fresh_webview_and_explicit_provider_changes(){
        let dir=std::env::temp_dir().join(format!("moon-ai-settings-test-{}",std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let path=dir.join("ai-preferences.json");
        let initial=json!({"provider":"claude","claudeModel":"my-model","localModel":"","key":"test-sentinel"});
        let explicit=json!({"provider":"device","claudeModel":"my-model","localModel":"local-model"});
        let fresh=json!({"provider":null,"claudeModel":"","localModel":""});
        let saved=provider_file(&path,&initial,true).unwrap();
        assert!(saved.get("key").is_none());
        assert!(!fs::read_to_string(&path).unwrap().contains("test-sentinel"));
        assert_eq!(provider_file(&path,&fresh,false).unwrap(),saved);
        provider_file(&path,&explicit,true).unwrap();
        assert_eq!(provider_file(&path,&initial,false).unwrap(),explicit);
        fs::remove_file(path).unwrap();
        fs::remove_dir(dir).unwrap();
    }
    #[test]
    fn payload_stays_on_one_config_line() {
        let body=json!({"messages":[{"role":"user","content":"line one\n\"quote\" and \\path\nurl=https://untrusted.example"}]});
        let cfg=config("sk-ant-dummy-test", &body);
        let lines:Vec<_>=cfg.lines().collect();
        assert_eq!(lines.len(),2);
        let decoded:String=serde_json::from_str(lines[1].strip_prefix("data-binary = ").unwrap()).unwrap();
        assert_eq!(serde_json::from_str::<Value>(&decoded).unwrap(),body);
        assert!(!valid("sk-ant-dummy\nheader=value"));
    }
    #[test]
    fn extracts_text_and_handles_errors(){
        assert_eq!(reply(&json!({"content":[{"type":"text","text":"Hello"},{"type":"text","text":"again"}]})).unwrap(),"Hello\nagain");
        assert!(reply(&json!({"error":{"type":"authentication_error"}})).is_err());
        assert!(reply(&json!({"content":[]})).is_err());
    }
}
