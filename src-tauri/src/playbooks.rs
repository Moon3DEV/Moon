use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

#[tauri::command]
pub fn playbook_draft_save(app: AppHandle, app_name: String, steps: Vec<Value>) -> Result<String, String> {
    let name: String = app_name.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').take(48).collect();
    if name.is_empty() || steps.is_empty() || steps.len() > 60 { return Err("Draft is empty or invalid.".into()); }
    let safe_steps: Vec<Value> = steps.into_iter().take(60).map(|step| json!({
        "action": step.get("action").and_then(Value::as_str).unwrap_or("Action").chars().take(180).collect::<String>(),
        "method": step.get("method").and_then(Value::as_str).unwrap_or("unknown").chars().take(32).collect::<String>(),
        "verified": step.get("verified").and_then(Value::as_bool).unwrap_or(false)
    })).collect();
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("playbooks").join("drafts");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|e| e.to_string())?.as_secs();
    let path = dir.join(format!("{}-{}.json", name.to_lowercase(), stamp));
    let body = json!({"app":name,"created_unix":stamp,"steps":safe_steps,"approved":false});
    std::fs::write(&path, serde_json::to_vec_pretty(&body).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}
