import type { Disk, Media } from '../shared/types.ts';
import type { Platform, RawProc } from './platform.ts';
import { PowerShell } from './powershell.ts';

const script = `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$epoch = New-Object DateTime 1970,1,1,0,0,0,([DateTimeKind]::Utc)
$manager = $null
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
  function Wait-Operation($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); if ($t.Wait(2000)) { $t.Result } }
  [void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  [void][Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
  $asStream = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [type[]]@([Windows.Storage.Streams.IInputStream]))
  $manager = Wait-Operation ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
} catch {}
while ($null -ne ($request = [Console]::In.ReadLine())) {
  $answer = $null
  try {
    switch ($request) {
      'net' {
        $down = 0; $up = 0
        foreach ($n in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
          if ($n.OperationalStatus -eq 'Up' -and $n.NetworkInterfaceType -ne 'Loopback' -and $n.GetIPProperties().GatewayAddresses.Count -gt 0) {
            $s = $n.GetIPStatistics(); $down += $s.BytesReceived; $up += $s.BytesSent
          }
        }
        $answer = @{ down = $down; up = $up }
      }
      'disks' {
        $list = foreach ($d in [System.IO.DriveInfo]::GetDrives()) {
          if ($d.DriveType -eq 'Fixed' -and $d.IsReady) { @{ name = $d.Name.TrimEnd('\\'); used = $d.TotalSize - $d.TotalFreeSpace; total = $d.TotalSize } }
        }
        $answer = @{ list = @($list) }
      }
      'procs' {
        $list = foreach ($p in Get-Process) {
          $cpu = $p.CPU; $start = $p.StartTime
          if ($null -ne $cpu -and $null -ne $start) { ,@($p.Id, $p.ProcessName, $cpu, $p.WorkingSet64, [int64]($start.ToUniversalTime() - $epoch).TotalMilliseconds) }
        }
        $answer = @{ list = @($list) }
      }
      default {
        $session = if ($manager) { $manager.GetCurrentSession() }
        if ($session) {
          $op = switch -regex ($request) {
            '^toggle$' { $session.TryTogglePlayPauseAsync() } '^next$' { $session.TrySkipNextAsync() } '^previous$' { $session.TrySkipPreviousAsync() }
            '^shuffle (on|off)$' { $session.TryChangeShuffleActiveAsync($Matches[1] -eq 'on') }
            '^repeat (off|all|one)$' { $session.TryChangeAutoRepeatModeAsync([Windows.Media.MediaPlaybackAutoRepeatMode]$(switch ($Matches[1]) { 'all' { 'List' } 'one' { 'Track' } default { 'None' } })) }
            '^seek (\\d+)$' { $session.TryChangePlaybackPositionAsync([int64]$Matches[1] * 10000) }
          }
          if ($op) { $answer = @{ done = [bool](Wait-Operation $op ([bool])) } }
          else {
            $m = Wait-Operation ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
            if ($m -and $request -eq 'art') {
              # The cover, only when Phone Deck asks for it: it does not change with every reading.
              if ($m.Thumbnail) {
                $stream = Wait-Operation ($m.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
                if ($stream) {
                  # PowerShell cannot call the stream's own methods, but .NET can wrap it.
                  $source = $asStream.Invoke($null, @($stream))
                  $copy = New-Object IO.MemoryStream
                  $source.CopyTo($copy)
                  $source.Dispose()
                  if ($copy.Length -gt 0 -and $copy.Length -lt 5MB) { $answer = @{ data = [Convert]::ToBase64String($copy.ToArray()) } }
                }
              }
            } elseif ($m) {
              $info = $session.GetPlaybackInfo()
              $playing = $info.PlaybackStatus -eq 'Playing'
              $line = $session.GetTimelineProperties()
              $length = ($line.EndTime - $line.StartTime).TotalMilliseconds
              $at = $line.Position.TotalMilliseconds
              # Apps only report the position now and then; it has moved on since.
              if ($playing -and $line.LastUpdatedTime.Year -gt 2000) { $at += ([DateTimeOffset]::Now - $line.LastUpdatedTime).TotalMilliseconds }
              $answer = @{
                title = $m.Title; artist = $m.Artist; album = $m.AlbumTitle; playing = $playing; cover = ($null -ne $m.Thumbnail); source = $session.SourceAppUserModelId
                length = [int64][Math]::Max(0, $length); at = [int64][Math]::Max(0, [Math]::Min($at, $length)); seek = [bool]$info.Controls.IsPlaybackPositionEnabled
                shuffle = $(if ($info.Controls.IsShuffleEnabled) { $info.IsShuffleActive -eq $true } else { $null })
                repeat = $(if ($info.Controls.IsRepeatEnabled) { switch ("$($info.AutoRepeatMode)") { 'List' { 'all' } 'Track' { 'one' } default { 'off' } } } else { $null })
              }
            }
          }
        }
      }
    }
  } catch { $answer = $null }
  if ($null -eq $answer) { [Console]::Out.WriteLine('null') } else { [Console]::Out.WriteLine((ConvertTo-Json $answer -Compress -Depth 4)) }
}
`;

/** Windows does not say what kind of picture it gives; its first bytes do. */
export function imageType(b: Buffer): string {
  if (b[0] === 0x89 && b[1] === 0x50) return 'image/png';
  if (b[0] === 0x47 && b[1] === 0x49) return 'image/gif';
  if (b[0] === 0x42 && b[1] === 0x4d) return 'image/bmp';
  if (b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return 'image/jpeg';
}

export class WindowsPlatform implements Platform {
  private readonly shell = new PowerShell(script);
  private ask(request: string): Promise<any> { return this.shell.ask(request); }
  stop(): void { this.shell.stop(); }

  net() { return this.ask('net') as Promise<{ down: number; up: number } | null>; }
  async disks(): Promise<Disk[] | null> { return (await this.ask('disks'))?.list ?? null; }
  async procs(): Promise<RawProc[] | null> {
    const r = await this.ask('procs');
    return r?.list.map(([pid, name, cpuSeconds, mem, started]: [number, string, number, number, number]) => ({ pid, name, cpuSeconds, mem, started })) ?? null;
  }
  async media(): Promise<Media | null> {
    const m = await this.ask('media');
    return m && { title: m.title, artist: m.artist, album: m.album, playing: m.playing, length: m.length, at: m.at, seek: m.seek && m.length > 0, cover: m.cover ? '' : null, source: typeof m.source === 'string' ? m.source.slice(0, 200) : undefined };
  }
  async cover(): Promise<{ type: string; data: Buffer } | null> {
    const r = await this.ask('art');
    if (!r?.data) return null;
    const data = Buffer.from(r.data, 'base64');
    return { type: imageType(data), data };
  }
  async mediaMode(what: 'shuffle' | 'repeat', mode: string) { return (await this.ask(`${what} ${mode}`))?.done === true; }
  async mediaAction(action: 'toggle' | 'next' | 'previous') { return (await this.ask(action))?.done === true; }
  async seek(ms: number) { return (await this.ask(`seek ${Math.round(ms)}`))?.done === true; }
  async cpuTemp() { return null; } // Windows only offers this through a driver with administrator rights.
  async mem() { return null; }
}
