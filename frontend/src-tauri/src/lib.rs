use std::net::TcpStream;
use std::path::PathBuf;
use std::process::{Child, Command};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::webview::NewWindowResponse;
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

const PORT: u16 = 8080;

// target="_blank" links do nothing in the app window: open web links in the system browser instead.
fn open_external(url: &str) {
    #[cfg(target_os = "macos")]
    let _ = Command::new("open").arg(url).spawn();
    #[cfg(target_os = "windows")]
    let _ = Command::new("rundll32").args(["url.dll,FileProtocolHandler", url]).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let _ = Command::new("xdg-open").arg(url).spawn();
}
struct Backend(Mutex<Option<Child>>);

// Random secret for this run: the backend only answers loopback requests that carry it (cookie from the first page load).
fn new_token() -> String {
    let mut b = [0u8; 24];
    getrandom::fill(&mut b).expect("no system randomness");
    b.iter().map(|x| format!("{x:02x}")).collect()
}

fn spawn_backend(app: &tauri::App, token: &str) -> Option<Child> {
    if TcpStream::connect(("127.0.0.1", PORT)).is_ok() {
        return None; // already running (e.g. start.sh)
    }
    let mut cmd;
    if cfg!(debug_assertions) {
        // dev: run from the source tree
        let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../backend");
        cmd = Command::new(dir.join(if cfg!(windows) { "labook_env/Scripts/python.exe" } else { "labook_env/bin/python3" }));
        cmd.args(["main.py"]).current_dir(dir);
    } else {
        // release: PyInstaller sidecar + built UI shipped as resources; data
        // goes to ~/Library/Application Support/<identifier> (bundle is read-only)
        let res = app.path().resource_dir().ok()?;
        let exe = if cfg!(windows) { "labook-backend.exe" } else { "labook-backend" };
        cmd = Command::new(res.join("binaries/labook-backend").join(exe));
        cmd.env("LABOOK_DIST", res.join("dist"))
            .env("LABOOK_HOME", app.path().app_data_dir().ok()?);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW: no console flashing up
    }
    cmd.env("LABOOK_PORT", PORT.to_string()).env("LABOOK_TOKEN", token).spawn().ok()
}

fn wait_for_port() -> bool {
    let end = Instant::now() + Duration::from_secs(20);
    while Instant::now() < end {
        if TcpStream::connect(("127.0.0.1", PORT)).is_ok() {
            return true;
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    false
}

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let token = new_token();
            let child = spawn_backend(app, &token);
            // A backend that was already running (start.sh) has no token: open it without one.
            let url = if child.is_some() { format!("http://127.0.0.1:{PORT}/?t={token}") } else { format!("http://127.0.0.1:{PORT}") };
            app.manage(Backend(Mutex::new(child)));
            if !wait_for_port() {
                return Err("LaBook backend did not start on port 8080".into());
            }
            let url = url.parse()?;
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
                .title("LaBook")
                .inner_size(1400.0, 900.0)
                .on_new_window(|url, _| {
                    if matches!(url.scheme(), "http" | "https") && url.host_str() != Some("127.0.0.1") {
                        open_external(url.as_str());
                    }
                    NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building LaBook")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                if let Some(mut c) = app.state::<Backend>().0.lock().unwrap().take() {
                    let _ = c.kill();
                }
            }
        });
}
