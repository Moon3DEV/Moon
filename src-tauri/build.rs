fn main() {
    println!("cargo:rerun-if-changed=tauri.conf.json");
    
    let name = "Sophie";
    println!("cargo:rustc-env=ASSISTANT_NAME={name}");
    let js = format!("const ASSISTANT_NAME = {};\n", serde_json::json!(name));
    if std::fs::read_to_string("../ui/brand.js").ok().as_ref() != Some(&js) {
        std::fs::write("../ui/brand.js", js).unwrap();
    }
    tauri_build::build()
}
