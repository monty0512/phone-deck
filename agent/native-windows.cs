// Windows only offers volumes and app icons through these COM interfaces. Unused methods keep
// their place as _N, because COM finds each method by its position.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;

namespace DeskPilot {
  /// The volume Spotify has inside its own window, apart from the one Windows gives it: what moves is its own bar. Asked of the window in
  /// another thread, so one that takes long to answer does not hold the rest; without a window there is none.
  static class OwnBar {
    public const string App = "spotify";
    static readonly System.Text.RegularExpressions.Regex Named = new System.Text.RegularExpressions.Regex("vol[uy]m|lautst|geluid|g\u0142o\u015b|\u0433\u0440\u043e\u043c|\u97f3\u91cf|\ubcfc\ub968", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
    static readonly object one = new object();
    static System.Windows.Automation.RangeValuePattern bar;
    static int value = -1, busy;
    static DateTime seen, looked;

    public static Hashtable Read() {
      if (System.Threading.Interlocked.Exchange(ref busy, 1) == 0)
        System.Threading.ThreadPool.QueueUserWorkItem(_ => { try { lock (one) Look(); } catch { } finally { busy = 0; } });
      return value >= 0 && (DateTime.UtcNow - seen).TotalSeconds < 6 ? new Hashtable { { "id", App }, { "volume", value } } : null;
    }
    public static bool Set(int volume) {
      var done = new System.Threading.ManualResetEvent(false); var ok = false;
      System.Threading.ThreadPool.QueueUserWorkItem(_ => {
        try {
          lock (one) {
            if (!Look()) return;
            var c = bar.Current;
            if (c.IsReadOnly) return;
            bar.SetValue(c.Minimum + (c.Maximum - c.Minimum) * volume / 100);
            value = volume; seen = DateTime.UtcNow; ok = true;
          }
        } catch { } finally { done.Set(); }
      });
      return done.WaitOne(2500) && ok;
    }
    static bool Look() {
      if (bar != null) try { return Keep(); } catch { bar = null; value = -1; }
      // Looking for it reads the whole window: not every second when it is not there.
      if ((DateTime.UtcNow - looked).TotalSeconds < 5) return false;
      looked = DateTime.UtcNow;
      foreach (var p in Process.GetProcessesByName(App)) using (p) {
        if (p.MainWindowHandle == IntPtr.Zero) continue;
        var window = System.Windows.Automation.AutomationElement.FromHandle(p.MainWindowHandle);
        foreach (System.Windows.Automation.AutomationElement e in window.FindAll(System.Windows.Automation.TreeScope.Descendants,
          new System.Windows.Automation.PropertyCondition(System.Windows.Automation.AutomationElement.ControlTypeProperty, System.Windows.Automation.ControlType.Slider))) {
          object o;
          if (!Named.IsMatch(e.Current.Name ?? "") || !e.TryGetCurrentPattern(System.Windows.Automation.RangeValuePattern.Pattern, out o)) continue;
          bar = (System.Windows.Automation.RangeValuePattern)o;
          return Keep();
        }
      }
      return false;
    }
    static bool Keep() {
      var c = bar.Current;
      if (!(c.Maximum > c.Minimum)) { bar = null; value = -1; return false; }
      value = (int)Math.Round((c.Value - c.Minimum) / (c.Maximum - c.Minimum) * 100); seen = DateTime.UtcNow;
      return true;
    }
  }

  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class DeviceEnumerator { }
  [ComImport, Guid("870af99c-171d-4f9e-af0d-e63df40c2bc9")] class PolicyConfigClient { }

  [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDeviceEnumerator {
    [PreserveSig] int EnumAudioEndpoints(int flow, int states, out IDeviceCollection devices);
    [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IDevice device);
  }
  [ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDeviceCollection {
    [PreserveSig] int GetCount(out int count);
    [PreserveSig] int Item(int index, out IDevice device);
  }
  [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDevice {
    [PreserveSig] int Activate(ref Guid id, int context, IntPtr options, [MarshalAs(UnmanagedType.IUnknown)] out object result);
    [PreserveSig] int OpenPropertyStore(int access, out IPropertyStore store);
    [PreserveSig] int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
  }
  [ComImport, Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioClient {
    [PreserveSig] int Initialize(int shareMode, int streamFlags, long bufferDuration, long periodicity, IntPtr format, IntPtr session);
    [PreserveSig] int GetBufferSize(out uint frames);
    [PreserveSig] int GetStreamLatency(out long latency);
    [PreserveSig] int GetCurrentPadding(out uint frames);
    [PreserveSig] int IsFormatSupported(int shareMode, IntPtr format, out IntPtr closest);
    [PreserveSig] int GetMixFormat(out IntPtr format);
    [PreserveSig] int GetDevicePeriod(out long normal, out long least);
    [PreserveSig] int Start();
    [PreserveSig] int Stop();
    [PreserveSig] int Reset();
    [PreserveSig] int SetEventHandle(IntPtr handle);
    [PreserveSig] int GetService(ref Guid id, [MarshalAs(UnmanagedType.IUnknown)] out object service);
  }
  [ComImport, Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioCaptureClient {
    [PreserveSig] int GetBuffer(out IntPtr data, out uint frames, out uint flags, out ulong position, out ulong counter);
    [PreserveSig] int ReleaseBuffer(uint frames);
    [PreserveSig] int GetNextPacketSize(out uint frames);
  }
  [StructLayout(LayoutKind.Sequential)] struct PropertyKey { public Guid Id; public int Pid; }
  [StructLayout(LayoutKind.Sequential)] struct PropVariant { public ushort Type, A, B, C; public IntPtr Value, Extra; }
  [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IPropertyStore {
    void _1(); void _2();
    [PreserveSig] int GetValue(ref PropertyKey key, out PropVariant value);
  }
  [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IEndpointVolume {
    void _1(); void _2(); void _3(); void _4();
    [PreserveSig] int SetLevel(float level, ref Guid context);
    void _6();
    [PreserveSig] int GetLevel(out float level);
    void _8(); void _9(); void _10(); void _11();
    [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid context);
    [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
  }
  [ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface ISessionManager {
    void _1(); void _2();
    [PreserveSig] int GetSessionEnumerator(out ISessionEnumerator sessions);
  }
  [ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface ISessionEnumerator {
    [PreserveSig] int GetCount(out int count);
    [PreserveSig] int GetSession(int index, [MarshalAs(UnmanagedType.IUnknown)] out object session);
  }
  [ComImport, Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface ISession {
    [PreserveSig] int GetState(out int state);
    void _2(); void _3(); void _4(); void _5(); void _6(); void _7(); void _8(); void _9(); void _10(); void _11();
    [PreserveSig] int GetProcessId(out int pid);
  }
  [ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface ISimpleVolume {
    [PreserveSig] int SetLevel(float level, ref Guid context);
    [PreserveSig] int GetLevel(out float level);
    [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid context);
    [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
  }
  [ComImport, Guid("F8679F50-850A-41CF-9C72-430F290290C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IPolicyConfig {
    void _1(); void _2(); void _3(); void _4(); void _5(); void _6(); void _7(); void _8(); void _9(); void _10();
    [PreserveSig] int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int role);
  }

  [StructLayout(LayoutKind.Sequential)] struct KeyInput { public ushort Key, Scan; public uint Flags, Time; public IntPtr Extra; }
  // The padding makes room for the mouse variant, which sets the size Windows expects.
  [StructLayout(LayoutKind.Sequential)] struct Input { public uint Type; public KeyInput Key; public long Padding; }

  [StructLayout(LayoutKind.Sequential)] struct NativeSize { public int X, Y; }
  [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IShellItemImageFactory { [PreserveSig] int GetImage(NativeSize size, int flags, out IntPtr bitmap); }

  public static class Native {
    [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
    static extern void SHCreateItemFromParsingName(string path, IntPtr bind, [MarshalAs(UnmanagedType.LPStruct)] Guid iid, out IShellItemImageFactory item);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr handle);

    /// The icon Windows shows for an app or a file, as a PNG in base64, or null.
    public static string Icon(string target, int size) {
      IShellItemImageFactory item;
      try { SHCreateItemFromParsingName(target, IntPtr.Zero, typeof(IShellItemImageFactory).GUID, out item); } catch { return null; }
      IntPtr handle;
      // 5: only the icon, never a preview of the file, and bigger is fine.
      if (item.GetImage(new NativeSize { X = size, Y = size }, 5, out handle) != 0) return null;
      try {
        using (var raw = Image.FromHbitmap(handle)) {
          // FromHbitmap keeps the transparency bytes but marks them unused; reading them again restores it.
          var bits = raw.LockBits(new Rectangle(0, 0, raw.Width, raw.Height), ImageLockMode.ReadOnly, raw.PixelFormat);
          try {
            using (var clear = new Bitmap(bits.Width, bits.Height, bits.Stride, PixelFormat.Format32bppPArgb, bits.Scan0))
            using (var png = new MemoryStream()) { clear.Save(png, ImageFormat.Png); return Convert.ToBase64String(png.ToArray()); }
          } finally { raw.UnlockBits(bits); }
        }
      } finally { DeleteObject(handle); }
    }

    const int Output = 0, Microphone = 1, ActiveDevices = 1, AllContexts = 23, Expired = 2;
    static Guid none = Guid.Empty;
    // Made when first needed, and again after a failure: a failure in a static initializer would break the whole
    // class until PowerShell is closed (an audio device that is changing at that moment is enough).
    // Made from the class id, not as "new DeviceEnumerator()": when the command is pasted twice in one PowerShell window
    // an earlier copy of this helper is still loaded, Windows hands back the object it already made, typed by that copy,
    // and casting it to this copy's class fails. Asked for by its interface only, any copy works.
    static object Make(string clsid) { return Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid(clsid))); }
    static IDeviceEnumerator made;
    static IDeviceEnumerator devices { get { if (made == null) made = (IDeviceEnumerator)Make("BCDE0395-E52F-467C-8E3D-C4579291692E"); return made; } }
    static readonly Dictionary<int, string[]> names = new Dictionary<int, string[]>();

    static IDevice Default(int flow) { IDevice d; return devices.GetDefaultAudioEndpoint(flow, 0, out d) == 0 ? d : null; }
    static T Open<T>(IDevice device) where T : class {
      if (device == null) return null;
      var id = typeof(T).GUID; object o;
      return device.Activate(ref id, AllContexts, IntPtr.Zero, out o) == 0 ? (T)o : null;
    }
    static string Id(IDevice device) { string id = ""; if (device != null) device.GetId(out id); return id; }
    static string Name(IDevice device) {
      IPropertyStore store; PropVariant value;
      var key = new PropertyKey { Id = new Guid("A45C254E-DF1C-4EFD-8020-67D146A850E0"), Pid = 14 };
      if (device.OpenPropertyStore(0, out store) != 0 || store.GetValue(ref key, out value) != 0 || value.Type != 31) return "";
      var text = Marshal.PtrToStringUni(value.Value);
      Marshal.FreeCoTaskMem(value.Value);
      return text;
    }
    static IEnumerable<IDevice> Outputs() { return Devices(Output); }
    static IEnumerable<IDevice> Devices(int flow) {
      IDeviceCollection all; int count;
      if (devices.EnumAudioEndpoints(flow, ActiveDevices, out all) != 0 || all.GetCount(out count) != 0) yield break;
      for (int i = 0; i < count; i++) { IDevice d; if (all.Item(i, out d) == 0) yield return d; }
    }

    /// Program name and the name people know it by. The first is null once it has closed.
    static string[] Program(int pid) {
      try {
        using (var p = Process.GetProcessById(pid)) {
          string[] known;
          if (names.TryGetValue(pid, out known) && known[0] == p.ProcessName.ToLowerInvariant()) return known;
          var title = p.ProcessName;
          try { var d = p.MainModule.FileVersionInfo.FileDescription; if (!string.IsNullOrWhiteSpace(d)) title = d.Trim(); } catch { }
          return names[pid] = new[] { p.ProcessName.ToLowerInvariant(), title };
        }
      } catch { return new string[] { null, null }; }
    }
    static IEnumerable<KeyValuePair<string[], ISimpleVolume>> Sessions() {
      foreach (var device in Outputs()) {
        var manager = Open<ISessionManager>(device); ISessionEnumerator list; int count;
        if (manager == null || manager.GetSessionEnumerator(out list) != 0 || list.GetCount(out count) != 0) continue;
        for (int i = 0; i < count; i++) {
          object o; int state, pid;
          if (list.GetSession(i, out o) != 0) continue;
          var session = (ISession)o;
          // Process 0 is the system's own sounds.
          if (session.GetState(out state) != 0 || state == Expired || session.GetProcessId(out pid) < 0 || pid == 0) continue;
          var program = Program(pid);
          if (program[0] != null) yield return new KeyValuePair<string[], ISimpleVolume>(program, (ISimpleVolume)o);
        }
      }
    }

    static Hashtable Endpoint(int flow) {
      var v = Open<IEndpointVolume>(Default(flow)); float level; bool muted;
      if (v == null || v.GetLevel(out level) != 0 || v.GetMute(out muted) != 0) return null;
      return new Hashtable { { "volume", (int)Math.Round(level * 100) }, { "muted", muted } };
    }
    public static Hashtable Read() {
      try { return ReadNow(); }
      catch { made = null; return ReadNow(); }
    }
    static Hashtable ReadNow() {
      var apps = new Dictionary<string, Hashtable>();
      foreach (var s in Sessions()) {
        float level; bool muted;
        if (apps.ContainsKey(s.Key[0]) || s.Value.GetLevel(out level) != 0 || s.Value.GetMute(out muted) != 0) continue;
        apps[s.Key[0]] = new Hashtable { { "id", s.Key[0] }, { "name", s.Key[1] }, { "volume", (int)Math.Round(level * 100) }, { "muted", muted } };
      }
      return new Hashtable { { "master", Endpoint(Output) }, { "mic", Endpoint(Microphone) }, { "apps", new ArrayList(apps.Values) }, { "outputs", Listed(Output) }, { "mics", Listed(Microphone) }, { "player", apps.ContainsKey(OwnBar.App) ? OwnBar.Read() : null } };
    }
    static ArrayList Listed(int flow) {
      var current = Id(Default(flow));
      var list = new ArrayList();
      foreach (var d in Devices(flow)) list.Add(new Hashtable { { "id", Id(d) }, { "name", Name(d) }, { "current", Id(d) == current } });
      return list;
    }

    /// volume: -1 leaves it. mute: 0 no, 1 yes, 2 the opposite of now, -1 leaves it.
    public static bool Set(string kind, string app, int volume, int mute) {
      bool muted;
      if (kind == "player") return volume >= 0 && OwnBar.Set(volume);
      if (kind != "app") {
        var v = Open<IEndpointVolume>(Default(kind == "mic" ? Microphone : Output));
        if (v == null) return false;
        if (mute == 2) { v.GetMute(out muted); mute = muted ? 0 : 1; }
        return (volume < 0 || v.SetLevel(volume / 100f, ref none) == 0) && (mute < 0 || v.SetMute(mute == 1, ref none) >= 0);
      }
      var found = false;
      foreach (var s in Sessions()) {
        if (s.Key[0] != app) continue;
        // An app can have several sessions: the first decides for all of them.
        if (mute == 2) { s.Value.GetMute(out muted); mute = muted ? 0 : 1; }
        if (volume >= 0) s.Value.SetLevel(volume / 100f, ref none);
        if (mute >= 0) s.Value.SetMute(mute == 1, ref none);
        found = true;
      }
      return found;
    }
    public static bool SetOutput(string id) { return Choose(Output, id); }
    /// Also the one for calls: an app told to use the usual microphone changes in the middle of one.
    public static bool SetInput(string id) { return Choose(Microphone, id); }
    static bool Choose(int flow, string id) {
      var known = false;
      foreach (var d in Devices(flow)) if (Id(d) == id) known = true;
      if (!known) return false;
      var policy = (IPolicyConfig)Make("870af99c-171d-4f9e-af0d-e63df40c2bc9");
      for (int role = 0; role < 3; role++) if (policy.SetDefaultEndpoint(id, role) != 0) return false;
      return true;
    }

    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint count, Input[] inputs, int size);
    /// Writes as a keyboard would, whatever its language and without the clipboard.
    internal static bool Write(string text) {
      for (int from = 0; from < text.Length; from += 32) {
        int n = Math.Min(32, text.Length - from);
        var list = new Input[n * 2];
        for (int i = 0; i < n; i++) {
          list[i * 2] = new Input { Type = 1, Key = new KeyInput { Scan = text[from + i], Flags = 4 } };
          list[i * 2 + 1] = new Input { Type = 1, Key = new KeyInput { Scan = text[from + i], Flags = 6 } };
        }
        if (SendInput((uint)list.Length, list, Marshal.SizeOf(typeof(Input))) != list.Length) return false;
        System.Threading.Thread.Sleep(8);
      }
      return true;
    }
    /// Presses the keys in order and releases them in reverse.
    public static bool Press(int[] keys) {
      var list = new Input[keys.Length * 2];
      for (int i = 0; i < keys.Length; i++) {
        uint extended = keys[i] >= 0x21 && keys[i] <= 0x2E || keys[i] == 0x5B ? 1u : 0u;
        var key = new KeyInput { Key = (ushort)keys[i], Flags = extended };
        list[i] = new Input { Type = 1, Key = key };
        key.Flags |= 2;
        list[list.Length - 1 - i] = new Input { Type = 1, Key = key };
      }
      return SendInput((uint)list.Length, list, Marshal.SizeOf(typeof(Input))) == list.Length;
    }
  }
  /// The apps with a window on the taskbar, and closing them the way their own X does.
  public static class Apps {
    delegate bool EnumProc(IntPtr hwnd, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc callback, IntPtr data);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr hwnd, uint cmd);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr hwnd, int index);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd, System.Text.StringBuilder text, int max);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr hwnd, System.Text.StringBuilder text, int max);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
    [DllImport("user32.dll")] static extern bool IsHungAppWindow(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr hwnd, uint msg, IntPtr w, IntPtr l);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr hwnd, int attribute, out int value, int size);

    internal struct Found { public IntPtr Hwnd; public uint Pid; public string Title; }

    /// Windows a person would call an app: visible, not owned by another, not a tool strip, not hidden by Windows itself.
    internal static List<Found> Windows() {
      var list = new List<Found>();
      uint self = (uint)Process.GetCurrentProcess().Id;
      EnumWindows((hwnd, data) => {
        if (!IsWindowVisible(hwnd) || GetWindow(hwnd, 4) != IntPtr.Zero) return true;
        if ((GetWindowLong(hwnd, -20) & 0x80) != 0) return true;
        int cloaked;
        if (DwmGetWindowAttribute(hwnd, 14, out cloaked, 4) == 0 && cloaked != 0) return true;
        var title = new System.Text.StringBuilder(256);
        if (GetWindowText(hwnd, title, 256) == 0) return true;
        var kind = new System.Text.StringBuilder(64);
        GetClassName(hwnd, kind, 64);
        var k = kind.ToString();
        if (k == "Progman" || k == "WorkerW" || k == "Shell_TrayWnd" || k == "Shell_SecondaryTrayWnd") return true;
        uint pid;
        GetWindowThreadProcessId(hwnd, out pid);
        if (pid == 0 || pid == self) return true;
        list.Add(new Found { Hwnd = hwnd, Pid = pid, Title = title.ToString() });
        return true;
      }, IntPtr.Zero);
      return list;
    }

    public static ArrayList List() {
      var byPid = new Dictionary<uint, Hashtable>();
      var order = new ArrayList();
      foreach (var w in Windows()) {
        Hashtable app;
        if (!byPid.TryGetValue(w.Pid, out app)) {
          string name = "", file = "";
          long started = 0;
          try {
            using (var p = Process.GetProcessById((int)w.Pid)) {
              name = p.ProcessName;
              started = (long)(p.StartTime.ToUniversalTime() - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds;
              try {
                file = p.MainModule.FileName;
                var about = FileVersionInfo.GetVersionInfo(file).FileDescription;
                if (!string.IsNullOrWhiteSpace(about)) name = about.Trim();
              } catch { }
            }
          } catch { continue; }
          // Store apps all run inside one host; their own window title is their name.
          if (name == "ApplicationFrameHost" || name == "Application Frame Host") name = w.Title;
          app = new Hashtable { { "pid", (int)w.Pid }, { "started", started }, { "name", name }, { "title", w.Title }, { "file", file }, { "windows", 0 }, { "hung", false } };
          byPid[w.Pid] = app;
          order.Add(app);
        }
        app["windows"] = (int)app["windows"] + 1;
        if (IsHungAppWindow(w.Hwnd)) app["hung"] = true;
      }
      return order;
    }

    /// Asks every window of the app to close, as if its X was clicked. The app may ask to save first.
    public static int Close(int pid) {
      int asked = 0;
      foreach (var w in Windows()) if (w.Pid == pid && PostMessage(w.Hwnd, 0x0010, IntPtr.Zero, IntPtr.Zero)) asked++;
      return asked;
    }
  }

  /// Opens a chat in a chat app the way a person would, with the app's own search, and types an answer into it.
  public static class Chat {
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hwnd, int cmd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd, System.Text.StringBuilder text, int max);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);

    [DllImport("user32.dll")] static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);

    static IntPtr Find(string[] procs) {
      // The program's own main window first; Electron apps keep pop-ups and helpers beside it.
      foreach (var name in procs) {
        foreach (var p in Process.GetProcessesByName(name)) {
          using (p) { try { var h = p.MainWindowHandle; if (h != IntPtr.Zero && IsWindowVisible(h)) return h; } catch { } }
        }
      }
      foreach (var w in Apps.Windows()) {
        try { using (var p = Process.GetProcessById((int)w.Pid)) foreach (var name in procs) if (string.Equals(p.ProcessName, name, StringComparison.OrdinalIgnoreCase)) return w.Hwnd; } catch { }
      }
      return IntPtr.Zero;
    }

    static string Title(IntPtr hwnd) { var t = new System.Text.StringBuilder(512); GetWindowText(hwnd, t, 512); return t.ToString(); }

    /// The app's window is in front, or one of its own (a pop-up of the same program) is.
    internal static bool InFront(IntPtr hwnd) {
      var front = GetForegroundWindow();
      if (front == hwnd) return true;
      uint a, b;
      GetWindowThreadProcessId(front, out a);
      GetWindowThreadProcessId(hwnd, out b);
      return a != 0 && a == b;
    }

    [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool attach);
    [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
    [DllImport("user32.dll")] static extern void SwitchToThisWindow(IntPtr hwnd, bool alt);

    static bool Wait(IntPtr hwnd) {
      for (int i = 0; i < 8 && !InFront(hwnd); i++) System.Threading.Thread.Sleep(100);
      return InFront(hwnd);
    }

    /// Windows keeps a background program from taking the front; these are the ways it still allows, mildest first.
    internal static bool Focus(IntPtr hwnd) {
      if (IsIconic(hwnd)) ShowWindow(hwnd, 9);
      keybd_event(0x12, 0, 0, UIntPtr.Zero);
      keybd_event(0x12, 0, 2, UIntPtr.Zero);
      SetForegroundWindow(hwnd);
      if (Wait(hwnd)) return true;
      uint none, front = GetWindowThreadProcessId(GetForegroundWindow(), out none), self = GetCurrentThreadId();
      AttachThreadInput(self, front, true);
      BringWindowToTop(hwnd);
      SetForegroundWindow(hwnd);
      AttachThreadInput(self, front, false);
      if (Wait(hwnd)) return true;
      SwitchToThisWindow(hwnd, true);
      return Wait(hwnd);
    }

    static string saved;

    static void Paste(string text) {
      System.Windows.Forms.Clipboard.SetText(text);
      Native.Press(new[] { 0x11, 0x56 });
    }

    public static Hashtable Open(string[] procs, string launch, int[] search, int[] pick, int wait, string query) {
      var hwnd = Find(procs);
      if (hwnd == IntPtr.Zero && launch != "") {
        // Kept in the tray: starting it again brings its window back.
        try { Process.Start(new ProcessStartInfo(launch) { UseShellExecute = true }); } catch { }
        for (int i = 0; i < 40 && hwnd == IntPtr.Zero; i++) { System.Threading.Thread.Sleep(250); hwnd = Find(procs); }
        System.Threading.Thread.Sleep(800);
      }
      if (hwnd == IntPtr.Zero) return new Hashtable { { "result", "no-app" } };
      if (!Focus(hwnd)) return new Hashtable { { "result", "no-focus" } };
      saved = null;
      try { if (System.Windows.Forms.Clipboard.ContainsText()) saved = System.Windows.Forms.Clipboard.GetText(); } catch { }
      Native.Press(new[] { 0x1B });
      System.Threading.Thread.Sleep(150);
      Native.Press(search);
      System.Threading.Thread.Sleep(600);
      Paste(query);
      System.Threading.Thread.Sleep(wait);
      foreach (var k in pick) { Native.Press(new[] { k }); System.Threading.Thread.Sleep(250); }
      System.Threading.Thread.Sleep(1300);
      if (!InFront(hwnd)) return new Hashtable { { "result", "no-focus" } };
      return new Hashtable { { "result", "ok" }, { "title", Title(GetForegroundWindow()) }, { "window", hwnd.ToInt64() } };
    }

    /// Pastes the answer where the app left the cursor, and presses Enter only when told to.
    public static string Type(long window, string text, bool send) {
      var hwnd = new IntPtr(window);
      if (!InFront(hwnd) && !Focus(hwnd)) return "no-focus";
      Paste(text);
      System.Threading.Thread.Sleep(300);
      // Left unsent, the answer stays on the clipboard too; sent, the clipboard gets back what it had.
      if (!send) return "typed";
      Native.Press(new[] { 0x0D });
      System.Threading.Thread.Sleep(300);
      try { if (saved != null) System.Windows.Forms.Clipboard.SetText(saved); } catch { }
      return "sent";
    }

    // ---- Answering a message, by the name Windows gives the app and the first line of its notice ----

    /// "teams", "slack", "whatsapp", "discord" or null; shared/notices.ts chatApp says the same to the panel.
    public static string AppOf(string name) {
      var p = Plain(name);
      if (p == "teams" || p.StartsWith("microsoft teams")) return "teams";
      if (p == "slack" || p == "discord") return p;
      return p.StartsWith("whatsapp") ? "whatsapp" : null;
    }
    static string Plain(string s) {
      var b = new System.Text.StringBuilder();
      foreach (var c in (s ?? "").Normalize(System.Text.NormalizationForm.FormD)) if (System.Globalization.CharUnicodeInfo.GetUnicodeCategory(c) != System.Globalization.UnicodeCategory.NonSpacingMark) b.Append(char.ToLowerInvariant(c));
      return System.Text.RegularExpressions.Regex.Replace(b.ToString(), @"\s+", " ").Trim();
    }
    /// What to look for in the app's own search. Discord writes "Name (#channel, Server)" and Slack "Name in #channel": the channel is the chat then.
    public static string ChatOf(string app, string who) {
      var w = who.Trim();
      var m = app == "discord" ? System.Text.RegularExpressions.Regex.Match(w, @"\(#([^,)]+)(?:,[^)]*)?\)\s*$") : app == "slack" ? System.Text.RegularExpressions.Regex.Match(w, @"(?:\bin |^)#([\w-]+)", System.Text.RegularExpressions.RegexOptions.IgnoreCase) : null;
      if (m != null && m.Success) return "#" + m.Groups[1].Value.Trim();
      return System.Text.RegularExpressions.Regex.Replace(w, @"\s*\([^)]*\)\s*$", "").Trim();
    }
    /// The open chat's name has to be in the window's title before anything is sent.
    public static bool Confirms(string title, string chat) { var c = Plain(chat.TrimStart('#')); return c.Length >= 2 && Plain(title).Contains(c); }

    static readonly Dictionary<string, string[]> programs = new Dictionary<string, string[]> {
      { "teams", new[] { "ms-teams", "Teams" } }, { "slack", new[] { "slack" } }, { "discord", new[] { "Discord" } }, { "whatsapp", new[] { "WhatsApp", "WhatsApp.Root" } } };
    static string Start(string aumid) { return System.Text.RegularExpressions.Regex.IsMatch(aumid ?? "", @"^[\w.!{}\\-]+$") ? "shell:AppsFolder\\" + aumid : ""; }

    /// Opens the chat the notice came from and types the answer; it is sent only when the window shows that chat.
    public static Hashtable Reply(string name, string aumid, string who, string text) {
      var app = AppOf(name);
      if (app == null || who.Trim() == "") return new Hashtable { { "result", "gone" } };
      var chat = ChatOf(app, who);
      var search = app == "teams" ? new[] { 0x11, 0x45 } : app == "whatsapp" ? new[] { 0x11, 0x46 } : new[] { 0x11, 0x4B };
      var pick = app == "teams" || app == "whatsapp" ? new[] { 0x28, 0x0D } : new[] { 0x0D };
      var open = Open(programs[app], Start(aumid), search, pick, app == "teams" ? 1800 : app == "discord" ? 900 : 1200, chat);
      if ((string)open["result"] != "ok") return new Hashtable { { "result", open["result"] }, { "chat", chat } };
      return new Hashtable { { "result", Type((long)open["window"], text, Confirms((string)open["title"], chat)) }, { "chat", chat } };
    }

    /// Brings the app to the front, starting it when it is only in the tray.
    public static bool Show(string name, string aumid) {
      var app = AppOf(name);
      if (app == null) return false;
      var hwnd = Find(programs[app]);
      if (hwnd != IntPtr.Zero) return Focus(hwnd);
      if (Start(aumid) == "") return false;
      try { Process.Start(new ProcessStartInfo(Start(aumid)) { UseShellExecute = true }); return true; } catch { return false; }
    }
  }

  /**
   * A call that is coming in. Windows has no list of them: what gives one away is a small window of a chat app, or
   * a notification on screen, with a button to accept beside one to decline. The same buttons answer it.
   */
  public static class Ring {
    delegate bool EnumProc(IntPtr hwnd, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc callback, IntPtr data);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr hwnd, int attribute, out int value, int size);

    const string Shell = "shell";
    static readonly Dictionary<string, string> programs = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
      { "ms-teams", "Microsoft Teams" }, { "teams", "Microsoft Teams" }, { "whatsapp", "WhatsApp" }, { "whatsapp.root", "WhatsApp" }, { "discord", "Discord" }, { "slack", "Slack" }, { "zoom", "Zoom" }, { "phoneexperiencehost", "Phone Link" },
      { "shellexperiencehost", Shell }, { "shellhost", Shell } };
    static System.Text.RegularExpressions.Regex Words(string s) { return new System.Text.RegularExpressions.Regex(s, System.Text.RegularExpressions.RegexOptions.IgnoreCase); }
    static readonly System.Text.RegularExpressions.Regex yes = Words(@"^(accept|answer|aceptar|contestar|responder|atender)\b"), no = Words(@"^(decline|reject|ignore|rechazar|declinar|ignorar)\b"), sound = Words(@"audio|voice|voz"), camera = Words(@"video|vídeo|camera|cámara"),
      about = Words(@"\b(incoming|calling|call|llamada|videollamada|llamando|entrante)\b"), known = Words(@"\b(microsoft teams|whatsapp|discord|slack|zoom|phone link|enlace móvil)\b");

    // When each window was first seen: one that has been open for a while is not a call coming in.
    static readonly Dictionary<IntPtr, DateTime> met = new Dictionary<IntPtr, DateTime>();
    static readonly object turn = new object();
    static volatile bool looking;
    static bool begun;
    static Hashtable now;
    static IntPtr ringing;
    static List<string> hushed;

    /// The call coming in, or null. The looking goes on beside: a slow window never holds the readings.
    public static Hashtable Now() {
      if (!looking) {
        looking = true;
        var t = new System.Threading.Thread(() => { try { Look(); } catch { } finally { looking = false; } }) { IsBackground = true };
        t.SetApartmentState(System.Threading.ApartmentState.MTA);
        t.Start();
      }
      lock (turn) return now;
    }

    static void Look() {
      var there = new List<KeyValuePair<IntPtr, string>>();
      var names = new Dictionary<uint, string>();
      EnumWindows((hwnd, data) => {
        int cloaked; uint pid; string name;
        if (!IsWindowVisible(hwnd) || (DwmGetWindowAttribute(hwnd, 14, out cloaked, 4) == 0 && cloaked != 0)) return true;
        GetWindowThreadProcessId(hwnd, out pid);
        if (!names.TryGetValue(pid, out name)) { try { using (var p = Process.GetProcessById((int)pid)) name = p.ProcessName; } catch { name = ""; } names[pid] = name; }
        string app;
        if (programs.TryGetValue(name, out app)) there.Add(new KeyValuePair<IntPtr, string>(hwnd, app));
        return true;
      }, IntPtr.Zero);
      var at = DateTime.UtcNow;
      foreach (var gone in new List<IntPtr>(met.Keys)) if (!there.Exists(w => w.Key == gone)) met.Remove(gone);
      Hashtable found = null;
      foreach (var w in there) {
        // What was open before the first look is no news either.
        if (!met.ContainsKey(w.Key)) met[w.Key] = begun ? at : at.AddHours(-1);
        if (w.Value != Shell && w.Key != ringing && (at - met[w.Key]).TotalSeconds > 8) continue;
        try { found = Read(w.Key, w.Value); } catch { }
        if (found != null) { ringing = w.Key; break; }
      }
      begun = true;
      if (found == null) { ringing = IntPtr.Zero; Loud(); }
      lock (turn) now = found;
    }

    /// The call a window shows: only with both buttons, the one to accept and the one to decline.
    public static Hashtable Read(IntPtr hwnd, string app) {
      System.Windows.Automation.AutomationElement accept, decline;
      List<string> texts;
      if (!Buttons(hwnd, out accept, out decline, out texts)) return null;
      var all = string.Join("\n", texts.ToArray());
      if (app == Shell) {
        // Other notifications have such buttons too: an invitation, a file.
        if (!about.IsMatch(all)) return null;
        var m = known.Match(all);
        app = m.Success ? (m.Value.ToLowerInvariant() == "whatsapp" ? "WhatsApp" : System.Globalization.CultureInfo.InvariantCulture.TextInfo.ToTitleCase(m.Value.ToLowerInvariant())) : "";
      }
      var who = texts.Find(s => !about.IsMatch(s) && !known.IsMatch(s) && s.Length > 1 && s.Length < 80) ?? "";
      return new Hashtable { { "id", hwnd.ToInt64() + "-" + (met.ContainsKey(hwnd) ? met[hwnd].Ticks / 10000000 : 0) }, { "app", app }, { "who", who }, { "video", camera.IsMatch(all) }, { "can", true } };
    }

    static bool Buttons(IntPtr hwnd, out System.Windows.Automation.AutomationElement accept, out System.Windows.Automation.AutomationElement decline, out List<string> texts) {
      accept = decline = null; texts = new List<string>();
      var root = System.Windows.Automation.AutomationElement.FromHandle(hwnd);
      var kind = System.Windows.Automation.AutomationElement.ControlTypeProperty;
      var which = new System.Windows.Automation.OrCondition(new System.Windows.Automation.PropertyCondition(kind, System.Windows.Automation.ControlType.Button), new System.Windows.Automation.PropertyCondition(kind, System.Windows.Automation.ControlType.Text));
      var ask = new System.Windows.Automation.CacheRequest();
      ask.Add(System.Windows.Automation.AutomationElement.NameProperty); ask.Add(kind);
      using (ask.Activate()) {
        foreach (System.Windows.Automation.AutomationElement e in root.FindAll(System.Windows.Automation.TreeScope.Descendants, which)) {
          var name = (e.Cached.Name ?? "").Trim();
          if (name == "") continue;
          if (e.Cached.ControlType != System.Windows.Automation.ControlType.Button) { texts.Add(name); continue; }
          // By voice when it lets one choose: nobody appears on camera from a tap on the phone.
          if (yes.IsMatch(name) && (accept == null || (sound.IsMatch(name) && !camera.IsMatch(name)))) accept = e;
          else if (no.IsMatch(name) && decline == null) decline = e;
        }
      }
      return accept != null && decline != null;
    }

    /// answer, decline or silence. "ok", "gone" (nobody is calling any more) or "failed".
    public static string Act(string id, string action) {
      Hashtable call; IntPtr hwnd;
      lock (turn) { call = now; hwnd = ringing; }
      if (call == null || hwnd == IntPtr.Zero || (string)call["id"] != id) return "gone";
      if (action == "silence") { Hush(); return "ok"; }
      System.Windows.Automation.AutomationElement accept, decline; List<string> texts;
      try {
        if (!Buttons(hwnd, out accept, out decline, out texts)) return "gone";
        ((System.Windows.Automation.InvokePattern)(action == "answer" ? accept : decline).GetCurrentPattern(System.Windows.Automation.InvokePattern.Pattern)).Invoke();
        Loud();
        return "ok";
      } catch { return "failed"; }
    }

    // ---- The ringing: only of the apps that call, and as it was once it ends ----
    static string Saved { get { return Path.Combine(Path.GetTempPath(), "phonedeck-hushed.txt"); } }
    static void Hush() {
      lock (turn) {
        if (hushed == null) hushed = new List<string>();
        foreach (Hashtable a in (IEnumerable)Native.Read()["apps"]) {
          var name = (string)a["id"];
          if ((programs.ContainsKey(name) || name == "msedgewebview2") && !(bool)a["muted"] && !hushed.Contains(name) && Native.Set("app", name, -1, 1)) hushed.Add(name);
        }
        try { File.WriteAllLines(Saved, hushed.ToArray()); } catch { }
      }
    }
    /// Also what an earlier window left silent when it was closed in the middle of a call.
    public static void Loud() {
      lock (turn) {
        if (hushed == null) { hushed = new List<string>(); try { if (File.Exists(Saved)) hushed.AddRange(File.ReadAllLines(Saved)); } catch { } }
        if (hushed.Count == 0) return;
        foreach (var name in hushed) try { Native.Set("app", name, -1, 0); } catch { }
        hushed.Clear();
        try { File.Delete(Saved); } catch { }
      }
    }
  }

  /// The screens: their brightness (over DDC/CI for monitors, through WMI for a laptop's own panel) and how Windows uses them.
  public static class Screens {
    [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct MonitorInfo { public int Size; public Rect Monitor, Work; public uint Flags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string Device; }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct Physical { public IntPtr Handle; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string Description; }
    delegate bool MonitorProc(IntPtr monitor, IntPtr dc, ref Rect rect, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumDisplayMonitors(IntPtr dc, IntPtr clip, MonitorProc proc, IntPtr data);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool GetMonitorInfo(IntPtr monitor, ref MonitorInfo info);
    [DllImport("user32.dll")] internal static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint flags);
    [DllImport("dxva2.dll")] static extern bool GetNumberOfPhysicalMonitorsFromHMONITOR(IntPtr monitor, out uint count);
    [DllImport("dxva2.dll")] static extern bool GetPhysicalMonitorsFromHMONITOR(IntPtr monitor, uint count, [Out] Physical[] list);
    [DllImport("dxva2.dll")] static extern bool GetMonitorBrightness(IntPtr handle, out uint min, out uint now, out uint max);
    [DllImport("dxva2.dll")] static extern bool SetMonitorBrightness(IntPtr handle, uint value);
    [DllImport("dxva2.dll")] static extern bool DestroyPhysicalMonitors(uint count, Physical[] list);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr hwnd, uint msg, IntPtr w, IntPtr l);

    internal struct Screen { public IntPtr Handle; public string Device; public bool Primary; public Rect Bounds, Work; }

    internal static List<Screen> All() {
      var list = new List<Screen>();
      EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, (IntPtr m, IntPtr dc, ref Rect r, IntPtr d) => {
        var info = new MonitorInfo { Size = Marshal.SizeOf(typeof(MonitorInfo)) };
        if (GetMonitorInfo(m, ref info)) list.Add(new Screen { Handle = m, Device = info.Device, Primary = (info.Flags & 1) != 0, Bounds = info.Monitor, Work = info.Work });
        return true;
      }, IntPtr.Zero);
      // Left to right, as they sit on the desk.
      list.Sort((a, b) => a.Bounds.Left != b.Bounds.Left ? a.Bounds.Left.CompareTo(b.Bounds.Left) : a.Bounds.Top.CompareTo(b.Bounds.Top));
      return list;
    }

    internal static string DeviceOf(IntPtr hwnd) {
      var info = new MonitorInfo { Size = Marshal.SizeOf(typeof(MonitorInfo)) };
      return GetMonitorInfo(MonitorFromWindow(hwnd, 2), ref info) ? info.Device : "";
    }

    /// Runs `use` on each physical monitor behind a screen; false if it has none that answers.
    static bool WithPhysical(IntPtr monitor, Func<IntPtr, bool> use) {
      uint count;
      if (!GetNumberOfPhysicalMonitorsFromHMONITOR(monitor, out count) || count == 0) return false;
      var list = new Physical[count];
      if (!GetPhysicalMonitorsFromHMONITOR(monitor, count, list)) return false;
      bool any = false;
      try { foreach (var p in list) if (use(p.Handle)) any = true; }
      finally { DestroyPhysicalMonitors(count, list); }
      return any;
    }

    static int Wmi() {
      try {
        using (var s = new System.Management.ManagementObjectSearcher("root\\WMI", "SELECT CurrentBrightness FROM WmiMonitorBrightness"))
          foreach (System.Management.ManagementObject o in s.Get()) return Convert.ToInt32(o["CurrentBrightness"]);
      } catch { }
      return -1;
    }

    static bool SetWmi(int value) {
      try {
        using (var s = new System.Management.ManagementObjectSearcher("root\\WMI", "SELECT * FROM WmiMonitorBrightnessMethods"))
          foreach (System.Management.ManagementObject o in s.Get()) { o.InvokeMethod("WmiSetBrightness", new object[] { (uint)1, (byte)value }); return true; }
      } catch { }
      return false;
    }

    public static ArrayList List() {
      var result = new ArrayList();
      bool wmiUsed = false;
      foreach (var sc in All()) {
        int level = -1;
        // DDC/CI answers late now and then: one more try before calling it unreadable.
        for (int tries = 0; tries < 2 && level < 0; tries++) {
          if (tries > 0) System.Threading.Thread.Sleep(60);
          WithPhysical(sc.Handle, h => {
            uint min, now, max;
            if (!GetMonitorBrightness(h, out min, out now, out max) || max <= min) return false;
            level = (int)Math.Round(100.0 * (now - min) / (max - min));
            return true;
          });
        }
        // A laptop's own panel does not speak DDC/CI; Windows gives its brightness through WMI.
        if (level < 0 && !wmiUsed) { level = Wmi(); wmiUsed = level >= 0; }
        // Some screens stop answering for seconds at a time: what it had, or what is on its way to it.
        lock (levels) { int told; if (wanted.TryGetValue(sc.Device, out told)) level = told; else if (level >= 0) levels[sc.Device] = level; else if (levels.TryGetValue(sc.Device, out told)) level = told; }
        result.Add(new Hashtable { { "id", sc.Device }, { "primary", sc.Primary }, { "width", sc.Bounds.Right - sc.Bounds.Left }, { "height", sc.Bounds.Bottom - sc.Bounds.Top }, { "brightness", level } });
      }
      return result;
    }

    /// `id` '' sets every screen.
    static readonly System.Collections.Generic.Dictionary<string, int> levels = new System.Collections.Generic.Dictionary<string, int>(), wanted = new System.Collections.Generic.Dictionary<string, int>();
    static bool trying;

    static bool SetDdc(IntPtr monitor, int value) {
      return WithPhysical(monitor, h => {
        uint min, now, max;
        if (!GetMonitorBrightness(h, out min, out now, out max) || max <= min) return false;
        return SetMonitorBrightness(h, (uint)Math.Round(min + (max - min) * value / 100.0));
      });
    }

    /// `id` empty: every screen. One that is known to have brightness and does not answer now is asked again behind, and counts as done.
    public static bool SetBrightness(string id, int value) {
      value = Math.Max(0, Math.Min(100, value));
      bool done = false, wmiUsed = false;
      foreach (var sc in All()) {
        if (id != "" && sc.Device != id) continue;
        lock (levels) wanted.Remove(sc.Device);
        bool set = SetDdc(sc.Handle, value);
        if (!set && !wmiUsed) { set = SetWmi(value); wmiUsed = true; }
        if (!set) { System.Threading.Thread.Sleep(60); set = SetDdc(sc.Handle, value); }
        lock (levels) {
          // Named by its id, it was read before.
          if (!set && (id != "" || levels.ContainsKey(sc.Device))) { wanted[sc.Device] = value; set = true; if (!trying) { trying = true; new System.Threading.Thread(KeepTrying) { IsBackground = true }.Start(); } }
          if (set) levels[sc.Device] = value;
        }
        done |= set;
      }
      return done;
    }

    static void KeepTrying() {
      for (int i = 0; i < 60; i++) {
        System.Threading.Thread.Sleep(500);
        System.Collections.Generic.Dictionary<string, int> left;
        lock (levels) { if (wanted.Count == 0) { trying = false; return; } left = new System.Collections.Generic.Dictionary<string, int>(wanted); }
        try {
          foreach (var sc in All()) {
            int value, now;
            if (!left.TryGetValue(sc.Device, out value)) continue;
            // A newer brightness asked for meanwhile is the one that stays.
            lock (levels) if (wanted.TryGetValue(sc.Device, out now) && now == value && SetDdc(sc.Handle, value)) wanted.Remove(sc.Device);
          }
        } catch { }
      }
      lock (levels) { wanted.Clear(); trying = false; }
    }

    /// extend, clone, internal (this screen only) or external (the other screen only), as Windows+P does.
    public static bool Mode(string mode) {
      if (mode != "extend" && mode != "clone" && mode != "internal" && mode != "external") return false;
      try { using (Process.Start(new ProcessStartInfo("DisplaySwitch.exe", "/" + mode) { UseShellExecute = false, CreateNoWindow = true })) { } return true; } catch { return false; }
    }

    [DllImport("user32.dll")] static extern int GetDisplayConfigBufferSizes(uint flags, out uint paths, out uint modes);
    [DllImport("user32.dll")] static extern int QueryDisplayConfig(uint flags, ref uint paths, IntPtr pathArray, ref uint modes, IntPtr modeArray, out int topology);

    /// The mode Windows+P last set (extend, clone, internal, external), or null when Windows does not say.
    public static string CurrentMode() {
      uint np, nm;
      if (GetDisplayConfigBufferSizes(4, out np, out nm) != 0) return null;
      IntPtr p = Marshal.AllocHGlobal((int)Math.Max(1, np) * 72), m = Marshal.AllocHGlobal((int)Math.Max(1, nm) * 64);
      try {
        int topology;
        if (QueryDisplayConfig(4, ref np, p, ref nm, m, out topology) != 0) return null;
        switch (topology) { case 1: return "internal"; case 2: return "clone"; case 4: return "extend"; case 8: return "external"; }
        return null;
      } finally { Marshal.FreeHGlobal(p); Marshal.FreeHGlobal(m); }
    }

    /// Turns the screens off until the mouse moves or a key is pressed.
    public static bool Off() { return PostMessage(new IntPtr(0xffff), 0x0112, new IntPtr(0xF170), new IntPtr(2)); }
  }

  /// Each open window on its own, to bring forward, arrange or close.
  public static class Wins {
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hwnd, int cmd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr hwnd);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hwnd, out Screens.Rect rect);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x, int y, int w, int h, uint flags);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr hwnd, uint msg, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);

    public static ArrayList List() {
      var result = new ArrayList();
      var front = GetForegroundWindow();
      var names = new Dictionary<uint, string[]>();
      foreach (var w in Apps.Windows()) {
        string[] about;
        if (!names.TryGetValue(w.Pid, out about)) {
          about = new[] { "", "", "" };
          try {
            using (var p = Process.GetProcessById((int)w.Pid)) {
              about[0] = about[2] = p.ProcessName;
              try { about[1] = p.MainModule.FileName; var d = FileVersionInfo.GetVersionInfo(about[1]).FileDescription; if (!string.IsNullOrWhiteSpace(d)) about[0] = d.Trim(); } catch { }
            }
          } catch { continue; }
          names[w.Pid] = about;
        }
        result.Add(new Hashtable {
          { "id", w.Hwnd.ToInt64().ToString() }, { "pid", (int)w.Pid }, { "title", w.Title }, { "app", about[0] == "ApplicationFrameHost" || about[0] == "Application Frame Host" ? w.Title : about[0] },
          { "file", about[1] }, { "exe", about[2] == "ApplicationFrameHost" ? about[2] + ":" + w.Title : about[2] }, { "min", IsIconic(w.Hwnd) }, { "max", IsZoomed(w.Hwnd) }, { "front", w.Hwnd == front }, { "screen", Screens.DeviceOf(w.Hwnd) },
        });
      }
      return result;
    }

    /// focus, min, max, restore, next (to the next screen) or close. Only windows Apps lists can be touched.
    public static bool Act(string id, string action) {
      long n;
      if (!long.TryParse(id, out n)) return false;
      var hwnd = new IntPtr(n);
      bool listed = false;
      foreach (var w in Apps.Windows()) if (w.Hwnd == hwnd) listed = true;
      if (!listed || !IsWindow(hwnd)) return false;
      switch (action) {
        case "focus": return Chat.Focus(hwnd);
        case "min": return ShowWindow(hwnd, 6) || IsIconic(hwnd);
        case "max": ShowWindow(hwnd, 3); return Chat.Focus(hwnd);
        case "restore": ShowWindow(hwnd, 9); return Chat.Focus(hwnd);
        case "close": return PostMessage(hwnd, 0x0010, IntPtr.Zero, IntPtr.Zero);
        case "next": return Next(hwnd);
      }
      return false;
    }

    [StructLayout(LayoutKind.Sequential)] struct MouseData { public int X, Y, Wheel; public uint Flags, Time; public IntPtr Extra; }
    [StructLayout(LayoutKind.Sequential)] struct MouseInput { public uint Type; public MouseData Mouse; }
    [DllImport("user32.dll", EntryPoint = "SendInput")] static extern uint SendMouse(uint count, MouseInput[] inputs, int size);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int which);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(NativeSize at);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr hwnd, uint which);
    [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);

    static bool Mouse(params int[] flagsAndWheel) {
      var list = new MouseInput[flagsAndWheel.Length / 2];
      for (int i = 0; i < list.Length; i++) list[i] = new MouseInput { Mouse = new MouseData { Flags = (uint)flagsAndWheel[i * 2], Wheel = flagsAndWheel[i * 2 + 1] } };
      return SendMouse((uint)list.Length, list, Marshal.SizeOf(typeof(MouseInput))) == list.Length;
    }

    /// What is on the screen at that point is that window, or a dialog of its own.
    static bool At(IntPtr hwnd, NativeSize p) {
      var top = GetAncestor(WindowFromPoint(p), 2);
      return top == hwnd || top != IntPtr.Zero && GetAncestor(top, 3) == hwnd;
    }

    /// A finger on a window that is followed: a click or a turn of the wheel at a point of it (0 to 1), Enter, or a text where its cursor is.
    /// Only on windows Apps lists, and never on another one that lies over it. "ok", or why not.
    public static string Touch(string id, string kind, double x, double y, int dx, int dy, string text) {
      long n;
      if (!long.TryParse(id, out n)) return "gone";
      var hwnd = new IntPtr(n);
      if (!IsWindow(hwnd) || !Apps.Windows().Exists(o => o.Hwnd == hwnd)) return "gone";
      if (IsIconic(hwnd)) return "min";
      // Windows drops without a word what is sent to a program opened as administrator.
      uint pid;
      GetWindowThreadProcessId(hwnd, out pid);
      var program = OpenProcess(0x400, false, pid);
      if (program == IntPtr.Zero) return "admin";
      CloseHandle(program);
      if (kind == "text" || kind == "enter") {
        if (!Chat.InFront(hwnd) && !Chat.Focus(hwnd)) return "blocked";
        return (kind == "enter" ? Native.Press(new[] { 0x0D }) : Native.Write(text)) ? "ok" : "blocked";
      }
      IntPtr was = IntPtr.Zero;
      try { was = SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch (EntryPointNotFoundException) { }
      try {
        Screens.Rect f;
        if (DwmGetWindowAttribute(hwnd, 9, out f, Marshal.SizeOf(typeof(Screens.Rect))) != 0 && !GetWindowRect(hwnd, out f)) return "gone";
        var p = new NativeSize { X = f.Left + Math.Min(f.Right - f.Left - 1, (int)(x * (f.Right - f.Left))), Y = f.Top + Math.Min(f.Bottom - f.Top - 1, (int)(y * (f.Bottom - f.Top))) };
        if (!At(hwnd, p) && (!Chat.Focus(hwnd) || !At(hwnd, p))) return "covered";
        if (!SetCursorPos(p.X, p.Y)) return "blocked";
        System.Threading.Thread.Sleep(12);
        if (kind == "scroll") {
          bool done = true;
          if (dy != 0) done = Mouse(0x0800, dy);
          if (dx != 0) done = Mouse(0x1000, dx) && done;
          return done ? "ok" : "blocked";
        }
        // With the buttons swapped, the main one is the right one.
        bool swapped = GetSystemMetrics(23) != 0;
        return Mouse(swapped ? 8 : 2, 0, swapped ? 16 : 4, 0) ? "ok" : "blocked";
      } finally { if (was != IntPtr.Zero) SetThreadDpiAwarenessContext(was); }
    }

    [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr hwnd, IntPtr hdc, uint flags);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr hwnd, int attr, out Screens.Rect rect, int size);

    /// A small JPEG of how the window looks now, as base64; null when it is minimized or cannot be drawn.
    public static string Thumb(string id, int width) {
      long n;
      if (!long.TryParse(id, out n)) return null;
      var hwnd = new IntPtr(n);
      bool listed = false;
      foreach (var w in Apps.Windows()) if (w.Hwnd == hwnd) listed = true;
      if (!listed || !IsWindow(hwnd) || IsIconic(hwnd)) return null;
      Screens.Rect r, f;
      if (!GetWindowRect(hwnd, out r)) return null;
      // Windows draws an invisible border around windows; the frame bounds leave it out.
      if (DwmGetWindowAttribute(hwnd, 9, out f, Marshal.SizeOf(typeof(Screens.Rect))) != 0) f = r;
      int ww = r.Right - r.Left, wh = r.Bottom - r.Top;
      if (ww < 20 || wh < 20 || ww > 16000 || wh > 16000) return null;
      try {
        using (var full = new Bitmap(ww, wh)) {
          using (var g = Graphics.FromImage(full)) {
            var hdc = g.GetHdc();
            bool ok = PrintWindow(hwnd, hdc, 2);
            g.ReleaseHdc(hdc);
            if (!ok) return null;
          }
          var crop = new Rectangle(Math.Max(0, f.Left - r.Left), Math.Max(0, f.Top - r.Top), Math.Min(ww, f.Right - f.Left), Math.Min(wh, f.Bottom - f.Top));
          if (crop.Width < 20 || crop.Height < 20 || crop.Right > ww || crop.Bottom > wh) crop = new Rectangle(0, 0, ww, wh);
          width = Math.Max(120, Math.Min(960, width));
          int th = Math.Max(1, (int)Math.Round(crop.Height * (double)width / crop.Width));
          using (var small = new Bitmap(width, th))
          using (var g = Graphics.FromImage(small))
          using (var ms = new MemoryStream()) {
            g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBilinear;
            g.DrawImage(full, new Rectangle(0, 0, width, th), crop, GraphicsUnit.Pixel);
            var codec = Array.Find(ImageCodecInfo.GetImageEncoders(), c => c.MimeType == "image/jpeg");
            var q = new EncoderParameters(1);
            q.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 72L);
            small.Save(ms, codec, q);
            return Convert.ToBase64String(ms.ToArray());
          }
        }
      } catch { return null; }
    }

    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [ThreadStatic] static Bitmap sheet;

    /// A piece of a window as it looks now, for the panel to follow it: x, y, w and h are parts of the whole (0 to 1) and `px` the
    /// width wanted. `seen` is the mark of the last picture: nothing travels while it is still the same.
    /// state: ok, same, min (minimized: Windows does not draw it), gone or failed.
    public static Hashtable Live(string id, double x, double y, double w, double h, int px, string seen) {
      var a = See(id, x, y, w, h, px, seen);
      if (a.ContainsKey("bytes")) { a["data"] = Convert.ToBase64String((byte[])a["bytes"]); a.Remove("bytes"); }
      return a;
    }
    /// The same with the picture as it is. Several threads may ask at once, each with its own sheet.
    public static Hashtable See(string id, double x, double y, double w, double h, int px, string seen) {
      long n;
      if (!long.TryParse(id, out n)) return State("gone");
      var hwnd = new IntPtr(n);
      if (!IsWindow(hwnd) || !Apps.Windows().Exists(o => o.Hwnd == hwnd)) return State("gone");
      if (IsIconic(hwnd)) return State("min");
      IntPtr was = IntPtr.Zero;
      // In real pixels, whatever the screen's scale: small letters need them all.
      try { was = SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch (EntryPointNotFoundException) { }
      try {
        Screens.Rect r, f;
        if (!GetWindowRect(hwnd, out r)) return State("gone");
        if (DwmGetWindowAttribute(hwnd, 9, out f, Marshal.SizeOf(typeof(Screens.Rect))) != 0) f = r;
        int ww = r.Right - r.Left, wh = r.Bottom - r.Top;
        if (ww < 20 || wh < 20 || ww > 16000 || wh > 16000) return State("failed");
        if (sheet == null || sheet.Width != ww || sheet.Height != wh) { if (sheet != null) sheet.Dispose(); sheet = null; sheet = new Bitmap(ww, wh, PixelFormat.Format32bppRgb); }
        using (var g = Graphics.FromImage(sheet)) {
          var hdc = g.GetHdc();
          bool ok = PrintWindow(hwnd, hdc, 2);
          g.ReleaseHdc(hdc);
          if (!ok) return State("failed");
        }
        var all = new Rectangle(Math.Max(0, f.Left - r.Left), Math.Max(0, f.Top - r.Top), Math.Min(ww, f.Right - f.Left), Math.Min(wh, f.Bottom - f.Top));
        if (all.Width < 20 || all.Height < 20 || all.Right > ww || all.Bottom > wh) all = new Rectangle(0, 0, ww, wh);
        x = Math.Max(0, Math.Min(.98, x)); y = Math.Max(0, Math.Min(.98, y)); w = Math.Max(.02, Math.Min(1 - x, w)); h = Math.Max(.02, Math.Min(1 - y, h));
        var part = new Rectangle(all.X + (int)(x * all.Width), all.Y + (int)(y * all.Height), Math.Max(8, (int)Math.Round(w * all.Width)), Math.Max(8, (int)Math.Round(h * all.Height)));
        part.Intersect(all);
        // Never larger than it is there: that only weighs more.
        int tw = Math.Max(8, Math.Min(part.Width, Math.Min(2000, px))), th = Math.Max(1, (int)Math.Round(part.Height * (double)tw / part.Width));
        using (var small = tw == part.Width ? sheet.Clone(part, PixelFormat.Format32bppRgb) : Smaller(sheet, part, tw, th)) {
          using (var ms = new MemoryStream()) {
            var codec = Array.Find(ImageCodecInfo.GetImageEncoders(), c => c.MimeType == "image/jpeg");
            var q = new EncoderParameters(1);
            q.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 74L);
            small.Save(ms, codec, q);
            var bytes = ms.ToArray();
            string mark;
            using (var md5 = System.Security.Cryptography.MD5.Create()) mark = BitConverter.ToString(md5.ComputeHash(bytes)).Replace("-", "").ToLowerInvariant();
            var a = State(mark == seen ? "same" : "ok");
            a["mark"] = mark; a["width"] = all.Width; a["height"] = all.Height;
            if (mark != seen) a["bytes"] = bytes;
            return a;
          }
        }
      } catch { return State("failed"); }
      finally { if (was != IntPtr.Zero) SetThreadDpiAwarenessContext(was); }
    }
    /// GDI+ shrinks one picture at a time however many threads ask, and a video needs several; this does it on each thread.
    static Bitmap Smaller(Bitmap from, Rectangle part, int tw, int th) {
      int pw = part.Width, ph = part.Height;
      var src = new int[pw * ph];
      var d = from.LockBits(part, ImageLockMode.ReadOnly, PixelFormat.Format32bppRgb);
      try { for (int y = 0; y < ph; y++) Marshal.Copy(new IntPtr(d.Scan0.ToInt64() + (long)y * d.Stride), src, y * pw, pw); }
      finally { from.UnlockBits(d); }
      var dst = new int[tw * th];
      if (tw * 2 > pw) {
        // Between the four nearest points.
        var xs = new int[tw]; var fx = new int[tw];
        for (int x = 0; x < tw; x++) { double at = Math.Max(0, (x + .5) * pw / tw - .5); xs[x] = Math.Min((int)at, Math.Max(0, pw - 2)); fx[x] = Math.Min(256, (int)((at - xs[x]) * 256)); }
        int next = pw > 1 ? 1 : 0;
        for (int y = 0; y < th; y++) {
          double at = Math.Max(0, (y + .5) * ph / th - .5);
          int y0 = Math.Min((int)at, Math.Max(0, ph - 2)), fy = Math.Min(256, (int)((at - y0) * 256)), up = y0 * pw, down = Math.Min(ph - 1, y0 + 1) * pw, row = y * tw;
          for (int x = 0; x < tw; x++) {
            int i = xs[x], f = fx[x], a = src[up + i], b = src[up + i + next], c = src[down + i], e = src[down + i + next];
            int w3 = f * fy >> 8, w1 = f - w3, w2 = fy - w3, w0 = 256 - f - w2;
            int red = ((a >> 16 & 255) * w0 + (b >> 16 & 255) * w1 + (c >> 16 & 255) * w2 + (e >> 16 & 255) * w3) >> 8;
            int green = ((a >> 8 & 255) * w0 + (b >> 8 & 255) * w1 + (c >> 8 & 255) * w2 + (e >> 8 & 255) * w3) >> 8;
            int blue = ((a & 255) * w0 + (b & 255) * w1 + (c & 255) * w2 + (e & 255) * w3) >> 8;
            dst[row + x] = red << 16 | green << 8 | blue;
          }
        }
      } else {
        // Much smaller: the average of what falls in each point, so thin letters do not break up.
        for (int y = 0; y < th; y++) {
          int y0 = (int)((long)y * ph / th), y1 = Math.Max(y0 + 1, (int)((long)(y + 1) * ph / th));
          for (int x = 0; x < tw; x++) {
            int x0 = (int)((long)x * pw / tw), x1 = Math.Max(x0 + 1, (int)((long)(x + 1) * pw / tw)), r = 0, g = 0, b = 0, n = (x1 - x0) * (y1 - y0);
            for (int j = y0; j < y1; j++) for (int i = x0, k = j * pw; i < x1; i++) { int c = src[k + i]; r += c >> 16 & 255; g += c >> 8 & 255; b += c & 255; }
            dst[y * tw + x] = r / n << 16 | g / n << 8 | b / n;
          }
        }
      }
      var small = new Bitmap(tw, th, PixelFormat.Format32bppRgb);
      var o = small.LockBits(new Rectangle(0, 0, tw, th), ImageLockMode.WriteOnly, PixelFormat.Format32bppRgb);
      try { for (int y = 0; y < th; y++) Marshal.Copy(dst, y * tw, new IntPtr(o.Scan0.ToInt64() + (long)y * o.Stride), tw); }
      finally { small.UnlockBits(o); }
      return small;
    }
    static Hashtable State(string state) { return new Hashtable { { "state", state } }; }

    static bool Next(IntPtr hwnd) {
      var all = Screens.All();
      if (all.Count < 2) return false;
      string here = Screens.DeviceOf(hwnd);
      int i = all.FindIndex(s => s.Device == here);
      var from = all[Math.Max(0, i)];
      var to = all[(Math.Max(0, i) + 1) % all.Count];
      bool max = IsZoomed(hwnd);
      if (max || IsIconic(hwnd)) ShowWindow(hwnd, 9);
      Screens.Rect r;
      if (!GetWindowRect(hwnd, out r)) return false;
      int w = Math.Min(r.Right - r.Left, to.Work.Right - to.Work.Left), h = Math.Min(r.Bottom - r.Top, to.Work.Bottom - to.Work.Top);
      // Same place relative to the screen's free area, kept inside it.
      int x = to.Work.Left + Math.Max(0, Math.Min(r.Left - from.Work.Left, (to.Work.Right - to.Work.Left) - w));
      int y = to.Work.Top + Math.Max(0, Math.Min(r.Top - from.Work.Top, (to.Work.Bottom - to.Work.Top) - h));
      SetWindowPos(hwnd, IntPtr.Zero, x, y, w, h, 0x0014);
      if (max) ShowWindow(hwnd, 3);
      return true;
    }

    /// Asks every window of the programs with this name to close, as their X does. How many were asked.
    public static int CloseApp(string name) {
      int asked = 0;
      foreach (var w in Apps.Windows()) {
        try {
          using (var p = Process.GetProcessById((int)w.Pid))
            if (string.Equals(p.ProcessName, name, StringComparison.OrdinalIgnoreCase) && PostMessage(w.Hwnd, 0x0010, IntPtr.Zero, IntPtr.Zero)) asked++;
        } catch { }
      }
      return asked;
    }
  }

  /// The clipboard's text, read and written only when asked; what password managers mark as private is never read.
  public static class Clip {
    [DllImport("user32.dll")] static extern uint GetClipboardSequenceNumber();
    [DllImport("user32.dll")] static extern uint RegisterClipboardFormat(string name);
    [DllImport("user32.dll")] static extern bool IsClipboardFormatAvailable(uint format);

    static T Sta<T>(Func<T> work) {
      T result = default(T);
      var t = new System.Threading.Thread(() => { try { result = work(); } catch { } });
      t.SetApartmentState(System.Threading.ApartmentState.STA);
      t.Start();
      t.Join(3000);
      return result;
    }

    public static long Seq() { return GetClipboardSequenceNumber(); }

    public static Hashtable Read() {
      var seq = (long)GetClipboardSequenceNumber();
      if (IsClipboardFormatAvailable(RegisterClipboardFormat("ExcludeClipboardContentFromMonitorProcessing"))
          || IsClipboardFormatAvailable(RegisterClipboardFormat("Clipboard Viewer Ignore")))
        return new Hashtable { { "seq", seq }, { "hidden", true } };
      string text = Sta(() => System.Windows.Forms.Clipboard.ContainsText() ? System.Windows.Forms.Clipboard.GetText() : null);
      if (text != null && text.Length > 20000) text = text.Substring(0, 20000);
      return new Hashtable { { "seq", seq }, { "text", text } };
    }

    public static bool Write(string text) {
      if (string.IsNullOrEmpty(text)) return false;
      return Sta(() => { System.Windows.Forms.Clipboard.SetText(text); return true; });
    }
  }

  /// The tabs of a browser window, read from the window itself (UI Automation), so no extension is needed.
  public static class Tabs {
    static readonly string[] Browsers = { "chrome", "msedge", "brave", "opera", "vivaldi", "firefox" };

    static System.Windows.Automation.AutomationElement Window(string id) {
      long n;
      if (!long.TryParse(id, out n)) return null;
      var hwnd = new IntPtr(n);
      foreach (var w in Apps.Windows()) {
        if (w.Hwnd != hwnd) continue;
        try { using (var p = Process.GetProcessById((int)w.Pid)) if (Array.IndexOf(Browsers, p.ProcessName.ToLowerInvariant()) < 0) return null; } catch { return null; }
        try { return System.Windows.Automation.AutomationElement.FromHandle(hwnd); } catch { return null; }
      }
      return null;
    }

    static List<System.Windows.Automation.AutomationElement> Items(System.Windows.Automation.AutomationElement w) {
      var found = w.FindAll(System.Windows.Automation.TreeScope.Descendants,
        new System.Windows.Automation.PropertyCondition(System.Windows.Automation.AutomationElement.ControlTypeProperty, System.Windows.Automation.ControlType.TabItem));
      var list = new List<System.Windows.Automation.AutomationElement>();
      foreach (System.Windows.Automation.AutomationElement e in found) { if (list.Count >= 60) break; list.Add(e); }
      return list;
    }

    static bool Selected(System.Windows.Automation.AutomationElement e) {
      object p;
      return e.TryGetCurrentPattern(System.Windows.Automation.SelectionItemPattern.Pattern, out p) && ((System.Windows.Automation.SelectionItemPattern)p).Current.IsSelected;
    }

    /// null when the window is not a browser's (or cannot be read); else its tabs, in order.
    public static ArrayList List(string id) {
      var w = Window(id);
      if (w == null) return null;
      var result = new ArrayList();
      try {
        int i = 0;
        foreach (var e in Items(w)) result.Add(new Hashtable { { "i", i++ }, { "name", e.Current.Name }, { "selected", Selected(e) } });
      } catch { return null; }
      return result;
    }

    /// select or close the tab at `index`, if it still has the name the panel showed (tabs move).
    public static bool Act(string id, int index, string name, string action) {
      var w = Window(id);
      if (w == null) return false;
      try {
        var items = Items(w);
        if (index < 0 || index >= items.Count || items[index].Current.Name != name) return false;
        var tab = items[index];
        object p;
        if (action == "select") {
          if (tab.TryGetCurrentPattern(System.Windows.Automation.SelectionItemPattern.Pattern, out p)) { ((System.Windows.Automation.SelectionItemPattern)p).Select(); return true; }
          if (tab.TryGetCurrentPattern(System.Windows.Automation.InvokePattern.Pattern, out p)) { ((System.Windows.Automation.InvokePattern)p).Invoke(); return true; }
          return false;
        }
        if (action == "close") {
          // The tab's own small X.
          var close = tab.FindFirst(System.Windows.Automation.TreeScope.Descendants,
            new System.Windows.Automation.PropertyCondition(System.Windows.Automation.AutomationElement.ControlTypeProperty, System.Windows.Automation.ControlType.Button));
          if (close != null && close.TryGetCurrentPattern(System.Windows.Automation.InvokePattern.Pattern, out p)) { ((System.Windows.Automation.InvokePattern)p).Invoke(); return true; }
        }
      } catch { }
      return false;
    }
  }

  /**
   * Video calls in Meet, Teams and Zoom. A call is on while Windows says the app is using the microphone; its buttons are
   * the app's own shortcuts, so its window comes to the front for a moment. Joining from the panel lowers the other
   * programs, and they get their volume back when the call ends.
   */
  public static class Calls {
    static readonly string[] Browsers = { "chrome", "msedge", "brave", "opera", "vivaldi", "firefox" };
    static readonly string[] TeamsApps = { "ms-teams", "msteams", "teams", "msedgewebview2" };
    static readonly string[] ZoomApps = { "zoom", "aomhost", "cpthost" };
    static readonly System.Text.RegularExpressions.Regex MeetTitle = new System.Text.RegularExpressions.Regex(@"^(\(\d+\)\s*)?(Google )?Meet\s*([-\u2013\u2014:|]|$)");
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr hwnd);

    // The call that is on, or the one being opened (`live` false) until its app takes the microphone.
    static string app, exe;
    static bool live;
    static DateTime since, seen, ignore = DateTime.MinValue, retried = DateTime.MinValue;
    // Program -> the volume it had, and the one it was given.
    static Dictionary<string, int[]> lowered;
    static string Saved { get { return Path.Combine(Path.GetTempPath(), "phonedeck-volumes.txt"); } }

    /// Which call a browser window or tab shows, or null.
    public static string Recognize(string title) {
      if (title == null) return null;
      if (MeetTitle.IsMatch(title)) return "meet";
      return title.Contains("Microsoft Teams") ? "teams" : null;
    }

    public static string OfLink(string link) {
      Uri u;
      if (!Uri.TryCreate(link, UriKind.Absolute, out u) || u.Scheme != "https") return null;
      var h = u.Host.ToLowerInvariant();
      if (h == "meet.google.com") return "meet";
      if (h == "teams.microsoft.com" || h == "teams.live.com") return "teams";
      return h == "zoom.us" || h.EndsWith(".zoom.us") ? "zoom" : null;
    }

    /// The programs using the "microphone" or the "webcam" right now, by the name of their process.
    static HashSet<string> Using(string what) {
      var list = new HashSet<string>();
      try {
        using (var root = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\" + what)) {
          if (root == null) return list;
          foreach (var name in root.GetSubKeyNames()) if (name != "NonPackaged" && On(root, name)) list.Add(name.StartsWith("MSTeams_") ? "ms-teams" : name.ToLowerInvariant());
          using (var plain = root.OpenSubKey("NonPackaged")) {
            if (plain != null) foreach (var name in plain.GetSubKeyNames()) if (On(plain, name)) list.Add(Path.GetFileNameWithoutExtension(name.Substring(name.LastIndexOf('#') + 1)).ToLowerInvariant());
          }
        }
      } catch { }
      return list;
    }
    static bool On(Microsoft.Win32.RegistryKey root, string name) {
      using (var k = root.OpenSubKey(name)) {
        var start = k == null ? null : k.GetValue("LastUsedTimeStart"); var stop = k == null ? null : k.GetValue("LastUsedTimeStop");
        return start != null && Convert.ToInt64(start) != 0 && stop != null && Convert.ToInt64(stop) == 0;
      }
    }

    static string Exe(uint pid) { try { using (var p = Process.GetProcessById((int)pid)) return p.ProcessName.ToLowerInvariant(); } catch { return ""; } }

    static void Detect(HashSet<string> mics) {
      foreach (var x in mics) {
        string found = null;
        if (x == "zoom") found = "zoom";
        else if (Array.IndexOf(TeamsApps, x) >= 0 && x != "msedgewebview2") found = "teams";
        else if (Array.IndexOf(Browsers, x) >= 0) foreach (var w in Apps.Windows()) { var r = Recognize(w.Title); if (r != null && Exe(w.Pid) == x) { found = r; break; } }
        if (found == null) continue;
        if (app != found) since = DateTime.UtcNow;
        app = found; exe = x; live = true; seen = DateTime.UtcNow;
        return;
      }
    }

    /// The call that is on, or null. Read once a second.
    public static Hashtable Now() {
      var now = DateTime.UtcNow;
      if (lowered == null) Remember();
      var mics = Using("microphone");
      if (app != null && live) {
        if (mics.Contains(exe)) seen = now;
        else if ((now - seen).TotalSeconds > 8) End();
      }
      if (!live && mics.Count > 0 && now > ignore) Detect(mics);
      // It never started: the page was closed, or it has no microphone.
      if (app != null && !live && (now - since).TotalMinutes > 3) End();
      if (app == null) {
        // A program that was closed when the call ended gets its volume back when it plays again.
        if (lowered.Count > 0 && (now - retried).TotalSeconds > 5) { retried = now; Restore(); }
        return null;
      }
      return new Hashtable { { "app", app }, { "live", live }, { "since", (long)(since - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds }, { "cam", live && Using("webcam").Contains(exe) } };
    }

    /// Before opening the link: the other programs go quiet. False for a call without buttons here.
    public static bool Begin(string link) {
      var next = OfLink(link);
      if (next == null) return false;
      if (lowered == null) Remember();
      if (app == null || !live) { app = next; exe = null; live = false; since = DateTime.UtcNow; ignore = DateTime.MinValue; }
      try { Lower(next); } catch { }
      return true;
    }
    public static void End() {
      app = exe = null; live = false; ignore = DateTime.UtcNow.AddSeconds(6);
      try { Restore(); } catch { }
    }
    /// Phone Deck is closing: the volumes go back now, whatever happens to the call.
    public static void Close() { if (lowered != null && lowered.Count > 0) try { Restore(); } catch { } }

    // ---- The other programs' volume ----
    static bool Speaks(string call, string id) {
      if (Array.IndexOf(Browsers, id) >= 0) return true;
      return Array.IndexOf(call == "teams" ? TeamsApps : call == "zoom" ? ZoomApps : new string[0], id) >= 0;
    }
    /// The programs to lower for a call, with the volume they have and the one they get.
    public static Dictionary<string, int[]> Quieter(IEnumerable apps, string call) {
      var list = new Dictionary<string, int[]>();
      foreach (Hashtable a in apps) {
        var id = (string)a["id"]; var volume = (int)a["volume"];
        if (volume > 5 && !(bool)a["muted"] && !Speaks(call, id)) list[id] = new[] { volume, Math.Max(3, (int)Math.Round(volume * 0.3)) };
      }
      return list;
    }
    static void Lower(string call) {
      // The microphone's sound stays as it is; what is still low from an earlier call keeps its first volume.
      foreach (var x in Quieter((IEnumerable)Native.Read()["apps"], call)) if (!lowered.ContainsKey(x.Key) && Native.Set("app", x.Key, x.Value[1], -1)) lowered[x.Key] = x.Value;
      Keep();
    }
    static void Restore() {
      if (lowered == null || lowered.Count == 0) return;
      foreach (Hashtable a in (IEnumerable)Native.Read()["apps"]) {
        var id = (string)a["id"]; int[] was;
        if (!lowered.TryGetValue(id, out was)) continue;
        // One moved by hand during the call stays where it was put.
        if (Math.Abs((int)a["volume"] - was[1]) <= 1) Native.Set("app", id, was[0], -1);
        lowered.Remove(id);
      }
      Keep();
    }
    // Written down too: if the window is closed in the middle of a call, the next one puts them back.
    static void Keep() {
      try {
        if (lowered.Count == 0) { File.Delete(Saved); return; }
        var lines = new List<string>();
        foreach (var x in lowered) lines.Add(x.Value[0] + "\t" + x.Value[1] + "\t" + x.Key);
        File.WriteAllLines(Saved, lines.ToArray());
      } catch { }
    }
    static void Remember() {
      lowered = new Dictionary<string, int[]>();
      try {
        if (!File.Exists(Saved)) return;
        foreach (var line in File.ReadAllLines(Saved)) {
          var p = line.Split('\t'); int a, b;
          if (p.Length == 3 && int.TryParse(p[0], out a) && int.TryParse(p[1], out b) && a >= 0 && a <= 100) lowered[p[2]] = new[] { a, b };
        }
      } catch { }
    }

    // ---- Its buttons ----
    /// The keys for a button, or null when that app has none. Teams in a browser has no key for the camera.
    public static int[] Keys(string call, string action, bool browser) {
      const int Ctrl = 0x11, Shift = 0x10, Alt = 0x12;
      switch (call + " " + action) {
        case "meet mic": return new[] { Ctrl, 'D' };
        case "meet camera": return new[] { Ctrl, 'E' };
        case "meet hand": return new[] { Ctrl, Alt, 'H' };
        // Meet has no key to leave: closing its tab does it.
        case "meet leave": return new[] { Ctrl, 'W' };
        case "teams mic": return new[] { Ctrl, Shift, 'M' };
        case "teams camera": return browser ? null : new[] { Ctrl, Shift, 'O' };
        case "teams hand": return new[] { Ctrl, Shift, 'K' };
        case "teams leave": return new[] { Ctrl, Shift, 'H' };
        case "zoom mic": return new[] { Alt, 'A' };
        case "zoom camera": return new[] { Alt, 'V' };
        case "zoom hand": return new[] { Alt, 'Y' };
        // Zoom asks on the PC: for a host, one of its answers ends it for everybody.
        case "zoom leave": return new[] { Alt, 'Q' };
      }
      return null;
    }

    static string TitleOf(IntPtr hwnd) { foreach (var w in Apps.Windows()) if (w.Hwnd == hwnd) return w.Title; return null; }

    static IntPtr Window(out bool browser) {
      browser = false;
      var first = IntPtr.Zero;
      var pages = new List<IntPtr>();
      foreach (var w in Apps.Windows()) {
        var x = Exe(w.Pid);
        if (exe != null && x != exe) continue;
        if (Array.IndexOf(Browsers, x) >= 0) {
          if (Recognize(w.Title) == app) { browser = true; return w.Hwnd; }
          pages.Add(w.Hwnd);
        } else if (app == "zoom" && x == "zoom") {
          if (System.Text.RegularExpressions.Regex.IsMatch(w.Title, "meeting|reuni", System.Text.RegularExpressions.RegexOptions.IgnoreCase)) return w.Hwnd;
          if (first == IntPtr.Zero) first = w.Hwnd;
        } else if (app == "teams" && Array.IndexOf(TeamsApps, x) >= 0 && first == IntPtr.Zero) first = w.Hwnd;
      }
      if (first != IntPtr.Zero) return first;
      // Its tab is behind another one.
      foreach (var hwnd in pages) {
        var id = hwnd.ToInt64().ToString();
        var tabs = Tabs.List(id);
        if (tabs == null) continue;
        foreach (Hashtable tab in tabs) {
          if (Recognize((string)tab["name"]) != app || !Tabs.Act(id, (int)tab["i"], (string)tab["name"], "select")) continue;
          for (int i = 0; i < 10; i++) { System.Threading.Thread.Sleep(100); if (Recognize(TitleOf(hwnd)) == app) { browser = true; return hwnd; } }
        }
      }
      return IntPtr.Zero;
    }

    /// mic, camera, hand or leave. "ok", "confirm" (Zoom asks on the PC), "no-call", "no-window", "no-key" or "no-focus".
    public static string Act(string action) {
      if (app == null) return "no-call";
      bool browser;
      var hwnd = Window(out browser);
      if (hwnd == IntPtr.Zero) return "no-window";
      var keys = Keys(app, action, browser);
      if (keys == null) return "no-key";
      var before = GetForegroundWindow();
      if (!Chat.Focus(hwnd) || GetForegroundWindow() != hwnd) return "no-focus";
      // In a browser these keys mean other things on another page: only with the call in sight.
      if (browser && Recognize(TitleOf(hwnd)) != app) return "no-focus";
      System.Threading.Thread.Sleep(120);
      if (!Native.Press(keys)) return "no-focus";
      if (app == "zoom" && action == "leave") return "confirm";
      System.Threading.Thread.Sleep(300);
      if (before != hwnd && before != IntPtr.Zero && IsWindow(before)) Chat.Focus(before);
      if (action == "leave") End();
      return "ok";
    }
  }

  [ComImport, Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMeter { [PreserveSig] int GetPeakValue(out float peak); }

  /** Games (Steam and Epic), the sound levels for the meter and the visualizer, and whether Discord is in a call. */
  /**
   * Internet speed of this PC, against Cloudflare's public speed test: a few seconds down and up on four
   * connections, and the round trip. On request, and once an hour while a panel is looking.
   */
  public static class Speed {
    const string Host = "https://speed.cloudflare.com/";
    static readonly object gate = new object();
    static System.Threading.Thread clock;
    static bool running; static string problem;
    static DateTime asked = DateTime.MinValue, last = DateTime.MinValue;
    static readonly List<Hashtable> history = new List<Hashtable>();

    /** {running, problem, history: [{at, down, up, ping}]} (Mbps, ms), today's tests oldest first. */
    public static Hashtable State() {
      lock (gate) {
        asked = DateTime.UtcNow;
        // The first automatic test comes an hour after a panel first asks, so restarts and reconnects cost no data.
        if (last == DateTime.MinValue) last = DateTime.UtcNow;
        if (clock == null || !clock.IsAlive) { clock = new System.Threading.Thread(Hourly) { IsBackground = true, Name = "Phone Deck speed" }; clock.Start(); }
        return new Hashtable { { "running", running }, { "problem", problem }, { "history", history.ToArray() } };
      }
    }
    public static bool Start() {
      lock (gate) {
        if (running) return false;
        running = true; problem = null;
      }
      new System.Threading.Thread(Run) { IsBackground = true }.Start();
      return true;
    }
    static void Hourly() {
      while (true) {
        System.Threading.Thread.Sleep(30000);
        bool go;
        lock (gate) {
          if ((DateTime.UtcNow - asked).TotalMinutes > 15) { clock = null; return; }
          go = !running && (DateTime.UtcNow - last).TotalMinutes >= 60;
        }
        if (go) Start();
      }
    }
    static void Run() {
      try {
        ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
        ServicePointManager.DefaultConnectionLimit = Math.Max(ServicePointManager.DefaultConnectionLimit, 16);
        var ping = Ping(); var down = Down(); var up = Up();
        lock (gate) {
          var now = DateTime.UtcNow;
          history.RemoveAll(h => (now - new DateTime(1970, 1, 1).AddMilliseconds((long)h["at"])).TotalHours > 24);
          history.Add(new Hashtable { { "at", (long)(now - new DateTime(1970, 1, 1)).TotalMilliseconds }, { "down", Math.Round(down, 1) }, { "up", Math.Round(up, 1) }, { "ping", Math.Round(ping) } });
          while (history.Count > 48) history.RemoveAt(0);
          last = now;
        }
      } catch (Exception e) { lock (gate) { problem = e.Message; last = DateTime.UtcNow; } }
      finally { lock (gate) running = false; }
    }
    static HttpWebRequest Ask(string path) {
      var r = (HttpWebRequest)WebRequest.Create(Host + path);
      r.UserAgent = "PhoneDeck"; r.Timeout = 15000; r.ReadWriteTimeout = 15000; r.KeepAlive = true;
      return r;
    }
    static double Ping() {
      var times = new List<double>();
      // The time to open a connection to the nearest Cloudflare server: one round trip, like ping.
      var address = Dns.GetHostAddresses("speed.cloudflare.com")[0];
      using (var echo = new System.Net.NetworkInformation.Ping()) {
        for (int i = 0; i < 5; i++) {
          try { var r = echo.Send(address, 2000); if (r.Status == System.Net.NetworkInformation.IPStatus.Success) times.Add(r.RoundtripTime); } catch { }
        }
      }
      if (times.Count >= 3) { times.Sort(); return times[times.Count / 2]; }
      // ICMP blocked somewhere: the time to open a connection instead.
      times.Clear();
      for (int i = 0; i < 6; i++) {
        using (var socket = new System.Net.Sockets.Socket(address.AddressFamily, System.Net.Sockets.SocketType.Stream, System.Net.Sockets.ProtocolType.Tcp)) {
          var w = Stopwatch.StartNew();
          socket.Connect(address, 443);
          times.Add(w.Elapsed.TotalMilliseconds);
        }
      }
      times.Sort(); return times[times.Count / 2];
    }
    static double Down() {
      long total = 0; var clockAt = Stopwatch.StartNew(); var stop = TimeSpan.FromSeconds(4);
      var workers = new List<System.Threading.Thread>();
      for (int i = 0; i < 4; i++) {
        var t = new System.Threading.Thread(() => {
          var buf = new byte[65536];
          try {
            while (clockAt.Elapsed < stop)
              using (var res = Ask("__down?bytes=50000000").GetResponse()) using (var s = res.GetResponseStream()) {
                int n; while (clockAt.Elapsed < stop && (n = s.Read(buf, 0, buf.Length)) > 0) System.Threading.Interlocked.Add(ref total, n);
              }
          } catch { }
        }) { IsBackground = true };
        workers.Add(t); t.Start();
      }
      foreach (var t in workers) t.Join(20000);
      return total * 8 / Math.Max(0.5, Math.Min(clockAt.Elapsed.TotalSeconds, stop.TotalSeconds)) / 1e6;
    }
    static double Up() {
      long total = 0; var clockAt = Stopwatch.StartNew(); var stop = TimeSpan.FromSeconds(3);
      var workers = new List<System.Threading.Thread>();
      for (int i = 0; i < 4; i++) {
        var t = new System.Threading.Thread(() => {
          var buf = new byte[65536]; new Random().NextBytes(buf);
          try {
            while (clockAt.Elapsed < stop) {
              var r = Ask("__up"); r.Method = "POST"; r.ContentType = "application/octet-stream";
              const int size = 8 * 1024 * 1024; r.ContentLength = size; r.AllowWriteStreamBuffering = false;
              using (var s = r.GetRequestStream()) {
                for (int sent = 0; sent < size; sent += buf.Length) { s.Write(buf, 0, buf.Length); System.Threading.Interlocked.Add(ref total, buf.Length); }
              }
              using (r.GetResponse()) { }
            }
          } catch { }
        }) { IsBackground = true };
        workers.Add(t); t.Start();
      }
      foreach (var t in workers) t.Join(30000);
      return total * 8 / Math.Max(0.5, clockAt.Elapsed.TotalSeconds) / 1e6;
    }
  }

  /**
   * Photos for the frame widget from a folder of this PC (iCloud Photos' included): the newest few thousand,
   * and each one turned upright and made small enough for a phone. HEIC needs Windows' HEIF extension.
   */
  public static class Photos {
    static readonly string[] kinds = { ".jpg", ".jpeg", ".png", ".heic", ".heif", ".webp", ".bmp", ".gif" };
    static bool IsPhoto(string p) { var e = Path.GetExtension(p).ToLowerInvariant(); return Array.IndexOf(kinds, e) >= 0; }

    /** {list: [{path, time}]} newest first, or {problem} when the folder isn't there. */
    public static Hashtable List(string folder) {
      if (string.IsNullOrWhiteSpace(folder)) return new Hashtable { { "problem", "none" } };
      folder = Environment.ExpandEnvironmentVariables(folder.Trim());
      if (!Directory.Exists(folder)) return new Hashtable { { "problem", "missing" } };
      var found = new List<FileInfo>(); var todo = new Stack<string>(); todo.Push(folder);
      while (todo.Count > 0 && found.Count < 20000) {
        var d = todo.Pop();
        try { foreach (var f in Directory.GetFiles(d)) if (IsPhoto(f)) found.Add(new FileInfo(f)); } catch { }
        try { foreach (var s in Directory.GetDirectories(d)) todo.Push(s); } catch { }
      }
      found.Sort((a, b) => b.LastWriteTimeUtc.CompareTo(a.LastWriteTimeUtc));
      var list = new List<Hashtable>();
      foreach (var f in found) { if (list.Count >= 3000) break; list.Add(new Hashtable { { "path", f.FullName }, { "time", (long)(f.LastWriteTimeUtc - new DateTime(1970, 1, 1)).TotalMilliseconds } }); }
      return new Hashtable { { "list", list.ToArray() } };
    }

    /** {data: JPEG in base64, taken, lat, lon} at most `max` pixels on its long side; null when it can't be read. */
    public static Hashtable Get(string path, int max) {
      if (string.IsNullOrEmpty(path) || !IsPhoto(path) || !File.Exists(path)) return null;
      max = Math.Max(200, Math.Min(2400, max));
      try {
        using (var file = File.OpenRead(path)) {
          var decoder = System.Windows.Media.Imaging.BitmapDecoder.Create(file, System.Windows.Media.Imaging.BitmapCreateOptions.IgnoreColorProfile, System.Windows.Media.Imaging.BitmapCacheOption.OnLoad);
          var frame = decoder.Frames[0];
          var meta = frame.Metadata as System.Windows.Media.Imaging.BitmapMetadata;
          int turn = 1; object taken = null, lat = null, lon = null;
          if (meta != null) {
            try { var o = meta.GetQuery("System.Photo.Orientation"); if (o != null) turn = Convert.ToInt32(o); } catch { }
            try { DateTime when; if (meta.DateTaken != null && DateTime.TryParse(meta.DateTaken, out when)) taken = (long)(when.ToUniversalTime() - new DateTime(1970, 1, 1)).TotalMilliseconds; } catch { }
            try { lat = Degrees(meta.GetQuery("System.GPS.Latitude"), meta.GetQuery("System.GPS.LatitudeRef") as string, "S"); lon = Degrees(meta.GetQuery("System.GPS.Longitude"), meta.GetQuery("System.GPS.LongitudeRef") as string, "W"); } catch { }
          }
          if (taken == null) taken = (long)(File.GetLastWriteTimeUtc(path) - new DateTime(1970, 1, 1)).TotalMilliseconds;
          double scale = Math.Min(1.0, (double)max / Math.Max(frame.PixelWidth, frame.PixelHeight));
          var group = new System.Windows.Media.TransformGroup();
          group.Children.Add(new System.Windows.Media.ScaleTransform(scale, scale));
          int angle = turn == 3 || turn == 4 ? 180 : turn == 6 || turn == 5 ? 90 : turn == 8 || turn == 7 ? 270 : 0;
          if (angle != 0) group.Children.Add(new System.Windows.Media.RotateTransform(angle));
          var shown = new System.Windows.Media.Imaging.TransformedBitmap(frame, group);
          var encoder = new System.Windows.Media.Imaging.JpegBitmapEncoder { QualityLevel = 82 };
          encoder.Frames.Add(System.Windows.Media.Imaging.BitmapFrame.Create(shown));
          using (var outp = new MemoryStream()) {
            encoder.Save(outp);
            return new Hashtable { { "data", Convert.ToBase64String(outp.ToArray()) }, { "taken", taken }, { "lat", lat }, { "lon", lon } };
          }
        }
      } catch { return null; }
    }
    static object Degrees(object value, string side, string negative) {
      var p = value as ulong[]; if (p == null || p.Length < 3) return null;
      // Each part is a fraction: numerator in the low 32 bits, denominator in the high.
      Func<ulong, double> part = v => { double d = v >> 32; return d == 0 ? 0 : (v & 0xFFFFFFFF) / d; };
      double deg = part(p[0]) + part(p[1]) / 60 + part(p[2]) / 3600;
      return side == negative ? -deg : deg;
    }
  }

  /**
   * Frames per second of the window in front, counted from the presents Windows itself logs (ETW, the same
   * events Microsoft's PresentMon reads). Starting such a session needs an administrator or a member of the
   * Performance Log Users group; without that, Now() says so instead of a number.
   */
  public static class Frames {
    const string Name = "PhoneDeckFrames";
    static readonly Guid Dxgi = new Guid("CA11C036-0102-4A2D-A6AD-F03CFED5D3C9"), D3d9 = new Guid("783ACA0A-790E-4D7F-8451-AA850511C6B9"), Kernel = new Guid("802EC45A-1E99-4B83-9920-87C98277BA9D");
    [DllImport("advapi32.dll", CharSet = CharSet.Unicode)] static extern int StartTraceW(out ulong handle, string name, IntPtr properties);
    [DllImport("advapi32.dll", CharSet = CharSet.Unicode)] static extern int ControlTraceW(ulong handle, string name, IntPtr properties, int code);
    [DllImport("advapi32.dll")] static extern int EnableTraceEx2(ulong handle, ref Guid provider, int code, byte level, ulong any, ulong all, int timeout, IntPtr parameters);
    [DllImport("advapi32.dll")] static extern ulong OpenTraceW(IntPtr logfile);
    [DllImport("advapi32.dll")] static extern int ProcessTrace(ulong[] handles, int count, IntPtr start, IntPtr end);
    [DllImport("advapi32.dll")] static extern int CloseTrace(ulong handle);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr window, out int pid);
    [UnmanagedFunctionPointer(CallingConvention.Winapi)] delegate void OnEvent(IntPtr record);

    static readonly object gate = new object();
    static OnEvent callback;                       // kept here so it is never collected while Windows calls it
    static System.Threading.Thread reader;
    static DateTime asked = DateTime.MinValue, window = DateTime.UtcNow, tried = DateTime.MinValue;
    static int denied;                             // 0 unknown, 1 refused, 2 running
    static bool waiting;                           // the permission is given, but this sign-in is older than it
    static Dictionary<int, int[]> counting = new Dictionary<int, int[]>(), counted = new Dictionary<int, int[]>();

    /** {value: frames last second of the window in front, or null; denied: true when Windows refused}. */
    public static Hashtable Now() {
      if (IntPtr.Size != 8) return null;
      lock (gate) {
        asked = DateTime.UtcNow;
        // Refused: asked again only every half minute (the permission may have been given since).
        if ((reader == null || !reader.IsAlive) && (denied != 1 || (DateTime.UtcNow - tried).TotalSeconds > 30)) {
          tried = DateTime.UtcNow;
          reader = new System.Threading.Thread(Run) { IsBackground = true, Name = "Phone Deck frames" };
          reader.Start();
        }
        Roll();
        int pid; GetWindowThreadProcessId(GetForegroundWindow(), out pid);
        int[] c; object value = null;
        // DXGI (DirectX 10-12) first, then Direct3D 9, then the kernel's own presents (Vulkan, OpenGL).
        if (counted.TryGetValue(pid, out c)) value = c[0] > 0 ? c[0] : c[1] > 0 ? c[1] : c[2] > 0 ? (object)c[2] : null;
        return new Hashtable { { "value", value }, { "denied", denied == 1 }, { "waiting", denied == 1 && waiting } };
      }
    }
    /**
     * Asks Windows (an administrator prompt on the PC) to put this user in Performance Log Users, the group
     * that may count frames. Windows applies it at the next sign-in. The prompt is shown from a thread of its
     * own, so nothing waits for the answer.
     */
    public static bool Allow() {
      var t = new System.Threading.Thread(AllowNow) { IsBackground = true }; t.Start();
      return true;
    }
    static void AllowNow() {
      var me = System.Security.Principal.WindowsIdentity.GetCurrent().Name.Replace("'", "''");
      var command = "try { Add-LocalGroupMember -SID 'S-1-5-32-559' -Member '" + me + "' -ErrorAction Stop } catch { if ($_.FullyQualifiedErrorId -notlike '*MemberExists*') { throw } }";
      try {
        var p = Process.Start(new ProcessStartInfo("powershell.exe", "-NoProfile -WindowStyle Hidden -EncodedCommand " + Convert.ToBase64String(System.Text.Encoding.Unicode.GetBytes(command))) { Verb = "runas", UseShellExecute = true, WindowStyle = ProcessWindowStyle.Hidden });
        if (p != null) p.WaitForExit(60000);
        lock (gate) tried = DateTime.MinValue;
      } catch { }
    }

    [DllImport("netapi32.dll", CharSet = CharSet.Unicode)] static extern int NetUserGetLocalGroups(string server, string user, int level, int flags, out IntPtr buffer, int most, out int read, out int total);
    [DllImport("netapi32.dll")] static extern int NetApiBufferFree(IntPtr buffer);
    /** Whether this user is already in the group that may count frames: Windows only applies it at the next sign-in. */
    static bool Given(string sid) {
      IntPtr list = IntPtr.Zero;
      try {
        var name = new System.Security.Principal.SecurityIdentifier(sid).Translate(typeof(System.Security.Principal.NTAccount)).Value;
        name = name.Substring(name.IndexOf('\\') + 1);
        int read, total; if (NetUserGetLocalGroups(null, System.Security.Principal.WindowsIdentity.GetCurrent().Name, 0, 1, out list, -1, out read, out total) != 0) return false;
        for (int i = 0; i < read; i++) if (string.Equals(Marshal.PtrToStringUni(Marshal.ReadIntPtr(list, i * IntPtr.Size)), name, StringComparison.OrdinalIgnoreCase)) return true;
      } catch { } finally { if (list != IntPtr.Zero) NetApiBufferFree(list); }
      return false;
    }

    static void Roll() {
      if ((DateTime.UtcNow - window).TotalSeconds < 1) return;
      double seconds = (DateTime.UtcNow - window).TotalSeconds; window = DateTime.UtcNow;
      counted = new Dictionary<int, int[]>();
      foreach (var kv in counting) counted[kv.Key] = new[] { (int)Math.Round(kv.Value[0] / seconds), (int)Math.Round(kv.Value[1] / seconds), (int)Math.Round(kv.Value[2] / seconds) };
      counting = new Dictionary<int, int[]>();
    }

    static void Count(IntPtr record) {
      try {
        int pid = Marshal.ReadInt32(record, 12); ushort id = (ushort)Marshal.ReadInt16(record, 40);
        var raw = new byte[16]; Marshal.Copy(record + 24, raw, 0, 16); var provider = new Guid(raw);
        int slot = provider == Dxgi && id == 42 ? 0 : provider == D3d9 && id == 1 ? 1 : provider == Kernel && id == 184 ? 2 : -1;
        if (slot < 0) return;
        lock (gate) {
          int[] c; if (!counting.TryGetValue(pid, out c)) counting[pid] = c = new int[3];
          c[slot]++;
        }
      } catch { }
    }

    static IntPtr Properties() {
      const int size = 120 + 1024;
      var p = Marshal.AllocHGlobal(size);
      for (int i = 0; i < size; i++) Marshal.WriteByte(p, i, 0);
      Marshal.WriteInt32(p, 0, size);              // Wnode.BufferSize
      Marshal.WriteInt32(p, 40, 1);                // Wnode.ClientContext: QPC clock
      Marshal.WriteInt32(p, 44, 0x00020000);       // Wnode.Flags: WNODE_FLAG_TRACED_GUID
      Marshal.WriteInt32(p, 64, 0x100);            // LogFileMode: real time
      Marshal.WriteInt32(p, 68, 1);                // FlushTimer: every second
      Marshal.WriteInt32(p, 116, 120);             // LoggerNameOffset
      return p;
    }

    static void Run() {
      var props = Properties(); IntPtr logfile = IntPtr.Zero; ulong session = 0, trace = ulong.MaxValue;
      try {
        ControlTraceW(0, Name, props, 1);           // a session left over from a crash: stop it first
        Marshal.FreeHGlobal(props); props = Properties();
        int started = StartTraceW(out session, Name, props);
        if (started != 0) { bool given = started == 5 && Given("S-1-5-32-559"); lock (gate) { denied = started == 5 ? 1 : 0; waiting = given; } return; }
        var dxgi = Dxgi; var d3d9 = D3d9; var kernel = Kernel;
        EnableTraceEx2(session, ref dxgi, 1, 4, 0, 0, 0, IntPtr.Zero);
        EnableTraceEx2(session, ref d3d9, 1, 4, 0, 0, 0, IntPtr.Zero);
        EnableTraceEx2(session, ref kernel, 1, 4, 0x8000000, 0, 0, IntPtr.Zero);   // keyword: presents only
        callback = Count;
        logfile = Marshal.AllocHGlobal(448);
        for (int i = 0; i < 448; i++) Marshal.WriteByte(logfile, i, 0);
        var name = Marshal.StringToHGlobalUni(Name);
        Marshal.WriteIntPtr(logfile, 8, name);                                      // LoggerName
        Marshal.WriteInt32(logfile, 28, 0x100 | 0x10000000);                        // real time, EVENT_RECORD callback
        Marshal.WriteIntPtr(logfile, 424, Marshal.GetFunctionPointerForDelegate(callback));
        trace = OpenTraceW(logfile);
        if (trace == ulong.MaxValue) { lock (gate) denied = 1; return; }
        lock (gate) denied = 2;
        // A watchdog stops the session ten seconds after the last question; ProcessTrace then returns.
        var watch = new System.Threading.Thread(() => {
          while (true) {
            System.Threading.Thread.Sleep(1000);
            lock (gate) { if ((DateTime.UtcNow - asked).TotalSeconds > 10) break; }
          }
          var stop = Properties(); ControlTraceW(0, Name, stop, 1); Marshal.FreeHGlobal(stop);
        }) { IsBackground = true };
        watch.Start();
        ProcessTrace(new[] { trace }, 1, IntPtr.Zero, IntPtr.Zero);
      } catch { }
      finally {
        if (trace != ulong.MaxValue) CloseTrace(trace);
        var stop = Properties(); ControlTraceW(0, Name, stop, 1); Marshal.FreeHGlobal(stop);
        Marshal.FreeHGlobal(props);
        lock (gate) { reader = null; counted = new Dictionary<int, int[]>(); if (denied == 2) denied = 0; }
      }
    }
  }

  public static class Play {
    // ---- Sound levels: sampled ten times a second on a thread of their own, handed over in batches ----
    static readonly object gate = new object();
    static List<double> outs = new List<double>(), mics = new List<double>();
    static System.Threading.Thread sampler;
    static DateTime asked = DateTime.MinValue;

    /** The levels since the last call (0..1, about ten a second) and whether the microphone is muted. */
    public static Hashtable Levels() {
      lock (gate) {
        asked = DateTime.UtcNow;
        if (sampler == null || !sampler.IsAlive) {
          sampler = new System.Threading.Thread(Sample) { IsBackground = true, Name = "Phone Deck levels" };
          sampler.SetApartmentState(System.Threading.ApartmentState.MTA);
          sampler.Start();
        }
        var r = new Hashtable { { "out", outs.ToArray() }, { "mic", mics.ToArray() }, { "micMuted", micMuted }, { "bands", bands.ToArray() }, { "bandCount", Bands } };
        outs = new List<double>(); mics = new List<double>(); bands = new List<double>();
        return r;
      }
    }
    static object micMuted = null;
    static string loopId;

    // ---- What the PC is playing, by pitch: Windows' own copy of the sound (loopback), cut into bands ----
    const int Bands = 16, Size = 2048;
    static List<double> bands = new List<double>();
    static IAudioClient loop; static IAudioCaptureClient capture; static int channels, bits; static bool floats;
    static readonly float[] ring = new float[Size]; static int written;

    static void OpenLoopback(IDeviceEnumerator devices) {
      CloseLoopback();
      var client = Open<IAudioClient>(devices, 0); if (client == null) return;
      IntPtr format; if (client.GetMixFormat(out format) != 0) return;
      try {
        int tag = Marshal.ReadInt16(format); channels = Marshal.ReadInt16(format, 2); bits = Marshal.ReadInt16(format, 14);
        floats = tag == 3 || (tag == -2 && new Guid(ReadBytes(format, 24, 16)) == new Guid("00000003-0000-0010-8000-00aa00389b71"));
        rate = Marshal.ReadInt32(format, 4);
        // Shared, loopback (0x20000), half a second of buffer: read every 100 ms, nothing is lost.
        if (client.Initialize(0, 0x20000, 5000000, 0, format, IntPtr.Zero) != 0) return;
      } finally { Marshal.FreeCoTaskMem(format); }
      var iid = typeof(IAudioCaptureClient).GUID; object service;
      if (client.GetService(ref iid, out service) != 0) return;
      capture = (IAudioCaptureClient)service; loop = client; loop.Start();
    }
    static int rate = 48000;
    static byte[] ReadBytes(IntPtr p, int at, int n) { var b = new byte[n]; Marshal.Copy(p + at, b, 0, n); return b; }
    static void CloseLoopback() { try { if (loop != null) loop.Stop(); } catch { } loop = null; capture = null; }

    /** Takes what was played since last time into the ring, then the loudness of each band, 0..1. */
    static double[] ReadBands() {
      if (capture == null) return null;
      uint next;
      while (capture.GetNextPacketSize(out next) == 0 && next > 0) {
        IntPtr data; uint frames, flags; ulong pos, qpc;
        if (capture.GetBuffer(out data, out frames, out flags, out pos, out qpc) != 0) break;
        bool silent = (flags & 2) != 0; int step = channels * bits / 8;
        for (int f = 0; f < frames; f++) {
          float v = 0;
          if (!silent) for (int c = 0; c < channels && c < 2; c++) {
            int at = f * step + c * bits / 8;
            v += floats ? BitConverter.ToSingle(BitConverter.GetBytes(Marshal.ReadInt32(data, at)), 0) : bits == 16 ? Marshal.ReadInt16(data, at) / 32768f : Marshal.ReadInt32(data, at) / 2147483648f;
          }
          ring[written] = v / Math.Min(2, Math.Max(1, channels)); written = (written + 1) % Size;
        }
        capture.ReleaseBuffer(frames);
      }
      // The newest Size samples, windowed, through an FFT.
      var re = new double[Size]; var im = new double[Size];
      for (int i = 0; i < Size; i++) re[i] = ring[(written + i) % Size] * (0.5 - 0.5 * Math.Cos(2 * Math.PI * i / (Size - 1)));
      Fft(re, im);
      var r = new double[Bands];
      double lo = 50, hi = Math.Min(16000, rate / 2.0);
      for (int b = 0; b < Bands; b++) {
        double f0 = lo * Math.Pow(hi / lo, (double)b / Bands), f1 = lo * Math.Pow(hi / lo, (double)(b + 1) / Bands);
        int i0 = Math.Max(1, (int)(f0 * Size / rate)), i1 = Math.Max(i0 + 1, (int)(f1 * Size / rate));
        double peak = 0;
        for (int i = i0; i < i1 && i < Size / 2; i++) peak = Math.Max(peak, Math.Sqrt(re[i] * re[i] + im[i] * im[i]));
        // dB against a full-scale sine (Size/4 after the window), shown from -60 dB to 0.
        // Plus 3 dB an octave above 1 kHz (less below): music is quieter up high, and the bars should all move.
        double db = 20 * Math.Log10(peak / (Size / 4.0) + 1e-9) + 3 * Math.Log(Math.Sqrt(f0 * f1) / 1000, 2);
        r[b] = Math.Round(Math.Max(0, Math.Min(1, (db + 60) / 60)), 2);
      }
      return r;
    }

    static void Fft(double[] re, double[] im) {
      int n = re.Length;
      for (int i = 1, j = 0; i < n; i++) {
        int bit = n >> 1; for (; (j & bit) != 0; bit >>= 1) j ^= bit; j ^= bit;
        if (i < j) { double t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
      }
      for (int len = 2; len <= n; len <<= 1) {
        double a = -2 * Math.PI / len, wr = Math.Cos(a), wi = Math.Sin(a);
        for (int i = 0; i < n; i += len) {
          double cr = 1, ci = 0;
          for (int k = 0; k < len / 2; k++) {
            int u = i + k, v = u + len / 2;
            double xr = re[v] * cr - im[v] * ci, xi = re[v] * ci + im[v] * cr;
            re[v] = re[u] - xr; im[v] = im[u] - xi; re[u] += xr; im[u] += xi;
            double t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
          }
        }
      }
    }

    static void Sample() {
      IDeviceEnumerator devices = null; IMeter outMeter = null, micMeter = null; IEndpointVolume micVolume = null;
      var refreshed = DateTime.MinValue;
      while (true) {
        lock (gate) { if ((DateTime.UtcNow - asked).TotalSeconds > 10) { sampler = null; CloseLoopback(); return; } }
        try {
          if ((DateTime.UtcNow - refreshed).TotalSeconds > 3) {
            // Again every few seconds: the default output or microphone may have changed.
            refreshed = DateTime.UtcNow;
            if (devices == null) devices = (IDeviceEnumerator)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")));
            outMeter = Open<IMeter>(devices, 0); micMeter = Open<IMeter>(devices, 1); micVolume = Open<IEndpointVolume>(devices, 1);
            // The loopback follows the default output: opened again only when it changed or was never opened.
            string id = null; IDevice d; if (devices.GetDefaultAudioEndpoint(0, 0, out d) == 0 && d != null) d.GetId(out id);
            if (id != loopId || loop == null) { loopId = id; try { OpenLoopback(devices); } catch { CloseLoopback(); } }
          }
          double[] spectrum = null; try { spectrum = ReadBands(); } catch { CloseLoopback(); loopId = null; }
          float a = 0, b = 0; bool m;
          if (outMeter != null) outMeter.GetPeakValue(out a);
          if (micMeter != null) micMeter.GetPeakValue(out b);
          object muted = null; if (micVolume != null && micVolume.GetMute(out m) == 0) muted = m;
          lock (gate) {
            outs.Add(Math.Round(a, 3)); mics.Add(Math.Round(b, 3)); micMuted = muted;
            if (outs.Count > 40) { outs.RemoveAt(0); mics.RemoveAt(0); }
            if (spectrum != null) { bands.AddRange(spectrum); if (bands.Count > 40 * Bands) bands.RemoveRange(0, Bands); }
          }
        } catch { devices = null; refreshed = DateTime.MinValue; CloseLoopback(); loopId = null; }
        System.Threading.Thread.Sleep(100);
      }
    }
    static T Open<T>(IDeviceEnumerator devices, int flow) where T : class {
      IDevice d; if (devices.GetDefaultAudioEndpoint(flow, 0, out d) != 0 || d == null) return null;
      var id = typeof(T).GUID; object o;
      return d.Activate(ref id, 23, IntPtr.Zero, out o) == 0 ? (T)o : null;
    }

    // ---- Discord ----
    /** In a call when Windows says Discord is using the microphone right now. Null when Discord has never used it. */
    public static object DiscordInCall() {
      try {
        using (var root = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone\NonPackaged")) {
          if (root == null) return null;
          bool seen = false;
          foreach (var name in root.GetSubKeyNames()) {
            if (!System.Text.RegularExpressions.Regex.IsMatch(name, @"#Discord(PTB|Canary)?\.exe$", System.Text.RegularExpressions.RegexOptions.IgnoreCase)) continue;
            seen = true;
            using (var k = root.OpenSubKey(name)) {
              var start = k == null ? null : k.GetValue("LastUsedTimeStart"); var stop = k == null ? null : k.GetValue("LastUsedTimeStop");
              if (start != null && Convert.ToInt64(start) != 0 && stop != null && Convert.ToInt64(stop) == 0) return true;
            }
          }
          return seen ? (object)false : null;
        }
      } catch { return null; }
    }

    // ---- Games ----
    static List<Hashtable> games; static DateTime listed = DateTime.MinValue;
    static string running; static DateTime since;

    /** Installed games, the most recently played first. Read again at most once a minute. */
    public static Hashtable[] Games() {
      if (games != null && (DateTime.UtcNow - listed).TotalSeconds < 60) return games.ToArray();
      var list = new List<Hashtable>();
      var all = new Dictionary<string, Place>();
      try { Steam(list); } catch { }
      try { Epic(list, all); } catch { }
      try { Riot(list, all); } catch { }
      try { Xbox(list, all); } catch { }
      try { Listed(list, all); } catch { }
      list.Sort((x, y) => { int by = ((long)y["played"]).CompareTo((long)x["played"]); return by != 0 ? by : string.Compare((string)x["name"], (string)y["name"], StringComparison.CurrentCultureIgnoreCase); });
      places = all; games = list; listed = DateTime.UtcNow;
      return list.ToArray();
    }

    static string SteamPath() {
      using (var k = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Valve\Steam")) {
        var p = k == null ? null : k.GetValue("SteamPath") as string;
        return string.IsNullOrEmpty(p) ? null : p.Replace('/', '\\');
      }
    }

    /** The quoted keys and values of a Steam .vdf/.acf file, with the path of blocks each one is in. */
    static IEnumerable<string[]> Vdf(string text) {
      var path = new List<string>(); string key = null;
      var m = System.Text.RegularExpressions.Regex.Matches(text, "\"((?:[^\"\\\\]|\\\\.)*)\"|([{}])");
      foreach (System.Text.RegularExpressions.Match t in m) {
        if (t.Groups[2].Success) {
          if (t.Groups[2].Value == "{") { path.Add(key ?? ""); key = null; } else if (path.Count > 0) path.RemoveAt(path.Count - 1);
          continue;
        }
        var s = t.Groups[1].Value.Replace("\\\\", "\\");
        if (key == null) { key = s; continue; }
        var at = new string[path.Count + 2]; path.CopyTo(at); at[path.Count] = key; at[path.Count + 1] = s;
        yield return at; key = null;
      }
    }

    static void Steam(List<Hashtable> list) {
      var root = SteamPath(); if (root == null) return;
      var libraries = new List<string> { root };
      var folders = Path.Combine(root, @"steamapps\libraryfolders.vdf");
      if (File.Exists(folders)) foreach (var kv in Vdf(File.ReadAllText(folders))) if (kv[kv.Length - 2] == "path") libraries.Add(kv[kv.Length - 1]);
      // Hours played and when, from the most recent user's settings.
      var played = new Dictionary<string, long>(); var minutes = new Dictionary<string, long>();
      var users = Path.Combine(root, "userdata");
      string config = null; var newest = DateTime.MinValue;
      if (Directory.Exists(users)) foreach (var u in Directory.GetDirectories(users)) {
        var f = Path.Combine(u, @"config\localconfig.vdf");
        if (File.Exists(f) && File.GetLastWriteTimeUtc(f) > newest) { newest = File.GetLastWriteTimeUtc(f); config = f; }
      }
      if (config != null) foreach (var kv in Vdf(File.ReadAllText(config))) {
        int n = kv.Length; if (n < 4 || !kv[n - 4].Equals("apps", StringComparison.OrdinalIgnoreCase)) continue;
        long v; if (!long.TryParse(kv[n - 1], out v)) continue;
        if (kv[n - 2] == "LastPlayed") played[kv[n - 3]] = v; else if (kv[n - 2] == "Playtime") minutes[kv[n - 3]] = v;
      }
      var seen = new HashSet<string>();
      foreach (var lib in libraries) {
        var apps = Path.Combine(lib, "steamapps"); if (!Directory.Exists(apps)) continue;
        foreach (var acf in Directory.GetFiles(apps, "appmanifest_*.acf")) {
          string id = null, name = null; long last = 0;
          foreach (var kv in Vdf(File.ReadAllText(acf))) {
            var k = kv[kv.Length - 2]; if (kv.Length != 3) continue;
            if (k == "appid") id = kv[2]; else if (k == "name") name = kv[2]; else if (k == "LastPlayed") long.TryParse(kv[2], out last);
          }
          if (id == null || name == null || id == "228980" || !seen.Add(id) || System.Text.RegularExpressions.Regex.IsMatch(name, "Redistributable|Steamworks|Proton|Steam Linux Runtime", System.Text.RegularExpressions.RegexOptions.IgnoreCase)) continue;
          long p; if (played.TryGetValue(id, out p)) last = Math.Max(last, p);
          long mins; minutes.TryGetValue(id, out mins);
          list.Add(new Hashtable { { "id", "steam:" + id }, { "store", "steam" }, { "app", id }, { "name", name }, { "played", last * 1000 }, { "minutes", mins } });
        }
      }
    }

    // Where each game of the stores below is, what opens it and its picture. Steam keeps its own way.
    class Place { public string Folder, Open, Args, Picture; }
    static Dictionary<string, Place> places = new Dictionary<string, Place>();
    static string Match(string text, string pattern) {
      var m = System.Text.RegularExpressions.Regex.Match(text ?? "", pattern, System.Text.RegularExpressions.RegexOptions.IgnoreCase);
      return m.Success ? m.Groups[1].Value : "";
    }
    static void Add(List<Hashtable> list, Dictionary<string, Place> all, string store, string app, string name, long played, Place at, string art) {
      app = System.Text.RegularExpressions.Regex.Replace(app ?? "", @"[^\w.!-]", "_");
      name = (name ?? "").Replace("\u2122", "").Replace("\u00ae", "").Trim();
      if (app == "" || name == "" || app.Length > 150 || all.ContainsKey(store + ":" + app)) return;
      // What Steam installed is already on the list, even when its own maker's store knows it too.
      if ((at.Folder ?? "").IndexOf(@"\steamapps\common\", StringComparison.OrdinalIgnoreCase) >= 0) return;
      all[store + ":" + app] = at;
      var game = new Hashtable { { "id", store + ":" + app }, { "store", store }, { "app", app }, { "name", name }, { "played", played }, { "minutes", 0L } };
      if (!string.IsNullOrEmpty(art)) game["art"] = art;
      list.Add(game);
    }
    static string Data(params string[] parts) { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), Path.Combine(parts)); }

    static string Json(string text, string key) {
      var v = Match(text, "\"" + key + "\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"");
      return v == "" ? "" : System.Text.RegularExpressions.Regex.Unescape(v);
    }
    static void Epic(List<Hashtable> list, Dictionary<string, Place> all) {
      var dir = Data("Epic", "EpicGamesLauncher", "Data", "Manifests");
      if (!Directory.Exists(dir)) return;
      string catalog = null;
      foreach (var f in Directory.GetFiles(dir, "*.item")) {
        var t = File.ReadAllText(f);
        if (!System.Text.RegularExpressions.Regex.IsMatch(t, "\"AppCategories\"\\s*:\\s*\\[[^\\]]*\"games\"")) continue;
        string app = Json(t, "AppName"), ns = Json(t, "CatalogNamespace"), item = Json(t, "CatalogItemId"), folder = Json(t, "InstallLocation"), exe = Json(t, "LaunchExecutable");
        if (app == "") continue;
        if (catalog == null) try { catalog = System.Text.Encoding.UTF8.GetString(Convert.FromBase64String(File.ReadAllText(Data("Epic", "EpicGamesLauncher", "Data", "Catalog", "catcache.bin")))); } catch { catalog = ""; }
        Add(list, all, "epic", app, Json(t, "DisplayName"), (long)(File.GetLastWriteTimeUtc(f) - new DateTime(1970, 1, 1)).TotalMilliseconds, new Place {
          Folder = folder, Picture = folder == "" || exe == "" ? "" : Path.Combine(folder, exe),
          Open = "com.epicgames.launcher://apps/" + Uri.EscapeDataString(ns + ":" + item + ":" + app) + "?action=launch&silent=true" }, EpicArt(catalog, item));
      }
    }
    /** The address of the tall cover in the list the Epic launcher keeps; only from Epic's own servers. */
    public static string EpicArt(string catalog, string item) {
      if (item == "" || catalog == "") return null;
      int at = catalog.IndexOf("\"id\":\"" + item + "\"", StringComparison.Ordinal); if (at < 0) return null;
      int from = catalog.IndexOf("\"keyImages\":[", at, StringComparison.Ordinal); if (from < 0) return null;
      int to = catalog.IndexOf(']', from); if (to < 0) return null;
      foreach (System.Text.RegularExpressions.Match m in System.Text.RegularExpressions.Regex.Matches(catalog.Substring(from, to - from), "\\{[^}]*\\}"))
        if (Json(m.Value, "type") == "DieselGameBoxTall") { var url = Json(m.Value, "url"); if (System.Text.RegularExpressions.Regex.IsMatch(url, @"^https://[\w-]+\.(epicgames|unrealengine)\.com/[^\s?]+$")) return url + "?h=600&w=450&resize=1&quality=medium"; }
      return null;
    }

    /** Riot's client keeps a folder for every game it knows, installed or not. */
    static void Riot(List<Hashtable> list, Dictionary<string, Place> all) {
      var dir = Data("Riot Games", "Metadata"); if (!Directory.Exists(dir)) return;
      string clients = File.ReadAllText(Data("Riot Games", "RiotClientInstalls.json")), client = Json(clients, "rc_live");
      if (client == "") client = Json(clients, "rc_default");
      client = client.Replace('/', '\\'); if (!File.Exists(client)) return;
      foreach (var d in Directory.GetDirectories(dir)) {
        var parts = Path.GetFileName(d).Split('.'); if (parts.Length != 2) continue;
        var settings = Path.Combine(d, Path.GetFileName(d) + ".product_settings.yaml"); if (!File.Exists(settings)) continue;
        var folder = Match(File.ReadAllText(settings), "product_install_full_path:\\s*\"([^\"]+)\"").Replace('/', '\\');
        if (folder == "" || !Directory.Exists(folder)) continue;
        string known = parts[0] == "valorant" ? "VALORANT" : parts[0] == "league_of_legends" ? "League of Legends" : parts[0] == "teamfighttactics" ? "Teamfight Tactics"
          : parts[0] == "bacon" ? "Legends of Runeterra" : parts[0] == "lion" ? "2XKO" : System.Globalization.CultureInfo.InvariantCulture.TextInfo.ToTitleCase(parts[0].Replace('_', ' '));
        Add(list, all, "riot", parts[0] + "." + parts[1], parts[1] == "live" ? known : known + " (" + parts[1].ToUpperInvariant() + ")", 0, new Place {
          Folder = folder, Picture = Path.Combine(d, Path.GetFileName(d) + ".ico"), Open = client, Args = "--launch-product=" + parts[0] + " --launch-patchline=" + parts[1] }, null);
      }
    }

    /** The end of a package's name that Windows makes from its publisher. */
    public static string PublisherId(string publisher) {
      byte[] hash; using (var sha = System.Security.Cryptography.SHA256.Create()) hash = sha.ComputeHash(System.Text.Encoding.Unicode.GetBytes(publisher));
      var bits = new System.Text.StringBuilder(); for (int i = 0; i < 8; i++) bits.Append(Convert.ToString(hash[i], 2).PadLeft(8, '0')); bits.Append('0');
      var id = new System.Text.StringBuilder(); for (int i = 0; i < 65; i += 5) id.Append("0123456789abcdefghjkmnpqrstvwxyz"[Convert.ToInt32(bits.ToString(i, 5), 2)]);
      return id.ToString();
    }
    /** What the Xbox app installs: each drive says in a small file the folder it uses. */
    static void Xbox(List<Hashtable> list, Dictionary<string, Place> all) {
      foreach (var drive in DriveInfo.GetDrives()) {
        if (drive.DriveType != DriveType.Fixed || !drive.IsReady) continue;
        var root = drive.RootDirectory.FullName; var name = "XboxGames";
        try { var b = File.ReadAllBytes(Path.Combine(root, ".GamingRoot")); if (b.Length > 10) name = System.Text.Encoding.Unicode.GetString(b, 8, b.Length - 8).Split('\0')[0]; } catch { }
        try { XboxIn(Path.Combine(root, name), list, all); } catch { }
      }
    }
    static void XboxIn(string folder, List<Hashtable> list, Dictionary<string, Place> all) {
      if (!Directory.Exists(folder)) return;
      foreach (var d in Directory.GetDirectories(folder)) try {
        string content = Path.Combine(d, "Content"), config = Path.Combine(content, "MicrosoftGame.config"); if (!File.Exists(config)) continue;
        var t = File.ReadAllText(config); Func<string, string, string> of = (tag, key) => WebUtility.HtmlDecode(Match(t, "<" + tag + "\\b[^>]*?\\s" + key + "\\s*=\\s*\"([^\"]*)\""));
        string id = of("Identity", "Name"), publisher = of("Identity", "Publisher"), app = of("Executable", "Id"), title = of("ShellVisuals", "DefaultDisplayName");
        if (id == "" || publisher == "") continue;
        var family = id + "_" + PublisherId(publisher) + "!" + (app == "" ? "Game" : app); string logo = "";
        foreach (var k in new[] { "Square480x480Logo", "Square150x150Logo", "StoreLogo" }) if (logo == "") { var f = of("ShellVisuals", k); if (f != "" && File.Exists(Path.Combine(content, f))) logo = Path.Combine(content, f); }
        if (logo == "") { var exe = of("Executable", "Name"); if (exe != "") logo = Path.Combine(content, exe); }
        Add(list, all, "xbox", family, title == "" || title.StartsWith("ms-resource", StringComparison.OrdinalIgnoreCase) ? Path.GetFileName(d) : title, 0, new Place { Folder = content, Picture = logo, Open = @"shell:appsFolder\" + family }, null);
      } catch { }
    }

    /** Battle.net, EA and Ubisoft say what they installed where Windows lists its programs; GOG and Ubisoft also have a list of their own. */
    static void Listed(List<Hashtable> list, Dictionary<string, Place> all) {
      var ubisoft = new Dictionary<string, string[]>();
      foreach (var view in new[] { Microsoft.Win32.RegistryView.Registry64, Microsoft.Win32.RegistryView.Registry32 })
      foreach (var hive in new[] { Microsoft.Win32.RegistryHive.LocalMachine, Microsoft.Win32.RegistryHive.CurrentUser })
      using (var top = Microsoft.Win32.RegistryKey.OpenBaseKey(hive, view)) using (var root = top.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall")) {
        if (root != null) foreach (var key in root.GetSubKeyNames()) try { using (var k = root.OpenSubKey(key)) {
          Func<string, string> of = n => (k.GetValue(n) as string ?? "").Trim();
          string name = of("DisplayName"), folder = of("InstallLocation").Trim('"').Replace('/', '\\'), icon = System.Text.RegularExpressions.Regex.Replace(of("DisplayIcon"), @",-?\d+$", "").Trim('"'), remove = of("UninstallString");
          if (key.StartsWith("Uplay Install ", StringComparison.OrdinalIgnoreCase)) { ubisoft[key.Substring(14)] = new[] { name, icon }; continue; }
          bool program = icon.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) && File.Exists(icon);
          if (remove.IndexOf("Blizzard Uninstaller.exe", StringComparison.OrdinalIgnoreCase) >= 0) {
            var uid = Match(remove, "--uid=\"?([\\w.-]+)");
            if (uid != "" && uid != "battle.net" && program) Add(list, all, "battlenet", uid, name, 0, new Place { Folder = folder == "" ? Path.GetDirectoryName(icon) : folder, Picture = icon, Open = icon }, null);
          } else if (folder != "" && program && File.Exists(Path.Combine(folder, @"__Installer\installerdata.xml")))
            Add(list, all, "ea", key, name, 0, new Place { Folder = folder, Picture = icon, Open = icon }, null);
        } } catch { }
      }
      using (var top = Microsoft.Win32.RegistryKey.OpenBaseKey(Microsoft.Win32.RegistryHive.LocalMachine, Microsoft.Win32.RegistryView.Registry32)) {
        using (var root = top.OpenSubKey(@"SOFTWARE\Ubisoft\Launcher\Installs")) if (root != null) foreach (var id in root.GetSubKeyNames()) try { using (var k = root.OpenSubKey(id)) {
          var folder = (k.GetValue("InstallDir") as string ?? "").Replace('/', '\\').TrimEnd('\\'); if (!System.Text.RegularExpressions.Regex.IsMatch(id, @"^\d{1,10}$") || !Directory.Exists(folder)) continue;
          string[] seen; ubisoft.TryGetValue(id, out seen);
          Add(list, all, "ubisoft", id, seen != null && seen[0] != "" ? seen[0] : Path.GetFileName(folder), 0, new Place { Folder = folder, Picture = seen == null ? "" : seen[1], Open = "uplay://launch/" + id + "/0" }, null);
        } } catch { }
        using (var root = top.OpenSubKey(@"SOFTWARE\GOG.com\Games")) if (root != null) foreach (var id in root.GetSubKeyNames()) try { using (var k = root.OpenSubKey(id)) {
          Func<string, string> of = n => k.GetValue(n) as string ?? "";
          // An extra of another game is not a game.
          if (of("dependsOn") != "" || !File.Exists(of("exe"))) continue;
          var ico = Path.Combine(of("path"), "goggame-" + id + ".ico");
          Add(list, all, "gog", id, of("gameName"), 0, new Place { Folder = of("path"), Picture = File.Exists(ico) ? ico : of("exe"), Open = of("exe"), Args = of("launchParam") }, null);
        } } catch { }
      }
    }

    /** A game's picture in base64, or null: Steam's own copy of the cover (the tall one, else the wide one); for the rest, the picture or icon it came with. */
    public static string Cover(string id) {
      try {
        if (id == null) return null;
        if (!id.StartsWith("steam:")) {
          Games(); Place at; if (!places.TryGetValue(id, out at) || string.IsNullOrEmpty(at.Picture) || !File.Exists(at.Picture)) return null;
          if (System.Text.RegularExpressions.Regex.IsMatch(at.Picture, @"\.(png|jpe?g)$", System.Text.RegularExpressions.RegexOptions.IgnoreCase)) return new FileInfo(at.Picture).Length < 3000000 ? Convert.ToBase64String(File.ReadAllBytes(at.Picture)) : null;
          return Native.Icon(at.Picture, 256);
        }
        var app = id.Substring(6);
        if (!System.Text.RegularExpressions.Regex.IsMatch(app, @"^\d{1,10}$")) return null;
        var root = SteamPath(); if (root == null) return null;
        var cache = Path.Combine(root, @"appcache\librarycache");
        var dir = Path.Combine(cache, app);
        var names = new[] { "library_600x900.jpg", "library_capsule.jpg", "library_header.jpg", "header.jpg" };
        foreach (var n in names) {
          string hit = null;
          var flat = Path.Combine(cache, app + "_" + n);
          if (File.Exists(flat)) hit = flat;
          else if (Directory.Exists(dir)) foreach (var f in Directory.GetFiles(dir, n, SearchOption.AllDirectories)) { hit = f; break; }
          if (hit != null && new FileInfo(hit).Length < 2000000) return Convert.ToBase64String(File.ReadAllBytes(hit));
        }
      } catch { }
      return null;
    }

    /** Opens a game from the list: only ids that are there, through its own store. */
    public static bool Launch(string id) {
      Hashtable hit = null;
      foreach (var g in Games()) if ((string)g["id"] == id) hit = g;
      if (hit == null) return false;
      Place at; if ((string)hit["store"] == "steam") at = new Place { Open = "steam://rungameid/" + hit["app"] }; else if (!places.TryGetValue(id, out at)) return false;
      try {
        var go = new ProcessStartInfo(at.Open, at.Args ?? "") { UseShellExecute = true };
        if (at.Open.Length > 2 && at.Open[1] == ':') go.WorkingDirectory = Path.GetDirectoryName(at.Open);
        Process.Start(go); return true;
      } catch { return false; }
    }

    [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr process, int flags, System.Text.StringBuilder name, ref int size);
    static DateTime looked = DateTime.MinValue; static string seen;
    /** The game a running program belongs to, by the folder it runs from: not Steam's, which says it itself. */
    static string Open() {
      if (places.Count == 0) return null;
      string found = null; var path = new System.Text.StringBuilder(1024);
      foreach (var p in Process.GetProcesses()) using (p) {
        if (found != null || p.Id < 8 || System.Text.RegularExpressions.Regex.IsMatch(p.ProcessName, "crash|launcher|helper|service|updat|anticheat|overlay|report", System.Text.RegularExpressions.RegexOptions.IgnoreCase)) continue;
        // 0x1000: only what is needed to ask where it is; games that protect themselves allow it.
        var h = OpenProcess(0x1000, false, p.Id); if (h == IntPtr.Zero) continue;
        try { int n = path.Capacity; path.Length = 0; if (!QueryFullProcessImageName(h, 0, path, ref n)) continue; } finally { CloseHandle(h); }
        var file = path.ToString();
        foreach (var g in places) if (!string.IsNullOrEmpty(g.Value.Folder) && file.StartsWith(g.Value.Folder.TrimEnd('\\') + "\\", StringComparison.OrdinalIgnoreCase)) { found = g.Key; break; }
      }
      return found;
    }

    /** The game being played, with when this session started; null when none. */
    public static Hashtable Running() {
      string id = null;
      try {
        using (var k = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Valve\Steam")) {
          var v = k == null ? null : k.GetValue("RunningAppID");
          if (v != null && Convert.ToInt64(v) > 0) id = "steam:" + Convert.ToInt64(v);
        }
      } catch { }
      if (id == null) {
        Games();
        if ((DateTime.UtcNow - looked).TotalSeconds > 3) { looked = DateTime.UtcNow; seen = Open(); }
        id = seen;
      }
      if (id == null) { running = null; return null; }
      if (id != running) { running = id; since = DateTime.UtcNow; }
      Hashtable game = null;
      foreach (var g in Games()) if ((string)g["id"] == id) game = g;
      return new Hashtable {
        { "id", id }, { "store", id.Substring(0, id.IndexOf(':')) }, { "app", id.Substring(id.IndexOf(':') + 1) },
        { "name", game == null ? "" : game["name"] }, { "minutes", game == null ? 0L : game["minutes"] },
        { "since", (long)(since - new DateTime(1970, 1, 1)).TotalMilliseconds }
      };
    }
  }

  /**
   * What the panel's alerts and automatic pages look at: whether the internet answers, the downloads that finish and the
   * program in front. It works beside the readings while they are asked for, and stops by itself soon after they are not.
   */
  public static class Watch {
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd, System.Text.StringBuilder text, int max);
    [DllImport("shell32.dll")] static extern int SHGetKnownFolderPath([MarshalAs(UnmanagedType.LPStruct)] Guid id, uint flags, IntPtr token, out IntPtr path);

    static readonly object gate = new object();
    static readonly string[] Partial = { ".crdownload", ".part", ".partial", ".tmp", ".temp", ".opdownload", ".download", ".!ut", ".aria2" };
    static System.Threading.Thread worker;
    static DateTime asked, probed;
    static bool wantNet, wantFiles;
    static object online;
    static int misses;
    static Dictionary<string, long> known;
    static readonly Dictionary<string, long> growing = new Dictionary<string, long>();
    static readonly List<Hashtable> done = new List<Hashtable>();
    static uint frontPid; static string frontName = "";

    public static Hashtable Now(bool net, bool downloads) {
      lock (gate) {
        asked = DateTime.UtcNow;
        if (!net) { online = null; misses = 0; }
        if (!downloads) { known = null; done.Clear(); }
        wantNet = net; wantFiles = downloads;
        if ((net || downloads) && (worker == null || !worker.IsAlive)) {
          // Whatever changed while nobody was looking is not news.
          known = null; online = null; misses = 0; probed = DateTime.MinValue;
          worker = new System.Threading.Thread(Work) { IsBackground = true };
          worker.Start();
        }
        return new Hashtable { { "online", online }, { "files", done.ToArray() }, { "front", Front() } };
      }
    }

    /** The program's name; Store apps share one host, so theirs carries the window's title. The same as Wins.List gives. */
    static string Front() {
      var hwnd = GetForegroundWindow();
      if (hwnd == IntPtr.Zero) return "";
      uint pid;
      GetWindowThreadProcessId(hwnd, out pid);
      if (pid != frontPid) {
        frontPid = pid; frontName = "";
        try { using (var p = Process.GetProcessById((int)pid)) frontName = p.ProcessName; } catch { }
      }
      if (frontName != "ApplicationFrameHost") return frontName;
      var title = new System.Text.StringBuilder(256);
      GetWindowText(hwnd, title, 256);
      return frontName + ":" + title;
    }

    static void Work() {
      while (true) {
        bool net, files;
        lock (gate) {
          if ((DateTime.UtcNow - asked).TotalSeconds > 20) { worker = null; return; }
          net = wantNet; files = wantFiles;
        }
        try { if (net && (DateTime.UtcNow - probed).TotalSeconds >= 5) { probed = DateTime.UtcNow; Probe(); } } catch { }
        try { if (files) Scan(); } catch { }
        System.Threading.Thread.Sleep(2000);
      }
    }

    static bool Reach(string address) {
      try {
        using (var c = new System.Net.Sockets.TcpClient()) {
          var r = c.BeginConnect(address, 443, null, null);
          if (!r.AsyncWaitHandle.WaitOne(1500)) return false;
          c.EndConnect(r);
          return true;
        }
      } catch { return false; }
    }

    static void Probe() {
      bool ok = Reach("1.1.1.1") || Reach("8.8.8.8");
      lock (gate) {
        if (!wantNet) return;
        misses = ok ? 0 : misses + 1;
        // One lost answer is nothing; two in a row is the internet down.
        if (ok) online = true; else if (misses >= 2) online = false;
      }
    }

    static string Folder() {
      IntPtr p;
      if (SHGetKnownFolderPath(new Guid("374DE290-123F-4565-9164-39C4925E467B"), 0, IntPtr.Zero, out p) != 0) return null;
      try { return Marshal.PtrToStringUni(p); } finally { Marshal.FreeCoTaskMem(p); }
    }

    static void Scan() {
      var folder = Folder();
      if (folder == null || !Directory.Exists(folder)) return;
      var now = new Dictionary<string, long>(StringComparer.OrdinalIgnoreCase);
      foreach (var f in new DirectoryInfo(folder).EnumerateFiles()) {
        if ((f.Attributes & (FileAttributes.Hidden | FileAttributes.System)) != 0 || Array.IndexOf(Partial, f.Extension.ToLowerInvariant()) >= 0) continue;
        now[f.Name] = f.Length;
      }
      lock (gate) {
        if (!wantFiles) return;
        if (known == null) { known = now; growing.Clear(); return; }
        // A file that only got another name leaves one of the same size missing.
        var missing = new List<long>();
        foreach (var k in known) if (!now.ContainsKey(k.Key)) missing.Add(k.Value);
        foreach (var f in now) {
          if (known.ContainsKey(f.Key)) continue;
          if (missing.Remove(f.Value)) { known[f.Key] = f.Value; continue; }
          long before;
          bool still = growing.TryGetValue(f.Key, out before) && before == f.Value;
          growing[f.Key] = f.Value;
          if (f.Value == 0 || !still || !Closed(Path.Combine(folder, f.Key))) continue;
          growing.Remove(f.Key);
          known[f.Key] = f.Value;
          done.Add(new Hashtable { { "name", f.Key }, { "size", f.Value }, { "at", (long)(DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds } });
        }
        foreach (var gone in new List<string>(known.Keys)) if (!now.ContainsKey(gone)) known.Remove(gone);
        foreach (var gone in new List<string>(growing.Keys)) if (!now.ContainsKey(gone)) growing.Remove(gone);
        var old = (long)(DateTime.UtcNow.AddSeconds(-60) - new DateTime(1970, 1, 1)).TotalMilliseconds;
        done.RemoveAll(d => (long)d["at"] < old);
        if (done.Count > 10) done.RemoveRange(0, done.Count - 10);
      }
    }

    /** Nobody is still writing it. */
    static bool Closed(string file) {
      try { using (File.Open(file, FileMode.Open, FileAccess.Read, FileShare.Read)) return true; } catch { return false; }
    }
  }

  /** Files by name, from the index Windows already keeps: nothing is read or walked. */
  public static class Finder {
    [DllImport("shlwapi.dll", CharSet = CharSet.Unicode)] static extern bool AssocIsDangerous(string extension);
    static readonly HashSet<string> found = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    // Besides what Windows itself calls dangerous.
    static readonly string[] Runs = { ".exe", ".com", ".bat", ".cmd", ".ps1", ".psm1", ".psd1", ".ps1xml", ".vbs", ".vbe", ".js", ".jse", ".wsf", ".wsh", ".wsc", ".msi", ".msp", ".mst", ".msix", ".msixbundle", ".appx", ".appxbundle", ".appinstaller",
      ".scr", ".pif", ".cpl", ".hta", ".lnk", ".url", ".reg", ".jar", ".jnlp", ".py", ".pyw", ".pyz", ".sh", ".ahk", ".msc", ".inf", ".scf", ".gadget", ".application", ".appref-ms", ".chm", ".iso", ".img", ".vhd", ".vhdx", ".library-ms", ".search-ms", ".settingcontent-ms", ".rdp", ".theme", ".diagcab", ".dll", ".xll", ".docm", ".xlsm", ".pptm" };

    static bool Dangerous(string path) {
      var e = Path.GetExtension(path).ToLowerInvariant();
      if (e == "") return true;
      if (Array.IndexOf(Runs, e) >= 0) return true;
      try { return AssocIsDangerous(e); } catch { return true; }
    }

    public static Hashtable[] Files(string query) {
      var where = "";
      int n = 0;
      foreach (var word in (query ?? "").Split(new[] { ' ', '\t' }, StringSplitOptions.RemoveEmptyEntries)) {
        if (++n > 6) break;
        // % _ [ ] mean something in LIKE; _ stands for any one character.
        var w = System.Text.RegularExpressions.Regex.Replace(word.Length > 60 ? word.Substring(0, 60) : word, "[%\\[\\]\"\\p{C}]", "_").Replace("'", "''");
        where += " AND System.FileName LIKE '%" + w + "%'";
      }
      if (where == "") return new Hashtable[0];
      var list = new List<Hashtable>();
      try {
        using (var db = new System.Data.OleDb.OleDbConnection("Provider=Search.CollatorDSO;Extended Properties='Application=Windows';")) {
          db.Open();
          using (var ask = db.CreateCommand()) {
            ask.CommandTimeout = 4;
            ask.CommandText = "SELECT TOP 40 System.ItemUrl FROM SystemIndex WHERE SCOPE='file:'" + where + " ORDER BY System.DateModified DESC";
            using (var r = ask.ExecuteReader()) while (r.Read() && list.Count < 20) {
              var url = r[0] as string;
              if (url == null || !url.StartsWith("file:", StringComparison.OrdinalIgnoreCase)) continue;
              var path = url.Substring(5).TrimStart('/').Replace('/', '\\');
              // Only what is on this PC's own drives, and still there.
              if (path.Length < 4 || path[1] != ':') continue;
              try {
                bool dir = Directory.Exists(path);
                if (!dir && !File.Exists(path)) continue;
                var info = dir ? (FileSystemInfo)new DirectoryInfo(path) : new FileInfo(path);
                list.Add(new Hashtable { { "path", path }, { "name", info.Name }, { "folder", Path.GetDirectoryName(path) }, { "dir", dir }, { "run", !dir && Dangerous(path) },
                  { "size", dir ? 0L : ((FileInfo)info).Length }, { "time", (long)(info.LastWriteTimeUtc - new DateTime(1970, 1, 1)).TotalMilliseconds } });
              } catch { }
            }
          }
        }
      } catch { if (list.Count == 0) return null; }
      if (found.Count > 2000) found.Clear();
      foreach (var f in list) found.Add((string)f["path"]);
      return list.ToArray();
    }

    /** Only what a search gave. What could run something is never opened, only shown in its folder. */
    public static bool Open(string path, bool folder) {
      if (string.IsNullOrEmpty(path) || !found.Contains(path)) return false;
      bool dir = Directory.Exists(path);
      if (!dir && !File.Exists(path)) return false;
      if (folder) { using (Process.Start("explorer.exe", "/select,\"" + path + "\"")) return true; }
      if (!dir && Dangerous(path)) return false;
      using (Process.Start(new ProcessStartInfo(path) { UseShellExecute = true })) return true;
    }
  }

  /** A picture of one screen, only when asked for. It stays in memory, to be able to copy it, until the next one. */
  public static class Capture {
    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    static byte[] last;
    static string lastId;

    static byte[] Jpeg(Bitmap picture, long quality) {
      using (var ms = new MemoryStream()) {
        var codec = Array.Find(ImageCodecInfo.GetImageEncoders(), c => c.MimeType == "image/jpeg");
        var q = new EncoderParameters(1);
        q.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, quality);
        picture.Save(ms, codec, q);
        return ms.ToArray();
      }
    }

    public static Hashtable Take(string id) {
      IntPtr was = IntPtr.Zero;
      // In real pixels, whatever the screen's scale.
      try { was = SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch (EntryPointNotFoundException) { }
      try {
        var all = Screens.All();
        int i = all.FindIndex(s => s.Device == id);
        if (i < 0) i = all.FindIndex(s => s.Primary);
        if (i < 0) return null;
        var b = all[i].Bounds;
        using (var full = new Bitmap(b.Right - b.Left, b.Bottom - b.Top, PixelFormat.Format24bppRgb)) {
          using (var g = Graphics.FromImage(full)) g.CopyFromScreen(b.Left, b.Top, 0, 0, full.Size);
          // Small enough to travel in one piece.
          byte[] data = null;
          foreach (var quality in new long[] { 88, 75, 60, 40 }) { data = Jpeg(full, quality); if (data.Length < 2400000) break; }
          last = data; lastId = Guid.NewGuid().ToString("N");
          return new Hashtable { { "id", lastId }, { "data", Convert.ToBase64String(data) }, { "width", full.Width }, { "height", full.Height } };
        }
      } catch { return null; }
      finally { if (was != IntPtr.Zero) SetThreadDpiAwarenessContext(was); }
    }

    public static bool Copy(string id) {
      var data = last;
      if (data == null || id != lastId) return false;
      bool ok = false;
      var t = new System.Threading.Thread(() => {
        try { using (var ms = new MemoryStream(data)) using (var picture = new Bitmap(ms)) System.Windows.Forms.Clipboard.SetDataObject(new System.Windows.Forms.DataObject(System.Windows.Forms.DataFormats.Bitmap, picture), true, 5, 100); ok = true; } catch { }
      });
      t.SetApartmentState(System.Threading.ApartmentState.STA);
      t.Start();
      return t.Join(4000) && ok;
    }
  }
}
