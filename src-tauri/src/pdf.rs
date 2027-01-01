use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};

const MAX_PDF_BYTES: usize = 128 * 1024 * 1024;
const MAX_TEXT_BYTES: usize = 8 * 1024 * 1024;

/// Extract selectable PDF text on this PC before Sophie sends it to the chosen model.
#[tauri::command]
pub async fn extract_pdf_text(data: String, upload: String, offset: usize, complete: bool) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        // One bounded upload per app. Never accept a path from the webview.
        static BUFFER: std::sync::Mutex<(String, Vec<u8>)> =
            std::sync::Mutex::new((String::new(), Vec::new()));
        if upload.len()>64 || data.len()>4*1024*1024 {
            return Err("Invalid PDF chunk.".into());
        }
        let chunk = STANDARD.decode(data.as_bytes()).map_err(|_| "Invalid PDF data.")?;
        let bytes = {
            let mut slot = BUFFER.lock().map_err(|_| "Restart Moon and try again.")?;
            if offset == 0 { *slot = (upload.clone(), Vec::new()); }
            if slot.0 != upload || slot.1.len()!=offset || offset+chunk.len()>MAX_PDF_BYTES {
                return Err("PDF upload interrupted or larger than 128 MB.".into());
            }
            slot.1.extend_from_slice(&chunk);
            if !complete { return Ok(json!(null)); }
            std::mem::take(&mut slot.1)
        };
        if !bytes.starts_with(b"%PDF-") { return Err("Invalid PDF header.".into()); }
        let extracted = pdf_extract::extract_text_from_mem_by_pages(&bytes)
            .map_err(|_| "Could not extract text from this PDF.".to_string())?;
        let pages = extracted.len();
        let mut text = String::new();
        let mut empty = 0;
        for (index, page) in extracted.iter().enumerate() {
            if text.len() > MAX_TEXT_BYTES { break; }
            let clean = page.replace(['\0', '\u{c}'], "");
            if clean.trim().is_empty() { empty += 1; }
            if index > 0 { text.push('\u{c}'); }
            text.push_str(clean.trim());
        }
        if text.trim().is_empty() {
            return Err("No selectable text found. Scanned pages need OCR.".into());
        }
        let truncated = text.len() > MAX_TEXT_BYTES;
        if truncated {
            let mut end = MAX_TEXT_BYTES;
            while !text.is_char_boundary(end) {
                end -= 1;
            }
            text.truncate(end);
        }
        Ok(json!({ "text": text, "pages": pages, "empty":empty, "truncated": truncated }))
    })
    .await
    .map_err(|_| "PDF text extraction stopped unexpectedly.".to_string())?
}

// Encode text as hex strings so document content cannot introduce PDF operators.
fn pdf_line(text: &str) -> String {
    text.chars().map(|ch| {
        let byte=match ch {
            ' '..='~'|'\u{a0}'..='ÿ'=>ch as u8,
            'œ'=>156,'Œ'=>140,'€'=>128,'’'=>146,'‘'=>145,'“'=>147,'”'=>148,
            '–'=>150,'—'=>151,'…'=>133,'•'=>149,'\u{202f}'=>32,_=>b'?'
        };
        format!("{byte:02X}")
    }).collect()
}

#[tauri::command]
pub async fn save_summary_pdf(app: tauri::AppHandle, text:String, confirmed:bool) -> Result<String,String>{
    use tauri::Manager;
    use std::io::Write;
    crate::safety::allow_saving_picture(confirmed)?;
    if !confirmed || text.trim().is_empty() || text.len()>64000 {return Err("Invalid summary.".into());}
    let dir=app.path().download_dir().map_err(|e|e.to_string())?;
    let mut lines=Vec::new();
    for paragraph in text.lines(){
        let mut line=String::new();
        for word in paragraph.split_whitespace(){
            if !line.is_empty() && line.chars().count()+1+word.chars().count()>70{
                lines.push(std::mem::take(&mut line));
            }
            if !line.is_empty(){line.push(' ');}
            for ch in word.chars(){
                if line.chars().count()==70{lines.push(std::mem::take(&mut line));}
                line.push(ch);
            }
        }
        lines.push(line);
        if lines.len()>4800{return Err("Summary exceeds 100 pages.".into());}
    }
    let mut objects=vec!["<< /Type /Catalog /Pages 2 0 R >>".to_string(),String::new(),
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>".into()];
    let mut kids=Vec::new();
    for (i,page) in lines.chunks(48).enumerate(){
        let id=objects.len()+1;
        kids.push(format!("{id} 0 R"));
        objects.push(format!("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F 3 0 R >> >> /Contents {} 0 R >>",id+1));
        let mut body=format!("BT /F 18 Tf 48 786 Td 0.1 0.24 0.46 rg (Sophie  /  Summary    {}) Tj 0 -36 Td /F 11 Tf 0.08 0.11 0.17 rg 15 TL\n",i+1);
        for line in page{body.push_str(&format!("<{}> Tj T*\n",pdf_line(line)));}
        body.push_str("ET\n");
        objects.push(format!("<< /Length {} >>\nstream\n{body}endstream",body.len()));
    }
    objects[1]=format!("<< /Type /Pages /Count {} /Kids [{}] >>",kids.len(),kids.join(" "));
    let mut pdf=String::from("%PDF-1.4\n");
    let size=objects.len()+1;
    let mut table=format!("xref\n0 {size}\n0000000000 65535 f \n");
    for (i,obj) in objects.iter().enumerate(){
        table.push_str(&format!("{:010} 00000 n \n",pdf.len()));
        pdf.push_str(&format!("{} 0 obj\n{obj}\nendobj\n",i+1));
    }
    let offset=pdf.len();
    pdf.push_str(&format!("{table}trailer\n<< /Size {size} /Root 1 0 R >>\nstartxref\n{offset}\n%%EOF\n"));
    let stamp=std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis();
    let path=dir.join(format!("Sophie-summary-{stamp}.pdf"));
    let mut file=std::fs::OpenOptions::new().create_new(true).write(true).open(&path).map_err(|e|e.to_string())?;
    file.write_all(pdf.as_bytes()).map_err(|e|e.to_string())?;
    Ok(path.display().to_string())
}
