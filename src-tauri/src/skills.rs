use serde_json::{json, Value};
use std::{fs, io::Read, os::windows::process::CommandExt, path::PathBuf, process::{Command, Stdio},
    sync::{Mutex,atomic::{AtomicBool,Ordering}}, time::{Duration,Instant,SystemTime,UNIX_EPOCH}};
use tauri::AppHandle;

const CHECKS:&[&str]=&["Inventory","Storage","Devices","Firmware","Updates","Security","Performance","Network"];
const FORMATS:&[&str]=&["HTML","PDF","CSV","JSON"];
static REGISTRY:Mutex<Vec<Skill>>=Mutex::new(Vec::new());
static RUNNING:AtomicBool=AtomicBool::new(false);
static CANCEL:AtomicBool=AtomicBool::new(false);
struct Skill {name:String,card:Value,checks:Vec<String>,title:String}

fn root()->Result<PathBuf,String>{
    Ok(std::env::current_exe().map_err(|e|e.to_string())?.parent().ok_or("App folder unavailable.")?.to_owned())
}
fn load(folder:&std::path::Path,name:&str)->Result<Skill,String>{
    let manifest=fs::read(folder.join("skill.json")).map_err(|_|"Missing skill.json.")?;
    let card:Value=serde_json::from_slice(&manifest).map_err(|_|"Invalid skill.json.")?;
    if card["name"]!=name || card["platform"]!="windows" || card["permissions"]!=json!(["read-only"]) ||
       !["display_name","description","icon","category","version","details"].iter().all(|k|card[k].as_str().is_some_and(|v|!v.trim().is_empty()&&v.len()<=800)) ||
       !card["requires_admin"].is_boolean() || !card["outputs"].as_array().is_some_and(|rows|!rows.is_empty()&&rows.iter().all(|r|r.as_str().is_some_and(|f|FORMATS.contains(&f)))) {
        return Err("Invalid or unsupported skill metadata or permissions.".into());
    }
    let plan=fs::read_to_string(folder.join("collector.ps1")).map_err(|_|"Missing collector.ps1.")?;
    let checks=plan.lines().map(str::trim).filter(|line|!line.is_empty()).map(|line|line.strip_prefix("Collect ").filter(|c|CHECKS.contains(c)).map(str::to_owned).ok_or("Collector contains a command outside the read-only allowlist.")).collect::<Result<Vec<_>,_>>()?;
    if checks.is_empty()||checks.len()>CHECKS.len(){return Err("Collector must contain one to eight approved checks.".into());}
    let title=fs::read_to_string(folder.join("report.txt")).map_err(|_|"Missing report.txt.")?.trim().chars().take(160).collect();
    let mut card=card;card["available"]=json!(true);
    Ok(Skill{name:name.into(),card,checks,title})
}
pub fn start(){
    let mut list=Vec::new();
    if let Ok(entries)=root().and_then(|p|fs::read_dir(p.join("skills")).map_err(|e|e.to_string())){
        for entry in entries.flatten(){
            if !entry.file_type().is_ok_and(|t|t.is_dir()){continue;}
            let name=entry.file_name().to_string_lossy().into_owned();
            list.push(load(&entry.path(),&name).unwrap_or_else(|error|Skill{name:name.clone(),card:json!({"name":name,"display_name":name,"available":false,"error":error}),checks:vec![],title:String::new()}));
        }
    }
    list.sort_by(|a,b|a.name.cmp(&b.name));
    *REGISTRY.lock().unwrap()=list;
}
#[tauri::command]
pub fn skill_registry()->Vec<Value>{REGISTRY.lock().unwrap().iter().map(|s|s.card.clone()).collect()}
pub fn stop(){CANCEL.store(true,Ordering::SeqCst);}
#[tauri::command]
pub fn skill_cancel(){stop();}
fn collect(check:&str,public_probe:bool)->Result<Vec<Value>,String>{
    let powershell=PathBuf::from(std::env::var_os("SystemRoot").ok_or("Windows folder unavailable.")?).join("System32/WindowsPowerShell/v1.0/powershell.exe");
    let command=format!("& {{\n{}\n}} '{}' -PublicProbe:${}",include_str!("../../skills/windows-collector.ps1"),check,public_probe);
    let mut child=Command::new(powershell).args(["-NoLogo","-NoProfile","-NonInteractive","-Command",&command])
        .creation_flags(0x08000000).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(|e|e.to_string())?;
    let pipe=child.stdout.take().ok_or("Collector output unavailable.")?;
    let read=std::thread::spawn(move||{let mut data=Vec::new();pipe.take(2_000_000).read_to_end(&mut data).map(|_|data)});
    let started=Instant::now();
    let ok=loop{
        if CANCEL.load(Ordering::SeqCst)||started.elapsed()>Duration::from_secs(45){
            let _=child.kill();let _=child.wait();let _=read.join();
            return Err(if CANCEL.load(Ordering::SeqCst){"Cancelled"}else{"Windows did not answer in time."}.into());
        }
        if let Some(status)=child.try_wait().map_err(|e|e.to_string())?{break status.success();}
        std::thread::sleep(Duration::from_millis(60));
    };
    let bytes=read.join().map_err(|_|"Collector output interrupted.")?.map_err(|e|e.to_string())?;
    if !ok{return Err("Windows could not run this check.".into());}
    serde_json::from_slice(&bytes).map_err(|_|"Windows returned unreadable data.".into())
}
fn now()->u64{SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs()}
struct Running;
impl Drop for Running{fn drop(&mut self){RUNNING.store(false,Ordering::SeqCst);}}
#[tauri::command]
pub async fn skill_run(app:AppHandle,name:String,confirmed:bool,source:String,public_probe:Option<bool>,progress:tauri::ipc::Channel<String>)->Result<Value,String>{
    let (checks,title,outputs,admin)={
        let list=REGISTRY.lock().unwrap();
        let Some(skill)=list.iter().find(|s|s.name==name && s.card["available"]==true)else{
            crate::safety::skill_log(&app,"Read-only skill · Blocked unavailable skill")?;
            return Err("This skill is unavailable.".into());
        };
        (skill.checks.clone(),skill.title.clone(),skill.card["outputs"].clone(),skill.card["requires_admin"]==true)
    };
    if RUNNING.swap(true,Ordering::SeqCst){return Err("A skill is already running.".into());}
    let running=Running;
    CANCEL.store(false,Ordering::SeqCst);
    let source=if source=="chat"{"You via chat"}else{"You via Skills gallery"};
    let public_probe=public_probe==Some(true)&&checks.iter().any(|c|c=="Network");
    if public_probe&&!confirmed{return Err("Confirm the connection test first.".into());}
    let activity=if public_probe{"Started with public ping"}else{"Started"};
    crate::safety::permit_skill(&app,confirmed,&format!("{name} · {source} · {activity}"))?;
    tauri::async_runtime::spawn_blocking(move||{
        let _running=running;
        let id=uuid::Uuid::new_v4().to_string();
        let mut sections=Vec::new();
        for check in checks{
            if CANCEL.load(Ordering::SeqCst){break;}
            let _=progress.send(format!("Reading {}…",check.to_lowercase()));
            let mut rows=if admin && !elevated(){vec![json!({"name":check,"status":"Not available","value":"Needs admin"})]}else{
                match collect(&check,public_probe){Ok(values)=>values,Err(error)=>vec![json!({"name":check,"status":"Not available","value":error})]}
            };
            if check=="Firmware" && (!admin||elevated()){rows.push(boot_mode());}
            sections.push(json!({"name":check,"rows":rows}));
        }
        if CANCEL.load(Ordering::SeqCst){crate::safety::skill_log(&app,&format!("{name} · {source} · Cancelled"))?;return Err("Skill cancelled.".into());}
        let status=crate::skills::score(&mut sections,name=="CheckUpReport");
        crate::safety::skill_log(&app,&format!("{name} · {source} · {status}"))?;
        let machine=sections.iter().flat_map(|s|s["rows"].as_array().into_iter().flatten()).find(|row|row["name"]=="Computer").and_then(|row|row["value"]["Name"].as_str()).unwrap_or("Unknown computer");
        Ok(json!({"id":id,"skill":name,"title":title,"date":now(),"machine":machine,"status":status,"sections":sections,"outputs":outputs}))
    }).await.map_err(|e|e.to_string())?
}
fn boot_mode()->Value{
    #[link(name="kernel32")] extern "system"{fn GetFirmwareType(kind:*mut u32)->i32;}
    let mut kind=0;
    if unsafe{GetFirmwareType(&mut kind)}!=0{
        if let Some(mode)=match kind{1=>Some("Legacy BIOS"),2=>Some("UEFI"),_=>None}{
            return json!({"name":"Boot mode","status":"OK","value":mode});
        }
    }
    json!({"name":"Boot mode","status":"Not available","value":"Firmware type not reported by Windows."})
}
fn elevated()->bool{
    #[link(name="shell32")] extern "system"{fn IsUserAnAdmin()->i32;}
    unsafe{IsUserAnAdmin()!=0}
}
fn score(sections:&mut [Value],health:bool)->&'static str{
    let mut overall=0;
    for section in sections{
        let mut level=0;
        if let Some(rows)=section["rows"].as_array_mut(){
            for row in rows{
                let value=&row["value"];
                let entries:Vec<&Value>=value.as_array().map(|a|a.iter().collect()).unwrap_or_else(||vec![value]);
                let rating=match (health,row["name"].as_str().unwrap_or_default()){
                    (true,"Volumes")=>{
                        let usage=entries.into_iter().filter_map(|v|{
                            if v["DriveLetter"].as_str().is_none_or(str::is_empty){return None;}
                            let size=v["Size"].as_f64()?;let remaining=v["SizeRemaining"].as_f64()?;
                            (size>0.).then_some((1.-remaining/size)*100.)
                        }).fold(0.,f64::max);
                        if usage>=95.{Some((3,format!("A volume is {usage:.0}% full. Free space or move files to another drive.")))}
                        else if usage>=85.{Some((2,format!("A volume is {usage:.0}% full. Review available storage.")))}else{None}
                    }
                    (true,"Pending reboot") if row["value"]==true=>Some((2,"Restart when convenient to finish pending updates.".into())),
                    (true,"Devices with errors") if row["value"].as_u64().unwrap_or(0)>0=>Some((2,"Review flagged devices in Device Manager.".into())),
                    (true,"Defender") if row["value"]["RealTimeProtectionEnabled"]==false=>Some((2,"Verify that an active antivirus protects this PC.".into())),
                    (true,"Physical disks") if entries.iter().any(|disk|disk["HealthStatus"]=="Unhealthy")=>Some((3,"Back up important data and check the affected disk.".into())),
                    (true,"Physical disks") if entries.iter().any(|disk|disk["HealthStatus"]=="Warning")=>Some((2,"Check the flagged drive and review its reliability counters.".into())),
                    (true,"Firewall") if entries.iter().any(|profile|profile["Enabled"]==false)=>Some((2,"Review disabled firewall profiles in Windows Security.".into())),
                    (true,"Secure Boot") if row["value"]==false=>Some((2,"Review firmware security settings before enabling Secure Boot.".into())),
                    (true,"Uptime and memory") if value["FreePhysicalMemory"].as_f64().zip(value["TotalVisibleMemorySize"].as_f64()).is_some_and(|(free,total)|total>0. && free/total<0.1)=>Some((2,"Less than 10% of physical memory is free. Review running applications.".into())),
                    _=>None
                };
                if let Some((rank,reason))=rating{row["status"]=json!(if rank==3{"Problem"}else{"Warning"});row["reason"]=json!(reason);level=level.max(rank);}
                else if row["status"]=="Not available"{level=level.max(1);}
            }
        }
        section["status"]=json!(match level{3=>"Problem",2=>"Warning",1=>"Not available",_=>"OK"});
        overall=overall.max(level);
    }
    match overall{3=>"Problem",2=>"Warning",1=>"Some checks unavailable",_=>"OK"}
}
fn report_dir()->Result<PathBuf,String>{
    let path=root()?.join("reports");
    fs::create_dir_all(&path).map_err(|_|"The app folder must be writable to save reports.")?;
    Ok(path)
}
#[tauri::command]
pub fn skill_history()->Result<Vec<Value>,String>{
    let dir=root()?.join("reports").join("history");
    let entries=match fs::read_dir(dir){Ok(entries)=>entries,Err(e) if e.kind()==std::io::ErrorKind::NotFound=>return Ok(vec![]),Err(e)=>return Err(e.to_string())};
    let mut list=Vec::new();
    for entry in entries.flatten().take(200){
        if !entry.file_type().is_ok_and(|t|t.is_file()) || entry.path().extension().and_then(|e|e.to_str())!=Some("json"){continue;}
        if let Ok(bytes)=fs::read(entry.path()){if let Ok(report)=serde_json::from_slice::<Value>(&bytes){if report["sections"].is_array(){list.push(report);}}}
    }
    list.sort_by_key(|r|std::cmp::Reverse(r["date"].as_u64().unwrap_or_default()));
    Ok(list)
}
#[tauri::command]
pub fn skill_save(id:String,format:String,data:String)->Result<String,String>{
    let id=uuid::Uuid::parse_str(&id).map_err(|_|"Invalid report ID.")?;
    if data.len()>4_000_000 || !(FORMATS.contains(&format.as_str())||format=="history"){return Err("Unsupported report format or size.".into());}
    let mut folder=report_dir()?;
    let extension=if format=="history"{folder=folder.join("history");fs::create_dir_all(&folder).map_err(|e|e.to_string())?;"json".into()}else{format.to_ascii_lowercase()};
    let file=folder.join(format!("{id}.{extension}"));
    fs::write(&file,data).map_err(|e|e.to_string())?;
    Ok(file.display().to_string())
}
#[tauri::command]
pub fn skill_clear_history()->Result<(),String>{
    let dir=root()?.join("reports").join("history");
    if !dir.exists(){return Ok(());}
    for item in fs::read_dir(dir).map_err(|e|e.to_string())?.flatten(){
        let path=item.path();
        if item.file_type().is_ok_and(|t|t.is_file())&&path.extension().is_some_and(|s|s=="json")&&path.file_stem().and_then(|s|s.to_str()).is_some_and(|s|uuid::Uuid::parse_str(s).is_ok()){
            fs::remove_file(path).map_err(|e|e.to_string())?;
        }
    }
    Ok(())
}

pub fn running()->bool{RUNNING.load(Ordering::SeqCst)}
pub fn wait_for_parent(){
    let Some(pid)=std::env::args().nth(1).and_then(|arg|arg.strip_prefix("--skill-relaunch=").and_then(|n|n.parse::<u32>().ok())) else{return;};
    wait_for_exit(pid,8000);
}
/// True once the process is gone. A process that cannot be found has already closed.
pub fn wait_for_exit(pid:u32,milliseconds:u32)->bool{
    #[link(name="kernel32")]
    extern "system" {
        fn OpenProcess(access:u32, inherit:i32, pid:u32)->*mut std::ffi::c_void;
        fn WaitForSingleObject(handle:*mut std::ffi::c_void, milliseconds:u32)->u32;
        fn CloseHandle(handle:*mut std::ffi::c_void)->i32;
    }
    unsafe {
        let handle=OpenProcess(0x00100000,0,pid);
        if handle.is_null(){return true;}
        let gone=WaitForSingleObject(handle,milliseconds)==0;CloseHandle(handle);gone
    }
}

#[tauri::command]
pub fn skill_elevate(app:AppHandle)->Result<(),String>{
    use std::os::windows::ffi::OsStrExt;
    if RUNNING.load(Ordering::SeqCst){return Err("Finish the current skill first.".into());}
    if elevated(){return Err("Moon already has administrator rights.".into());}
    #[link(name="shell32")]
    extern "system" {
        fn ShellExecuteW(window:*mut std::ffi::c_void,verb:*const u16,file:*const u16,
            args:*const u16,directory:*const u16,show:i32)->isize;
    }
    let exe=std::env::current_exe().map_err(|e|e.to_string())?;
    let file:Vec<u16>=exe.as_os_str().encode_wide().chain(Some(0)).collect();
    let verb:Vec<u16>="runas".encode_utf16().chain(Some(0)).collect();
    let args:Vec<u16>=format!("--skill-relaunch={}",std::process::id()).encode_utf16().chain(Some(0)).collect();
    let value=unsafe{ShellExecuteW(std::ptr::null_mut(),verb.as_ptr(),file.as_ptr(),args.as_ptr(),std::ptr::null(),1)};
    if value<=32{return Err("Windows did not approve the administrator relaunch.".into());}
    crate::windows::flush(&app);
    crate::safety::shutdown();
    app.exit(0);
    Ok(())
}
