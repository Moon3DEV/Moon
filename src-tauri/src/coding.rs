use std::{path::{Path,PathBuf},process::Command,os::windows::process::CommandExt};
fn versions(root:&Path,prefix:&str,suffix:&str)->Option<PathBuf>{
    let mut files:Vec<_>=std::fs::read_dir(root).ok()?.flatten().filter(|e|e.file_name().to_string_lossy().starts_with(prefix)).map(|e|e.path().join(suffix)).filter(|p|p.is_file()).collect();
    files.sort_by_key(|p|p.metadata().ok().and_then(|m|m.modified().ok()));files.pop()
}
#[tauri::command]
pub async fn start_coding(app:tauri::AppHandle,agent:String,folder:String,prompt:String,confirmed:bool)->Result<(),String>{
    crate::safety::permit_coding(&app,confirmed)?;
    let dir=Path::new(&folder);
    if !dir.is_absolute()||!dir.is_dir(){return Err("Set an existing project folder in Island settings.".into())}
    if prompt.trim().is_empty()||prompt.len()>8192{return Err("Enter a coding request under 8 KB.".into())}
    let path=cli_path(&agent)?;
    Command::new(path).current_dir(dir).arg("--").arg(prompt).env_remove("ANTHROPIC_API_KEY").env_remove("OPENAI_API_KEY").creation_flags(0x10).spawn().map_err(|e|format!("Could not start {agent}: {e}"))?;
    Ok(())
}

pub fn cli_path(agent:&str)->Result<PathBuf,String>{
    let home=PathBuf::from(std::env::var_os("USERPROFILE").ok_or("Missing Windows profile")?);
    let (name,fallback)=match agent{
        "Codex"=>("codex.exe",versions(&home.join("AppData/Local/OpenAI/Codex/bin"),"","codex.exe")),
        "Claude Code"=>("claude.exe",versions(&home.join(".vscode/extensions"),"anthropic.claude-code-","resources/native-binary/claude.exe")),
        _=>return Err("Unknown coding assistant.".into())
    };
    let path=std::env::var_os("PATH").and_then(|v|std::env::split_paths(&v).filter(|p|p.is_absolute()).map(|p|p.join(name)).find(|p|p.is_file())).or_else(||(agent=="Claude Code").then(||home.join(".local/bin/claude.exe")).filter(|p|p.is_file())).or(fallback).ok_or("Install the selected coding CLI first.")?;
    Ok(path)
}
#[tauri::command]
pub async fn code_connection(login:bool)->Result<serde_json::Value,String>{
    tauri::async_runtime::spawn_blocking(move||{
        let mut cmd=Command::new(cli_path("Claude Code")?);
        cmd.env_remove("ANTHROPIC_API_KEY").env_remove("ANTHROPIC_AUTH_TOKEN");
        if login{
            cmd.args(["auth","login"]).creation_flags(0x10).spawn().map_err(|e|e.to_string())?;
            return Ok(serde_json::json!({"started":true,"connected":false}))
        }
        let result=cmd.args(["auth","status","--json"]).creation_flags(0x08000000).output().map_err(|e|e.to_string())?;
        let status:serde_json::Value=serde_json::from_slice(&result.stdout).map_err(|_|"Claude Code could not report its login status.")?;
        Ok(serde_json::json!({"connected":status["loggedIn"]==true,"started":false}))
    }).await.map_err(|e|e.to_string())?
}
