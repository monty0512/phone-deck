# Phone Deck for a PC without Phone Deck installed. The phone hands this out after `irm <phone>/<code> | iex`.
# It installs nothing: it lives in this PowerShell window and ends with it. Only if someone taps "Remember" on the phone
# does it leave a small starter on this PC (Save-Starter); deleting the PC in the app takes it away.
# The phone fills in the @@...@@ values for this one connection.
$ErrorActionPreference = 'Stop'
$dpHost = '@@HOST@@'
$dpPort = @@PORT@@
$dpPin = '@@PIN@@'
$dpKey = '@@KEY@@'
# Types live as long as the PowerShell window: each run gets names of its own, so running the command
# again in the same window (or a newer version of it) never meets the types an earlier run left.
$dpTag = 'R' + [guid]::NewGuid().ToString('N')

Add-Type -TypeDefinition (@'
using System;
using System.IO;
using System.Net;
using System.Net.Security;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Collections.Generic;
using System.Net.Sockets;
using System.Threading;

public static class DpLink {
    internal static string pin, key, root;

    public static void Setup(string address, string certPin, string secret) {
        root = address; pin = certPin; key = secret;
        ServicePointManager.Expect100Continue = false;
        // What is sent goes at once: waiting to fill a packet would hold every picture back.
        ServicePointManager.UseNagleAlgorithm = false;
        // The readings, the settings page and its live previews each hold a connection to the phone.
        ServicePointManager.DefaultConnectionLimit = 64;
        ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
    }

    // The phone makes its own certificate: only that one, compared by its fingerprint, is trusted.
    internal static bool Check(object sender, X509Certificate cert, X509Chain chain, SslPolicyErrors errors) {
        if (cert == null) return false;
        using (SHA256 sha = SHA256.Create()) {
            string seen = BitConverter.ToString(sha.ComputeHash(cert.GetRawCertData())).Replace("-", "").ToLowerInvariant();
            return seen == pin;
        }
    }

    static long posted;
    static volatile bool beating;
    /*
     * While this window is busy with an order (opening the browser, reading the list of apps) or a slow reading, it sends no
     * readings; this tells the phone it is still there. Not for ever: a window that hangs is one that is gone.
     */
    public static void Beat(bool on) {
        beating = on;
        if (!on) return;
        Interlocked.Exchange(ref posted, DateTime.UtcNow.Ticks);
        Thread t = new Thread(delegate () {
            while (beating) {
                Thread.Sleep(1000);
                double quiet = new TimeSpan(DateTime.UtcNow.Ticks - Interlocked.Read(ref posted)).TotalSeconds;
                if (!beating || quiet < 2.5 || quiet > 60) continue;
                try { Send("/pc/alive", "{}", 3000, "alive"); } catch { }
                Thread.Sleep(1000);
            }
        });
        t.IsBackground = true;
        t.Start();
    }

    public static string Post(string path, string body, int timeout) {
        try { return Send(path, body, timeout, null); } finally { Interlocked.Exchange(ref posted, DateTime.UtcNow.Ticks); }
    }

    /* On a connection of its own, so what is slow or many there does not hold back the readings. */
    public static string Side(string path, byte[] body, int timeout) { return Send(path, body, timeout, "side"); }

    /* Beside the readings: Windows may take seconds to bring the browser up. */
    public static void Open(string address) {
        Thread t = new Thread(delegate () { try { System.Diagnostics.Process.Start(address); } catch { } });
        t.SetApartmentState(ApartmentState.STA);
        t.IsBackground = true;
        t.Start();
    }

    static string Send(string path, string body, int timeout, string line) { return Send(path, Encoding.UTF8.GetBytes(body), timeout, line); }
    static string Send(string path, byte[] data, int timeout, string line) {
        HttpWebRequest r = (HttpWebRequest)WebRequest.Create(root + path);
        // Straight to the phone, and on connections of its own: one that got stuck or died with the settings page is not used here.
        r.Proxy = null;
        r.ConnectionGroupName = line;
        r.Method = "POST";
        r.ContentType = "application/json; charset=utf-8";
        r.Headers["X-DeskPilot-Key"] = key;
        r.Timeout = timeout;
        r.ReadWriteTimeout = timeout;
        r.ServerCertificateValidationCallback = Check;
        r.ContentLength = data.Length;
        using (Stream s = r.GetRequestStream()) s.Write(data, 0, data.Length);
        using (HttpWebResponse res = (HttpWebResponse)r.GetResponse())
        using (StreamReader rd = new StreamReader(res.GetResponseStream(), Encoding.UTF8)) return rd.ReadToEnd();
    }
}

/*
 * The windows someone looks at on the phone. It asks for a piece and gets it, three at a time, so a video moves as one:
 * while one picture travels the next is being taken. With nobody looking they end by themselves.
 */
public static class DpFollow {
    static readonly object gate = new object();
    static int alive;

    public static bool Start(Func<string, double, double, double, double, int, string, System.Collections.Hashtable> see, Func<string, string, double, double, int, int, string, string> touch) {
        lock (gate) {
            if (alive > 0) return true;
            alive = 3;
        }
        for (int i = 0; i < 3; i++) {
            Thread t = new Thread(delegate () {
                try { Follow(see, touch); } catch { }
                bool last;
                lock (gate) last = --alive == 0;
                if (last) try { DpLink.Side("/pc/live?bye=1", new byte[0], 3000); } catch { }
            });
            t.IsBackground = true;
            t.Start();
        }
        return true;
    }

    static void Follow(Func<string, double, double, double, double, int, string, System.Collections.Hashtable> see, Func<string, string, double, double, int, int, string, string> touch) {
        System.Globalization.CultureInfo plain = System.Globalization.CultureInfo.InvariantCulture;
        string path = "/pc/live";
        byte[] body = new byte[0];
        int idle = 0, fails = 0;
        while (true) {
            string answer;
            try { answer = DpLink.Side(path, body, 9000); fails = 0; }
            catch { answer = null; }
            path = "/pc/live"; body = new byte[0];
            if (answer == null) { if (++fails > 3) return; Thread.Sleep(400); continue; }
            // Which one, the window, the piece of it, how wide, and the mark of the last picture.
            string[] j = answer.Split(' ');
            if (j.Length != 8) { if (++idle < 4) continue; return; }
            idle = 0;
            if (j[1] == "touch") {
                // The finger on that window goes by the same line, so it does not wait for a reading: the window, what, where and how far.
                string said;
                try { said = touch(j[2], j[3], double.Parse(j[4], plain), double.Parse(j[5], plain), int.Parse(j[6]), int.Parse(j[7]), ""); } catch { said = "failed"; }
                path = "/pc/live?n=" + j[0] + "&state=" + said;
                continue;
            }
            System.Collections.Hashtable r;
            try { r = see(j[1], double.Parse(j[2], plain), double.Parse(j[3], plain), double.Parse(j[4], plain), double.Parse(j[5], plain), int.Parse(j[6]), j[7] == "-" ? "" : j[7]); }
            catch { r = new System.Collections.Hashtable(); r["state"] = "failed"; }
            path = "/pc/live?n=" + j[0] + "&state=" + r["state"] + "&width=" + r["width"] + "&height=" + r["height"] + "&mark=" + r["mark"];
            if (r["bytes"] != null) body = (byte[])r["bytes"];
        }
    }
}

/*
 * The settings page in this PC's browser. It listens only on this PC (127.0.0.1), so nothing is opened to the network,
 * and passes each request to the phone through the same encrypted, verified connection the readings use.
 * The browser gets in only through the address this window prints, which carries a secret.
 */
public static class DpBridge {
    static TcpListener listener;
    static string token;
    static int port;

    public static int Start(string secret) {
        token = secret;
        listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        port = ((IPEndPoint)listener.LocalEndpoint).Port;
        Thread t = new Thread(Loop);
        t.IsBackground = true;
        t.Start();
        return port;
    }

    static void Loop() {
        while (true) {
            TcpClient c;
            try { c = listener.AcceptTcpClient(); } catch { return; }
            ThreadPool.QueueUserWorkItem(delegate { Serve(c); });
        }
    }

    static string ReadHead(Stream s) {
        List<byte> head = new List<byte>();
        int last = 0;
        while (last != 0x0d0a0d0a) {
            int b = s.ReadByte();
            if (b < 0 || head.Count > 16384) return null;
            head.Add((byte)b);
            last = (last << 8) | b;
        }
        return Encoding.ASCII.GetString(head.ToArray());
    }

    static void Write(Stream s, int status, string type, string extra, byte[] body) {
        string h = "HTTP/1.1 " + status + " X\r\nContent-Type: " + type + "\r\nContent-Length: " + body.Length + "\r\nCache-Control: no-store\r\nConnection: close\r\n" + extra + "\r\n";
        byte[] hb = Encoding.ASCII.GetBytes(h);
        s.Write(hb, 0, hb.Length);
        s.Write(body, 0, body.Length);
    }

    static void Serve(TcpClient c) {
        using (c) {
            try {
                c.ReceiveTimeout = 30000;
                NetworkStream s = c.GetStream();
                string head = ReadHead(s);
                if (head == null) return;
                string[] lines = head.Split(new string[] { "\r\n" }, StringSplitOptions.None);
                string[] first = lines[0].Split(' ');
                if (first.Length < 3) return;
                string method = first[0], target = first[1];
                Dictionary<string, string> headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                for (int i = 1; i < lines.Length; i++) {
                    int colon = lines[i].IndexOf(':');
                    if (colon > 0) headers[lines[i].Substring(0, colon).Trim()] = lines[i].Substring(colon + 1).Trim();
                }
                string host;
                // Another website cannot reach this through a made-up name (DNS rebinding).
                if (!headers.TryGetValue("Host", out host) || (host != "127.0.0.1:" + port && host != "localhost:" + port)) { Write(s, 403, "text/plain", "", Encoding.UTF8.GetBytes("forbidden")); return; }
                if (target == "/open/" + token) {
                    Write(s, 302, "text/plain", "Set-Cookie: dp=" + token + "; Path=/; HttpOnly; SameSite=Strict\r\nLocation: /settings\r\n", new byte[0]);
                    return;
                }
                string cookie;
                if (!headers.TryGetValue("Cookie", out cookie) || cookie.IndexOf("dp=" + token, StringComparison.Ordinal) < 0) {
                    Write(s, 403, "text/plain; charset=utf-8", "", Encoding.UTF8.GetBytes("Phone Deck: abre la direccion que muestra la ventana de PowerShell. / Open the address shown in the PowerShell window."));
                    return;
                }
                string lengthText;
                int length = headers.TryGetValue("Content-Length", out lengthText) ? int.Parse(lengthText) : 0;
                if (length < 0 || length > 4 * 1024 * 1024) return;
                byte[] body = new byte[length];
                int got = 0;
                while (got < length) { int n = s.Read(body, got, length - got); if (n <= 0) return; got += n; }

                HttpWebRequest r = (HttpWebRequest)WebRequest.Create(DpLink.root + target);
                r.Method = method;
                r.Proxy = null;
                r.ConnectionGroupName = "page";
                r.Headers["X-DeskPilot-Key"] = DpLink.key;
                r.ServerCertificateValidationCallback = DpLink.Check;
                r.AllowAutoRedirect = false;
                r.Timeout = 100000;
                r.ReadWriteTimeout = Timeout.Infinite;
                string type;
                if (headers.TryGetValue("Content-Type", out type)) r.ContentType = type;
                if (length > 0 || method == "POST" || method == "PUT" || method == "PATCH") {
                    r.ContentLength = length;
                    using (Stream o = r.GetRequestStream()) o.Write(body, 0, length);
                }
                HttpWebResponse res;
                try { res = (HttpWebResponse)r.GetResponse(); }
                catch (WebException e) { res = e.Response as HttpWebResponse; if (res == null) { Write(s, 502, "application/json", "", Encoding.UTF8.GetBytes("{\"error\":\"phone\"}")); return; } }
                using (res) {
                    string rtype = res.ContentType ?? "application/octet-stream";
                    bool events = rtype.StartsWith("text/event-stream");
                    string h = "HTTP/1.1 " + (int)res.StatusCode + " X\r\nContent-Type: " + rtype + "\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n";
                    string loc = res.Headers["Location"];
                    if (loc != null) h += "Location: " + loc + "\r\n";
                    if (!events && res.ContentLength >= 0) h += "Content-Length: " + res.ContentLength + "\r\n";
                    byte[] hb = Encoding.ASCII.GetBytes(h + "\r\n");
                    s.Write(hb, 0, hb.Length);
                    Stream from = res.GetResponseStream();
                    byte[] buf = new byte[16384];
                    int n;
                    // A page that was closed lets go of its connection to the phone at once.
                    try { while ((n = from.Read(buf, 0, buf.Length)) > 0) { s.Write(buf, 0, n); s.Flush(); } }
                    catch { r.Abort(); }
                }
            } catch { }
        }
    }
}

public static class DpSys {
    [StructLayout(LayoutKind.Sequential)]
    struct CoreTimes { public long Idle, Kernel, User, R1, R2; public uint R3; }
    [StructLayout(LayoutKind.Sequential)]
    class MemStatus { public uint Length = 64, Load; public ulong Total, Free, PageTotal, PageFree, VirtualTotal, VirtualFree, Extended; }

    [DllImport("ntdll.dll")] static extern int NtQuerySystemInformation(int kind, IntPtr buffer, int size, out int written);
    [DllImport("kernel32.dll")] static extern bool GlobalMemoryStatusEx([In, Out] MemStatus m);
    [StructLayout(LayoutKind.Sequential)]
    struct Power { public byte Line, Flag, Percent, Saver; public int Left, Full; }

    [DllImport("kernel32.dll")] static extern bool GetSystemPowerStatus(out Power p);
    [DllImport("kernel32.dll")] static extern ulong GetTickCount64();
    [DllImport("kernel32.dll")] static extern IntPtr GetConsoleWindow();
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window, int how);

    static long[] lastBusy, lastAll;

    // Share of time each core was busy since the last call, 0 to 100.
    public static double[] Cores() {
        int n = Environment.ProcessorCount, size = Marshal.SizeOf(typeof(CoreTimes));
        IntPtr buffer = Marshal.AllocHGlobal(size * n);
        try {
            int written;
            if (NtQuerySystemInformation(8, buffer, size * n, out written) != 0) return new double[0];
            n = written / size;
            double[] pct = new double[n];
            long[] busy = new long[n], all = new long[n];
            for (int i = 0; i < n; i++) {
                CoreTimes t = (CoreTimes)Marshal.PtrToStructure(new IntPtr(buffer.ToInt64() + (long)i * size), typeof(CoreTimes));
                all[i] = t.Kernel + t.User;
                busy[i] = all[i] - t.Idle;
                if (lastAll != null && i < lastAll.Length && all[i] > lastAll[i])
                    pct[i] = Math.Max(0, Math.Min(100, 100.0 * (busy[i] - lastBusy[i]) / (all[i] - lastAll[i])));
            }
            lastBusy = busy; lastAll = all;
            return pct;
        } finally { Marshal.FreeHGlobal(buffer); }
    }

    public static ulong[] Memory() {
        MemStatus m = new MemStatus();
        GlobalMemoryStatusEx(m);
        return new ulong[] { m.Total - m.Free, m.Total };
    }

    // How full the battery is and whether it is plugged in; nothing on a computer without one.
    public static int[] Battery() {
        Power p;
        if (!GetSystemPowerStatus(out p) || p.Flag == 255 || (p.Flag & 128) != 0 || p.Percent > 100) return new int[0];
        return new int[] { p.Percent, p.Line == 1 ? 1 : 0 };
    }

    public static ulong Uptime() { return GetTickCount64() / 1000; }
    public static void Minimize() { IntPtr w = GetConsoleWindow(); if (w != IntPtr.Zero) ShowWindow(w, 6); }
}
'@ -replace '\bDp(Link|Bridge|Follow|Sys)\b', "Dp`$1$dpTag")
$DpLink = [type]"DpLink$dpTag"; $DpBridge = [type]"DpBridge$dpTag"; $DpFollow = [type]"DpFollow$dpTag"; $DpSys = [type]"DpSys$dpTag"

$DpLink::Setup("https://${dpHost}:$dpPort", $dpPin, $dpKey)
# Volume, keys and app icons: the same helper the installed Phone Deck uses.
$native = $true
$nativeError = $null
$audioError = $null
try {
  Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, PresentationCore
  Add-Type -TypeDefinition (@'
@@NATIVE@@
'@ -replace 'namespace DeskPilot\b', "namespace DeskPilot$dpTag") -ReferencedAssemblies System.Drawing, System.Windows.Forms, System.Management, UIAutomationClient, UIAutomationTypes, WindowsBase, PresentationCore, System.Xaml, System.Data
  $DpNative = [type]"DeskPilot$dpTag.Native"; $DpApps = [type]"DeskPilot$dpTag.Apps"
  $DpScreens = [type]"DeskPilot$dpTag.Screens"; $DpWins = [type]"DeskPilot$dpTag.Wins"; $DpClip = [type]"DeskPilot$dpTag.Clip"; $DpTabs = [type]"DeskPilot$dpTag.Tabs"; $DpPlay = [type]"DeskPilot$dpTag.Play"; $DpFrames = [type]"DeskPilot$dpTag.Frames"; $DpSpeed = [type]"DeskPilot$dpTag.Speed"; $DpPhotos = [type]"DeskPilot$dpTag.Photos"; $DpCalls = [type]"DeskPilot$dpTag.Calls"
  $DpWatch = [type]"DeskPilot$dpTag.Watch"; $DpFinder = [type]"DeskPilot$dpTag.Finder"; $DpChat = [type]"DeskPilot$dpTag.Chat"; $DpRing = [type]"DeskPilot$dpTag.Ring"; $DpCapture = [type]"DeskPilot$dpTag.Capture"
} catch {
  $native = $false
  $nativeError = "$($_.Exception.Message)".Trim()
  if ($nativeError.Length -gt 300) { $nativeError = $nativeError.Substring(0, 300) }
  Write-Host "  Phone Deck: $nativeError" -ForegroundColor Red
}

# Claude Code from the panel: made ready only when it is used, so connecting stays quick.
$script:DpCrew = $null
$crewSent = ''
$noticeWanted = @()
$crewSource = @'
@@CREW@@
'@
function Get-Crew {
    if (-not $script:DpCrew) {
        Add-Type -TypeDefinition ($crewSource -replace 'namespace DeskPilotCrew\b', "namespace DeskPilotCrew$dpTag") -ReferencedAssemblies System.Web.Extensions
        $script:DpCrew = [type]"DeskPilotCrew$dpTag.Crew"
    }
    $script:DpCrew
}

# What is playing, through Windows' own media controls.
$manager = $null
try {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
    function Wait-Operation($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); if ($t.Wait(2000)) { $t.Result } }
    [void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
    [void][Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
    $asStream = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [type[]]@([Windows.Storage.Streams.IInputStream]))
    $manager = Wait-Operation ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
} catch { $manager = $null }
$Host.UI.RawUI.WindowTitle = 'Phone Deck'
$epoch = New-Object DateTime 1970, 1, 1, 0, 0, 0, ([DateTimeKind]::Utc)
$nowMs = { [int64]([DateTime]::UtcNow - $epoch).TotalMilliseconds }

# ---- What does not change ----
$cpuKey = Get-ItemProperty 'HKLM:\HARDWARE\DESCRIPTION\System\CentralProcessor\0' -ErrorAction SilentlyContinue
$cpuName = (($cpuKey.ProcessorNameString) -replace '\(R\)|\(TM\)|\d+-Core Processor|CPU @.*$', '').Trim()
if (-not $cpuName) { $cpuName = 'CPU' }
$osKey = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion' -ErrorAction SilentlyContinue
$osName = "$($osKey.ProductName)"
# Windows 11 still calls itself Windows 10 here; its build number tells them apart.
if ([int]$osKey.CurrentBuild -ge 22000) { $osName = $osName -replace 'Windows 10', 'Windows 11' }
$nvidia = Get-Command nvidia-smi -ErrorAction SilentlyContinue

# ---- Readings ----
$lastNet = $null
$lastProcs = @{}
$lastProcsAt = $null
$procs = @()
$gpu = $null
$disks = @()
$round = 0

function Read-Net {
    $down = 0; $up = 0
    foreach ($n in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
        if ($n.OperationalStatus -eq 'Up' -and $n.NetworkInterfaceType -ne 'Loopback' -and $n.GetIPProperties().GatewayAddresses.Count -gt 0) {
            $s = $n.GetIPStatistics(); $down += $s.BytesReceived; $up += $s.BytesSent
        }
    }
    $at = [DateTime]::UtcNow
    $speed = $null
    if ($script:lastNet) {
        $secs = ($at - $script:lastNet.at).TotalSeconds
        if ($secs -gt 0) { $speed = @{ down = [Math]::Max(0, ($down - $script:lastNet.down) / $secs); up = [Math]::Max(0, ($up - $script:lastNet.up) / $secs) } }
    }
    $script:lastNet = @{ down = $down; up = $up; at = $at }
    $speed
}

function Read-Disks {
    @(foreach ($d in [System.IO.DriveInfo]::GetDrives()) {
        if ($d.DriveType -eq 'Fixed' -and $d.IsReady) { @{ name = $d.Name.TrimEnd('\'); used = $d.TotalSize - $d.TotalFreeSpace; total = $d.TotalSize } }
    })
}

# The busiest processes, as a share of the whole CPU between two readings.
function Read-Procs {
    $at = [DateTime]::UtcNow
    $cores = [Environment]::ProcessorCount
    $secs = if ($script:lastProcsAt) { ($at - $script:lastProcsAt).TotalSeconds } else { 0 }
    $now = @{}
    $list = foreach ($p in Get-Process) {
        if ($p.Id -le 4) { continue }
        $cpu = $p.CPU; $start = $p.StartTime
        if ($null -eq $cpu -or $null -eq $start) { continue }
        $started = [int64]($start.ToUniversalTime() - $epoch).TotalMilliseconds
        $now[$p.Id] = @($cpu, $started)
        $before = $script:lastProcs[$p.Id]
        $share = if ($before -and $before[1] -eq $started -and $secs -gt 0) { [Math]::Max(0, 100 * ($cpu - $before[0]) / $secs / $cores) } else { 0 }
        [pscustomobject]@{ pid = $p.Id; name = $p.ProcessName; cpu = $share; mem = $p.WorkingSet64; started = $started }
    }
    $script:lastProcs = $now
    $script:lastProcsAt = $at
    if ($secs -eq 0) { return @() }
    # Every process, for the Tasks page; the readings carry the busiest six.
    $script:allProcs = @($list | Sort-Object -Property @{ Expression = 'cpu'; Descending = $true }, @{ Expression = 'mem'; Descending = $true } | Select-Object -First 400 |
        ForEach-Object { @{ pid = $_.pid; name = $_.name; cpu = $_.cpu; mem = $_.mem; started = $_.started } })
    @($script:allProcs | Select-Object -First 6)
}
$script:allProcs = @()
# What the phone's alerts need looking at; it says so in every answer.
$script:watchNet = $false
$script:watchFiles = $false

# Pictures of the open apps, by program file, read once each.
$taskIcons = @{}
function Get-TaskIcon($file) {
    if (-not $file -or -not $native) { return '' }
    if ($taskIcons.ContainsKey($file)) { return $taskIcons[$file].name }
    if ($taskIcons.Count -gt 300) { $taskIcons.Clear() }
    $png = try { $DpNative::Icon($file, 64) } catch { $null }
    $name = ''
    if ($png) {
        $sha = [Security.Cryptography.SHA1]::Create()
        $name = ([BitConverter]::ToString($sha.ComputeHash([Convert]::FromBase64String($png))) -replace '-', '').Substring(0, 12).ToLower()
        $sha.Dispose()
    }
    $taskIcons[$file] = @{ name = $name; data = $png }
    $name
}

# The apps with a window that may be closed: not this window, not the system's own.
function Read-Apps {
    if (-not $native) { return @() }
    $apps = foreach ($a in @($DpApps::List())) {
        $leaf = if ($a.file) { Split-Path -Leaf $a.file } else { "$($a.name)" }
        # This window, wherever Windows hosts it: closing it would end the connection.
        if ($a.pid -eq $PID -or $leaf -match $protected -or ($a.windows -eq 1 -and $a.title -eq $Host.UI.RawUI.WindowTitle)) { continue }
        @{ pid = $a.pid; started = $a.started; name = $a.name; title = $a.title; windows = $a.windows; hung = $a.hung; icon = (Get-TaskIcon $a.file) }
    }
    @($apps)
}

function Read-Gpu {
    if (-not $nvidia) { return $null }
    try {
        $f = ((& $nvidia.Source '--query-gpu=name,utilization.gpu,temperature.gpu,power.draw,fan.speed,memory.used,memory.total' '--format=csv,noheader,nounits') | Select-Object -First 1).Split(',') | ForEach-Object { $_.Trim() }
        if ($f.Count -lt 7) { return $null }
        $num = { param($s) $v = 0.0; if ([double]::TryParse($s, [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$v)) { $v } else { $null } }
        $mb = { param($s) $v = & $num $s; if ($null -eq $v) { $null } else { $v * 1048576 } }
        @{ name = $f[0]; pct = (& $num $f[1]); temp = (& $num $f[2]); power = (& $num $f[3]); fan = (& $num $f[4]); vramUsed = (& $mb $f[5]); vramTotal = (& $mb $f[6]) }
    } catch { $null }
}

$coverKey = ''
$coverTries = 0
$coverName = ''
$coverOut = $null

function Get-Session { if ($script:manager) { $script:manager.GetCurrentSession() } }

function Read-Media {
    $session = Get-Session
    if (-not $session) { $script:coverKey = ''; return $null }
    $m = Wait-Operation ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
    if (-not $m) { return $null }
    $info = $session.GetPlaybackInfo()
    $playing = $info.PlaybackStatus -eq 'Playing'
    $line = $session.GetTimelineProperties()
    $length = [Math]::Max(0, ($line.EndTime - $line.StartTime).TotalMilliseconds)
    $at = $line.Position.TotalMilliseconds
    # Apps only report the position now and then; it has moved on since.
    if ($playing -and $line.LastUpdatedTime.Year -gt 2000) { $at += ([DateTimeOffset]::Now - $line.LastUpdatedTime).TotalMilliseconds }
    $cover = $null
    if ($m.Thumbnail) {
        $key = "$($m.Title)`n$($m.Artist)`n$($m.AlbumTitle)"
        # Apps often send the new song's picture a moment after its name.
        if ($key -ne $script:coverKey) { $script:coverKey = $key; $script:coverTries = 3; $script:coverName = '' }
        if ($script:coverTries -gt 0) {
            $script:coverTries--
            try {
                $stream = Wait-Operation ($m.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
                if ($stream) {
                    $source = $asStream.Invoke($null, @($stream))
                    $copy = New-Object IO.MemoryStream
                    $source.CopyTo($copy); $source.Dispose()
                    if ($copy.Length -gt 0 -and $copy.Length -lt 5MB) {
                        $bytes = $copy.ToArray()
                        $sha = [Security.Cryptography.SHA1]::Create()
                        $name = (-join ($sha.ComputeHash($bytes) | ForEach-Object { $_.ToString('x2') })).Substring(0, 16)
                        if ($name -ne $script:coverName) { $script:coverName = $name; $script:coverOut = @{ name = $name; data = [Convert]::ToBase64String($bytes) } }
                    }
                }
            } catch { }
        }
        $cover = $script:coverName
    } else { $script:coverKey = '' }
    @{ title = $m.Title; artist = $m.Artist; album = $m.AlbumTitle; playing = $playing; length = [int64]$length
       at = [int64][Math]::Max(0, [Math]::Min($at, $length)); seek = ([bool]$info.Controls.IsPlaybackPositionEnabled -and $length -gt 0); cover = $cover; source = $session.SourceAppUserModelId
       # Without its else, an if that gives nothing is written as {} and not as null.
       shuffle = $(if ($info.Controls.IsShuffleEnabled) { $info.IsShuffleActive -eq $true } else { $null })
       repeat = $(if ($info.Controls.IsRepeatEnabled) { switch ("$($info.AutoRepeatMode)") { 'List' { 'all' } 'Track' { 'one' } default { 'off' } } } else { $null }) }
}

function Invoke-Media($action, $at, $mode) {
    $session = Get-Session
    if (-not $session) { return $false }
    $op = switch ($action) {
        'toggle' { $session.TryTogglePlayPauseAsync() } 'next' { $session.TrySkipNextAsync() } 'previous' { $session.TrySkipPreviousAsync() }
        'seek' { $session.TryChangePlaybackPositionAsync([int64]$at * 10000) }
        'shuffle' { $session.TryChangeShuffleActiveAsync($mode -eq 'on') }
        'repeat' { $session.TryChangeAutoRepeatModeAsync([Windows.Media.MediaPlaybackAutoRepeatMode]$(switch ($mode) { 'all' { 'List' } 'one' { 'Track' } default { 'None' } })) }
    }
    if ($op) { [bool](Wait-Operation $op ([bool])) } else { $false }
}

function Set-Volume($target, $volume, $muted) {
    if (-not $native) { return $false }
    $app = "$target".StartsWith('app:')
    $kind = if ($app) { 'app' } else { "$target" }
    $name = if ($app) { "$target".Substring(4) } else { '' }
    $v = if ($null -eq $volume) { -1 } else { [int]$volume }
    $m = if ($null -eq $muted) { -1 } elseif ($muted -eq 'toggle') { 2 } elseif ($muted) { 1 } else { 0 }
    $DpNative::Set($kind, $name, $v, $m)
}

# "ctrl+shift+p" as Windows key codes, the same rules as the installed Phone Deck.
function Get-KeyCodes($text) {
    $mods = @{ ctrl = 0x11; shift = 0x10; alt = 0x12; win = 0x5b }
    $named = @{ enter = 0x0d; esc = 0x1b; tab = 0x09; space = 0x20; backspace = 0x08; delete = 0x2e; insert = 0x2d; home = 0x24; end = 0x23; pageup = 0x21; pagedown = 0x22
                left = 0x25; up = 0x26; right = 0x27; down = 0x28; printscreen = 0x2c; plus = 0xbb; '-' = 0xbd; ',' = 0xbc; '.' = 0xbe }
    $parts = @("$text".ToLowerInvariant().Split('+') | ForEach-Object { $_.Trim() })
    $key = $parts[-1]
    $codes = @(foreach ($p in $parts[0..($parts.Count - 2)]) { if ($parts.Count -gt 1) { if (-not $mods.ContainsKey($p)) { return $null }; $mods[$p] } })
    $code = 0
    if ($key -match '^[a-z0-9]$') { $code = [int][char]$key.ToUpperInvariant() }
    elseif ($key -match '^f([1-9]|1\d|2[0-4])$') { $code = 0x6f + [int]$Matches[1] }
    elseif ($named.ContainsKey($key)) { $code = $named[$key] }
    if (-not $code) { return $null }
    [int[]]($codes + $code)
}

function Open-Target($target) {
    if ("$target" -match '^[a-z]:\\' -and -not (Test-Path -LiteralPath $target)) { return $false }
    $info = New-Object Diagnostics.ProcessStartInfo $target
    $info.UseShellExecute = $true
    $info.WorkingDirectory = $env:USERPROFILE
    [void][Diagnostics.Process]::Start($info)
    $true
}

function Invoke-System($action) {
    if ($action -eq 'lock') { Start-Process rundll32.exe 'user32.dll,LockWorkStation'; return $true }
    if ($action -eq 'shutdown') { Start-Process shutdown.exe -ArgumentList '/s', '/t', '0' -WindowStyle Hidden; return $true }
    if ($action -eq 'suspend') {
        Start-Process powershell.exe -WindowStyle Hidden -ArgumentList '-NoProfile', '-Command', "Start-Sleep -Milliseconds 500; Add-Type -AssemblyName System.Windows.Forms; [void][Windows.Forms.Application]::SetSuspendState('Suspend', `$false, `$false)"
        return $true
    }
    $false
}

$protected = '^(system|registry|smss|csrss|wininit|winlogon|services|lsass|svchost|dwm|fontdrvhost|explorer|powershell|conhost)(\.exe)?$'
function Stop-Proc($id, $started) {
    $p = Get-Process -Id $id -ErrorAction SilentlyContinue
    if (-not $p -or [int64]($p.StartTime.ToUniversalTime() - $epoch).TotalMilliseconds -ne [int64]$started) { return 'gone' }
    if ($id -le 4 -or $id -eq $PID -or $p.ProcessName -match $protected) { return 'protected' }
    try { $p.Kill(); 'ok' } catch { 'failed' }
}

function Invoke-Step($s) {
    switch ($s.type) {
        'app' { return (Open-Target $s.target) }
        'url' { return (Open-Target $s.url) }
        'keys' { $c = Get-KeyCodes $s.keys; if (-not $c -or -not $native) { return $false }; return $DpNative::Press($c) }
        'command' {
            $p = Start-Process cmd.exe -ArgumentList '/c', $s.command -WindowStyle Hidden -WorkingDirectory $env:USERPROFILE -PassThru
            if ($p.WaitForExit(10000)) { return $p.ExitCode -eq 0 } else { return $true }
        }
        'webhook' {
            $h = @{}; if ($s.auth) { $h.Authorization = $s.auth }
            $args2 = @{ Uri = $s.url; Method = $s.method; Headers = $h; TimeoutSec = 10; UseBasicParsing = $true }
            if ($s.method -eq 'POST' -and $s.body) { $args2.Body = $s.body; $args2.ContentType = if ($s.body -match '^\s*[\[{]') { 'application/json' } else { 'text/plain' } }
            try { [void](Invoke-WebRequest @args2); return $true } catch { return $false }
        }
        'audio' {
            if ($s.action -eq 'set') { return (Set-Volume $s.target $s.volume $null) }
            $m = if ($s.action -eq 'toggle') { 'toggle' } else { $s.action -eq 'mute' }
            return (Set-Volume $s.target $null $m)
        }
        'media' { return (Invoke-Media $s.action 0) }
        'system' { return (Invoke-System $s.action) }
        'wait' { Start-Sleep -Milliseconds ([int]([double]$s.seconds * 1000)); return $true }
        # The phone keeps the pomodoro itself, and changes its own theme and page.
        'pomodoro' { return $true }
        'theme' { return $true }
        'page' { return $true }
        'close' { return ($native -and $DpApps::CloseApp(("$($s.name)" -replace '\.exe$', '')) -gt 0) }
        'output' { return ($native -and $DpNative::SetOutput("$($s.id)")) }
        'brightness' { return ($native -and $DpScreens::SetBrightness("$($s.screen)", [int]$s.value)) }
        'display' { return ($native -and $DpScreens::Mode("$($s.mode)")) }
    }
    $false
}

# Claude Code's own report of its limits. It can take a minute, so it runs beside the readings, not in their way.
$claudeScript = {
    $ErrorActionPreference = 'SilentlyContinue'
    if (-not (Get-Command claude -ErrorAction SilentlyContinue)) { return @{ problem = 'missing' } }
    $v = [regex]::Match((& claude --version 2>$null | Out-String), '(\d+)\.(\d+)\.(\d+)')
    if (-not $v.Success) { return @{ problem = 'failed' } }
    $a = [int]$v.Groups[1].Value; $b = [int]$v.Groups[2].Value; $c = [int]$v.Groups[3].Value
    # Older versions could take "/usage" for a question and spend tokens on it.
    if ($a -lt 2 -or ($a -eq 2 -and ($b -lt 1 -or ($b -eq 1 -and $c -lt 273)))) { return @{ problem = 'old' } }
    # No hooks, so this run is not one more session. The file goes away right after.
    $file = Join-Path $env:TEMP ('deskpilot-' + [guid]::NewGuid().ToString('n') + '.json')
    try {
        [IO.File]::WriteAllText($file, '{"disableAllHooks":true}')
        $out = & claude -p '/usage' --output-format stream-json --verbose --no-session-persistence --strict-mcp-config --settings $file 2>$null | Out-String
    } finally { Remove-Item -LiteralPath $file -Force -ErrorAction SilentlyContinue }
    @{ out = $out }
}

# Codex writes its limits and its progress into its own session logs. Only the lines that matter leave the PC.
function Read-Codex {
    $dir = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
    if (-not (Test-Path -LiteralPath $dir)) { return @{ problem = 'missing' } }
    $down = { param($d) @(Get-ChildItem -LiteralPath $d -ErrorAction SilentlyContinue | Sort-Object Name -Descending) }
    $files = New-Object System.Collections.ArrayList
    :walk foreach ($y in (& $down (Join-Path $dir 'sessions'))) { foreach ($m in (& $down $y.FullName)) { foreach ($d in (& $down $m.FullName)) {
        foreach ($f in (& $down $d.FullName)) { if ($f.Name -like '*.jsonl') { [void]$files.Add($f) } }
        if ($files.Count -ge 20) { break walk }
    } } }
    $limits = $null
    $sessions = @()
    foreach ($f in @($files | Sort-Object LastWriteTimeUtc -Descending)) {
        $recent = ([DateTime]::UtcNow - $f.LastWriteTimeUtc).TotalHours -lt 2
        if (-not $recent -and $limits) { break }
        $fs = [IO.File]::Open($f.FullName, 'Open', 'Read', 'ReadWrite')
        try {
            $len = [Math]::Min(400000, $fs.Length); [void]$fs.Seek(-$len, 'End')
            $buf = New-Object byte[] $len; [void]$fs.Read($buf, 0, $len)
        } finally { $fs.Dispose() }
        $lines = [Text.Encoding]::UTF8.GetString($buf) -split "`n"
        if (-not $limits) {
            $line = $lines | Where-Object { $_ -match '"token_count"' -and $_ -match '"rate_limits"' } | Select-Object -Last 1
            if ($line) { try { $limits = (ConvertFrom-Json $line).payload.rate_limits } catch { } }
        }
        if (-not $recent) { continue }
        $last = $lines | Where-Object { $_ -match '"event_msg"' -and $_ -match '"(task|turn)_(started|complete)"|"turn_aborted"' } | Select-Object -Last 1
        if (-not $last) { continue }
        try { $e = ConvertFrom-Json $last } catch { continue }
        $project = 'Codex'
        try {
            $head = Get-Content -LiteralPath $f.FullName -TotalCount 5 -ErrorAction Stop | Where-Object { $_ -match '"session_meta"' } | Select-Object -First 1
            if ($head) { $cwd = (ConvertFrom-Json $head).payload.cwd; if ($cwd) { $project = Split-Path -Leaf $cwd } }
        } catch { }
        $since = try { [int64]([DateTime]::Parse($e.timestamp).ToUniversalTime() - $epoch).TotalMilliseconds } catch { [int64]($f.LastWriteTimeUtc - $epoch).TotalMilliseconds }
        $sessions += @{ id = "codex:$($f.Name)"; project = $project; state = $(if ($e.payload.type -like '*started') { 'working' } else { 'done' }); since = $since }
    }
    @{ limits = $limits; sessions = @($sessions) }
}

# Files from the phone go to Downloads\Phone Deck; what is in its "send to phone" folder can be taken.
$inbox = Join-Path ([Environment]::GetFolderPath('UserProfile')) 'Downloads\Phone Deck'
function Get-Outbox {
    # Written without accents here: this script travels as plain text to Windows PowerShell.
    $es = "Enviar al tel$([char]0xE9)fono"
    foreach ($n in $es, 'Send to phone') { $p = Join-Path $inbox $n; if (Test-Path -LiteralPath $p) { return $p } }
    $name = if ((Get-Culture).TwoLetterISOLanguageName -eq 'es') { $es } else { 'Send to phone' }
    $p = Join-Path $inbox $name
    [void](New-Item -ItemType Directory -Force -Path $p)
    $p
}
function Get-SafeName($name) {
    $base = Split-Path -Leaf "$name"
    $clean = ($base -replace '[<>:"|?*\x00-\x1f]', '_').Trim(' .')
    if (-not $clean -or $clean -match '^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$') { $clean = "archivo-$([DateTime]::Now.Ticks)" }
    if ($clean.Length -gt 150) { $clean = $clean.Substring(0, 150) }
    $clean
}
function Add-FilePart($o) {
    if ("$($o.id)" -notmatch '^[\w-]{8,64}$') { return @{ ok = $false } }
    [void](New-Item -ItemType Directory -Force -Path $inbox)
    $temp = Join-Path $inbox ".$($o.id).part"
    $have = if (Test-Path -LiteralPath $temp) { (Get-Item -LiteralPath $temp).Length } else { 0 }
    if ([int64]$o.at -ne $have) { Remove-Item -LiteralPath $temp -Force -ErrorAction SilentlyContinue; return @{ ok = $false } }
    $bytes = [Convert]::FromBase64String("$($o.data)")
    $f = [IO.File]::Open($temp, 'Append', 'Write'); try { $f.Write($bytes, 0, $bytes.Length) } finally { $f.Dispose() }
    if (-not $o.last) { return @{ ok = $true; name = '' } }
    $clean = Get-SafeName $o.name
    $stem = [IO.Path]::GetFileNameWithoutExtension($clean); $ext = [IO.Path]::GetExtension($clean)
    $file = Join-Path $inbox $clean
    for ($i = 1; Test-Path -LiteralPath $file; $i++) { $file = Join-Path $inbox "$stem ($i)$ext" }
    Move-Item -LiteralPath $temp -Destination $file
    @{ ok = $true; name = (Split-Path -Leaf $file) }
}

# "Remember this PC" on the phone: a small starter that begins with this user's session and waits to be asked for.
function Save-Starter($o) {
    if ("$($o.id)" -notmatch '^[0-9a-f]{12}$' -or "$($o.key)" -notmatch '^[0-9a-f]{48}$' -or -not $o.text) { return $false }
    # A test keeps everything in a folder of its own.
    $base = if ($env:PHONEDECK_HOME) { $env:PHONEDECK_HOME } else { Join-Path $env:LOCALAPPDATA 'Phone Deck' }
    $start = if ($env:PHONEDECK_HOME) { $env:PHONEDECK_HOME } else { [Environment]::GetFolderPath('Startup') }
    $dir = Join-Path $base "$($o.id)"
    [void](New-Item -ItemType Directory -Force -Path $dir)
    $file = Join-Path $dir 'wait.ps1'
    $link = Join-Path $start "Phone Deck $("$($o.id)".Substring(0, 4)).lnk"
    [IO.File]::WriteAllText($file, "$($o.text)")
    [IO.File]::WriteAllText((Join-Path $dir 'phone.json'), (ConvertTo-Json -Compress @{ host = $dpHost; port = $dpPort; pin = $dpPin; key = "$($o.key)"; link = $link; seen = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() }))
    # Through conhost, so it stays hidden also where Windows Terminal opens the consoles.
    $s = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
    $s.TargetPath = Join-Path $env:SystemRoot 'System32\conhost.exe'
    $s.Arguments = "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$file`""
    $s.WorkingDirectory = $env:SystemRoot
    $s.WindowStyle = 7
    $s.Description = 'Phone Deck'
    $s.Save()
    Start-Process -FilePath $s.TargetPath -ArgumentList $s.Arguments -WorkingDirectory $env:SystemRoot -WindowStyle Hidden
    $true
}

# One order from the phone; the answer goes back with the next reading.
function Invoke-Order($o) {
    switch ($o.do) {
        'media' { return @{ ok = (Invoke-Media $o.action $o.at $o.mode) } }
        'audio' {
            if ($o.output) { return @{ ok = ($native -and $DpNative::SetOutput($o.output)) } }
            if ($o.input) { return @{ ok = ($native -and $DpNative::SetInput($o.input)) } }
            if ($o.settings) { return @{ ok = $false } }
            return @{ ok = (Set-Volume $o.target $o.volume $o.muted) }
        }
        'system' { return @{ ok = (Invoke-System $o.action) } }
        'remember' { return @{ ok = (Save-Starter $o) } }
        'codex' { return (Read-Codex) }
        'crew' { $c = Get-Crew; return @{ out = $c::Do("$($o.json)") } }
        # A link the phone checked: a video call from a calendar.
        'open' { if ("$($o.target)" -notmatch '^https://') { return @{ ok = $false } }; return @{ ok = (Open-Target $o.target) } }
        'call-join' {
            if ("$($o.target)" -notmatch '^https://') { return @{ ok = $false } }
            try { $m = Read-Media; if ($m -and $m.playing) { [void](Invoke-Media 'toggle' 0) } } catch { }
            $ready = $false
            if ($native) { try { $ready = $DpCalls::Begin("$($o.target)") } catch { } }
            $ok = $false
            try { $ok = Open-Target $o.target } catch { }
            if (-not $ok -and $ready) { $DpCalls::End() }
            return @{ ok = $ok }
        }
        'call' {
            if (-not $native) { return @{ ok = $false; result = 'no-call' } }
            $r = $DpCalls::Act("$($o.action)"); return @{ ok = ($r -eq 'ok' -or $r -eq 'confirm'); result = $r }
        }
        'ring' { return @{ result = $(if ($native) { $DpRing::Act("$($o.id)", "$($o.action)") } else { 'gone' }) } }
        'chat-reply' { if (-not $native) { return @{ result = 'failed' } }; return $DpChat::Reply("$($o.app)", "$($o.aumid)", "$($o.who)", "$($o.text)") }
        'chat-show' { return @{ ok = ($native -and $DpChat::Show("$($o.app)", "$($o.aumid)")) } }
        'settings' { $DpLink::Open($uiUrl + $(if ("$($o.section)" -match '^[a-zA-Z]{1,20}$') { "#$($o.section)" })); return @{ ok = $true } }
        'options' {
            $apps = @(Get-StartApps | ForEach-Object { @{ name = $_.Name.Trim(); target = 'shell:AppsFolder\' + $_.AppID } })
            return @{ apps = $apps; audio = $(if ($native) { $DpNative::Read() } else { $null }) }
        }
        'icon' { $png = if ($native) { $DpNative::Icon($o.target, 256) }; if ($png) { return @{ data = $png } } else { return @{ data = $null } } }
        'kill' { return @{ result = (Stop-Proc ([int]$o.pid) $o.started) } }
        'tasks' { return @{ apps = @(Read-Apps); procs = @($script:allProcs) } }
        'task-icon' {
            $hit = @($taskIcons.Values | Where-Object { $_.name -and $_.name -eq "$($o.v)" })[0]
            return @{ data = $(if ($hit) { $hit.data } else { $null }) }
        }
        # Asks the app to close, as its own X does: it may ask to save first.
        'close' {
            $app = @(Read-Apps | Where-Object { $_.pid -eq [int]$o.pid })[0]
            if (-not $app -or [int64]$app.started -ne [int64]$o.started) { return @{ result = 'gone' } }
            return @{ result = $(if ($DpApps::Close([int]$o.pid) -gt 0) { 'ok' } else { 'failed' }) }
        }
        'screens' { if (-not $native) { return @{ list = $null } }; return @{ list = @($DpScreens::List()); mode = $DpScreens::CurrentMode() } }
        'thumb' { if (-not $native) { return @{ data = $null } }; return @{ data = $DpWins::Thumb("$($o.id)", [int]$o.width) } }
        'live' {
            if (-not $native) { return @{ ok = $false } }
            $see = [Delegate]::CreateDelegate([Func[string, double, double, double, double, int, string, Collections.Hashtable]], $DpWins.GetMethod('See'))
            $touch = [Delegate]::CreateDelegate([Func[string, string, double, double, int, int, string, string]], $DpWins.GetMethod('Touch'))
            return @{ ok = $DpFollow::Start($see, $touch) }
        }
        'tabs' { if (-not $native) { return @{ list = $null } }; $t = $DpTabs::List("$($o.id)"); return @{ list = $(if ($t -ne $null) { ,@($t) } else { $null }) } }
        'tab' { return @{ ok = ($native -and $DpTabs::Act("$($o.id)", [int]$o.i, "$($o.name)", "$($o.action)")) } }
        # A profile: every change on its own, so one that fails does not stop the rest.
        'profile-steps' {
            $failed = @(); $i = 0
            # A program that was not open is as good as closed.
            foreach ($s in @($o.steps)) { $ok = $false; try { $ok = Invoke-Step $s } catch { }; if (-not $ok -and $s.type -ne 'close') { $failed += $i }; $i++ }
            return @{ failed = @($failed) }
        }
        'brightness' { return @{ ok = ($native -and $DpScreens::SetBrightness("$($o.id)", [int]$o.value)) } }
        'display' { return @{ ok = ($native -and $DpScreens::Mode("$($o.mode)")) } }
        'screens-off' { return @{ ok = ($native -and $DpScreens::Off()) } }
        'windows' {
            if (-not $native) { return @{ list = $null } }
            # Without this window: closing it would end the connection.
            $self = [Diagnostics.Process]::GetCurrentProcess().MainWindowHandle.ToInt64().ToString()
            return @{ list = @($DpWins::List() | Where-Object { $_.id -ne $self -and -not ($_.title -eq $Host.UI.RawUI.WindowTitle) } | ForEach-Object { $_.Remove('file'); $_.icon = ''; $_ }) }
        }
        'window' { return @{ ok = ($native -and $DpWins::Act("$($o.id)", "$($o.action)")) } }
        'type' { return @{ state = $(if ($native) { $DpWins::Touch("$($o.id)", 'text', 0, 0, 0, 0, "$($o.text)") } else { 'failed' }) } }
        'games' { if (-not $native) { return @{ list = $null } }; return @{ list = @($DpPlay::Games()) } }
        'game-cover' { if (-not $native) { return @{ data = $null } }; return @{ data = $DpPlay::Cover("$($o.id)") } }
        'game-launch' { return @{ ok = ($native -and $DpPlay::Launch("$($o.id)")) } }
        'fps-allow' { return @{ ok = ($native -and $DpFrames::Allow()) } }
        'speed' { if (-not $native) { return @{ state = $null } }; return @{ state = $DpSpeed::State() } }
        'speed-start' { return @{ ok = ($native -and $DpSpeed::Start()) } }
        'photos' { if (-not $native) { return @{ result = $null } }; return @{ result = $DpPhotos::List("$($o.folder)") } }
        'photo' { if (-not $native) { return @{ result = $null } }; return @{ result = $DpPhotos::Get("$($o.path)", [int]$o.max) } }
        'apps' { return @{ list = @(Get-StartApps | ForEach-Object { @{ name = $_.Name.Trim(); target = 'shell:AppsFolder\' + $_.AppID } }) } }
        # An app the phone found in that same list.
        'open-app' { if ("$($o.target)" -notmatch '^shell:AppsFolder\\[^\\]') { return @{ ok = $false } }; return @{ ok = (Open-Target $o.target) } }
        'find' { if (-not $native) { return @{ list = $null } }; return @{ list = $DpFinder::Files("$($o.query)") } }
        'open-found' { return @{ ok = ($native -and $DpFinder::Open("$($o.path)", [bool]$o.folder)) } }
        'capture' { if (-not $native) { return @{ result = $null } }; return @{ result = $DpCapture::Take("$($o.id)") } }
        'capture-copy' { return @{ ok = ($native -and $DpCapture::Copy("$($o.id)")) } }
        'clip-read' { if (-not $native) { return @{ seq = -1 } }; return $DpClip::Read() }
        'clip-write' { return @{ ok = ($native -and $DpClip::Write("$($o.text)")) } }
        'files' {
            $out = Get-Outbox
            $list = @(Get-ChildItem -LiteralPath $out -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 50 | ForEach-Object {
                @{ name = $_.Name; size = $_.Length; time = [int64]($_.LastWriteTimeUtc - $epoch).TotalMilliseconds } })
            return @{ outbox = $list; folder = $out }
        }
        'file-put' { return (Add-FilePart $o) }
        'file-get' {
            $name = "$($o.name)"
            $file = Join-Path (Get-Outbox) $name
            if ((Split-Path -Leaf $name) -ne $name -or -not (Test-Path -LiteralPath $file -PathType Leaf)) { return @{ ok = $false } }
            $f = [IO.File]::OpenRead($file)
            try {
                [void]$f.Seek([int64]$o.at, 'Begin')
                $buf = New-Object byte[] ([Math]::Min([int64]$o.len, [Math]::Max(0, $f.Length - [int64]$o.at)))
                $n = $f.Read($buf, 0, $buf.Length)
                return @{ ok = $true; size = $f.Length; data = [Convert]::ToBase64String($buf, 0, $n) }
            } finally { $f.Dispose() }
        }
        'open-folder' {
            $p = if ($o.which -eq 'outbox') { Get-Outbox } else { [void](New-Item -ItemType Directory -Force -Path $inbox); $inbox }
            return @{ ok = (Open-Target $p) }
        }
        'steps' {
            $i = 0
            foreach ($s in @($o.steps)) {
                $i++
                $ok = $false
                try { $ok = [bool](Invoke-Step $s) } catch { $ok = $false }
                if (-not $ok) { return @{ ok = $false; step = $i } }
            }
            return @{ ok = $true; step = $i }
        }
    }
    @{ ok = $false }
}

# What the chat apps announce: only the chosen apps' messages leave this PC, and only what is new since a panel is open.
$noticeSeen = New-Object 'System.Collections.Generic.HashSet[string]'
$noticeFirst = $true
$noticeEar = $null
function Read-Notices($wanted) {
    if (-not $asTask) { return $null }
    if (-not $script:noticeEar) {
        try {
            [void][Windows.UI.Notifications.Management.UserNotificationListener, Windows.UI.Notifications, ContentType = WindowsRuntime]
            [void][Windows.UI.Notifications.UserNotification, Windows.UI.Notifications, ContentType = WindowsRuntime]
            $script:noticeEar = [Windows.UI.Notifications.Management.UserNotificationListener]::Current
        } catch { return @{ access = 'none' } }
    }
    $access = "$($script:noticeEar.GetAccessStatus())"
    if ($access -ne 'Allowed') { return @{ access = $access } }
    $type = [System.Collections.Generic.IReadOnlyList[Windows.UI.Notifications.UserNotification]]
    $task = $asTask.MakeGenericMethod($type).Invoke($null, @($script:noticeEar.GetNotificationsAsync([Windows.UI.Notifications.NotificationKinds]::Toast)))
    if (-not $task.Wait(1500)) { return $null }
    $apps = @(); $fresh = @()
    foreach ($n in $task.Result) {
        # Asking which app each is from takes its time: only of the new ones.
        if (-not $script:noticeSeen.Add("$($n.Id)")) { continue }
        $app = ''; try { $app = "$($n.AppInfo.DisplayInfo.DisplayName)" } catch { }
        if (-not $app) { continue }
        if ($apps -notcontains $app) { $apps += $app }
        if ($script:noticeFirst -or $wanted -notcontains $app) { continue }
        $texts = @(); try { $texts = @($n.Notification.Visual.GetBinding('ToastGeneric').GetTextElements() | ForEach-Object { "$($_.Text)".Trim() } | Where-Object { $_ }) } catch { }
        $aumid = ''; try { $aumid = "$($n.AppInfo.AppUserModelId)" } catch { }
        $who = if ($texts.Count) { $texts[0] } else { '' }; $text = if ($texts.Count -gt 1) { $texts[1..($texts.Count - 1)] -join "`n" } else { '' }
        $fresh += @{ id = "$($n.Id)"; app = $app; aumid = $aumid; who = $who; text = $text; time = $n.CreationTime.ToUnixTimeMilliseconds() }
    }
    if ($script:noticeSeen.Count -gt 2000) { $script:noticeSeen.Clear(); $script:noticeFirst = $true } else { $script:noticeFirst = $false }
    @{ access = $access; apps = @($apps | Select-Object -First 40); fresh = @($fresh | Select-Object -First 5) }
}

function Read-Snapshot {
    $script:round++
    $cores = $DpSys::Cores()
    $mem = $DpSys::Memory()
    if ($script:round % 3 -eq 1) { $script:procs = @(Read-Procs) }
    if ($script:round % 2 -eq 1) { $script:gpu = Read-Gpu }
    if ($script:round % 30 -eq 1) { $script:disks = @(Read-Disks) }
    $battery = $DpSys::Battery()
    $pct = 0; if ($cores.Count) { $pct = ($cores | Measure-Object -Average).Average }
    @{
        t = (& $nowMs); host = $env:COMPUTERNAME; os = $osName; uptime = $DpSys::Uptime()
        cpu = @{ name = $cpuName; pct = $pct; cores = @($cores | ForEach-Object { [Math]::Round($_) }); temp = $null }
        mem = @{ used = $mem[0]; total = $mem[1] }
        battery = $(if ($battery.Count) { @{ pct = $battery[0]; charging = $battery[1] -eq 1 } } else { $null })
        # PowerShell turns a list of one into a single item; @() keeps every list a list in the JSON.
        gpu = $script:gpu; disks = @($script:disks); net = (Read-Net); ping = $null; procs = @($script:procs)
        media = $(try { Read-Media } catch { $null }); weather = $null; audio = $(if ($native) { try { $script:audioError = $null; $DpNative::Read() } catch { $script:audioError = "$($_.Exception.Message)"; $null } }); obs = $null
        game = $(if ($native) { try { $DpPlay::Running() } catch { $null } }); discord = $(if ($native) { try { $DpPlay::DiscordInCall() } catch { $null } })
        call = $(if ($native) { try { $DpCalls::Now() } catch { $null } })
        ring = $(if ($native) { try { $DpRing::Now() } catch { $null } })
        levels = $(if ($native) { try { $DpPlay::Levels() } catch { $null } }); fps = $(if ($native) { try { $DpFrames::Now() } catch { $null } })
        watch = $(if ($native) { try { $DpWatch::Now($script:watchNet, $script:watchFiles) } catch { $null } })
        helperProblem = $(if ($nativeError) { $nativeError } elseif ($script:audioError) { $script:audioError } else { $null })
    }
}

# ---- Talking to the phone ----
function Send-Phone($path, $body, $timeout = 5000) {
    $DpLink::Post($path, (ConvertTo-Json $body -Compress -Depth 8), $timeout) | ConvertFrom-Json
}

$uiToken = -join ((1..16) | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256) })
$uiPort = $DpBridge::Start($uiToken)
$uiUrl = "http://127.0.0.1:$uiPort/open/$uiToken"
# The network cards in use, so the phone can wake this PC when it sleeps.
$cards = try { @([Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | Where-Object { "$($_.OperationalStatus)" -eq 'Up' -and "$($_.NetworkInterfaceType)" -match 'Ethernet|Wireless80211' -and @($_.GetIPProperties().GatewayAddresses).Count -gt 0 } |
    ForEach-Object { "$($_.GetPhysicalAddress())".ToLower() } | Where-Object { $_ -match '^[0-9a-f]{12}$' } | Select-Object -Unique -First 4) } catch { @() }
$hello = Send-Phone '/pc/hello' @{ wake = @($cards); host = $env:COMPUTERNAME; os = $osName; user = $env:USERNAME }
Write-Host ''
Write-Host "  @@MSG_CONNECTED@@" -ForegroundColor Green
Write-Host "  @@MSG_SETTINGS@@ $uiUrl"
Write-Host "  @@MSG_CLOSE@@"
Write-Host ''
# A remembered PC connects without a window: there is nothing to put away.
if (-not $dpQuiet) { $DpSys::Minimize() }

[void]$DpSys::Cores()
Start-Sleep -Milliseconds 300
$failedSince = $null
$fails = 0
$trouble = ''
$results = @()
$slow = @()
# Someone connected Claude Code before: its notices reach this window while it is open.
try {
    $claudeDir = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $HOME '.claude' }
    $claudeFile = Join-Path $claudeDir 'settings.json'
    if ((Test-Path -LiteralPath $claudeFile) -and [IO.File]::ReadAllText($claudeFile).Contains('phonedeck-hook.txt')) { $c = Get-Crew; [void]$c::Do('{"act":"resume"}') }
} catch { }
$DpLink::Beat($true)
try {
while ($true) {
    # Slow orders running beside the readings: their answers go back as soon as they are done.
    foreach ($w in @($slow)) {
        if ($w.handle.IsCompleted) {
            $out = try { @($w.ps.EndInvoke($w.handle))[0] } catch { $null }
            $w.ps.Dispose()
            $results += @{ id = $w.id; result = $(if ($out) { $out } else { @{ problem = 'failed' } }) }
            $slow = @($slow | Where-Object { $_ -ne $w })
        }
    }
    $began = $sent = [DateTime]::UtcNow
    $busy = $false
    try {
        $body = @{ snapshot = (Read-Snapshot); results = @($results) }
        if ($coverOut) { $body.cover = $coverOut }
        # Only when something changed since the phone last heard it.
        $crewNow = if ($script:DpCrew) { try { $script:DpCrew::State() } catch { '' } } else { '' }
        if ($crewNow -and $crewNow -cne $crewSent) { $body.crew = $crewNow }
        if ($noticeWanted.Count -and $round % 2 -eq 0) { try { $told = Read-Notices $noticeWanted; if ($told) { $body.notices = $told } } catch { } }
        elseif (-not $noticeWanted.Count) { $noticeFirst = $true }
        # What went wrong since the phone last heard from here, for its own record.
        if ($trouble) { $body.trouble = $trouble }
        $sent = [DateTime]::UtcNow
        $answer = Send-Phone '/pc/sync' $body 5000
        $failedSince = $null; $fails = 0; $trouble = ''
        $crewSent = $crewNow
        $results = @()
        $coverOut = $null
        $watchNet = [bool]$answer.watch.net; $watchFiles = [bool]$answer.watch.downloads; $noticeWanted = @($answer.watch.notices | Where-Object { $_ })
        foreach ($c in @($answer.commands)) {
            if ($c.type -eq 'bye') { Write-Host "  @@MSG_BYE@@"; return }
            if ($c.type -eq 'order' -and $c.order.do -eq 'claude') {
                $ps = [powershell]::Create()
                [void]$ps.AddScript($claudeScript)
                $slow += @{ id = $c.id; ps = $ps; handle = $ps.BeginInvoke() }
                continue
            }
            if ($c.type -eq 'order') {
                $r = try { Invoke-Order $c.order } catch { @{ ok = $false } }
                $results += @{ id = $c.id; result = $r }
                $busy = $true
            }
        }
    } catch {
        # The phone may be out of Wi-Fi for a moment; after an hour without it, the window closes the connection.
        if (-not $failedSince) { $failedSince = [DateTime]::UtcNow }
        elseif (([DateTime]::UtcNow - $failedSince).TotalSeconds -gt 3600) { Write-Host "  @@MSG_LOST@@" -ForegroundColor Yellow; return }
        if ($_.Exception.Message -match '\(401\)|\(403\)') { Write-Host "  @@MSG_LOST@@" -ForegroundColor Yellow; return }
        $why = $_.Exception; while ($why.InnerException -and -not ($why -is [Net.WebException])) { $why = $why.InnerException }
        $fails++
        if ($trouble.Length -lt 120) { $trouble += "$(if ($why -is [Net.WebException]) { $why.Status } else { $why.GetType().Name }) $([int]([DateTime]::UtcNow - $sent).TotalMilliseconds)ms; " }
        # A lone failure is a hiccup of the Wi-Fi: again at once, on a new connection.
        Start-Sleep -Milliseconds $(if ($fails -le 2) { 150 } else { 2000 })
        continue
    }
    # After an order the answer goes back at once, so the panel hears it right away.
    if ($busy) { continue }
    $left = 1000 - ([DateTime]::UtcNow - $began).TotalMilliseconds
    if ($left -gt 0) { Start-Sleep -Milliseconds ([int]$left) }
}
# However it ends (closed from the phone, connection lost, Ctrl+C), nothing Claude was doing goes on alone.
} finally { $DpLink::Beat($false); if ($script:DpCrew) { $script:DpCrew::Close() }; if ($DpCalls) { try { $DpCalls::Close() } catch { } }; if ($DpRing) { try { $DpRing::Loud() } catch { } } }
