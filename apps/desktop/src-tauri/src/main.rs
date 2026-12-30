#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use serde_json::Value;
use std::sync::{Arc, OnceLock};
use std::{path::PathBuf, process::Stdio};
use tauri::Manager;
mod files;
use tokio::{
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader},
    process::{Child, Command},
    sync::Mutex,
};
struct GameLock(Mutex<()>);
// Playtesting commands run in turn. Each reads the waiting events, sends them and writes back what is left.
struct PlaytestingLock(Mutex<()>);
// The host worker while this app hosts a website game: the adventure, its process, and its latest event.
struct HostWorker(Mutex<Option<(String, Child)>>, Arc<std::sync::Mutex<Value>>);
// A runtime script kept running while the app is open: its process, its input, and its answers in turn.
type Piped = Option<(
    Child,
    tokio::process::ChildStdin,
    tokio::io::Lines<BufReader<tokio::process::ChildStdout>>,
)>;
// The narrator (runtime/narrator-main.ts).
struct Narrator(Mutex<Piped>);
// The website link for hosted games (runtime/link-main.ts).
struct HostLink(Mutex<Piped>);
// The user's home folder. Windows names it USERPROFILE.
fn home() -> String {
    std::env::var("HOME")
        .or_else(|_| std::env::var("USERPROFILE"))
        .unwrap_or_default()
}
const MIN_NODE_MAJOR: u32 = 24;
static RESOLVED_NODE: OnceLock<std::sync::Mutex<Option<PathBuf>>> = OnceLock::new();

fn parse_node_major(version: &str) -> Option<u32> {
    let trimmed = version.trim();
    let rest = trimmed.strip_prefix('v').unwrap_or(trimmed);
    let major = rest.split('.').next()?;
    major.parse::<u32>().ok()
}

fn node_major_version(path: &std::path::Path) -> Option<u32> {
    let mut cmd = std::process::Command::new(path);
    cmd.arg("-v")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let output = cmd.output().ok()?;
    if !output.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&output.stdout);
    parse_node_major(&text)
}

fn node_candidates() -> Vec<PathBuf> {
    let home = home();
    let exe = if cfg!(windows) { "node.exe" } else { "node" };
    let mut candidates: Vec<PathBuf> = Vec::new();
    for env_key in ["NVM_BIN", "NVM_SYMLINK"] {
        if let Some(dir) = std::env::var_os(env_key) {
            candidates.push(PathBuf::from(dir).join(exe));
        }
    }
    candidates.extend(
        [
            ".local/share/fnm/aliases/default/bin",
            ".volta/bin",
            ".local/share/mise/shims",
            ".asdf/shims",
            ".local/bin",
        ]
        .iter()
        .map(|p| PathBuf::from(&home).join(p).join(exe)),
    );
    if cfg!(windows) {
        candidates.push(PathBuf::from(&home).join("scoop").join("shims").join(exe));
        if let Some(dir) = std::env::var_os("ProgramFiles") {
            candidates.push(PathBuf::from(dir).join("nodejs").join(exe));
        }
    } else {
        candidates.extend([
            PathBuf::from("/opt/homebrew/bin/node"),
            PathBuf::from("/usr/local/bin/node"),
            PathBuf::from("/usr/bin/node"),
        ]);
    }
    if let Some(path) = std::env::var_os("PATH") {
        candidates.extend(
            std::env::split_paths(&path)
                .filter(|p| p.is_absolute())
                .map(|p| p.join(exe)),
        );
    }
    let mut unique = Vec::with_capacity(candidates.len());
    for candidate in candidates {
        if !unique.contains(&candidate) {
            unique.push(candidate);
        }
    }
    unique
}

fn node() -> Result<PathBuf, String> {
    let cell = RESOLVED_NODE.get_or_init(|| std::sync::Mutex::new(None));
    if let Ok(guard) = cell.lock() {
        if let Some(ref cached) = *guard {
            if cached.is_file() {
                return Ok(cached.clone());
            }
        }
    }
    let mut newest_old: Option<u32> = None;
    for candidate in node_candidates() {
        if !candidate.is_file() {
            continue;
        }
        if let Some(major) = node_major_version(&candidate) {
            if major >= MIN_NODE_MAJOR {
                if let Ok(mut guard) = cell.lock() {
                    *guard = Some(candidate.clone());
                }
                return Ok(candidate);
            }
            newest_old = Some(newest_old.map_or(major, |prev| prev.max(major)));
        }
    }
    if let Some(old) = newest_old {
        Err(format!(
            "Found Node.js {old}, but Node.js {MIN_NODE_MAJOR} or newer is required to run the local GM."
        ))
    } else {
        Err(format!(
            "Install Node.js {MIN_NODE_MAJOR} or newer to run the local GM."
        ))
    }
}
const PROD_SITE_URL: &str = "https://d20adventures.com";
const DEFAULT_LOCAL_SITE_URL: &str = "http://localhost:3000";
static SITE_URL: OnceLock<std::sync::Mutex<String>> = OnceLock::new();

fn parse_site_url(raw: &str) -> Option<String> {
    if raw.contains(['\n', '\r']) {
        return None;
    }
    let trimmed = raw.trim().trim_end_matches('/');
    if trimmed.is_empty()
        || trimmed.len() > 512
        || trimmed.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return None;
    }
    let valid = trimmed
        .strip_prefix("https://")
        .is_some_and(|rest| !rest.is_empty() && !rest.starts_with('/'))
        || trimmed
            .strip_prefix("http://localhost:")
            .is_some_and(|rest| !rest.is_empty())
        || trimmed
            .strip_prefix("http://127.0.0.1:")
            .is_some_and(|rest| !rest.is_empty());
    valid.then(|| trimmed.to_string())
}
fn env_site_url() -> Option<String> {
    std::env::var("D20_SITE_URL")
        .ok()
        .and_then(|url| parse_site_url(&url))
}
fn site_cell() -> &'static std::sync::Mutex<String> {
    SITE_URL.get_or_init(|| {
        std::sync::Mutex::new(env_site_url().unwrap_or_else(|| PROD_SITE_URL.into()))
    })
}
// The game's website. Development builds can point at a local server with D20_SITE_URL and switch at runtime.
fn site_url() -> String {
    site_cell().lock().unwrap().clone()
}
fn is_local_site(url: &str) -> bool {
    let slug = site_slug(url);
    slug == "localhost" || slug.ends_with(".localhost")
}
fn local_dev_site_url() -> String {
    env_site_url()
        .filter(|url| is_local_site(url))
        .unwrap_or_else(|| DEFAULT_LOCAL_SITE_URL.into())
}
// Saves, rosters and downloaded packs. Development builds can use another folder with D20_DATA_DIR, so a test run
// never touches real saves.
fn data_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    if cfg!(debug_assertions) {
        if let Some(dir) = std::env::var_os("D20_DATA_DIR") {
            return Ok(PathBuf::from(dir));
        }
    }
    app.path().app_data_dir().map_err(|e| e.to_string())
}
// Host name from site_url(), normalized so localhost and 127.0.0.1 share one dev token slot.
fn site_slug(url: &str) -> String {
    let rest = url
        .strip_prefix("https://")
        .or_else(|| url.strip_prefix("http://"))
        .unwrap_or(url);
    let host = rest
        .split('/')
        .next()
        .unwrap_or_default()
        .split(':')
        .next()
        .unwrap_or_default()
        .to_ascii_lowercase();
    let host = if host == "127.0.0.1" { "localhost" } else { host.as_str() };
    let slug: String = host
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '.' || *c == '-')
        .collect();
    if slug.is_empty() {
        "default".into()
    } else {
        slug
    }
}
fn token_file_name(debug: bool, url: &str) -> String {
    let slug = site_slug(url);
    if debug {
        format!("device-token.dev.{slug}")
    } else if slug == "d20adventures.com" {
        "device-token".into()
    } else {
        format!("device-token.{slug}")
    }
}
// The account link's device token, stored in a private (0600 on Unix) file in the app data folder so ad-hoc signed
// macOS updates never lose Keychain access. Development builds keep their own file per site host so they never touch
// the shipped app's link or clobber tokens when switching between localhost and d20adventures.com.
fn token_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(data_dir(app)?.join(token_file_name(cfg!(debug_assertions), &site_url())))
}
fn read_secret_file(path: PathBuf) -> Option<String> {
    let raw = std::fs::read_to_string(path).ok()?;
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_string())
    }
}
fn write_secret_file(path: PathBuf, secret: &str) -> Result<(), String> {
    use std::io::Write;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let mut tmp = path.clone().into_os_string();
    tmp.push(".tmp");
    let tmp = PathBuf::from(tmp);
    let mut opts = std::fs::OpenOptions::new();
    opts.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        opts.mode(0o600);
    }
    let mut file = opts.open(&tmp).map_err(|e| e.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = file.set_permissions(std::fs::Permissions::from_mode(0o600));
    }
    file.write_all(format!("{secret}\n").as_bytes())
        .map_err(|e| e.to_string())?;
    file.sync_all().map_err(|e| e.to_string())?;
    drop(file);
    std::fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
    Ok(())
}
fn read_token(app: &tauri::AppHandle) -> Option<String> {
    read_secret_file(token_path(app).ok()?)
}
// Forgets the token a refused or unlinked request was sent with, and leaves one stored since, such as by a new link.
fn clear_token(path: PathBuf, sent: Option<&str>) {
    if read_secret_file(path.clone()).as_deref() == sent {
        let _ = std::fs::remove_file(path);
    }
}
// Optional fal API key for host-run bespoke 3D figure generation (Phase 4). Stored locally (0600) on the host's
// machine, never sent to the website, and never returned to the webview.
fn fal_key_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(data_dir(app)?.join(if cfg!(debug_assertions) {
        "fal-key.dev"
    } else {
        "fal-key"
    }))
}
fn read_fal_key(app: &tauri::AppHandle) -> Option<String> {
    read_secret_file(fal_key_path(app).ok()?)
}
#[tauri::command]
fn fal_key_info(app: tauri::AppHandle) -> Value {
    serde_json::json!({ "configured": read_fal_key(&app).is_some() })
}
#[tauri::command]
fn set_fal_key(app: tauri::AppHandle, key: String) -> Result<Value, String> {
    let trimmed = key.trim();
    if trimmed.is_empty() || trimmed.len() > 256 || trimmed.contains(['\n', '\r']) {
        return Err("Enter a valid fal API key.".into());
    }
    write_secret_file(fal_key_path(&app)?, trimmed)
        .map_err(|e| format!("Could not save the fal API key: {e}"))?;
    Ok(serde_json::json!({ "configured": true }))
}
#[tauri::command]
fn clear_fal_key(app: tauri::AppHandle) -> Value {
    if let Ok(path) = fal_key_path(&app) {
        let _ = std::fs::remove_file(path);
    }
    serde_json::json!({ "configured": false })
}
// Optional OpenAI-compatible endpoint config (base URL, optional API key, optional default model). Stored privately
// (0600 on Unix) in the app data folder; raw API keys are never returned to the webview.
fn openai_config_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(data_dir(app)?.join(if cfg!(debug_assertions) {
        "openai-provider.dev.json"
    } else {
        "openai-provider.json"
    }))
}
fn read_openai_config(app: &tauri::AppHandle) -> Option<Value> {
    let raw = std::fs::read_to_string(openai_config_path(app).ok()?).ok()?;
    serde_json::from_str(&raw).ok()
}
#[tauri::command]
fn openai_config_info(app: tauri::AppHandle) -> Value {
    if let Some(cfg) = read_openai_config(&app) {
        let base_url = cfg.get("baseUrl").and_then(Value::as_str).map(str::trim).filter(|s| !s.is_empty());
        let model = cfg.get("model").and_then(Value::as_str).map(str::trim).filter(|s| !s.is_empty());
        let has_api_key = cfg.get("apiKey").and_then(Value::as_str).map(str::trim).is_some_and(|s| !s.is_empty());
        if let Some(url) = base_url {
            return serde_json::json!({
                "configured": true,
                "baseUrl": url,
                "model": model,
                "hasApiKey": has_api_key
            });
        }
    }
    serde_json::json!({ "configured": false, "baseUrl": null, "model": null, "hasApiKey": false })
}
#[tauri::command]
fn set_openai_config(
    app: tauri::AppHandle,
    base_url: String,
    api_key: Option<String>,
    model: Option<String>,
) -> Result<Value, String> {
    let url = base_url.trim().trim_end_matches('/');
    let host_ok = url
        .strip_prefix("https://")
        .or_else(|| url.strip_prefix("http://"))
        .is_some_and(|rest| {
            let host = rest.split('/').next().unwrap_or_default();
            !host.is_empty() && !host.starts_with(':') && !host.starts_with('.')
        });
    if !host_ok
        || url.len() > 512
        || url.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return Err("Enter a valid http:// or https:// base URL (for example https://api.openai.com/v1).".into());
    }
    let key = api_key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);
    if let Some(ref k) = key {
        if k.len() > 512 || k.contains(['\n', '\r']) {
            return Err("Enter a valid API key.".into());
        }
    }
    let model = model
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);
    if let Some(ref m) = model {
        if m.len() > 160 || m.contains(['\n', '\r']) {
            return Err("Enter a valid model id.".into());
        }
    }
    let payload = serde_json::json!({
        "baseUrl": url,
        "apiKey": key,
        "model": model,
    });
    let text = serde_json::to_string(&payload).map_err(|e| e.to_string())?;
    write_secret_file(openai_config_path(&app)?, &text)
        .map_err(|e| format!("Could not save the endpoint settings: {e}"))?;
    Ok(openai_config_info(app))
}
#[tauri::command]
fn clear_openai_config(app: tauri::AppHandle) -> Value {
    if let Ok(path) = openai_config_path(&app) {
        let _ = std::fs::remove_file(path);
    }
    serde_json::json!({ "configured": false, "baseUrl": null, "model": null, "hasApiKey": false })
}
#[tauri::command]
async fn game_command(
    app: tauri::AppHandle,
    lock: tauri::State<'_, GameLock>,
    command: Value,
) -> Result<Value, String> {
    let _guard = lock
        .0
        .try_lock()
        .map_err(|_| "A game action is already running.")?;
    run_runtime(&app, &command).await
}
// Suggested replies only read the save, so they skip the game lock and never hold up a game action.
#[tauri::command]
async fn suggest_command(app: tauri::AppHandle, command: Value) -> Result<Value, String> {
    let kind = command
        .get("kind")
        .and_then(Value::as_str)
        .unwrap_or_default();
    if kind != "suggest" && kind != "ask" {
        return Err("Unknown suggestion request.".into());
    }
    run_runtime(&app, &command).await
}
// Creator playtester runs against isolated scratch saves and creator/<id>/ packs, skipping the active game lock.
#[tauri::command]
async fn playtest_command(app: tauri::AppHandle, command: Value) -> Result<Value, String> {
    let kind = command
        .get("kind")
        .and_then(Value::as_str)
        .unwrap_or_default();
    if !kind.starts_with("playtest") {
        return Err("Unknown playtest request.".into());
    }
    run_runtime(&app, &command).await
}
// Where the window fetches the stage's files (files.rs).
struct FilesHost(String);
#[tauri::command]
fn files_host(host: tauri::State<'_, FilesHost>) -> String {
    host.0.clone()
}
// An adventure's art and figures: planning and downloading never touch the save, so they skip the game lock and run
// behind play (runtime/files.ts).
#[tauri::command]
async fn files_command(app: tauri::AppHandle, command: Value) -> Result<Value, String> {
    let kind = command
        .get("kind")
        .and_then(Value::as_str)
        .unwrap_or_default();
    if kind != "filesPlan" && kind != "filesFetch" {
        return Err("Unknown files request.".into());
    }
    run_runtime(&app, &command).await
}
// The model a CLI runs comes from the CLI alone, so asking skips the game lock too.
#[tauri::command]
async fn model_command(app: tauri::AppHandle, provider: String) -> Result<Value, String> {
    run_runtime(
        &app,
        &serde_json::json!({ "kind": "model", "provider": provider }),
    )
    .await
}
// Connection test for LM Studio, Ollama, or a custom OpenAI-compatible endpoint. Skips the game lock.
#[tauri::command]
async fn test_provider_command(
    app: tauri::AppHandle,
    provider: String,
    base_url: Option<String>,
    api_key: Option<String>,
    model: Option<String>,
) -> Result<Value, String> {
    run_runtime(
        &app,
        &serde_json::json!({
            "kind": "testProvider",
            "provider": provider,
            "baseUrl": base_url,
            "apiKey": api_key,
            "model": model,
        }),
    )
    .await
}
// Lightweight GitHub Releases update check in Node. Skips the game lock and keeps webview CSP strict.
#[tauri::command]
async fn check_update(app: tauri::AppHandle) -> Result<Value, String> {
    let version = app.package_info().version.to_string();
    run_runtime(
        &app,
        &serde_json::json!({
            "kind": "checkUpdate",
            "currentVersion": version,
        }),
    )
    .await
}
// Opt-in playtesting & diagnostics command. Runs outside the game lock so telemetry never blocks play,
// and keeps network requests inside Node while preserving the strict webview CSP.
#[tauri::command]
async fn playtesting_command(
    app: tauri::AppHandle,
    lock: tauri::State<'_, PlaytestingLock>,
    mut command: Value,
) -> Result<Value, String> {
    let kind = command
        .get("kind")
        .and_then(Value::as_str)
        .unwrap_or_default();
    if !kind.starts_with("playtesting") {
        return Err("Unknown playtesting action.".into());
    }
    let version = app.package_info().version.to_string();
    if let Some(fields) = command.as_object_mut() {
        fields.insert("currentVersion".into(), Value::String(version));
    }
    let _turn = lock.0.lock().await;
    run_runtime(&app, &command).await
}
// Account actions only reach the website, so they skip the game lock. The stored token travels from Rust
// to the runtime over stdin and back, and the webview never sees it.
#[tauri::command]
async fn account_command(app: tauri::AppHandle, mut command: Value) -> Result<Value, String> {
    let kind = command
        .get("kind")
        .and_then(Value::as_str)
        .unwrap_or_default();
    if !kind.starts_with("account") {
        return Err("Unknown account action.".into());
    }
    // The site may be switched before the answer comes, so its token file is settled now.
    let path = token_path(&app)?;
    let sent = read_secret_file(path.clone());
    if let Some(fields) = command.as_object_mut() {
        fields.remove("token");
        if let Some(token) = &sent {
            fields.insert("token".into(), Value::String(token.clone()));
        }
    }
    let mut response = run_runtime(&app, &command).await?;
    if let Some(fields) = response.as_object_mut() {
        if let Some(Value::String(token)) = fields.remove("storeToken") {
            write_secret_file(path.clone(), &token)
                .map_err(|e| format!("Could not save the account link: {e}"))?;
        }
        if fields.remove("clearToken") == Some(Value::Bool(true)) {
            clear_token(path, sent.as_deref());
        }
    }
    Ok(response)
}
// Hosting reaches the website with the device token, which Rust adds here as for account actions.
#[tauri::command]
async fn host_command(
    app: tauri::AppHandle,
    link: tauri::State<'_, HostLink>,
    worker: tauri::State<'_, HostWorker>,
    mut command: Value,
) -> Result<Value, String> {
    let kind = command
        .get("kind")
        .and_then(Value::as_str)
        .unwrap_or_default();
    if !kind.starts_with("host") {
        return Err("Unknown host action.".into());
    }
    // Only reads are sent again when the link stops partway, so an action is never taken twice.
    let read = matches!(
        kind,
        "hostState" | "hostJournal" | "hostList" | "hostSheet" | "hostLocalFigures" | "hostFigureCapabilities"
    );
    let is_caps = kind == "hostFigureCapabilities";
    if let Some(fields) = command.as_object_mut() {
        fields.remove("token");
        fields.remove("falKeyConfigured");
        if let Some(token) = read_token(&app) {
            fields.insert("token".into(), Value::String(token));
        }
        if is_caps {
            fields.insert(
                "falKeyConfigured".into(),
                Value::Bool(read_fal_key(&app).is_some()),
            );
        }
    }
    let mut slot = link.0.lock().await;
    let response = ask_piped(&app, &mut slot, "link.cjs", &command, read)
        .await
        .map_err(|e| {
            if e.starts_with("Could not start") {
                e
            } else {
                "The website link stopped. Try again.".to_string()
            }
        })?;
    drop(slot);
    // The host's own action may have queued GM work: the worker asks for it at once (host-main.ts).
    if !read {
        if let Some((_, child)) = worker.0.lock().await.as_mut() {
            if let Some(stdin) = child.stdin.as_mut() {
                let _ = stdin.write_all(b"wake\n").await;
            }
        }
    }
    Ok(response)
}
// Starts the host worker for one hosted game, replacing any other.
#[tauri::command]
async fn host_start(
    app: tauri::AppHandle,
    worker: tauri::State<'_, HostWorker>,
    adventure_id: String,
    provider: String,
    model: Option<String>,
) -> Result<(), String> {
    let token = read_token(&app)
        .ok_or("Link this computer to your D20 Adventures account to host a game.")?;
    let mut slot = worker.0.lock().await;
    if let Some((_, mut old)) = slot.take() {
        let _ = old.kill().await;
    }
    let data = data_dir(&app)?;
    std::fs::create_dir_all(&data).map_err(|e| e.to_string())?;
    let mut child = runtime_command(&app, "host.cjs", &data)?
        .stdout(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Could not start hosting: {e}"))?;
    let start = serde_json::json!({
        "adventureId": adventure_id,
        "provider": provider,
        "model": model,
        "token": token,
        "falKey": read_fal_key(&app),
        "site": site_url(),
        "data": data.to_string_lossy(),
    });
    let mut stdin = child.stdin.take().ok_or("Missing host input pipe")?;
    stdin
        .write_all(format!("{}\n", start).as_bytes())
        .await
        .map_err(|e| e.to_string())?;
    // Kept open with the process: the worker also stops when its input closes.
    child.stdin = Some(stdin);
    let stdout = child.stdout.take().ok_or("Missing host output pipe")?;
    let last = worker.1.clone();
    *last.lock().unwrap() = serde_json::json!({ "type": "starting" });
    tauri::async_runtime::spawn(async move {
        let mut lines = BufReader::new(stdout).lines();
        while let Ok(Some(line)) = lines.next_line().await {
            if let Ok(event) = serde_json::from_str::<Value>(&line) {
                *last.lock().unwrap() = event;
            }
        }
        *last.lock().unwrap() = serde_json::json!({ "type": "stopped" });
    });
    *slot = Some((adventure_id, child));
    Ok(())
}
#[tauri::command]
async fn host_stop(worker: tauri::State<'_, HostWorker>) -> Result<(), String> {
    if let Some((_, mut child)) = worker.0.lock().await.take() {
        let _ = child.kill().await;
    }
    Ok(())
}
// Which hosted game, if any, this app is running the GM for, and what its worker last reported.
#[tauri::command]
async fn host_running(worker: tauri::State<'_, HostWorker>) -> Result<Value, String> {
    let id = worker.0.lock().await.as_ref().map(|(id, _)| id.clone());
    let event = worker.1.lock().unwrap().clone();
    Ok(serde_json::json!({ "adventureId": id, "event": event }))
}
// Solo local play needs no account; hosting multiplayer games, feedback, and store downloads check for a linked
// account on demand. Set D20_REQUIRE_ACCOUNT to enforce the startup account gate.
#[tauri::command]
fn account_info(app: tauri::AppHandle) -> Value {
    let required = std::env::var_os("D20_REQUIRE_ACCOUNT").is_some();
    let linked = read_token(&app).is_some();
    let site = site_url();
    serde_json::json!({
        "required": required,
        "linked": linked,
        "site": site,
        "local": is_local_site(&site),
        "canSwitchSite": cfg!(debug_assertions),
        "localSite": local_dev_site_url(),
    })
}
// Development builds can switch between d20adventures.com and the local dev server without restarting.
#[tauri::command]
async fn set_site_url(
    app: tauri::AppHandle,
    link: tauri::State<'_, HostLink>,
    worker: tauri::State<'_, HostWorker>,
    url: String,
) -> Result<Value, String> {
    if !cfg!(debug_assertions) {
        return Err("Site switching is only available in development builds.".into());
    }
    let next = parse_site_url(&url).ok_or("Enter a valid https:// or http://localhost URL.")?;
    {
        let mut current = site_cell().lock().unwrap();
        *current = next;
    }
    if let Some((_, mut old)) = worker.0.lock().await.take() {
        let _ = old.kill().await;
    }
    *worker.1.lock().unwrap() = serde_json::json!({ "type": "stopped" });
    if let Some((mut child, _, _)) = link.0.lock().await.take() {
        let _ = child.kill().await;
    }
    Ok(account_info(app))
}
// Fills the screen, or returns to a window. Answers whether the window is now fullscreen.
#[tauri::command]
fn toggle_fullscreen(window: tauri::WebviewWindow) -> Result<bool, String> {
    let full = !window.is_fullscreen().map_err(|e| e.to_string())?;
    window.set_fullscreen(full).map_err(|e| e.to_string())?;
    Ok(full)
}
#[tauri::command]
fn is_fullscreen(window: tauri::WebviewWindow) -> Result<bool, String> {
    window.is_fullscreen().map_err(|e| e.to_string())
}
const GITHUB_RELEASES_PREFIX: &str = "https://github.com/johnpolacek/d20adventures.com/releases/";

fn resolve_open_site_url(path: &str, site: &str) -> Option<String> {
    if path.is_empty()
        || path.len() > 512
        || path.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return None;
    }
    if path.starts_with('/') && !path.starts_with("//") {
        return Some(format!("{site}{path}"));
    }
    if let Some(rest) = path.strip_prefix(GITHUB_RELEASES_PREFIX) {
        if !rest.is_empty() && !rest.contains("..") && !rest.contains('\\') {
            return Some(path.to_string());
        }
    }
    None
}
// Opens a page of the game's website (or a GitHub release page for this repo) in the player's browser.
#[tauri::command]
fn open_site(path: String) -> Result<(), String> {
    let url = resolve_open_site_url(&path, &site_url()).ok_or("Invalid page.")?;
    #[cfg(target_os = "macos")]
    let mut open = std::process::Command::new("/usr/bin/open");
    #[cfg(target_os = "linux")]
    let mut open = std::process::Command::new("xdg-open");
    #[cfg(windows)]
    let mut open = {
        let mut command = std::process::Command::new("rundll32");
        command.arg("url.dll,FileProtocolHandler");
        command
    };
    open.arg(url).spawn().map_err(|e| e.to_string())?;
    Ok(())
}
// What the runtime and the CLIs it starts need from the environment. None of it holds credentials.
const ENV: &[&str] = &["HOME", "PATH", "USER", "LOGNAME", "LANG", "TMPDIR", "BLENDER"];
#[cfg(windows)]
const PLATFORM_ENV: &[&str] = &[
    "USERPROFILE",
    "APPDATA",
    "LOCALAPPDATA",
    "SystemRoot",
    "SystemDrive",
    "PATHEXT",
    "TEMP",
    "TMP",
    "HOMEDRIVE",
    "HOMEPATH",
    "ComSpec",
    "ProgramData",
    "ProgramFiles",
];
#[cfg(target_os = "linux")]
const PLATFORM_ENV: &[&str] = &[
    "XDG_CONFIG_HOME",
    "XDG_DATA_HOME",
    "XDG_CACHE_HOME",
    "XDG_RUNTIME_DIR",
    "DBUS_SESSION_BUS_ADDRESS",
];
#[cfg(target_os = "macos")]
const PLATFORM_ENV: &[&str] = &[];
#[cfg(debug_assertions)]
fn dev_env_var(key: &str) -> Option<String> {
    if let Ok(value) = std::env::var(key) {
        let trimmed = value.trim();
        if !trimmed.is_empty() {
            return Some(trimmed.to_string());
        }
    }
    let env_path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../.env.local");
    let raw = std::fs::read_to_string(env_path).ok()?;
    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        let body = trimmed.strip_prefix("export ").unwrap_or(trimmed).trim_start();
        let Some((name, rest)) = body.split_once('=') else {
            continue;
        };
        if name.trim() != key {
            continue;
        }
        let val = rest.trim();
        let unquoted = if (val.starts_with('"') && val.ends_with('"') && val.len() >= 2)
            || (val.starts_with('\'') && val.ends_with('\'') && val.len() >= 2)
        {
            &val[1..val.len() - 1]
        } else {
            val
        };
        if !unquoted.is_empty() {
            return Some(unquoted.to_string());
        }
    }
    None
}
// A Node process for one of the bundled runtime scripts, with a minimal environment.
fn runtime_command(
    app: &tauri::AppHandle,
    script: &str,
    data: &PathBuf,
) -> Result<Command, String> {
    let resources = if cfg!(debug_assertions) {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources")
    } else {
        app.path().resource_dir().map_err(|e| e.to_string())?
    };
    let mut command = Command::new(node()?);
    command
        .arg(resources.join(script))
        .arg(data.join("adventure.sqlite"))
        .current_dir(data)
        .env_clear()
        .envs(
            ENV.iter()
                .chain(PLATFORM_ENV)
                .filter_map(|key| std::env::var(key).ok().map(|value| (*key, value))),
        )
        .env("D20_SITE_URL", site_url())
        // Node keeps the script's compiled code here, so each later command starts in about half the time.
        .env("NODE_COMPILE_CACHE", data.join("compile-cache"))
        .stdin(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true);
    #[cfg(debug_assertions)]
    {
        command.env("D20_DEV_BUILD", "1");
        // A play started with a limit on its model calls (scripts/usage-gate.ts) holds the GM to it too.
        for key in ["D20_EVAL_CAP", "D20_EVAL_SPEND"] {
            if let Ok(value) = std::env::var(key) {
                command.env(key, value);
            }
        }
        if let Some(key) = dev_env_var("OPENROUTER_API_KEY") {
            command.env("OPENROUTER_API_KEY", key);
        }
    }
    // No console window flashes up for it on Windows.
    #[cfg(windows)]
    command.creation_flags(0x0800_0000);
    Ok(command)
}
// One request to the narrator: loading its model, or speaking a sentence. It starts on the first, and again if it stopped.
#[tauri::command]
async fn narrator_command(
    app: tauri::AppHandle,
    narrator: tauri::State<'_, Narrator>,
    command: Value,
) -> Result<Value, String> {
    let mut slot = narrator.0.lock().await;
    ask_piped(&app, &mut slot, "narrator/run/narrator.cjs", &command, true)
        .await
        .map_err(|_| "The narrator stopped.".into())
}
// One request to a kept runtime script, which starts on the first and again if it stopped. A request sent before the
// script stopped is sent once more only when `retry` is set.
async fn ask_piped(
    app: &tauri::AppHandle,
    slot: &mut Piped,
    script: &str,
    command: &Value,
    retry: bool,
) -> Result<Value, String> {
    for attempt in 0..2 {
        if slot.is_none() {
            let data = data_dir(app)?;
            std::fs::create_dir_all(&data).map_err(|e| e.to_string())?;
            let mut child = runtime_command(app, script, &data)?
                .stdout(Stdio::piped())
                .spawn()
                .map_err(|e| format!("Could not start {script}: {e}"))?;
            let stdin = child.stdin.take().ok_or("Missing input pipe")?;
            let stdout = child.stdout.take().ok_or("Missing output pipe")?;
            *slot = Some((child, stdin, BufReader::new(stdout).lines()));
        }
        let (_, stdin, lines) = slot.as_mut().unwrap();
        let sent = stdin.write_all(format!("{}\n", command).as_bytes()).await;
        if sent.is_ok() {
            if let Ok(Some(line)) = lines.next_line().await {
                return serde_json::from_str(&line)
                    .map_err(|_| format!("{script} returned an unreadable response."));
            }
        }
        // The process stopped: it starts again once. A request it may have taken before stopping is sent again only
        // when `retry` allows it.
        if let Some((mut child, _, _)) = slot.take() {
            let _ = child.kill().await;
        }
        if attempt == 1 || (sent.is_ok() && !retry) {
            break;
        }
    }
    Err(format!("{script} stopped."))
}
fn first_error_line(stderr: &str) -> Option<String> {
    let mut fallback: Option<String> = None;
    for raw in stderr.lines() {
        let line = raw.trim();
        if line.is_empty() || line.starts_with("at ") || line.starts_with("Node.js v") {
            continue;
        }
        if fallback.is_none() {
            fallback = Some(line.to_string());
        }
        if line.contains("Error:") || line.contains("ERR_") || line.contains("Cannot find") {
            return Some(line.chars().take(160).collect());
        }
    }
    fallback.map(|s| s.chars().take(160).collect())
}

fn format_runtime_exit_error(code: Option<i32>, stderr: &str) -> String {
    let lower = stderr.to_ascii_lowercase();
    if lower.contains("node:sqlite") || lower.contains("err_unknown_builtin_module") {
        return "The local GM stopped. Node.js 24 or newer is required. Reopen the saved adventure and retry.".into();
    }
    let exit_label = code
        .map(|c| format!("exit {c}"))
        .unwrap_or_else(|| "terminated".into());
    if let Some(summary) = first_error_line(stderr) {
        format!(
            "The local GM stopped unexpectedly ({exit_label}: {summary}). Reopen the saved adventure and retry."
        )
    } else {
        format!(
            "The local GM stopped unexpectedly ({exit_label}). If using a local AI model, it may have timed out or run out of memory. Reopen the saved adventure and retry."
        )
    }
}

async fn run_runtime(app: &tauri::AppHandle, command: &Value) -> Result<Value, String> {
    let data = data_dir(app)?;
    std::fs::create_dir_all(&data).map_err(|e| e.to_string())?;
    let mut child = runtime_command(app, "runtime.cjs", &data)?
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Could not start the local GM: {e}"))?;
    let mut stdin = child.stdin.take().ok_or("Missing game input pipe")?;
    stdin
        .write_all(format!("{}\n", command).as_bytes())
        .await
        .map_err(|e| e.to_string())?;
    drop(stdin);
    let output = child.wait_with_output().await.map_err(|e| e.to_string())?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let code = output.status.code();
        let _ = append_crash_log(
            &data,
            "runtime.exit",
            &format!("runtime.cjs exited with {:?}", code),
            Some(stderr.trim()),
        );
        return Err(format_runtime_exit_error(code, &stderr));
    }
    serde_json::from_slice(&output.stdout)
        .map_err(|_| "The local GM returned an unreadable response.".into())
}
const CRASH_LOG_MAX_BYTES: u64 = 256 * 1024;

fn append_crash_log(dir: &std::path::Path, source: &str, message: &str, stack: Option<&str>) -> Result<(), String> {
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let path = dir.join("crash.log");
    if let Ok(meta) = std::fs::metadata(&path) {
        if meta.len() > CRASH_LOG_MAX_BYTES {
            let _ = std::fs::rename(&path, dir.join("crash.prev.log"));
        }
    }
    let ts = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let mut file = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .map_err(|e| e.to_string())?;
    use std::io::Write;
    let msg: String = message.chars().take(2000).collect();
    writeln!(file, "[{ts}] {source}: {msg}").map_err(|e| e.to_string())?;
    if let Some(s) = stack.filter(|s| !s.trim().is_empty()) {
        let clipped: String = s.chars().take(4000).collect();
        writeln!(file, "{clipped}").map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn install_panic_hook(dir: PathBuf) {
    let prev = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let thread = std::thread::current();
        let name = thread.name().unwrap_or("unnamed");
        let loc = info
            .location()
            .map(|l| format!("{}:{}:{}", l.file(), l.line(), l.column()))
            .unwrap_or_else(|| "unknown".into());
        let payload = info
            .payload()
            .downcast_ref::<&str>()
            .copied()
            .or_else(|| info.payload().downcast_ref::<String>().map(String::as_str))
            .unwrap_or("non-string panic payload");
        let _ = append_crash_log(&dir, "rust.panic", &format!("thread '{name}' at {loc}: {payload}"), None);
        prev(info);
    }));
}

#[tauri::command]
fn log_crash(app: tauri::AppHandle, source: String, message: String, stack: Option<String>) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    append_crash_log(&dir, &source, &message, stack.as_deref())
}

#[tauri::command]
fn render_report(app: tauri::AppHandle, report: Value) -> Result<(), String> {
    if std::env::var_os("D20_RENDER_REPORT").is_some() {
        let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        std::fs::write(dir.join("render-report.json"), report.to_string())
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}
// The development autopilot's progress, for the recorder (apps/desktop/scripts/record-playthrough.ts), written to
// D20_AUTOPILOT_DIR as <name>.json, with each turn a live autopilot asks for. Shipped builds write nothing.
#[tauri::command]
fn autopilot_mark(name: String, data: Value) -> Result<(), String> {
    if !cfg!(debug_assertions) || !(name == "ready" || name == "done" || name == "turn") {
        return Ok(());
    }
    if let Some(dir) = std::env::var_os("D20_AUTOPILOT_DIR") {
        let dir = PathBuf::from(dir);
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        std::fs::write(dir.join(format!("{name}.json")), data.to_string()).map_err(|e| e.to_string())?;
    }
    Ok(())
}
// A live autopilot's reply, written to D20_AUTOPILOT_DIR as reply.json by whoever plays the heroes, taken once read.
#[tauri::command]
fn autopilot_reply() -> Option<Value> {
    if !cfg!(debug_assertions) {
        return None;
    }
    let file = PathBuf::from(std::env::var_os("D20_AUTOPILOT_DIR")?).join("reply.json");
    let text = std::fs::read_to_string(&file).ok()?;
    let value = serde_json::from_str(&text).ok()?;
    let _ = std::fs::remove_file(&file);
    Some(value)
}
fn main() {
    tauri::Builder::default()
        // The stage's files, served on 127.0.0.1: downloaded adventures, then the app's own (files.rs).
        .setup(|app| {
            let handle = app.handle().clone();
            if let Ok(dir) = handle.path().app_data_dir() {
                install_panic_hook(dir);
            }
            let data = data_dir(&handle).ok();
            app.manage(FilesHost(files::serve(handle, data)?));
            Ok(())
        })
        .manage(GameLock(Mutex::new(())))
        .manage(PlaytestingLock(Mutex::new(())))
        .manage(Narrator(Mutex::new(None)))
        .manage(HostLink(Mutex::new(None)))
        .manage(HostWorker(
            Mutex::new(None),
            Arc::new(std::sync::Mutex::new(Value::Null)),
        ))
        .invoke_handler(tauri::generate_handler![
            game_command,
            suggest_command,
            playtest_command,
            files_command,
            files_host,
            model_command,
            test_provider_command,
            check_update,
            playtesting_command,
            account_command,
            host_command,
            host_start,
            host_stop,
            host_running,
            narrator_command,
            account_info,
            set_site_url,
            fal_key_info,
            set_fal_key,
            clear_fal_key,
            openai_config_info,
            set_openai_config,
            clear_openai_config,
            open_site,
            toggle_fullscreen,
            is_fullscreen,
            log_crash,
            render_report,
            autopilot_mark,
            autopilot_reply
        ])
        .run(tauri::generate_context!())
        .expect("D20 Adventures failed to start");
}

#[cfg(test)]
mod tests {
    use super::{
        append_crash_log, clear_token, format_runtime_exit_error, is_local_site, parse_node_major,
        parse_site_url, read_secret_file, resolve_open_site_url, site_slug, token_file_name,
        write_secret_file, CRASH_LOG_MAX_BYTES,
    };

    #[test]
    fn parse_node_major_handles_standard_and_prerelease_versions() {
        assert_eq!(parse_node_major("v24.0.0\n"), Some(24));
        assert_eq!(parse_node_major("v26.15.1\r\n"), Some(26));
        assert_eq!(parse_node_major("v22.14.0-nightly.1"), Some(22));
        assert_eq!(parse_node_major("24.3.0"), Some(24));
        assert_eq!(parse_node_major(""), None);
        assert_eq!(parse_node_major("not-a-version"), None);
    }

    #[test]
    fn format_runtime_exit_error_distinguishes_node_version_from_other_failures() {
        let sqlite_err = "node:internal/modules/cjs/loader:1228\nError: No such built-in module: node:sqlite\n    at foo";
        assert!(format_runtime_exit_error(Some(1), sqlite_err).contains("Node.js 24 or newer"));

        let crash_err = "file:///app/runtime.cjs:12\nRangeError: Maximum call stack size exceeded\n    at loop";
        let formatted = format_runtime_exit_error(Some(1), crash_err);
        assert!(!formatted.contains("Node.js 24"));
        assert!(formatted.contains("exit 1: RangeError: Maximum call stack size exceeded"));

        let silent = format_runtime_exit_error(Some(1), "");
        assert!(!silent.contains("Node.js 24"));
        assert!(silent.contains("timed out or run out of memory"));
    }

    #[test]
    fn append_crash_log_writes_and_rotates_past_cap() {
        let dir = std::env::temp_dir().join(format!("d20-crash-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        append_crash_log(&dir, "window.error", "Boom", Some("at app.js:12")).unwrap();
        let text = std::fs::read_to_string(dir.join("crash.log")).unwrap();
        assert!(text.contains("window.error: Boom"));
        assert!(text.contains("at app.js:12"));

        // Seed past cap and confirm next write rotates to crash.prev.log
        std::fs::write(dir.join("crash.log"), vec![b'x'; (CRASH_LOG_MAX_BYTES + 16) as usize]).unwrap();
        append_crash_log(&dir, "rust.panic", "Rotated", None).unwrap();
        assert!(dir.join("crash.prev.log").exists());
        let fresh = std::fs::read_to_string(dir.join("crash.log")).unwrap();
        assert!(fresh.contains("rust.panic: Rotated"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn site_slug_normalizes_local_and_remote_hosts() {
        assert_eq!(site_slug("https://d20adventures.com"), "d20adventures.com");
        assert_eq!(site_slug("http://localhost:3000"), "localhost");
        assert_eq!(site_slug("http://127.0.0.1:3058/"), "localhost");
    }

    #[test]
    fn token_files_stay_separate_for_release_and_dev_sites() {
        assert_eq!(token_file_name(false, "https://d20adventures.com"), "device-token");
        assert_eq!(
            token_file_name(true, "https://d20adventures.com"),
            "device-token.dev.d20adventures.com"
        );
        assert_eq!(
            token_file_name(true, "http://localhost:3000"),
            "device-token.dev.localhost"
        );
        assert_eq!(
            token_file_name(true, "http://127.0.0.1:3058"),
            "device-token.dev.localhost"
        );
    }

    #[test]
    fn clearing_a_token_leaves_one_stored_since() {
        let path = std::env::temp_dir().join(format!("d20-token-test-{}", std::process::id()));
        write_secret_file(path.clone(), "new").unwrap();
        clear_token(path.clone(), Some("old"));
        clear_token(path.clone(), None);
        assert_eq!(read_secret_file(path.clone()).as_deref(), Some("new"));
        clear_token(path.clone(), Some("new"));
        assert!(!path.exists());
    }

    #[test]
    fn parse_and_classify_site_urls() {
        assert_eq!(
            parse_site_url("https://d20adventures.com/"),
            Some("https://d20adventures.com".into())
        );
        assert_eq!(
            parse_site_url("http://localhost:3000/"),
            Some("http://localhost:3000".into())
        );
        assert_eq!(
            parse_site_url("http://127.0.0.1:3058"),
            Some("http://127.0.0.1:3058".into())
        );
        assert_eq!(parse_site_url("http://example.com"), None);
        assert_eq!(parse_site_url("https://"), None);
        assert_eq!(parse_site_url("https://d20adventures.com\n"), None);
        assert!(is_local_site("http://localhost:3000"));
        assert!(is_local_site("http://127.0.0.1:3058"));
        assert!(is_local_site("https://d20adventures.localhost"));
        assert!(!is_local_site("https://d20adventures.com"));
    }

    #[test]
    fn resolve_open_site_url_allows_site_paths_and_repo_releases_only() {
        assert_eq!(
            resolve_open_site_url("/desktop/link?code=ABC", "https://d20adventures.com"),
            Some("https://d20adventures.com/desktop/link?code=ABC".into())
        );
        assert_eq!(
            resolve_open_site_url(
                "https://github.com/johnpolacek/d20adventures.com/releases/tag/desktop-v0.1.8",
                "https://d20adventures.com"
            ),
            Some("https://github.com/johnpolacek/d20adventures.com/releases/tag/desktop-v0.1.8".into())
        );
        assert_eq!(
            resolve_open_site_url("//evil.example/path", "https://d20adventures.com"),
            None
        );
        assert_eq!(
            resolve_open_site_url("https://github.com/other/repo/releases/tag/v1.0.0", "https://d20adventures.com"),
            None
        );
        assert_eq!(
            resolve_open_site_url("https://github.com/johnpolacek/d20adventures.com/releases/", "https://d20adventures.com"),
            None
        );
        assert_eq!(
            resolve_open_site_url(
                "https://github.com/johnpolacek/d20adventures.com/releases/../issues",
                "https://d20adventures.com"
            ),
            None
        );
        assert_eq!(
            resolve_open_site_url(
                "https://github.com/johnpolacek/d20adventures.com/releases/tag/desktop-v0.1.8\n",
                "https://d20adventures.com"
            ),
            None
        );
    }
}
