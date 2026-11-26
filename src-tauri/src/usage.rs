use serde_json::{json, Value};
use std::{fs, io::ErrorKind, path::PathBuf, sync::Mutex};
use tauri::{AppHandle, Manager};

static LOCK: Mutex<()> = Mutex::new(());
fn path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("claude-usage.json"))
}
fn load(app: &AppHandle) -> Result<Value, String> {
    match fs::read(path(app)?) {
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(|e| e.to_string()),
        Err(e) if e.kind()==ErrorKind::NotFound => Ok(json!({})),
        Err(e) => Err(e.to_string())
    }
}
#[tauri::command]
pub fn api_usage(app: AppHandle) -> Result<Value,String> {
    let _guard=LOCK.lock().unwrap();
    load(&app)
}
#[derive(Default)]
pub struct Request { model:String, input:u64, output:u64, cached:u64, created:u64 }
impl Request {
    pub fn observe(&mut self, event:&Value) {
        let usage=match event["type"].as_str() {
            Some("message_start")=>{
                self.model=event["message"]["model"].as_str().unwrap_or("").into();
                &event["message"]["usage"]
            }
            Some("message_delta")=> &event["usage"],
            _=>return
        };
        for (slot,key) in [(&mut self.input,"input_tokens"),(&mut self.output,"output_tokens"),
            (&mut self.cached,"cache_read_input_tokens"),(&mut self.created,"cache_creation_input_tokens")] {
            if let Some(n)=usage[key].as_u64(){*slot=n}
        }
    }
    pub fn save(&self, app:&AppHandle, requested:&str)->Result<(),String>{
        if self.input+self.output+self.cached+self.created==0{return Ok(())}
        let _guard=LOCK.lock().unwrap();
        let mut ledger=load(app)?;
        let key=if self.model.is_empty(){requested}else{self.model.as_str()};
        let row=&mut ledger[key];
        for (name,count) in [("input",self.input),("output",self.output),("cached",self.cached),("created",self.created)]{
            row[name]=json!(row[name].as_u64().unwrap_or(0).saturating_add(count));
        }
        // Haiku 5.5 applies its long-context tier per request.
        if self.input+self.cached+self.created>100_000 {
            for (name,count) in [("longInput",self.input),("longOutput",self.output),("longCached",self.cached),("longCreated",self.created)]{
                row[name]=json!(row[name].as_u64().unwrap_or(0).saturating_add(count));
            }
        }
        let file=path(app)?;
        let temp=file.with_extension("tmp");
        fs::write(&temp,ledger.to_string()).and_then(|_|fs::rename(temp,file)).map_err(|e|e.to_string())
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cumulative_output_is_counted_once(){
        let mut r=Request::default();
        r.observe(&json!({"type":"message_start","message":{"usage":{"input_tokens":24,"output_tokens":1},"model":"test"}}));
        for n in [4,9]{r.observe(&json!({"type":"message_delta","usage":{"output_tokens":n}}));}
        assert_eq!((r.input,r.output),(24,9));
    }
}
