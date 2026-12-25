# Phone Deck: waits, without a window, until this PC is asked for from the phone that remembers it. Then it opens the
# same connection the command opens. It only calls that phone, known by its certificate, and opens no port here.
# To take it away: delete the PC in the app, or delete this folder and "Phone Deck" from the Startup folder.
param([switch]$Connect, [switch]$Quiet)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$self = $MyInvocation.MyCommand.Path
$file = Join-Path $here 'phone.json'
function Read-Phone { [IO.File]::ReadAllText($file) | ConvertFrom-Json }
function Save-Phone($p) { [IO.File]::WriteAllText($file, (ConvertTo-Json $p -Compress)) }
try { $phone = Read-Phone } catch { return }

Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Threading;

public static class DpWait {
    public static int Status;

    // Null when nobody answers there, or it is not that phone.
    public static string Post(string host, int port, string pin, string key, string path, string body, int timeout) {
        Status = 0;
        try {
            // A phone that is not there is noticed at once, not after the long wait of a request.
            using (TcpClient t = new TcpClient()) {
                IAsyncResult r = t.BeginConnect(host, port, null, null);
                if (!r.AsyncWaitHandle.WaitOne(2000) || !t.Connected) return null;
            }
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            HttpWebRequest q = (HttpWebRequest)WebRequest.Create("https://" + host + ":" + port + path);
            q.Method = "POST";
            q.Proxy = null;
            q.KeepAlive = false;
            q.ContentType = "application/json; charset=utf-8";
            q.Timeout = q.ReadWriteTimeout = timeout;
            q.ServicePoint.Expect100Continue = false;
            q.Headers["X-DeskPilot-Key"] = key;
            q.ServerCertificateValidationCallback = delegate(object s, X509Certificate c, X509Chain chain, SslPolicyErrors e) {
                if (c == null) return false;
                using (SHA256 sha = SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(c.GetRawCertData())).Replace("-", "").ToLowerInvariant() == pin;
            };
            byte[] data = Encoding.UTF8.GetBytes(body);
            q.ContentLength = data.Length;
            using (Stream s = q.GetRequestStream()) s.Write(data, 0, data.Length);
            using (HttpWebResponse a = (HttpWebResponse)q.GetResponse())
            using (StreamReader rd = new StreamReader(a.GetResponseStream(), Encoding.UTF8)) { Status = (int)a.StatusCode; return rd.ReadToEnd(); }
        } catch (WebException e) {
            HttpWebResponse a = e.Response as HttpWebResponse;
            if (a != null) { Status = (int)a.StatusCode; a.Close(); }
            return null;
        } catch (Exception) { return null; }
    }

    // The phone may have another address now: it is asked for on every network this PC is on. Whoever answers still has to show its certificate.
    public static string Ask(string who, int port) {
        List<UdpClient> all = new List<UdpClient>();
        try {
            byte[] q = Encoding.ASCII.GetBytes("phonedeck? " + who);
            foreach (NetworkInterface n in NetworkInterface.GetAllNetworkInterfaces()) {
                if (n.OperationalStatus != OperationalStatus.Up || n.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
                foreach (UnicastIPAddressInformation a in n.GetIPProperties().UnicastAddresses) {
                    if (a.Address.AddressFamily != AddressFamily.InterNetwork) continue;
                    try {
                        byte[] ip = a.Address.GetAddressBytes(), mask = a.IPv4Mask.GetAddressBytes();
                        for (int i = 0; i < 4; i++) ip[i] |= (byte)~mask[i];
                        UdpClient u = new UdpClient(new IPEndPoint(a.Address, 0));
                        all.Add(u);
                        u.EnableBroadcast = true;
                        u.Send(q, q.Length, new IPEndPoint(new IPAddress(ip), port));
                    } catch (Exception) { }
                }
            }
            for (int k = 0; k < 16; k++) {
                Thread.Sleep(60);
                foreach (UdpClient u in all) try {
                    if (u.Available == 0) continue;
                    IPEndPoint from = new IPEndPoint(IPAddress.Any, 0);
                    if (Encoding.ASCII.GetString(u.Receive(ref from)) == "phonedeck! " + who) return from.Address.ToString();
                } catch (Exception) { }
            }
        } catch (Exception) { } finally { foreach (UdpClient u in all) u.Close(); }
        return "";
    }
}
"@

# Through conhost, so no window shows also where Windows Terminal opens the consoles. It is ended from the phone.
function Start-Connection {
    Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\conhost.exe') -WindowStyle Hidden -PassThru -ArgumentList "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$self`" -Connect -Quiet"
}

if ($Connect) {
    # Asked by a starter from before, which opens a window: it goes on without one.
    if (-not $Quiet) { [void](Start-Connection); return }
    $dpQuiet = $true
    $script = [DpWait]::Post($phone.host, $phone.port, $phone.pin, $phone.key, '/pc/script', '{}', 15000)
    if ($script) { Invoke-Expression $script }
    return
}

function Remove-Self {
    if ($phone.link) { Remove-Item -LiteralPath $phone.link -Force -ErrorAction SilentlyContinue }
    foreach ($f in $file, $self) { Remove-Item -LiteralPath $f -Force -ErrorAction SilentlyContinue }
    # Only when nothing else is inside.
    try { [IO.Directory]::Delete($here) } catch { }
}

# One at a time, however it was started.
$mine = $false
$mutex = New-Object Threading.Mutex($true, "Local\PhoneDeck-$(Split-Path -Leaf $here)", [ref]$mine)
if (-not $mine) { return }
$missed = 0
while ($true) {
    # Written again when the PC is remembered again.
    try { $phone = Read-Phone } catch { break }
    $answer = [DpWait]::Post($phone.host, $phone.port, $phone.pin, $phone.key, '/pc/wait', '{}', 40000)
    $now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
    if ($answer) {
        $missed = 0
        if ($now - [int64]$phone.seen -gt 86400) { $phone.seen = $now; Save-Phone $phone }
        if (($answer | ConvertFrom-Json).do -eq 'go') {
            $p = Start-Connection
            $p.WaitForExit()
        }
        Start-Sleep -Milliseconds 300
        continue
    }
    if ([DpWait]::Status -eq 401) {
        # That phone does not remember this PC any more.
        $key = $phone.key
        try { $phone = Read-Phone } catch { break }
        if ($phone.key -eq $key) { Remove-Self; break }
        continue
    }
    # Three months without the phone: it is not coming back.
    if ($now - [int64]$phone.seen -gt 90 * 86400) { Remove-Self; break }
    if ($missed++ % 5 -eq 0) {
        $new = [DpWait]::Ask($phone.pin.Substring(0, 16), $phone.port + 2)
        if ($new -and $new -ne $phone.host) { $phone.host = $new; Save-Phone $phone; continue }
    }
    Start-Sleep -Seconds 4
}
