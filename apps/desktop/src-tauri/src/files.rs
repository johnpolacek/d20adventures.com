// The stage's files for the window, from a small HTTP server on 127.0.0.1: an adventure's art and figures as
// runtime/files.ts downloaded them into the data folder, else the app's own copy bundled with the window (the stage's
// kit, the covers, premade heroes and the title screen's scene). Development reads the repo's own first.
//
// Plain HTTP, and not a custom scheme, because WebKit gives a custom scheme's images no CORS answer: WebGL then
// refuses them ("The operation is insecure"). From 127.0.0.1 they pass the same check the website's images pass from
// the asset host.
use std::collections::HashSet;
use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Component, Path, PathBuf};
use std::sync::Arc;
use tauri::{AppHandle, Runtime};

fn content_type(path: &Path) -> &'static str {
    let ext = path.extension().and_then(|e| e.to_str()).unwrap_or_default().to_ascii_lowercase();
    match ext.as_str() {
        "webp" => "image/webp",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "json" => "application/json",
        "glb" => "model/gltf-binary",
        "mp3" => "audio/mpeg",
        "ogg" => "audio/ogg",
        "wav" => "audio/wav",
        "ktx2" => "image/ktx2",
        "hdr" => "image/vnd.radiance",
        "wasm" => "application/wasm",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "txt" => "text/plain; charset=utf-8",
        "md" => "text/markdown; charset=utf-8",
        "html" | "htm" => "text/html; charset=utf-8",
        "svg" => "image/svg+xml",
        _ => "application/octet-stream",
    }
}

fn normalize_asset_key(raw: &str) -> String {
    let normalized = raw.replace('\\', "/");
    let trimmed = normalized.trim_start_matches('/');
    format!("/{trimmed}")
}

fn asset_key(rel: &Path) -> String {
    let mut key = String::new();
    for c in rel.components() {
        if let Component::Normal(part) = c {
            key.push('/');
            key.push_str(&part.to_string_lossy());
        }
    }
    key
}

// Look up an asset bundled into the Tauri binary only when its exact key exists in EmbeddedAssets.
// Tauri's AssetResolver::get() falls back to `{path}.html`, `{path}/index.html`, or `index.html` for missing paths,
// AND Tauri's MimeType::parse() defaults to `text/html` for any format unknown to `infer` (such as `.glb`, `.ktx2`,
// `.hdr`, and `.md`). Checking the exact embedded key set avoids SPA fallbacks without dropping binary stage assets,
// and `content_type()` ensures accurate MIME types.
fn resolve_embedded<F>(rel: &Path, embedded: &HashSet<String>, get: F) -> Option<(String, Vec<u8>)>
where
    F: FnOnce(&str) -> Option<Vec<u8>>,
{
    let key = asset_key(rel);
    if !embedded.contains(&key) {
        return None;
    }
    get(&key).map(|bytes| (content_type(rel).to_string(), bytes))
}

fn decode(path: &str) -> String {
    let bytes = path.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(b) = u8::from_str_radix(&path[i + 1..i + 3], 16) {
                out.push(b);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn roots(data: &Option<PathBuf>) -> Vec<PathBuf> {
    let mut out = Vec::new();
    if cfg!(debug_assertions) {
        let repo = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../..");
        out.push(repo.join("public"));
        out.push(repo.clone());
        // What the build bundles with the window (scripts/build-runtime.ts), which the dev window does not embed.
        out.push(repo.join("apps/desktop/public"));
    }
    if let Some(data) = data {
        // A creator's packages carry their own files (runtime/creator.ts), ahead of the downloads.
        if let Ok(dirs) = std::fs::read_dir(data.join("creator")) {
            let mut dirs: Vec<PathBuf> = dirs.flatten().map(|d| d.path().join("files")).filter(|p| p.is_dir()).collect();
            dirs.sort();
            out.extend(dirs);
        }
        out.push(data.join("files"));
    }
    out
}

// The creator packages in the data folder, as JSON: their ids, which the window loads (src/stage-data.ts).
fn creator_index(data: &Option<PathBuf>) -> Vec<u8> {
    let mut ids: Vec<String> = data
        .as_ref()
        .and_then(|d| std::fs::read_dir(d.join("creator")).ok())
        .map(|dirs| {
            dirs.flatten()
                .filter(|d| d.path().join("package.json").is_file())
                .filter_map(|d| d.file_name().into_string().ok())
                .filter(|id| id.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-'))
                .collect()
        })
        .unwrap_or_default();
    ids.sort();
    serde_json::to_vec(&ids).unwrap_or_default()
}

fn respond<R: Runtime>(app: &AppHandle<R>, data: &Option<PathBuf>, embedded: &HashSet<String>, stream: TcpStream) -> std::io::Result<()> {
    let mut reader = BufReader::new(stream.try_clone()?);
    let mut line = String::new();
    reader.read_line(&mut line)?;
    // The rest of the request's head is read and ignored.
    let mut header = String::new();
    while reader.read_line(&mut header)? > 2 {
        header.clear();
    }
    let mut parts = line.split_whitespace();
    let method = parts.next().unwrap_or_default().to_string();
    let path = decode(parts.next().unwrap_or_default().split('?').next().unwrap_or_default());
    let rel = PathBuf::from(path.trim_start_matches('/'));
    // Only the stage's own folders, and nothing that climbs out of them.
    let allowed = (method == "GET" || method == "HEAD")
        && (rel.starts_with("stage") || rel.starts_with("asset-library") || rel.starts_with("hero-figures") || rel.starts_with("images"))
        && rel.components().all(|c| matches!(c, Component::Normal(_)));
    let mut found: Option<(String, Vec<u8>)> = None;
    let get = method == "GET" || method == "HEAD";
    let safe = rel.components().all(|c| matches!(c, Component::Normal(_)));
    // A creator's packages: their list, and each one's stage (creator/<id>/stage/...json).
    if get && safe && rel == Path::new("creator/index.json") {
        found = Some(("application/json".into(), creator_index(data)));
    } else if get && safe && rel.starts_with("creator") && rel.components().nth(2).map(|c| c.as_os_str() == "stage").unwrap_or(false) {
        found = data
            .as_ref()
            .map(|d| d.join(&rel))
            .filter(|f| f.is_file())
            .and_then(|f| std::fs::read(&f).ok().map(|body| (content_type(&f).to_string(), body)));
    } else if allowed {
        found = roots(data)
            .into_iter()
            .map(|root| root.join(&rel))
            .find(|file| file.is_file())
            .and_then(|file| std::fs::read(&file).ok().map(|body| (content_type(&file).to_string(), body)));
        // Else the app's own copy, bundled with the window.
        if found.is_none() {
            found = resolve_embedded(&rel, embedded, |key| {
                app.asset_resolver().get(key.to_string()).map(|a| a.bytes().to_vec())
            });
        }
    }
    let mut stream = stream;
    match found {
        Some((kind, body)) => {
            write!(
                stream,
                "HTTP/1.1 200 OK\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n",
                body.len()
            )?;
            if method == "GET" {
                stream.write_all(&body)?;
            }
        }
        None => write!(stream, "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n")?,
    }
    stream.flush()
}

/// Starts the server on a free port and returns its address, such as http://127.0.0.1:52144.
pub fn serve<R: Runtime>(app: AppHandle<R>, data: Option<PathBuf>) -> Result<String, String> {
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let embedded: Arc<HashSet<String>> = Arc::new(
        app.asset_resolver()
            .iter()
            .map(|(k, _)| normalize_asset_key(k.as_ref()))
            .collect(),
    );
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let app = app.clone();
            let data = data.clone();
            let embedded = embedded.clone();
            std::thread::spawn(move || {
                let _ = respond(&app, &data, &embedded, stream);
            });
        }
    });
    Ok(format!("http://127.0.0.1:{port}"))
}

#[cfg(test)]
mod tests {
    use super::{asset_key, content_type, normalize_asset_key, resolve_embedded};
    use std::collections::{HashMap, HashSet};
    use std::path::Path;

    #[test]
    fn content_type_covers_wasm_js_and_stage_assets() {
        assert_eq!(content_type(Path::new("basis_transcoder.wasm")), "application/wasm");
        assert_eq!(content_type(Path::new("basis_transcoder.js")), "text/javascript; charset=utf-8");
        assert_eq!(content_type(Path::new("worker.mjs")), "text/javascript; charset=utf-8");
        assert_eq!(content_type(Path::new("lod1.ktx2")), "image/ktx2");
        assert_eq!(content_type(Path::new("lod1.glb")), "model/gltf-binary");
        assert_eq!(content_type(Path::new("LOD1.GLB")), "model/gltf-binary");
        assert_eq!(content_type(Path::new("sky.hdr")), "image/vnd.radiance");
        assert_eq!(content_type(Path::new("README.md")), "text/markdown; charset=utf-8");
        assert_eq!(content_type(Path::new("LICENSE.txt")), "text/plain; charset=utf-8");
    }

    #[test]
    fn asset_keys_normalize_slashes() {
        assert_eq!(asset_key(Path::new("stage/trees/dead2-lod1.glb")), "/stage/trees/dead2-lod1.glb");
        assert_eq!(normalize_asset_key("stage\\trees\\dead2-lod1.glb"), "/stage/trees/dead2-lod1.glb");
        assert_eq!(normalize_asset_key("/stage/trees/dead2-lod1.glb"), "/stage/trees/dead2-lod1.glb");
    }

    #[test]
    fn resolve_embedded_serves_binary_stage_assets_and_blocks_spa_fallback() {
        let mut store: HashMap<&str, Vec<u8>> = HashMap::new();
        store.insert("/index.html", b"<!doctype html><html></html>".to_vec());
        store.insert("/stage/trees/dead2-lod1.glb", b"glTF\x02\x00\x00\x00".to_vec());
        store.insert("/stage/blackthorn/grate.glb", b"glTF\x02\x00\x00\x00grate".to_vec());
        store.insert("/stage/basis/basis_transcoder.wasm", b"\x00asm\x01\x00\x00\x00".to_vec());
        store.insert("/stage/trees/README.md", b"# Trees\n".to_vec());
        store.insert("/stage/gates/1.html", b"<html>gate</html>".to_vec());
        store.insert("/asset-library/characters/guard/lod1.glb", b"glTF\x02\x00\x00\x00guard".to_vec());
        store.insert("/asset-library/props/barrel/lod0.glb", b"glTF\x02\x00\x00\x00barrel".to_vec());
        let embedded: HashSet<String> = store.keys().map(|k| normalize_asset_key(k)).collect();

        // Simulate Tauri's AssetResolver::get(): missing keys fall back to `{path}.html` or `/index.html`.
        let tauri_like_get = |key: &str| -> Option<Vec<u8>> {
            store
                .get(key)
                .or_else(|| store.get(format!("{key}.html").as_str()))
                .or_else(|| store.get("/index.html"))
                .cloned()
        };

        let (mime, bytes) = resolve_embedded(Path::new("stage/trees/dead2-lod1.glb"), &embedded, tauri_like_get)
            .expect("embedded tree GLB must resolve");
        assert_eq!(mime, "model/gltf-binary");
        assert_eq!(bytes, b"glTF\x02\x00\x00\x00");

        let (mime, bytes) = resolve_embedded(Path::new("stage/blackthorn/grate.glb"), &embedded, tauri_like_get)
            .expect("embedded prop GLB must resolve");
        assert_eq!(mime, "model/gltf-binary");
        assert_eq!(bytes, b"glTF\x02\x00\x00\x00grate");

        let (mime, _) = resolve_embedded(Path::new("asset-library/characters/guard/lod1.glb"), &embedded, tauri_like_get)
            .expect("embedded character GLB must resolve");
        assert_eq!(mime, "model/gltf-binary");

        let (mime, _) = resolve_embedded(Path::new("asset-library/props/barrel/lod0.glb"), &embedded, tauri_like_get)
            .expect("embedded hero prop GLB must resolve");
        assert_eq!(mime, "model/gltf-binary");

        let (mime, _) = resolve_embedded(Path::new("stage/basis/basis_transcoder.wasm"), &embedded, tauri_like_get)
            .expect("embedded basis wasm must resolve");
        assert_eq!(mime, "application/wasm");

        let (mime, _) = resolve_embedded(Path::new("stage/trees/README.md"), &embedded, tauri_like_get)
            .expect("embedded markdown must resolve");
        assert_eq!(mime, "text/markdown; charset=utf-8");

        // Missing files must return None rather than falling back to index.html or {path}.html.
        assert!(resolve_embedded(Path::new("stage/art/covert-cargo/missing.webp"), &embedded, tauri_like_get).is_none());
        assert!(resolve_embedded(Path::new("stage/gates/1"), &embedded, tauri_like_get).is_none());
    }
}
