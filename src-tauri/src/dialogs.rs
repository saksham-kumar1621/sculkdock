use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;
use std::process::Command;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

fn run_ps(script: &str) -> Result<String, String> {
    let mut cmd = Command::new("powershell");
    cmd.args(["-NoProfile", "-STA", "-Command", script]);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let out = cmd.output().map_err(|e| e.to_string())?;
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

#[tauri::command]
pub fn instances_select_folder() -> Result<Option<String>, String> {
    let script = r#"
Add-Type -AssemblyName System.Windows.Forms
$d = New-Object System.Windows.Forms.FolderBrowserDialog
$d.Description = 'Select Minecraft Instance Folder (.minecraft / mods parent)'
$d.ShowNewFolderButton = $false
if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $d.SelectedPath }
"#;
    let res = run_ps(script)?;
    if res.is_empty() {
        Ok(None)
    } else {
        Ok(Some(res))
    }
}

#[tauri::command]
pub fn external_launcher_pick_exe() -> Result<Option<Value>, String> {
    let script = r#"
Add-Type -AssemblyName System.Windows.Forms
$d = New-Object System.Windows.Forms.OpenFileDialog
$d.Title = 'Select Minecraft Launcher Executable'
$d.Filter = 'Launcher Executable (*.exe)|*.exe'
if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $d.FileName }
"#;
    let res = run_ps(script)?;
    if res.is_empty() {
        return Ok(None);
    }
    let path = PathBuf::from(&res);
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "Custom Launcher".into());
    Ok(Some(json!({
        "id": format!("custom-{}", name.to_lowercase()),
        "name": name,
        "exePath": res,
        "source": "custom",
        "exists": path.exists()
    })))
}

#[tauri::command]
pub fn local_server_pick_datapacks() -> Result<Vec<String>, String> {
    let script = r#"
Add-Type -AssemblyName System.Windows.Forms
$d = New-Object System.Windows.Forms.OpenFileDialog
$d.Title = 'Select Minecraft Data Packs (.zip)'
$d.Filter = 'Data Pack ZIP (*.zip)|*.zip'
$d.Multiselect = $true
if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { $d.FileNames -join "`n" }
"#;
    let res = run_ps(script)?;
    if res.is_empty() {
        return Ok(Vec::new());
    }
    Ok(res
        .lines()
        .map(|l| l.trim().to_string())
        .filter(|l| !l.is_empty() && l.to_lowercase().ends_with(".zip"))
        .collect())
}

#[tauri::command]
pub fn skins_import_local() -> Result<Option<Value>, String> {
    let script = r#"
Add-Type -AssemblyName System.Windows.Forms
$d = New-Object System.Windows.Forms.OpenFileDialog
$d.Title = 'Import Minecraft Skin (.png)'
$d.Filter = 'PNG Skin (*.png)|*.png'
if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $d.FileName }
"#;
    let res = run_ps(script)?;
    if res.is_empty() {
        return Ok(None);
    }
    let path = PathBuf::from(&res);
    let bytes = fs::read(&path).map_err(|e| e.to_string())?;
    let stem = path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "CustomSkin".into());
    let data_url = format!("data:image/png;base64,{}", STANDARD.encode(bytes));
    Ok(Some(json!({
        "name": stem,
        "username": stem,
        "variant": "classic",
        "dataUrl": data_url,
        "sourceUrl": res
    })))
}

#[tauri::command]
pub fn skins_save_png(data_url: String, suggested_name: String) -> Result<Option<String>, String> {
    let clean_name = suggested_name
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_' || *c == '.')
        .collect::<String>();
    let safe_file = if clean_name.to_lowercase().ends_with(".png") {
        clean_name
    } else if clean_name.is_empty() {
        "sculkdock-skin.png".into()
    } else {
        format!("{}.png", clean_name)
    };
    let script = format!(
        r#"
Add-Type -AssemblyName System.Windows.Forms
$d = New-Object System.Windows.Forms.SaveFileDialog
$d.Title = 'Save Minecraft Skin PNG'
$d.Filter = 'PNG Image (*.png)|*.png'
$d.FileName = '{}'
if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ Write-Output $d.FileName }}
"#,
        safe_file.replace('\'', "")
    );
    let target = run_ps(&script)?;
    if target.is_empty() {
        return Ok(None);
    }
    let b64 = data_url
        .split_once("base64,")
        .map(|(_, rest)| rest)
        .unwrap_or(&data_url);
    let bytes = STANDARD
        .decode(b64.trim())
        .map_err(|e| format!("Invalid PNG data: {}", e))?;
    fs::write(&target, bytes).map_err(|e| e.to_string())?;
    Ok(Some(target))
}
