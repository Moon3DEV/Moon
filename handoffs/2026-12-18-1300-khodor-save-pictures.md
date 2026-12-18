# Handoff: 2026-12-18 13:00, Khodor-Jarkas

**Starts from:** 914963b
**Ends at:** `feat/save-pictures`, PR #19 (draft)

## Done
- Every picture Sophie shows has a **Save** button next to **Source & license**. In chat, "download it", "save it", "save the second picture" and "keep picture 3" work while the pictures are shown. With several pictures and none opened, Sophie asks which one.
- Saving asks first ("Save this picture?") under the **Open apps** permission. The new Rust command `save_picture` (`src-tauri/src/pictures.rs`) checks that permission itself.
- The picture goes in `Pictures\Moon\<topic>`, found with Windows' Pictures folder setting, so it also works when Pictures was moved to OneDrive. Beside it, `<name> - source and license.txt` keeps the author, license, license link, source page, file link and date.
- Downloads come only from `upload.wikimedia.org/wikipedia/commons/` (full pictures) and `thumb.wikimedia.org/wikipedia/commons/thumb/` (smaller copies), with no redirects and a 40 MB limit. The file type comes from the picture's first bytes. Only JPEG, PNG, GIF and WebP are saved, and SVG or TIFF pictures are saved as the 1600 px PNG or JPEG copy.
- Names are made safe for Windows. An existing file is never replaced: the next one becomes `Name (2).jpg`.
- `consent(kind, detail, prompt)` can now show its own question. The gallery's image-button style in `ui/moon-frames.css` now targets only the picture itself, so the new button row is not styled like a picture.
- `PLAN.md`: replaced the finished PR #18 row under In progress with this work.

## Tested, and how
- All offline tests pass (`node tests/run-offline.cjs`), including the new `tests/pictures.cjs`. It covers choosing the full file or the smaller copy, cleaning the author's HTML, the chat phrases, asking first, what is sent to Rust, errors, and saving while busy.
- Rust unit tests in `pictures.rs` cover allowed links, Windows names, file types, the text file and never replacing a file. They run only in the full build on GitHub: there is no Rust on this PC.
- Live check against Wikimedia on 18 December: smaller copies now come from `thumb.wikimedia.org`, and both hosts answer with 200, no redirect. Author and license fields came back for three files. Wikimedia's search answered "too busy" for a while that day; Moon then says no picture was found.

## Not tested, or broken
- A real save in the installed app, the Guarded confirmation, and the Save button's look in the real window.

## Still in progress (files to leave alone)
- PR #19 owns `ui/pictures.js`, `src-tauri/src/pictures.rs` and `tests/pictures.cjs` until merged. It also makes small changes to `ui/requests.js`, `ui/sophia.js`, `ui/moon-frames.css`, `src-tauri/src/main.rs`, `src-tauri/src/safety.rs` and `src-tauri/Cargo.toml`.

## Decisions
- Uses the existing **Open apps** permission instead of a new one, because picture search already needs it. Trusted saves without asking, Guarded asks.
- Saves to `Pictures\Moon\<topic>`, not Downloads, so the pictures and their license notes stay together by topic.

## Next step
- Merge PR #19 after its full build passes, then try "show me pictures of red pandas" and Save in the real app.
- Then priority 4's last item: "Open / close my station".
