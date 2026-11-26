use std::{os::windows::process::CommandExt,process::Command};
use serde_json::{json, Value};
#[tauri::command]
pub async fn find_roblox(query:String,confirmed:bool)->Result<Vec<Value>,String>{
    crate::safety::allow_game_search(confirmed)?;
    if query.trim().is_empty() || query.len()>160 || query.chars().any(char::is_control){return Err("Enter a shorter experience name.".into())}
    tauri::async_runtime::spawn_blocking(move||{
        let exe=std::path::PathBuf::from(std::env::var_os("SystemRoot").ok_or("Missing Windows folder")?).join("System32/curl.exe");
        let out=Command::new(exe).args(["-q","--silent","--fail","--max-time","10","--max-filesize","2097152","--get","--data-urlencode",&format!("searchQuery={query}"),"--data","pageType=all","--data",&format!("sessionId={}",uuid::Uuid::new_v4()),"https://apis.roblox.com/search-api/omni-search"]).creation_flags(0x08000000).output().map_err(|e|e.to_string())?;
        if !out.status.success(){return Err("Roblox search is unavailable. You can still join by place ID.".into())}
        let page:Value=serde_json::from_slice(&out.stdout).map_err(|_|"Roblox returned an unreadable response.")?;
        let mut games=vec![];
        for row in page["searchResults"].as_array().into_iter().flatten().flat_map(|g|g["contents"].as_array().into_iter().flatten()){
            if row["contentType"]!="Game"{continue}
            let id=row["rootPlaceId"].as_u64().or_else(||row["rootPlaceId"].as_str()?.parse().ok());
            if let (Some(id),Some(name))=(id,row["name"].as_str()){
                games.push(json!({"name":name,"id":id.to_string()}));
                if games.len()==5{break}
            }
        }
        Ok(games)
    }).await.map_err(|e|e.to_string())?
}

