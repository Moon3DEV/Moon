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

#[tauri::command]
pub fn teach_draft_save(app: AppHandle, draft: Value, approved: bool) -> Result<String, String> {
    if !approved { return Err("Review and approve this draft before saving it.".into()); }
    let app_name = draft.get("app").and_then(Value::as_str).unwrap_or("").trim();
    let name = draft.get("name").and_then(Value::as_str).unwrap_or("Taught task").trim();
    let slug: String = app_name.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').take(48).collect();
    if slug.is_empty() || name.is_empty() || name.len() > 80 { return Err("Choose an app and a short draft name.".into()); }
    let raw = draft.get("steps").and_then(Value::as_array).ok_or("The draft has no steps.")?;
    if raw.is_empty() || raw.len() > 60 { return Err("A taught draft must contain 1 to 60 steps.".into()); }
    let steps: Vec<Value> = raw.iter().take(60).map(|row| {
        let kind = row.get("kind").and_then(Value::as_str).unwrap_or("focus");
        let action = if ["click", "focus", "type"].contains(&kind) { kind } else { "focus" };
        let element: String = row.get("element").and_then(Value::as_str).unwrap_or("Control").chars().take(160).collect();
        let text: String = if action == "type" { row.get("text").and_then(Value::as_str).unwrap_or("").chars().take(500).collect() } else { String::new() };
        json!({"action":action,"element":element,"text":text,"method":"UI Automation","end_state":"User verifies the expected control or text is present","verified":false})
    }).collect();
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("playbooks").join("drafts");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|e| e.to_string())?.as_secs();
    let path = dir.join(format!("teach-{}-{}.json", slug.to_lowercase(), stamp));
    let body = json!({"id":format!("teach-{}",slug.to_lowercase()),"name":name,"app":slug,"created_unix":stamp,"approved":false,
        "parameters":[],"steps":steps,"verifiers":["user confirms visible result"],"interruptions":[],"report":"Describe the verified result; do not claim success without observation."});
    std::fs::write(&path, serde_json::to_vec_pretty(&body).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}
