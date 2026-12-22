# Installs or updates Phone Deck for the current user. It needs no administrator rights.
param(
  [string]$Target = (Join-Path $env:LOCALAPPDATA 'Programs\DeskPilot'),
  [string]$StartMenu = [Environment]::GetFolderPath('Programs'),
  [string]$Registry = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\DeskPilot',
  [switch]$Silent,
  [switch]$NoStart
)
$ErrorActionPreference = 'Stop'
$es = (Get-UICulture).TwoLetterISOLanguageName -eq 'es'
function Pick([string]$a, [string]$b) { if ($es) { $a } else { $b } }
function Show([string]$text, [string]$buttons = 'OK', [string]$picture = 'Information') {
  if ($Silent) { Write-Host $text; return 'Yes' }
  Add-Type -AssemblyName System.Windows.Forms
  $owner = New-Object Windows.Forms.Form -Property @{ TopMost = $true }
  try { [string][Windows.Forms.MessageBox]::Show($owner, $text, 'Phone Deck', $buttons, $picture) } finally { $owner.Dispose() }
}
function Remove-Tree([string]$path) {
  # Windows keeps a program's files for a moment after it closes.
  for ($i = 0; Test-Path -LiteralPath $path; $i++) {
    try { Remove-Item -LiteralPath $path -Recurse -Force } catch { if ($i -ge 20) { throw }; Start-Sleep -Milliseconds 250 }
  }
}

$old = "$Target.old"
try {
  $version = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'app\package.json') -Raw | ConvertFrom-Json).version
  if (-not [Environment]::Is64BitOperatingSystem -or [Environment]::OSVersion.Version.Build -lt 17763) {
    throw (Pick 'Phone Deck necesita Windows 10 (versión 1809) o posterior, de 64 bits.' 'Phone Deck needs 64-bit Windows 10 (version 1809) or later.')
  }
  $signature = Get-AuthenticodeSignature -LiteralPath (Join-Path $PSScriptRoot 'node\node.exe')
  if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'O=OpenJS Foundation') {
    throw (Pick 'La copia de Node.js incluida está dañada o fue modificada. Descarga Phone Deck otra vez.' 'The included copy of Node.js is damaged or was modified. Download Phone Deck again.')
  }

  $present = Test-Path -LiteralPath $Target
  # Never replace a folder that is not ours.
  if ($present -and (Get-ChildItem -LiteralPath $Target -Force) -and -not (Test-Path -LiteralPath (Join-Path $Target 'app\agent\main.ts'))) {
    throw ((Pick 'La carpeta {0} ya existe y no es de Phone Deck.' 'The folder {0} already exists and isn''t Phone Deck''s.') -f $Target)
  }
  $question = if ($present) { Pick '¿Actualizar Phone Deck a la versión {0}? Se conservan tus ajustes, botones y dispositivos.' 'Update Phone Deck to version {0}? Your settings, buttons and devices are kept.' }
    else { Pick '¿Instalar Phone Deck {0} para tu usuario? No necesita permisos de administrador.' 'Install Phone Deck {0} for your user? It needs no administrator rights.' }
  if ((Show ($question -f $version) 'YesNo' 'Question') -ne 'Yes') { exit 0 }

  Write-Host (Pick 'Instalando Phone Deck...' 'Installing Phone Deck...')
  # Closes the one that is running, also one started from its source folder.
  & (Join-Path $PSScriptRoot 'node\node.exe') (Join-Path $PSScriptRoot 'app\agent\main.ts') --quit
  $node = Join-Path $Target 'node\node.exe'
  Get-Process node -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $node } | Stop-Process -Force

  Remove-Tree $old
  if ($present) {
    for ($i = 0; ; $i++) { try { Move-Item -LiteralPath $Target -Destination $old; break } catch { if ($i -ge 20) { throw }; Start-Sleep -Milliseconds 250 } }
  }
  try {
    New-Item -ItemType Directory -Force -Path $Target | Out-Null
    foreach ($name in 'node', 'app', 'uninstall.ps1') { Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $Target -Recurse }
    Get-ChildItem -LiteralPath $Target -Recurse -File | Unblock-File
  } catch {
    Remove-Tree $Target
    if ($present) { Move-Item -LiteralPath $old -Destination $Target }
    throw
  }
  try { Remove-Tree $old } catch { <# it goes next time #> }

  $conhost = Join-Path $env:SystemRoot 'System32\conhost.exe'
  $main = Join-Path $Target 'app\agent\main.ts'
  $arguments = "--headless `"$node`" `"$main`" --tray --open"
  $icon = Join-Path $Target 'app\agent\deskpilot.ico'
  New-Item -ItemType Directory -Force -Path $StartMenu | Out-Null
  # Its name before it was called Phone Deck.
  $before = Join-Path $StartMenu 'DeskPilot.lnk'
  if (Test-Path -LiteralPath $before) { Remove-Item -LiteralPath $before }
  $link = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $StartMenu 'Phone Deck.lnk'))
  $link.TargetPath = $conhost
  $link.Arguments = $arguments
  $link.WorkingDirectory = $Target
  $link.IconLocation = $icon
  $link.Description = Pick 'Panel para tu PC en el teléfono o la tablet' 'A panel for your PC on your phone or tablet'
  $link.Save()

  # The entry in Settings > Apps.
  $remove = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$(Join-Path $Target 'uninstall.ps1')`""
  New-Item -Path $Registry -Force | Out-Null
  $size = [int]((Get-ChildItem -LiteralPath $Target -Recurse -File | Measure-Object Length -Sum).Sum / 1KB)
  $values = @{ DisplayName = 'Phone Deck'; DisplayVersion = $version; Publisher = 'Phone Deck'; DisplayIcon = $icon; InstallLocation = $Target; UninstallString = $remove; QuietUninstallString = "$remove -Silent" }
  foreach ($k in $values.Keys) { Set-ItemProperty -Path $Registry -Name $k -Value $values[$k] }
  foreach ($k in @{ NoModify = 1; NoRepair = 1; EstimatedSize = $size }.GetEnumerator()) { Set-ItemProperty -Path $Registry -Name $k.Key -Value $k.Value -Type DWord }

  if (-not $NoStart) { Start-Process -FilePath $conhost -ArgumentList $arguments -WorkingDirectory $Target }
  Write-Host (Pick 'Listo. Phone Deck está junto al reloj.' 'Done. Phone Deck is by the clock.')
} catch {
  [void](Show ((Pick "No se pudo instalar Phone Deck.`n`n{0}" "Phone Deck couldn't be installed.`n`n{0}") -f $_.Exception.Message) 'OK' 'Error')
  exit 1
}
