fn main() {
    #[cfg(all(windows, target_env = "gnu"))]
    setup_space_safe_windres_shim();

    tauri_build::build()
}

#[cfg(all(windows, target_env = "gnu"))]
fn setup_space_safe_windres_shim() {
    let out_dir = match std::env::var("OUT_DIR") {
        Ok(v) if v.contains(' ') => v,
        _ => return,
    };
    let _ = out_dir;

    let shim_dir = std::env::temp_dir().join("pokechamps_windres_shim");
    let _ = std::fs::create_dir_all(&shim_dir);
    let shim_exe = shim_dir.join("windres.exe");
    let shim_src = shim_dir.join("windres_shim.rs");

    // Locate real windres.exe in current PATH before prepending shim_dir
    let current_path = std::env::var_os("PATH").unwrap_or_default();
    let real_windres = std::env::split_paths(&current_path)
        .filter(|p| p != &shim_dir)
        .map(|p| p.join("windres.exe"))
        .find(|p| p.is_file());

    let Some(real_windres_path) = real_windres else {
        return;
    };

    let rust_code = format!(
        r##"
use std::collections::hash_map::DefaultHasher;
use std::hash::{{Hash, Hasher}};
use std::path::{{Path, PathBuf}};
use std::process::Command;

fn make_junction_for_dir(dir: &Path) -> PathBuf {{
    let s = dir.to_string_lossy();
    if !s.contains(' ') {{
        return dir.to_path_buf();
    }}
    let mut hasher = DefaultHasher::new();
    s.hash(&mut hasher);
    let junc = std::env::temp_dir().join(format!("pc_wr_{{:x}}", hasher.finish()));
    if !junc.exists() {{
        let _ = Command::new("cmd")
            .args(["/C", "mklink", "/J"])
            .arg(&junc)
            .arg(dir)
            .output();
    }}
    junc
}}

fn rewrite_arg(arg: &str) -> String {{
    if !arg.contains(' ') {{
        return arg.to_string();
    }}
    let p = Path::new(arg);
    if p.is_dir() {{
        return make_junction_for_dir(p).to_string_lossy().into_owned();
    }}
    if let (Some(parent), Some(name)) = (p.parent(), p.file_name()) {{
        if !parent.as_os_str().is_empty() && parent.is_dir() {{
            let junc = make_junction_for_dir(parent);
            return junc.join(name).to_string_lossy().into_owned();
        }}
    }}
    arg.to_string()
}}

fn main() {{
    let real = PathBuf::from(r"{real}");
    let args: Vec<String> = std::env::args().skip(1).map(|a| rewrite_arg(&a)).collect();
    let status = Command::new(real)
        .args(&args)
        .status()
        .expect("failed to execute real windres");
    std::process::exit(status.code().unwrap_or(1));
}}
"##,
        real = real_windres_path.display()
    );

    let needs_compile = match std::fs::read_to_string(&shim_src) {
        Ok(existing) => existing != rust_code || !shim_exe.is_file(),
        Err(_) => true,
    };

    if needs_compile {
        let _ = std::fs::write(&shim_src, &rust_code);
        let rustc = std::env::var("RUSTC").unwrap_or_else(|_| "rustc".to_string());
        let _ = std::process::Command::new(rustc)
            .arg(&shim_src)
            .arg("-O")
            .arg("-o")
            .arg(&shim_exe)
            .output();
    }

    if shim_exe.is_file() {
        let mut paths = vec![shim_dir];
        paths.extend(std::env::split_paths(&current_path));
        if let Ok(joined) = std::env::join_paths(paths) {
            std::env::set_var("PATH", joined);
        }
    }
}
