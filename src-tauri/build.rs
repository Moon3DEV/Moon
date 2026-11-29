fn main() {
    println!("cargo:rerun-if-changed=tauri.conf.json");
    println!("cargo:rerun-if-changed=../ui/playbooks");
    
    let name = "Sophie";
    println!("cargo:rustc-env=ASSISTANT_NAME={name}");
    let js = format!("const ASSISTANT_NAME = {};\n", serde_json::json!(name));
    if std::fs::read_to_string("../ui/brand.js").ok().as_ref() != Some(&js) {
        std::fs::write("../ui/brand.js", js).unwrap();
    }
    let playbook_dir = std::path::Path::new("../ui/playbooks");
    let mut playbooks: Vec<String> = std::fs::read_dir(playbook_dir)
        .unwrap()
        .filter_map(Result::ok)
        .filter(|entry| entry.file_type().map(|kind| kind.is_file()).unwrap_or(false))
        .filter_map(|entry| entry.file_name().to_str().map(str::to_owned))
        .filter(|name| name.ends_with(".json") && name != "manifest.json")
        .collect();
    playbooks.sort();
    let manifest = serde_json::to_string_pretty(&playbooks).unwrap() + "\n";
    let manifest_path = playbook_dir.join("manifest.json");
    if std::fs::read_to_string(&manifest_path).ok().as_ref() != Some(&manifest) {
        std::fs::write(manifest_path, manifest).unwrap();
    }
    tauri_build::build()
}
