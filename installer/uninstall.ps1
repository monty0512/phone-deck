# Removes Phone Deck from the folder where this file is.
param(
  [string]$StartMenu = [Environment]::GetFolderPath('Programs'),
  [string]$Registry = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\DeskPilot',
  [switch]$Silent
)
$ErrorActionPreference = 'Stop'
$es = (Get-UICulture).TwoLetterISOLanguageName -eq 'es'
function Pick([string]$a, [string]$b) { if ($es) { $a } else { $b } }
function Show([string]$text, [string]$buttons = 'OK', [string]$picture = 'Information') {
  Add-Type -AssemblyName System.Windows.Forms
  $owner = New-Object Windows.Forms.Form -Property @{ TopMost = $true }
  try { [string][Windows.Forms.MessageBox]::Show($owner, $text, 'Phone Deck', $buttons, $picture, 'Button2') } finally { $owner.Dispose() }
}

$target = $PSScriptRoot
$node = Join-Path $target 'node\node.exe'
$main = Join-Path $target 'app\agent\main.ts'
$data = if ($env:DESKPILOT_HOME) { $env:DESKPILOT_HOME } else { Join-Path $env:APPDATA 'DeskPilot' }
try {
  if (-not (Test-Path -LiteralPath $main)) { throw "$target ?" }
  # Without questions, the settings stay.
  $erase = $false
  if (-not $Silent) {
    if ((Show (Pick '¿Desinstalar Phone Deck?' 'Uninstall Phone Deck?') 'YesNo' 'Question') -ne 'Yes') { exit 0 }
    if (Test-Path -LiteralPath $data) {
      $erase = (Show (Pick '¿Borrar también tus ajustes, botones, diseño y dispositivos emparejados? Si eliges No, seguirán ahí cuando vuelvas a instalarlo.' 'Also delete your settings, buttons, layout and paired devices? If you choose No, they''ll be there when you install it again.') 'YesNo' 'Question') -eq 'Yes'
    }
  }
  # Closes it, stops it starting with Windows and takes its notices out of Claude Code's settings.
  & $node $main --remove
  if ($LASTEXITCODE -ne 0) { throw (Pick 'No se pudo quitar la conexión con Claude Code o el inicio con Windows. Revisa que el settings.json de Claude Code no tenga errores.' 'Couldn''t undo the connection to Claude Code or the start with Windows. Check that Claude Code''s settings.json has no errors.') }
  Get-Process node -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $node } | Stop-Process -Force

  Set-Location -LiteralPath $env:TEMP
  for ($i = 0; Test-Path -LiteralPath $target; $i++) {
    try { Remove-Item -LiteralPath $target -Recurse -Force } catch { if ($i -ge 20) { throw }; Start-Sleep -Milliseconds 250 }
  }
  foreach ($name in 'Phone Deck.lnk', 'DeskPilot.lnk') {
    $link = Join-Path $StartMenu $name
    if (Test-Path -LiteralPath $link) { Remove-Item -LiteralPath $link }
  }
  if (Test-Path -Path $Registry) { Remove-Item -Path $Registry -Recurse }
  if ($erase) { Remove-Item -LiteralPath $data -Recurse -Force }
  if (-not $Silent) { [void](Show (Pick 'Phone Deck se desinstaló.' 'Phone Deck was uninstalled.')) }
} catch {
  if ($Silent) { Write-Host $_.Exception.Message } else { [void](Show ((Pick "No se pudo desinstalar Phone Deck.`n`n{0}" "Phone Deck couldn't be uninstalled.`n`n{0}") -f $_.Exception.Message) 'OK' 'Error') }
  exit 1
}
