use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};

const MAX_PDF_BYTES: usize = 20 * 1024 * 1024;
const MAX_TEXT_BYTES: usize = 48_000;

/// Extract selectable PDF text on this PC before Sophie sends it to the chosen model.
#[tauri::command]
pub async fn extract_pdf_text(data: String) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if data.len() > MAX_PDF_BYTES * 4 / 3 + 16 {
            return Err("This PDF exceeds 20 MB.".to_string());
        }
        let bytes = STANDARD
            .decode(data.as_bytes())
            .map_err(|_| "Could not read the PDF file.".to_string())?;
        if bytes.len() > MAX_PDF_BYTES || !bytes.starts_with(b"%PDF-") {
            return Err("Choose a valid PDF up to 20 MB.".to_string());
        }

        let source = pdf_extract::extract_text_from_mem(&bytes)
            .map_err(|_| "Could not extract text from this PDF.".to_string())?;
        let source = source.replace('\0', "");
        let mut text = source
            .split('\u{c}')
            .map(str::trim)
            .filter(|page| !page.is_empty())
            .collect::<Vec<_>>()
            .join("\n\n");
        if text.chars().filter(|ch| !ch.is_whitespace()).count() < 8 {
            return Err("This PDF has no selectable text. Scanned pages need OCR before Sophie can read them.".to_string());
        }

        let pages = source.matches('\u{c}').count() + 1;
        let truncated = text.len() > MAX_TEXT_BYTES;
        if truncated {
            let mut end = MAX_TEXT_BYTES;
            while !text.is_char_boundary(end) {
                end -= 1;
            }
            text.truncate(end);
        }
        Ok(json!({ "text": text, "pages": pages, "truncated": truncated }))
    })
    .await
    .map_err(|_| "PDF text extraction stopped unexpectedly.".to_string())?
}
