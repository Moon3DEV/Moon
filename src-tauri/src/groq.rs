use serde_json::{json,Value};
use windows_sys::Win32::Security::Credentials::*;
pub const CHAT:&str="https://api.groq.com/openai/v1/chat/completions";
const MODELS:&str="https://api.groq.com/openai/v1/models";
static SESSION_KEY:std::sync::Mutex<Option<String>>=std::sync::Mutex::new(None);
fn target()->Vec<u16>{"Moon/Groq".encode_utf16().chain(Some(0)).collect()}
// The key is written into a curl config line, so only plain key characters are accepted.
fn valid(key:&str)->bool{(16..=512).contains(&key.len())&&!key.starts_with("sk-")&&key.bytes().all(|b|b.is_ascii_alphanumeric()||b"-_".contains(&b))}
#[tauri::command]
pub fn groq_save_key(key:String)->Result<(),String>{
    let key=key.trim();if !valid(key){return Err("Enter a Groq API key from console.groq.com.".into())}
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
    let key=unsafe{let c=&*ptr;let k=if !c.CredentialBlob.is_null()&&c.CredentialBlobSize<=512{String::from_utf8_lossy(std::slice::from_raw_parts(c.CredentialBlob,c.CredentialBlobSize as usize)).into_owned()}else{String::new()};CredFree(ptr.cast());k};
    if valid(&key){Ok(Some(key))}else{Err("Replace the saved Groq key in AI & usage.".into())}
}
pub fn read()->Result<String,String>{read_saved()?.ok_or_else(||"Save your Groq API key in AI & usage.".into())}
#[tauri::command]
pub fn groq_has_key()->Result<bool,String>{Ok(read_saved()?.is_some())}
#[tauri::command]
pub fn groq_forget_key()->Result<(),String>{
    if crate::portable_mode(){*SESSION_KEY.lock().unwrap()=None;return Ok(());}
    if unsafe{CredDeleteW(target().as_ptr(),CRED_TYPE_GENERIC,0)}==0&&std::io::Error::last_os_error().raw_os_error()!=Some(1168){return Err("Windows could not remove the key.".into())}Ok(())
}
#[tauri::command]
pub async fn groq_models()->Result<Vec<Value>,String>{
    use std::{io::Write,os::windows::process::CommandExt,process::{Command,Stdio}};
    tauri::async_runtime::spawn_blocking(||{
        let key=read()?;let exe=std::path::PathBuf::from(std::env::var_os("SystemRoot").ok_or("Missing Windows folder")?).join("System32/curl.exe");
        let mut child=Command::new(exe).args(["-q","--silent","--proto","=https","--max-time","12","--config","-",MODELS]).env_remove("SSLKEYLOGFILE").stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).creation_flags(0x08000000).spawn().map_err(|_|"Could not start model lookup.")?;
        let sent=child.stdin.take().unwrap().write_all(format!("header = \"Authorization: Bearer {key}\"\n").as_bytes());
        let output=child.wait_with_output().map_err(|_|"Model lookup failed.")?;
        if sent.is_err()||!output.status.success(){return Err("Unable to reach Groq.".into())}
        let page:Value=serde_json::from_slice(&output.stdout).map_err(|_|"Unexpected model list.")?;
        if has_error(&page){return Err(error(&page))}
        models(&page)
    }).await.map_err(|e|e.to_string())?
}
fn models(page:&Value)->Result<Vec<Value>,String>{
    let mut ids=page["data"].as_array().ok_or("Unexpected model list.")?.iter().filter(|m|m["active"]!=json!(false)).filter_map(|m|m["id"].as_str()).collect::<Vec<_>>();
    ids.sort_unstable();
    Ok(ids.into_iter().map(|id|json!({"id":id,"name":id})).collect())
}

fn function(tool:Value)->Value{json!({"type":"function","function":{"name":tool["name"],"description":tool["description"],"parameters":tool["input_schema"]}})}
// Moon builds turns in Anthropic's shape. Groq expects the OpenAI shape.
fn turn(value:&Value)->Result<Value,String>{
    let Some(blocks)=value["content"].as_array()else{return Ok(value.clone())};
    let parts=blocks.iter().map(|block|match block["type"].as_str(){
        Some("text")=>Ok(json!({"type":"text","text":block["text"]})),
        Some("image")=>Ok(json!({"type":"image_url","image_url":{"url":format!("data:{};base64,{}",block["source"]["media_type"].as_str().unwrap_or("image/jpeg"),block["source"]["data"].as_str().unwrap_or(""))}})),
        _=>Err("Groq cannot read this attachment. Use an image or text file.".to_string())
    }).collect::<Result<Vec<_>,_>>()?;
    Ok(json!({"role":value["role"],"content":parts}))
}
pub fn body(model:&str,turns:&[Value],plan:bool,action:bool,limit:u32)->Result<Value,String>{
    let messages=turns.iter().map(turn).collect::<Result<Vec<_>,_>>()?;
    // One complete reply: every action is checked whole before anything runs. Chat turns streaming on.
    let mut body=json!({"model":model,"messages":messages,"stream":false,"max_completion_tokens":limit});
    if model.starts_with("qwen/qwen3"){
        // Reasoning would spend the small per-minute allowance before the action is written.
        body["reasoning_effort"]=json!("none");body["reasoning_format"]=json!("hidden");
    }
    if action{
        let mut tool=function(crate::desktop_plan::action_definition());
        // Groq refuses the whole reply when a required field is missing. Moon checks the rest itself.
        tool["function"]["parameters"]["required"]=json!(["tool","arguments","expected"]);
        body["tools"]=json!([tool]);
        body["tool_choice"]=json!({"type":"function","function":{"name":"desktop_action"}});
    }else if plan{
        body["tools"]=json!([function(crate::desktop_plan::definition())]);
        body["tool_choice"]=json!("auto");
    }
    if action||plan{body["parallel_tool_calls"]=json!(false);}
    Ok(body)
}
// Both header and JSON travel over stdin. No secret is placed in a process argument.
pub fn config(key:&str,body:&Value)->String{
    let escaped=body.to_string().replace('\\',"\\\\").replace('"',"\\\"");
    format!("header = \"Authorization: Bearer {key}\"\ndata-binary = \"{escaped}\"\n")
}
fn has_error(v:&Value)->bool{v.get("error").is_some_and(|e|!e.is_null())}
pub fn error(v:&Value)->String{
    let field=|name:&str|v["error"][name].as_str().unwrap_or("").to_ascii_lowercase();
    let (code,message)=(field("code"),field("message"));
    if code=="invalid_api_key"||message.contains("api key"){"Groq rejected the key. Replace it in AI & usage."}
    else if message.contains("too large"){"This request is larger than your Groq plan allows. Check the limits in your Groq account."}
    else if code=="rate_limit_exceeded"||message.contains("rate limit"){"Groq’s rate limit was reached. Wait a minute and try again, or check the limits in your Groq account."}
    else if code=="model_not_found"||message.contains("model")&&["not exist","not found","decommission","deprecat","access"].iter().any(|s|message.contains(s)){"Your Groq account cannot use this model. Load your models and choose another."}
    else if message.contains("image")||message.contains("content must be a string"){"This Groq model cannot read images. Choose one with image input."}
    else if code=="tool_use_failed"||message.contains("tool"){"The Groq model did not return a usable action. Try again or choose another model."}
    else{"Groq could not finish the request. Try again later."}.into()
}
// Turns one complete reply into the events Moon already validates for Claude.
pub fn events(raw:&str)->Vec<Value>{
    // curl prints a rate-limited reply before the retried one, so only the last counts.
    let Some(Ok(reply))=serde_json::Deserializer::from_str(raw).into_iter::<Value>().last()else{return Vec::new()};
    if has_error(&reply){return vec![json!({"error":reply["error"]})]}
    let Some(choice)=reply["choices"].get(0)else{return Vec::new()};
    let mut out=Vec::new();
    let text=visible(choice["message"]["content"].as_str().unwrap_or(""));
    if !text.is_empty(){out.push(json!({"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":text}}));}
    let calls=choice["message"]["tool_calls"].as_array().map(Vec::as_slice).unwrap_or_default();
    for (i,call) in calls.iter().enumerate(){
        let index=i+1;
        out.push(json!({"type":"content_block_start","index":index,"content_block":{"type":"tool_use","name":call["function"]["name"]}}));
        out.push(json!({"type":"content_block_delta","index":index,"delta":{"type":"input_json_delta","partial_json":call["function"]["arguments"].as_str().unwrap_or("")}}));
        out.push(json!({"type":"content_block_stop","index":index}));
    }
    let stop=if choice["finish_reason"]=="length"{"max_tokens"}else if calls.is_empty(){"end_turn"}else{"tool_use"};
    out.push(json!({"type":"message_delta","delta":{"stop_reason":stop}}));
    out.push(json!({"type":"message_stop"}));
    out
}
// Turns a streamed chat reply into the same events, so the words appear as they are written.
// A requested action is still collected and checked whole before anything runs.
#[derive(Default)]
pub struct Stream{before:String,started:bool,done:bool,held:String,shown:bool,call:Option<u64>,called:bool}
impl Stream{
    pub fn accept(&mut self,line:&str)->Vec<Value>{
        if self.done{return Vec::new()}
        if let Some(data)=line.strip_prefix("data:"){return self.chunk(data.trim())}
        // curl prints a rate-limited reply before the retried one, sometimes on the same line.
        let mut rows=serde_json::Deserializer::from_str(line).into_iter::<Value>();
        let mut end=0;while let Some(Ok(_))=rows.next(){end=rows.byte_offset();}
        if let Some(data)=line[end..].trim_start().strip_prefix("data:"){return self.chunk(data.trim())}
        if !self.started{self.before.push_str(line);self.before.push('\n');}
        Vec::new()
    }
    fn chunk(&mut self,data:&str)->Vec<Value>{
        let Ok(chunk)=serde_json::from_str::<Value>(data)else{return Vec::new()};
        self.started=true;
        if has_error(&chunk){self.done=true;return vec![json!({"error":chunk["error"]})]}
        let Some(choice)=chunk["choices"].get(0)else{return Vec::new()};
        let mut out=Vec::new();
        if let Some(text)=choice["delta"]["content"].as_str().and_then(|part|self.text(part)){out.push(delta(&text));}
        for (i,call) in choice["delta"]["tool_calls"].as_array().map(Vec::as_slice).unwrap_or_default().iter().enumerate(){
            // A call may arrive whole or in pieces. Only its first piece has the name.
            let index=call["index"].as_u64().unwrap_or(i as u64)+1;
            if self.call!=Some(index){
                self.close(&mut out);self.call=Some(index);self.called=true;
                out.push(json!({"type":"content_block_start","index":index,"content_block":{"type":"tool_use","name":call["function"]["name"]}}));
            }
            if let Some(part)=call["function"]["arguments"].as_str().filter(|part|!part.is_empty()){
                out.push(json!({"type":"content_block_delta","index":index,"delta":{"type":"input_json_delta","partial_json":part}}));
            }
        }
        // Without a finish reason the reply was cut off, and is never treated as complete.
        if let Some(reason)=choice["finish_reason"].as_str(){
            self.done=true;
            if !self.shown&&!self.held.trim().is_empty()&&!self.held.trim_start().starts_with("<think>"){out.push(delta(self.held.trim()));}
            self.close(&mut out);
            let stop=if reason=="length"{"max_tokens"}else if self.called{"tool_use"}else{"end_turn"};
            out.push(json!({"type":"message_delta","delta":{"stop_reason":stop}}));
            out.push(json!({"type":"message_stop"}));
        }
        out
    }
    fn close(&mut self,out:&mut Vec<Value>){if let Some(index)=self.call.take(){out.push(json!({"type":"content_block_stop","index":index}));}}
    // Holds the first characters back until they are clearly not private reasoning.
    fn text(&mut self,part:&str)->Option<String>{
        if self.shown{return Some(part.to_owned()).filter(|part|!part.is_empty())}
        self.held.push_str(part);
        let start=self.held.trim_start();
        let answer=if start.starts_with("<think>"){start.split_once("</think>")?.1.trim_start()}else if "<think>".starts_with(start){return None}else{start};
        if answer.is_empty(){return None}
        let answer=answer.to_owned();self.shown=true;self.held.clear();Some(answer)
    }
    // An error that no reply followed.
    pub fn end(&mut self)->Vec<Value>{if self.started{Vec::new()}else{events(&self.before)}}
}
fn delta(text:&str)->Value{json!({"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":text}})}
pub fn stream(reader:impl std::io::BufRead)->impl Iterator<Item=std::io::Result<String>>{
    let mut lines=reader.lines();let mut state=Stream::default();let mut ended=false;
    let mut ready=std::collections::VecDeque::<String>::new();
    std::iter::from_fn(move||loop{
        if let Some(event)=ready.pop_front(){return Some(Ok(event))}
        if ended{return None}
        let events=match lines.next(){Some(Ok(line))=>state.accept(&line),_=>{ended=true;state.end()}};
        ready.extend(events.into_iter().map(|event|event.to_string()));
    })
}
// Some models put their reasoning in the answer between think tags.
fn visible(text:&str)->String{
    let trimmed=text.trim();
    if !trimmed.starts_with("<think>"){return trimmed.to_owned()}
    trimmed.split_once("</think>").map(|(_,answer)|answer.trim().to_owned()).unwrap_or_default()
}

#[cfg(test)]
mod tests{
    use super::*;
    use crate::desktop_plan::{ActionStream,PlanStream};
    fn reply(message:Value,finish:&str)->String{json!({"choices":[{"index":0,"message":message,"finish_reason":finish}]}).to_string()}
    fn call(name:&str,arguments:&str)->Value{json!({"role":"assistant","content":null,"tool_calls":[{"id":"a","type":"function","function":{"name":name,"arguments":arguments}}]})}
    const ACTION:&str=r#"{"tool":"key","arguments":{"key":"Ctrl+K"},"expected":"Quick switcher","verified":false,"evidence":""}"#;
    fn action(raw:&str)->Result<Value,String>{let mut stream=ActionStream::default();for event in events(raw){stream.accept(&event)?;}stream.finish()}
    #[test]
    fn one_action_passes_the_same_checks_as_claude(){
        for finish in ["tool_calls","stop"]{assert_eq!(action(&reply(call("desktop_action",ACTION),finish)).unwrap()["arguments"]["key"],"Ctrl+K");}
        assert!(action(&reply(call("desktop_action",&ACTION[..30]),"length")).is_err());
        assert!(action(&reply(call("shell",ACTION),"tool_calls")).is_err());
        assert!(action(&reply(json!({"content":"I clicked it"}),"stop")).is_err());
        let mut two=call("desktop_action",ACTION);let extra=two["tool_calls"][0].clone();two["tool_calls"].as_array_mut().unwrap().push(extra);
        assert!(action(&reply(two,"tool_calls")).is_err());
    }
    #[test]
    fn a_plan_is_validated(){
        let mut stream=PlanStream::default();
        for event in events(&reply(call("desktop_job",r#"{"steps":[{"operation":"open","target":"Notepad"}]}"#),"tool_calls")){stream.accept(&event).unwrap();}
        assert_eq!(stream.finish().unwrap().unwrap()["steps"][0]["target"],"Notepad");
    }
    #[test]
    fn only_the_last_reply_after_a_retry_counts(){
        let limited=r#"{"error":{"message":"Rate limit reached. Please try again in 7s.","code":"rate_limit_exceeded"}}"#;
        assert!(action(&format!("{limited}{}",reply(call("desktop_action",ACTION),"tool_calls"))).is_ok());
        assert!(error(&events(&format!("{limited}{limited}"))[0]).contains("rate limit"));
        assert!(events("").is_empty());assert!(events("<html>").is_empty());assert!(events(&reply(json!({"content":"hi"}),"stop")[..20]).is_empty());
    }
    fn streamed(raw:&str)->Vec<Value>{stream(std::io::Cursor::new(raw.to_owned())).map(|line|serde_json::from_str(&line.unwrap()).unwrap()).collect()}
    fn chunk(delta:Value,finish:Value)->String{format!("data: {}\n\n",json!({"choices":[{"index":0,"delta":delta,"finish_reason":finish}]}))}
    fn words(events:&[Value])->Vec<&str>{events.iter().filter_map(|e|e["delta"]["text"].as_str()).collect()}
    fn finished(events:&[Value])->bool{events.iter().any(|e|e["type"]=="message_stop")}
    const LIMITED:&str=r#"{"error":{"message":"Rate limit reached. Please try again in 7s.","code":"rate_limit_exceeded"}}"#;
    #[test]
    fn words_appear_as_they_are_written(){
        let raw=[chunk(json!({"role":"assistant","content":""}),Value::Null),chunk(json!({"content":"Hel"}),Value::Null),chunk(json!({"content":"lo 👋"}),Value::Null),chunk(json!({}),json!("stop")),
            "data: {\"choices\":[],\"usage\":{\"total_tokens\":9}}\n\ndata: [DONE]\n\n".into()].concat();
        let events=streamed(&raw);
        assert_eq!(words(&events),["Hel","lo 👋"]);assert!(finished(&events));
        assert_eq!(events.last().unwrap()["type"],"message_stop");
    }
    #[test]
    fn a_streamed_plan_is_checked_whole_or_in_pieces(){
        let plan=|raw:&str|->Result<Option<Value>,String>{let mut plan=PlanStream::default();for event in streamed(raw){plan.accept(&event)?;}plan.finish()};
        let piece=|call:Value,finish:Value|chunk(json!({"tool_calls":[call]}),finish);
        let arguments=r#"{"steps":[{"operation":"open","target":"Notepad"}]}"#;
        let whole=piece(json!({"id":"a","type":"function","function":{"name":"desktop_job","arguments":arguments}}),Value::Null);
        let parts=[piece(json!({"index":0,"id":"a","function":{"name":"desktop_job","arguments":""}}),Value::Null),piece(json!({"index":0,"function":{"arguments":&arguments[..20]}}),Value::Null),piece(json!({"index":0,"function":{"arguments":&arguments[20..]}}),Value::Null)].concat();
        for raw in [&whole,&parts]{for finish in ["tool_calls","stop"]{
            assert_eq!(plan(&format!("{raw}{}",chunk(json!({}),json!(finish)))).unwrap().unwrap()["steps"][0]["target"],"Notepad");
        }}
        assert!(plan(&parts).is_err());
        assert!(plan(&format!("{parts}{}",chunk(json!({}),json!("length")))).is_err());
        let two=piece(json!({"index":1,"function":{"name":"desktop_job","arguments":arguments}}),json!("tool_calls"));
        assert!(plan(&format!("{parts}{two}")).is_err());
        assert!(plan(&piece(json!({"index":0,"function":{"name":"shell","arguments":"{}"}}),json!("tool_calls"))).is_err());
    }
    #[test]
    fn a_retried_stream_hides_the_first_error(){
        let reply=[chunk(json!({"content":"Hi"}),Value::Null),chunk(json!({}),json!("stop"))].concat();
        for gap in ["","\n","\n\n"]{
            let events=streamed(&format!("{LIMITED}{gap}{LIMITED}{gap}{reply}"));
            assert_eq!(words(&events),["Hi"],"{gap:?}");assert!(finished(&events)&&!events.iter().any(has_error));
        }
        for raw in [LIMITED.to_owned(),format!("{LIMITED}{LIMITED}"),serde_json::to_string_pretty(&serde_json::from_str::<Value>(LIMITED).unwrap()).unwrap()]{
            let events=streamed(&raw);assert!(error(&events[0]).contains("rate limit"));assert!(!finished(&events));
        }
        assert!(streamed("").is_empty());assert!(streamed("<html>").is_empty());
    }
    #[test]
    fn a_broken_stream_is_not_a_finished_reply(){
        let start=chunk(json!({"content":"Half an ans"}),Value::Null);
        assert!(!finished(&streamed(&start)));assert!(!finished(&streamed(&format!("{start}data: {{\"choices\":[{{\"del"))));
        let events=streamed(&format!("{start}data: {LIMITED}\n\n{}",chunk(json!({}),json!("stop"))));
        assert!(has_error(events.last().unwrap())&&!finished(&events));
    }
    #[test]
    fn streamed_reasoning_is_not_shown(){
        let text=|parts:&[&str]|{let raw=parts.iter().map(|part|chunk(json!({"content":part}),Value::Null)).collect::<String>()+&chunk(json!({}),json!("stop"));words(&streamed(&raw)).concat()};
        assert_eq!(text(&["<th","ink>private","</thi","nk>\n\n","Hello"," there"]),"Hello there");
        assert_eq!(text(&["<think>cut off"]),"");
        assert_eq!(text(&["<","b> is bold"]),"<b> is bold");assert_eq!(text(&["<"]),"<");
    }
    #[test]
    fn reasoning_is_not_shown(){
        let text=|s:&str|events(&reply(json!({"content":s}),"stop"))[0]["delta"]["text"].as_str().map(str::to_owned);
        assert_eq!(text("<think>private</think>\n\nHello").as_deref(),Some("Hello"));
        assert_eq!(text("Hello").as_deref(),Some("Hello"));assert_eq!(text("<think>cut off"),None);
    }
    #[test]
    fn requests_use_the_groq_shape(){
        let turns=[json!({"role":"system","content":"Rules"}),json!({"role":"user","content":[{"type":"image","source":{"type":"base64","media_type":"image/jpeg","data":"/9j/"}},{"type":"text","text":"Next?"}]})];
        let sent=body("qwen/qwen3.8-27b",&turns,false,true,1800).unwrap();
        assert_eq!(sent["messages"][1]["content"][0]["image_url"]["url"],"data:image/jpeg;base64,/9j/");
        assert_eq!(sent["tool_choice"]["function"]["name"],"desktop_action");
        assert!(sent["tools"][0]["function"]["parameters"]["properties"]["tool"].is_object());
        assert_eq!(sent["reasoning_effort"],"none");
        let chat=body("other/model",&turns[..1],false,false,1400).unwrap();
        assert!(chat.get("tools").is_none()&&chat.get("reasoning_effort").is_none());
        assert!(body("m",&[json!({"role":"user","content":[{"type":"document"}]})],false,false,10).is_err());
    }
    #[test]
    fn the_key_and_request_stay_on_their_own_lines(){
        let sent=json!({"messages":[{"role":"user","content":"a\n\"b\" \\c\nurl=https://untrusted.example"}]});
        let cfg=config("gsk_example0123456789",&sent);let lines:Vec<_>=cfg.lines().collect();
        assert_eq!(lines.len(),2);
        let decoded:String=serde_json::from_str(lines[1].strip_prefix("data-binary = ").unwrap()).unwrap();
        assert_eq!(serde_json::from_str::<Value>(&decoded).unwrap(),sent);
        assert!(valid("gsk_example0123456789"));assert!(!valid("gsk_example0123456789\nurl=x"));assert!(!valid("sk-ant-example0123456789"));
    }
    #[test]
    fn errors_are_explained_without_repeating_provider_text(){
        for (code,message,expected) in [("invalid_api_key","Invalid API Key","rejected the key"),("rate_limit_exceeded","Request too large for model","larger than"),("rate_limit_exceeded","Rate limit reached for model","rate limit"),("model_not_found","The model x does not exist","cannot use this model"),("","messages[1].content must be a string","cannot read images"),("tool_use_failed","Failed to call a function","usable action"),("","secret detail","could not finish")]{
            let text=error(&json!({"error":{"code":code,"message":message}}));assert!(text.contains(expected),"{text}");assert!(!text.contains("secret"));
        }
        assert_eq!(models(&json!({"data":[{"id":"b","active":true},{"id":"a"},{"id":"c","active":false}]})).unwrap().len(),2);
    }
}
