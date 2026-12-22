# The icon by the clock. Phone Deck sends its texts as JSON lines and gets back the chosen action.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()

$in = New-Object IO.StreamReader ([Console]::OpenStandardInput()), ([Text.Encoding]::UTF8)
$out = New-Object IO.StreamWriter ([Console]::OpenStandardOutput())
$out.AutoFlush = $true
function Send-Action([string]$name) { try { $out.WriteLine($name) } catch { [Windows.Forms.Application]::Exit() } }

$menu = New-Object Windows.Forms.ContextMenuStrip
$open = $menu.Items.Add('')
$open.Font = New-Object Drawing.Font $open.Font, ([Drawing.FontStyle]::Bold)
$start = $menu.Items.Add('')
[void]$menu.Items.Add('-')
$quit = $menu.Items.Add('')
$open.add_Click({ Send-Action 'open' })
$start.add_Click({ Send-Action 'autostart' })
$quit.add_Click({ Send-Action 'quit' })

$icon = New-Object Windows.Forms.NotifyIcon
$icon.Icon = New-Object Drawing.Icon (Join-Path $PSScriptRoot 'deskpilot.ico'), ([Windows.Forms.SystemInformation]::SmallIconSize)
$icon.Text = 'Phone Deck'
$icon.ContextMenuStrip = $menu
$icon.add_MouseDoubleClick({ if ($_.Button -eq 'Left') { Send-Action 'open' } })

$script:line = $in.ReadLineAsync()
$timer = New-Object Windows.Forms.Timer
$timer.Interval = 200
$timer.add_Tick({
  while ($script:line.IsCompleted) {
    # The end of the input means that Phone Deck is gone.
    if ($script:line.IsFaulted -or $null -eq $script:line.Result) { $timer.Stop(); [Windows.Forms.Application]::Exit(); return }
    $s = $script:line.Result | ConvertFrom-Json
    $open.Text = $s.open; $start.Text = $s.start; $quit.Text = $s.quit; $start.Checked = $s.autostart
    $icon.Visible = $true
    $script:line = $in.ReadLineAsync()
  }
})
$timer.Start()
[Windows.Forms.Application]::Run()
$icon.Visible = $false
$icon.Dispose()
