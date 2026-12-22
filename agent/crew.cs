// Claude Code, used from the panel: a conversation, tasks in a project, what its sessions left written, and its
// permission questions. One copy of the rules for the installed Phone Deck and for a PC connected by command.
// Everything goes in and out as JSON text. Nothing here waits for Claude: slow work runs on its own threads.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;

namespace DeskPilotCrew {
  using Map = Dictionary<string, object>;

  /** A process and everything it starts, ended together; also when this window is closed by force. */
  sealed class Job : IDisposable {
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr security, string name);
    [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job, int kind, IntPtr info, uint size);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll")] static extern bool TerminateJobObject(IntPtr job, uint code);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    IntPtr handle;
    public Job() {
      handle = CreateJobObject(IntPtr.Zero, null);
      // JOBOBJECT_EXTENDED_LIMIT_INFORMATION with only KILL_ON_JOB_CLOSE set, at the place of LimitFlags.
      int size = IntPtr.Size == 8 ? 144 : 112;
      var info = Marshal.AllocHGlobal(size);
      try {
        for (int i = 0; i < size; i++) Marshal.WriteByte(info, i, 0);
        Marshal.WriteInt32(info, 16, 0x2000);
        SetInformationJobObject(handle, 9, info, (uint)size);
      } finally { Marshal.FreeHGlobal(info); }
    }
    public bool Add(Process p) { return AssignProcessToJobObject(handle, p.Handle); }
    public void Dispose() { lock (this) { if (handle == IntPtr.Zero) return; TerminateJobObject(handle, 1); CloseHandle(handle); handle = IntPtr.Zero; } }
  }

  /** What one of Claude Code's session files says. It only grows, so each reading goes on where the last one ended. */
  sealed class Log {
    public string Path, Sid, Cwd = "", Text = "";
    public long Offset, Worked, Tokens, Last;
    public readonly Dictionary<string, long> Seen = new Dictionary<string, long>();
    public readonly Dictionary<string, long> Days = new Dictionary<string, long>();
    public readonly List<string> Files = new List<string>();

    static readonly Regex CwdField = new Regex("\"cwd\":(\"(?:[^\"\\\\]|\\\\.)*\")");

    public void Read() {
      using (var fs = new FileStream(Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) {
        if (fs.Length < Offset) { Offset = Worked = Tokens = Last = 0; Seen.Clear(); Days.Clear(); Files.Clear(); Text = ""; }
        if (fs.Length == Offset) return;
        fs.Seek(Offset, SeekOrigin.Begin);
        var line = new MemoryStream();
        var buf = new byte[1 << 16];
        int n;
        while ((n = fs.Read(buf, 0, buf.Length)) > 0) {
          int from = 0;
          for (int i = 0; i < n; i++) {
            if (buf[i] != 10) continue;
            line.Write(buf, from, i - from);
            Offset += line.Length + 1;
            from = i + 1;
            try { Line(Encoding.UTF8.GetString(line.GetBuffer(), 0, (int)line.Length)); } catch { }
            line.SetLength(0);
          }
          // A line still being written stays for the next reading.
          line.Write(buf, from, n - from);
        }
      }
    }

    void Line(string s) {
      if (Cwd == "") { var m = CwdField.Match(s); if (m.Success) Cwd = Crew.Json().Deserialize<string>(m.Groups[1].Value) ?? ""; }
      bool said = s.IndexOf("\"type\":\"assistant\"", StringComparison.Ordinal) >= 0;
      bool user = !said && s.IndexOf("\"type\":\"user\"", StringComparison.Ordinal) >= 0;
      if (!said && !user) return;
      int t = s.LastIndexOf("\"timestamp\":\"", StringComparison.Ordinal);
      DateTime at;
      if (t < 0 || !DateTime.TryParse(s.Substring(t + 13, Math.Min(24, s.Length - t - 13)).TrimEnd('"', ',', '}'), null, System.Globalization.DateTimeStyles.AdjustToUniversal | System.Globalization.DateTimeStyles.AssumeUniversal, out at)) return;
      long ms = Crew.Ms(at);
      // The time between an answer and the next question is the person's, not Claude's.
      bool asks = user && s.IndexOf("\"tool_result\"", StringComparison.Ordinal) < 0;
      if (Last > 0 && !asks && ms > Last && ms - Last < 600000) Worked += ms - Last;
      Last = Math.Max(Last, ms);
      if (!said) return;
      var row = Crew.Json().DeserializeObject(s) as Map;
      var msg = Crew.Sub(row, "message");
      if (msg == null) return;
      var use = Crew.Sub(msg, "usage");
      var id = Crew.Str(msg, "id");
      if (use != null && id != "") {
        // The same message is written once for each of its parts, with the count repeated.
        long now = Crew.Spent(use), was;
        Seen.TryGetValue(id, out was);
        if (now > was) {
          var day = at.ToLocalTime().ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
          long d;
          Days.TryGetValue(day, out d);
          Days[day] = d + now - was;
          Tokens += now - was;
          Seen[id] = now;
        }
      }
      object side;
      if (row.TryGetValue("isSidechain", out side) && true.Equals(side)) return;
      foreach (var part in Crew.List(msg, "content")) {
        var p = part as Map;
        if (Crew.Str(p, "type") == "text" && Crew.Str(p, "text").Trim() != "") Text = Crew.Str(p, "text");
        if (Crew.Str(p, "type") == "tool_use") Crew.Changed(Files, Crew.Str(p, "name"), Crew.Sub(p, "input"));
      }
    }
  }

  sealed class Ask {
    public string Id, Request, Tool, Text = "", File = "", Old, New, Always = "", Session, Project;
    public Map Input;
    public List<object> Rules = new List<object>();
    public bool Cut;
    /** Claude's own questions, or a plan to approve; and what the person said to them. */
    public List<object> Questions;
    public string Plan, Words = "";
    public Map Answers;
    public long Since = Crew.Ms(DateTime.UtcNow);
    /** Only for a session of the PC: gives the answer to Claude Code, which is waiting for it. */
    public Action<string> Reply;
    public Map View() {
      var v = new Map { { "id", Id }, { "session", Session }, { "project", Project }, { "tool", Tool }, { "text", Text }, { "cut", Cut }, { "always", Always }, { "since", Since } };
      if (File != "") { v["file"] = File; v["old"] = Old ?? ""; v["new"] = New ?? ""; }
      if (Questions != null) v["questions"] = Questions;
      if (Plan != null) v["plan"] = Plan;
      return v;
    }
  }

  /** A turn of Claude Code started from the panel, and what it left. */
  sealed class Run {
    public string Id, Cwd, Project, Sid = "", State = "working", Text = "", Problem = "", Prompt = "";
    public bool Chat, Stopped, Answered;
    public long Since = Crew.Ms(DateTime.UtcNow), Began = Crew.Ms(DateTime.UtcNow), Worked;
    public Process Process;
    public Job Job;
    public readonly object Pen = new object();
    public readonly List<Map> Steps = new List<Map>();
    public readonly List<string> Files = new List<string>();
    public readonly Dictionary<string, long> Spent = new Dictionary<string, long>();
    public readonly List<Ask> Asks = new List<Ask>();
    public void Set(string state) { if (State != state) { State = state; Since = Crew.Ms(DateTime.UtcNow); } }
    public long Tokens { get { long n = 0; foreach (var v in Spent.Values) n += v; return n; } }
  }

  sealed class Seen { public string Id, Project, State, Path = ""; public long Since; }

  public static class Crew {
    static readonly object gate = new object();
    static readonly List<Map> talk = new List<Map>();
    static readonly List<Run> tasks = new List<Run>();
    static readonly Dictionary<string, Seen> sessions = new Dictionary<string, Seen>();
    static readonly List<Ask> outside = new List<Ask>();
    static Run chat;
    static string chatSid = "", chatProblem = "";
    const int Longest = 40000, MostTasks = 3;

    // ---- Small tools ----

    internal static JavaScriptSerializer Json() { return new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 200 }; }
    internal static long Ms(DateTime utc) { return (long)(utc - new DateTime(1970, 1, 1)).TotalMilliseconds; }
    static long Now { get { return Ms(DateTime.UtcNow); } }
    internal static string Str(Map m, string key) { object v; return m != null && m.TryGetValue(key, out v) && v is string ? (string)v : ""; }
    internal static bool Yes(Map m, string key) { object v; return m != null && m.TryGetValue(key, out v) && true.Equals(v); }
    internal static Map Sub(Map m, string key) { object v; return m != null && m.TryGetValue(key, out v) ? v as Map : null; }
    internal static object[] List(Map m, string key) { object v; return m != null && m.TryGetValue(key, out v) && v is object[] ? (object[])v : new object[0]; }
    static long Num(Map m, string key) { object v; try { return m.TryGetValue(key, out v) && v != null ? Convert.ToInt64(v) : 0; } catch { return 0; } }
    /** What a message used: what went in for the first time and what came out. What Claude read again from its cache costs far less and would hide the rest. */
    internal static long Spent(Map usage) { return Num(usage, "input_tokens") + Num(usage, "cache_creation_input_tokens") + Num(usage, "output_tokens"); }
    static string Leaf(string path) {
      var name = Path.GetFileName((path ?? "").TrimEnd('\\', '/'));
      return string.IsNullOrEmpty(name) ? "Claude Code" : name;
    }
    internal static void Changed(List<string> files, string tool, Map input) {
      if (tool != "Edit" && tool != "Write" && tool != "NotebookEdit" && tool != "MultiEdit") return;
      var f = Str(input, "file_path"); if (f == "") f = Str(input, "notebook_path");
      if (f == "") return;
      f = Leaf(f);
      if (!files.Contains(f) && files.Count < 50) files.Add(f);
    }
    static string Short(string s, int max) { return s.Length > max ? s.Substring(0, max) : s; }
    static string Home { get { return Environment.GetFolderPath(Environment.SpecialFolder.UserProfile); } }
    static string ClaudeHome { get { var d = Environment.GetEnvironmentVariable("CLAUDE_CONFIG_DIR"); return string.IsNullOrEmpty(d) ? Path.Combine(Home, ".claude") : d; } }

    // ---- What the panel asks for ----

    public static string Do(string json) {
      object r;
      try {
        var o = Json().DeserializeObject(json) as Map;
        r = Act(Str(o, "act"), o);
      } catch (Exception e) { r = Fail("failed", e.Message); }
      return Json().Serialize(r);
    }
    static Map Fail(string error, string why = "") { return new Map { { "ok", false }, { "error", error }, { "why", Short(why, 300) } }; }
    static Map Good() { return new Map { { "ok", true } }; }

    static object Act(string act, Map o) {
      switch (act) {
        case "chat": return Say(Str(o, "text"));
        case "chat-new": lock (gate) { if (chat != null) Stop(chat); chat = null; chatSid = ""; chatProblem = ""; talk.Clear(); } return Good();
        case "projects": return new Map { { "list", Projects() } };
        case "task": return Begin(Str(o, "path"), Str(o, "text"));
        case "more": return More(Str(o, "id"), Str(o, "text"));
        case "stop": return Halt(Str(o, "id"));
        case "stop-all": lock (gate) foreach (var t in tasks) Stop(t); return Good();
        case "answer": return new Map { { "ok", Answer(Str(o, "id"), Str(o, "answer"), Sub(o, "answers"), Str(o, "text")) } };
        case "detail": return Detail(Str(o, "id"));
        case "history": return History();
        case "hooks": return Hooks(Yes(o, "on")) ? Good() : Fail("claude-settings");
        case "resume": if (HooksOn()) Listen(true); return Good();
      }
      return Fail("unknown");
    }

    /** Everything that changes by itself, for the panel. */
    public static string State() {
      lock (gate) {
        var ask = new List<object>();
        var list = new List<object>();
        foreach (var t in tasks) {
          foreach (var a in t.Asks) ask.Add(a.View());
          list.Add(new Map { { "id", t.Id }, { "tool", "claude" }, { "project", t.Project }, { "state", t.State }, { "since", t.Since }, { "own", true } });
        }
        foreach (var a in outside) ask.Add(a.View());
        var old = new List<string>();
        foreach (var s in sessions.Values) {
          // A window closed by force never says goodbye, so old news expires.
          if (Now - s.Since > (s.State == "done" ? 30 : 120) * 60000L) { old.Add(s.Id); continue; }
          list.Add(new Map { { "id", s.Id }, { "tool", "claude" }, { "project", s.Project }, { "state", s.State }, { "since", s.Since } });
        }
        foreach (var id in old) sessions.Remove(id);
        var said = new List<object>(talk.ToArray());
        bool busy = chat != null && chat.State == "working";
        if (busy && chat.Text != "") said.Add(new Map { { "me", false }, { "text", chat.Text } });
        return Json().Serialize(new Map { { "sessions", list }, { "permissions", ask }, { "hooks", hooked },
          { "chat", new Map { { "busy", busy }, { "problem", chatProblem }, { "messages", said } } } });
      }
    }

    // ---- Claude Code itself ----

    static string program, programProblem = "";
    static DateTime programAt;

    static string FindClaude() {
      var folders = new List<string>();
      foreach (var from in new[] { EnvironmentVariableTarget.Process, EnvironmentVariableTarget.User, EnvironmentVariableTarget.Machine })
        folders.AddRange((Environment.GetEnvironmentVariable("PATH", from) ?? "").Split(';'));
      folders.Add(Path.Combine(Home, ".local\\bin"));
      foreach (var f in folders) foreach (var name in new[] { "claude.exe", "claude.cmd" }) {
        try { var p = Path.Combine(Environment.ExpandEnvironmentVariables(f.Trim().Trim('"')), name); if (f.Trim() != "" && File.Exists(p)) return p; } catch { }
      }
      return null;
    }

    static ProcessStartInfo Command(string args, string cwd) {
      bool cmd = program.EndsWith(".cmd", StringComparison.OrdinalIgnoreCase);
      var info = new ProcessStartInfo(cmd ? "cmd.exe" : program, cmd ? "/d /s /c \"\"" + program + "\" " + args + "\"" : args) {
        UseShellExecute = false, CreateNoWindow = true, RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
        StandardOutputEncoding = new UTF8Encoding(false), StandardErrorEncoding = new UTF8Encoding(false), WorkingDirectory = cwd };
      // When Phone Deck itself was started from inside Claude Code.
      foreach (var v in new[] { "CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT", "CLAUDE_CODE_SSE_PORT" }) info.EnvironmentVariables.Remove(v);
      return info;
    }

    /** '' when Claude Code is here and new enough: older ones do not know these options. */
    static string Ready() {
      if (program != null && programProblem == "" && File.Exists(program) && File.GetLastWriteTimeUtc(program) == programAt) return "";
      program = FindClaude();
      if (program == null) return programProblem = "missing";
      programAt = File.GetLastWriteTimeUtc(program);
      try {
        using (var p = Process.Start(Command("--version", Path.GetTempPath()))) {
          p.StandardInput.Close();
          p.ErrorDataReceived += (s, e) => { };
          p.BeginErrorReadLine();
          var read = p.StandardOutput.ReadToEndAsync();
          if (!read.Wait(10000)) { try { p.Kill(); } catch { } return programProblem = "failed"; }
          var m = Regex.Match(read.Result, @"(\d+)\.(\d+)\.(\d+)");
          if (!m.Success) return programProblem = "failed";
          var v = new Version(m.Value);
          return programProblem = v < new Version(2, 1, 273) ? "old" : "";
        }
      } catch { return programProblem = "failed"; }
    }

    static string TempFolder { get { var d = Path.Combine(Path.GetTempPath(), "Phone Deck"); Directory.CreateDirectory(d); return d; } }

    /** Commands always ask, even the ones Claude Code takes for harmless. */
    static string Rules() {
      var file = Path.Combine(TempFolder, "claude-rules.json");
      File.WriteAllText(file, "{\"permissions\":{\"ask\":[\"Bash\",\"PowerShell\"]},\"disableAllHooks\":true}");
      return file;
    }

    const string Talk = "You are Claude, talking with someone through a small panel on their phone. Answer in their language, briefly and clearly, in plain text: no tables and no headings. You have no tools here and cannot see their files.";
    const string Work = "The person follows this work from a phone. If the project has a CLAUDE.md, read it first. When a choice is really theirs, ask it with AskUserQuestion, in few and short options; otherwise decide yourself. They also allow or deny each action. If they deny one, do not try it another way: explain what is left. End with a short summary in their language, in plain text.";

    static void Launch(Run r, string prompt, string resume, bool fork) {
      // Its own settings only: a project or the user may have allowed things that here have to be asked.
      var args = "-p --input-format stream-json --output-format stream-json --verbose --strict-mcp-config --setting-sources= --settings \"" + Rules() + "\"";
      if (r.Chat) args += " --include-partial-messages --tools= --system-prompt \"" + Talk + "\"";
      else args += " --permission-mode manual --permission-prompt-tool stdio --tools Read,Glob,Grep,Edit,Write,NotebookEdit,Bash,PowerShell,WebSearch,WebFetch,AskUserQuestion --append-system-prompt \"" + Work + "\"";
      if (resume != "") args += " --resume " + resume + (fork ? " --fork-session" : "");
      r.Job = new Job();
      r.Process = Process.Start(Command(args, r.Cwd));
      r.Job.Add(r.Process);
      r.Process.ErrorDataReceived += (s, e) => { };
      r.Process.BeginErrorReadLine();
      Send(r, new Map { { "type", "user" }, { "message", new Map { { "role", "user" }, { "content", prompt } } } });
      new Thread(() => Follow(r)) { IsBackground = true }.Start();
    }

    static void Send(Run r, object line) {
      var bytes = new UTF8Encoding(false).GetBytes(Json().Serialize(line) + "\n");
      lock (r.Pen) { try { var s = r.Process.StandardInput.BaseStream; s.Write(bytes, 0, bytes.Length); s.Flush(); } catch { } }
    }

    static void Follow(Run r) {
      try {
        string line;
        while ((line = r.Process.StandardOutput.ReadLine()) != null) {
          Map m;
          try { m = Json().DeserializeObject(line) as Map; } catch { continue; }
          if (m == null) continue;
          bool over;
          lock (gate) over = Hear(r, m);
          if (over) lock (r.Pen) { try { r.Process.StandardInput.Close(); } catch { } }
        }
      } catch { }
      // Claude says goodbye by closing; give it a moment to write its session down.
      try { r.Process.WaitForExit(5000); } catch { }
      r.Job.Dispose();
      try { r.Process.Dispose(); } catch { }
      lock (gate) {
        if (!r.Answered) { r.Problem = r.Stopped ? "stopped" : "failed"; Finish(r); }
      }
    }

    static void Finish(Run r) {
      if (r.State == "done") return;
      r.Asks.Clear();
      r.Set("done");
      r.Worked += Now - r.Began;
      if (!r.Chat || chat != r) return;
      if (r.Text.Trim() != "" && r.Problem != "login") Note(false, r.Text);
      chatProblem = r.Problem == "stopped" ? "" : r.Problem;
      if (r.Sid != "") chatSid = r.Sid;
    }
    static void Note(bool me, string text) {
      talk.Add(new Map { { "me", me }, { "text", Short(text, 20000) } });
      if (talk.Count > 30) talk.RemoveRange(0, talk.Count - 30);
    }

    /** One message from Claude Code. True when its turn is over. */
    static bool Hear(Run r, Map m) {
      switch (Str(m, "type")) {
        case "system": if (Str(m, "subtype") == "init") r.Sid = Str(m, "session_id"); return false;
        case "stream_event": {
          var e = Sub(m, "event");
          if (Str(e, "type") == "content_block_delta" && Str(Sub(e, "delta"), "type") == "text_delta") r.Text += Str(Sub(e, "delta"), "text");
          return false;
        }
        case "assistant": {
          var msg = Sub(m, "message");
          var use = Sub(msg, "usage");
          if (use != null && Str(msg, "id") != "") { long was, now = Spent(use); r.Spent.TryGetValue(Str(msg, "id"), out was); r.Spent[Str(msg, "id")] = Math.Max(was, now); }
          foreach (var x in List(msg, "content")) {
            var p = x as Map;
            if (Str(p, "type") == "text" && Str(p, "text").Trim() != "") r.Text = Str(p, "text");
            if (Str(p, "type") != "tool_use") continue;
            var input = Sub(p, "input");
            r.Steps.Add(new Map { { "id", Str(p, "id") }, { "tool", Str(p, "name") }, { "what", Short(What(Str(p, "name"), input), 200) }, { "state", "working" } });
            if (r.Steps.Count > 60) r.Steps.RemoveAt(0);
          }
          return false;
        }
        case "user":
          foreach (var x in List(Sub(m, "message"), "content")) {
            var p = x as Map;
            if (Str(p, "type") != "tool_result") continue;
            foreach (var s in r.Steps) if (Str(s, "id") == Str(p, "tool_use_id") && Str(s, "state") == "working") s["state"] = Yes(p, "is_error") ? "failed" : "ok";
          }
          return false;
        case "control_request": {
          var q = Sub(m, "request");
          if (Str(q, "subtype") != "can_use_tool") {
            Send(r, new Map { { "type", "control_response" }, { "response", new Map { { "subtype", "error" }, { "request_id", Str(m, "request_id") }, { "error", "not supported" } } } });
            return false;
          }
          var a = Describe(Str(q, "tool_name"), Sub(q, "input") ?? new Map());
          if (a.Tool == "AskUserQuestion" && !Consult(a, Sub(q, "input"))) { a.Input = new Map(); a.Request = Str(m, "request_id"); Decide(r, a, false, "This question cannot be shown on a phone. Ask it in fewer words."); return false; }
          a.Id = "own-" + Guid.NewGuid().ToString("N"); a.Request = Str(m, "request_id"); a.Session = r.Id; a.Project = r.Project; a.Input = Sub(q, "input") ?? new Map();
          // Nobody should allow what cannot be seen whole, and here nobody else can answer.
          if (a.Cut) { Decide(r, a, false, "This is too long to be reviewed on a phone. Split it into smaller changes."); return false; }
          r.Asks.Add(a);
          r.Set("waiting");
          return false;
        }
        case "control_cancel_request":
          r.Asks.RemoveAll(a => a.Request == Str(m, "request_id"));
          if (r.Asks.Count == 0 && r.State == "waiting") r.Set("working");
          return false;
        case "result": {
          var text = Str(m, "result");
          if (Yes(m, "is_error") || Str(m, "subtype") != "success") {
            r.Problem = r.Stopped ? "stopped" : Regex.IsMatch(text, "log ?in|authenticat|api key|OAuth", RegexOptions.IgnoreCase) ? "login" : Regex.IsMatch(text, "limit", RegexOptions.IgnoreCase) ? "limit" : "failed";
          }
          if (text.Trim() != "") r.Text = text;
          r.Answered = true;
          Finish(r);
          return true;
        }
      }
      return false;
    }

    /** In few words: the file, the command or the words looked for. */
    static string What(string tool, Map input) {
      foreach (var k in new[] { "file_path", "notebook_path" }) if (Str(input, k) != "") return Leaf(Str(input, k));
      foreach (var k in new[] { "command", "pattern", "query", "url", "path" }) if (Str(input, k) != "") return Str(input, k);
      return "";
    }

    /** Everything Claude is asking for. Anything cut is said, because nobody should approve what they cannot see. */
    static Ask Describe(string tool, Map input) {
      var a = new Ask { Tool = tool };
      if (tool == "Edit" && input.ContainsKey("old_string")) { a.File = Str(input, "file_path"); a.Old = Str(input, "old_string"); a.New = Str(input, "new_string"); if (Yes(input, "replace_all")) a.Text = "replace_all"; }
      else if (tool == "Write") { a.File = Str(input, "file_path"); a.Old = ""; a.New = Str(input, "content"); try { if (File.Exists(a.File)) a.Text = "overwrite"; } catch { } }
      else {
        var parts = new List<string>();
        foreach (var k in input) if (k.Key != "description") parts.Add((k.Value as string) ?? Json().Serialize(k.Value));
        if (parts.Count > 1) { parts.Clear(); foreach (var k in input) if (k.Key != "description") parts.Add(k.Key + ": " + ((k.Value as string) ?? Json().Serialize(k.Value))); }
        a.Text = string.Join("\n", parts.ToArray());
      }
      a.Cut = a.Text.Length + (a.Old ?? "").Length + (a.New ?? "").Length > Longest;
      if (a.Cut) { a.Text = Short(a.Text, 2000); a.Old = Short(a.Old ?? "", 2000); a.New = Short(a.New ?? "", 2000); }
      return a;
    }

    /** Claude's own questions and plans. False when one cannot be shown whole: then it is answered on the computer. */
    static bool Consult(Ask a, Map input) {
      a.Input = input; a.Text = ""; a.Cut = false;
      if (input == null) return false;
      if (a.Tool == "ExitPlanMode") { a.Plan = Str(input, "plan"); return a.Plan.Trim() != "" && a.Plan.Length <= 40000; }
      var list = List(input, "questions");
      if (list.Length == 0 || Json().Serialize(list).Length > 40000) return false;
      a.Questions = new List<object>();
      foreach (var x in list) {
        var q = x as Map;
        if (Str(q, "question") == "") return false;
        var options = new List<object>();
        foreach (var y in List(q, "options")) options.Add(new Map { { "label", Str(y as Map, "label") }, { "description", Str(y as Map, "description") } });
        a.Questions.Add(new Map { { "question", Str(q, "question") }, { "header", Str(q, "header") }, { "multi", Yes(q, "multiSelect") }, { "options", options } });
      }
      return true;
    }

    /** One answer for each question, and nothing else. */
    static bool Fits(Ask a, Map answers) {
      if (a.Questions == null) return true;
      if (answers == null) return false;
      var names = new HashSet<string>();
      foreach (Map q in a.Questions) {
        var name = Str(q, "question");
        names.Add(name);
        if (Str(answers, name).Trim() == "" || Str(answers, name).Length > 8000) return false;
      }
      return answers.Count == names.Count;
    }

    /** What Claude Code gets back when it is allowed: for its questions, with the answers in it. */
    static Map Filled(Ask a) {
      if (a.Questions == null) return a.Input;
      return new Map(a.Input) { { "answers", a.Answers } };
    }

    static void Decide(Run r, Ask a, bool allow, string why) {
      var decision = allow ? new Map { { "behavior", "allow" }, { "updatedInput", Filled(a) } } : new Map { { "behavior", "deny" }, { "message", why } };
      if (allow) Changed(r.Files, a.Tool, a.Input);
      Send(r, new Map { { "type", "control_response" }, { "response", new Map { { "subtype", "success" }, { "request_id", a.Request }, { "response", decision } } } });
    }

    static bool Answer(string id, string answer, Map answers, string words) {
      lock (gate) {
        foreach (var r in tasks) {
          var a = r.Asks.Find(x => x.Id == id);
          if (a == null) continue;
          if ((answer != "allow" && answer != "deny") || (answer == "allow" && !Fits(a, answers))) return false;
          a.Answers = answers;
          r.Asks.Remove(a);
          if (r.Asks.Count == 0) r.Set("working");
          Decide(r, a, answer == "allow", "The user denied this from their phone.");
          return true;
        }
        var o = outside.Find(x => x.Id == id);
        if (o == null || (answer != "deny" && o.Cut) || (answer == "always" && o.Always == "") || (answer == "allow" && !Fits(o, answers))) return false;
        o.Answers = answers; o.Words = words.Length > 8000 ? "" : words.Trim();
        outside.Remove(o);
        Seen s;
        if (sessions.TryGetValue(o.Session, out s)) { s.State = "working"; s.Since = Now; }
        o.Reply(answer);
        return true;
      }
    }

    // ---- The conversation ----

    static object Say(string text) {
      text = text.Trim();
      if (text == "" || text.Length > 8000) return Fail("bad-text");
      var problem = Ready();
      if (problem != "") { lock (gate) chatProblem = problem; return Fail(problem); }
      lock (gate) {
        if (chat != null && chat.State != "done") return Fail("busy");
        chatProblem = "";
        Note(true, text);
        chat = new Run { Id = "chat", Chat = true, Cwd = TempFolder, Project = "Phone Deck", Prompt = text };
        try { Launch(chat, text, chatSid, false); } catch (Exception e) { chat.Set("done"); chatProblem = "failed"; return Fail("failed", e.Message); }
        return Good();
      }
    }

    // ---- Tasks ----

    /** Not the whole user folder, a drive or Windows' own places: a task reads its project without asking. */
    static bool Allowed(string cwd) {
      try {
        if (string.IsNullOrEmpty(cwd) || !Path.IsPathRooted(cwd) || !Directory.Exists(cwd)) return false;
        var full = Path.GetFullPath(cwd).TrimEnd('\\');
        if (full.Length < 4 || full.StartsWith("\\\\") || string.Equals(full, Home, StringComparison.OrdinalIgnoreCase)) return false;
        var users = Path.GetDirectoryName(Home);
        if (users != null && string.Equals(full, users, StringComparison.OrdinalIgnoreCase)) return false;
        foreach (var bad in new[] { Path.Combine(Home, "AppData"), Path.GetTempPath(), ClaudeHome, Environment.GetFolderPath(Environment.SpecialFolder.Windows),
          Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86) }) {
          var b = (bad ?? "").TrimEnd('\\');
          if (b != "" && (full + "\\").StartsWith(b + "\\", StringComparison.OrdinalIgnoreCase)) return false;
        }
        return true;
      } catch { return false; }
    }

    static readonly Dictionary<string, string> heads = new Dictionary<string, string>();
    /** The folder a session was opened in, from the first lines of its file. */
    static string CwdOf(string file) {
      string cwd;
      if (heads.TryGetValue(file, out cwd)) return cwd;
      cwd = "";
      using (var r = new StreamReader(new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))) {
        string line;
        for (int i = 0; i < 30 && cwd == "" && (line = r.ReadLine()) != null; i++) {
          var m = Regex.Match(line, "\"cwd\":(\"(?:[^\"\\\\]|\\\\.)*\")");
          if (m.Success) cwd = Json().Deserialize<string>(m.Groups[1].Value) ?? "";
        }
      }
      if (cwd != "") heads[file] = cwd;
      return cwd;
    }

    /** The folders where Claude Code was already used, the latest first. */
    static List<object> Projects() {
      var root = Path.Combine(ClaudeHome, "projects");
      var last = new Dictionary<string, long>(StringComparer.OrdinalIgnoreCase);
      if (Directory.Exists(root)) foreach (var dir in new DirectoryInfo(root).GetDirectories()) {
        try {
          FileInfo newest = null;
          foreach (var f in dir.GetFiles("*.jsonl")) if (newest == null || f.LastWriteTimeUtc > newest.LastWriteTimeUtc) newest = f;
          if (newest == null) continue;
          var cwd = CwdOf(newest.FullName);
          if (!Allowed(cwd)) continue;
          cwd = Path.GetFullPath(cwd).TrimEnd('\\');
          long at = Ms(newest.LastWriteTimeUtc), was;
          if (!last.TryGetValue(cwd, out was) || at > was) last[cwd] = at;
        } catch { }
      }
      var all = new List<KeyValuePair<string, long>>(last);
      all.Sort((a, b) => b.Value.CompareTo(a.Value));
      var list = new List<object>();
      foreach (var p in all) if (list.Count < 30) list.Add(new Map { { "path", p.Key }, { "name", Leaf(p.Key) }, { "time", p.Value } });
      return list;
    }

    static object Open(string cwd, string text, string resume, bool fork) {
      text = text.Trim();
      if (text == "" || text.Length > 8000) return Fail("bad-text");
      var problem = Ready();
      if (problem != "") return Fail(problem);
      lock (gate) {
        if (tasks.FindAll(t => t.State != "done").Count >= MostTasks) return Fail("too-many");
        var r = new Run { Id = "task:" + Guid.NewGuid().ToString("N"), Cwd = cwd, Project = Leaf(cwd), Prompt = text };
        try { Launch(r, text, resume, fork); } catch (Exception e) { return Fail("failed", e.Message); }
        tasks.Insert(0, r);
        for (int i = tasks.Count - 1; i >= 8; i--) if (tasks[i].State == "done") tasks.RemoveAt(i);
        return new Map { { "ok", true }, { "id", r.Id } };
      }
    }

    static object Begin(string path, string text) {
      // Only from the list the panel was given, never any folder by its path.
      foreach (Map p in Projects()) if (string.Equals(Str(p, "path"), path, StringComparison.OrdinalIgnoreCase)) return Open(Str(p, "path"), text, "", false);
      return Fail("bad-project");
    }

    static object More(string id, string text) {
      Run r;
      lock (gate) r = tasks.Find(t => t.Id == id);
      if (r != null) {
        text = text.Trim();
        if (text == "" || text.Length > 8000) return Fail("bad-text");
        var problem = Ready();
        if (problem != "") return Fail(problem);
        lock (gate) {
          if (r.State != "done" || r.Sid == "") return Fail("busy");
          if (tasks.FindAll(t => t.State != "done").Count >= MostTasks) return Fail("too-many");
          var next = new Run { Id = r.Id, Cwd = r.Cwd, Project = r.Project, Sid = r.Sid, Prompt = text, Worked = r.Worked };
          next.Files.AddRange(r.Files);
          foreach (var s in r.Spent) next.Spent[s.Key] = s.Value;
          try { Launch(next, text, r.Sid, false); } catch (Exception e) { return Fail("failed", e.Message); }
          tasks[tasks.IndexOf(r)] = next;
        }
        return new Map { { "ok", true }, { "id", r.Id } };
      }
      // A session of the PC goes on in a copy, so its own window is left as it is.
      var file = FileOf(id);
      if (file == null) return Fail("gone");
      var cwd = CwdOf(file);
      return Allowed(cwd) ? Open(cwd, text, Path.GetFileNameWithoutExtension(file), true) : Fail("bad-project");
    }

    static void Stop(Run r) {
      if (r.State == "done") return;
      r.Stopped = true;
      // Ends the process and whatever it had started; Follow then notes the end.
      ThreadPool.QueueUserWorkItem(_ => r.Job.Dispose());
    }
    static object Halt(string id) {
      lock (gate) {
        var r = id == "chat" ? chat : tasks.Find(t => t.Id == id);
        if (r == null) return Fail("gone");
        Stop(r);
        return Good();
      }
    }

    // ---- What was done: read from Claude Code's own session files, without spending anything ----

    static readonly object shelf = new object();
    static readonly Dictionary<string, Log> logs = new Dictionary<string, Log>(StringComparer.OrdinalIgnoreCase);
    static Thread reader;
    static DateTime readAt;
    static Map history;

    static Log Fresh(string file) {
      Log l;
      lock (shelf) {
        if (!logs.TryGetValue(file, out l)) logs[file] = l = new Log { Path = file, Sid = Path.GetFileNameWithoutExtension(file) };
        l.Read();
      }
      return l;
    }

    /** Tokens by day and project of the last 30 days. The first reading can take seconds, so it is done aside. */
    static object History() {
      lock (gate) {
        if ((history == null || (DateTime.UtcNow - readAt).TotalSeconds > 60) && (reader == null || !reader.IsAlive)) {
          reader = new Thread(() => { try { Gather(); } catch { } }) { IsBackground = true, Priority = ThreadPriority.BelowNormal };
          reader.Start();
        }
        return history ?? (object)new Map { { "busy", true } };
      }
    }

    static void Gather() {
      var root = Path.Combine(ClaudeHome, "projects");
      var from = DateTime.Now.Date.AddDays(-29);
      var first = from.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
      var sum = new Dictionary<string, Map>(StringComparer.OrdinalIgnoreCase);
      if (Directory.Exists(root)) foreach (var f in new DirectoryInfo(root).GetFiles("*.jsonl", SearchOption.AllDirectories)) {
        if (f.LastWriteTime < from) continue;
        Log l;
        try { l = Fresh(f.FullName); } catch { continue; }
        var project = Leaf(l.Cwd);
        lock (shelf) foreach (var d in l.Days) {
          if (string.CompareOrdinal(d.Key, first) < 0) continue;
          Map row;
          if (!sum.TryGetValue(d.Key + "|" + project, out row)) sum[d.Key + "|" + project] = row = new Map { { "day", d.Key }, { "project", project }, { "tokens", 0L } };
          row["tokens"] = (long)row["tokens"] + d.Value;
        }
      }
      lock (gate) { history = new Map { { "rows", new List<object>(sum.Values) } }; readAt = DateTime.UtcNow; }
    }

    static string FileOf(string id) {
      var m = Regex.Match(id ?? "", "^claude:([0-9a-fA-F-]{36})$");
      if (!m.Success) return null;
      Seen s;
      lock (gate) if (sessions.TryGetValue(id, out s) && s.Path != "" && File.Exists(s.Path)) return s.Path;
      var root = Path.Combine(ClaudeHome, "projects");
      if (Directory.Exists(root)) foreach (var d in Directory.GetDirectories(root)) { var f = Path.Combine(d, m.Groups[1].Value + ".jsonl"); if (File.Exists(f)) return f; }
      return null;
    }

    static readonly HashSet<string> reading = new HashSet<string>();
    static object Detail(string id) {
      lock (gate) {
        var r = tasks.Find(t => t.Id == id);
        if (r != null) return new Map { { "id", id }, { "own", true }, { "project", r.Project }, { "state", r.State }, { "text", Short(r.Text, 20000) }, { "problem", r.Problem }, { "prompt", r.Prompt },
          { "worked", r.Worked + (r.State == "done" ? 0 : Now - r.Began) }, { "tokens", r.Tokens }, { "files", r.Files.ToArray() }, { "steps", r.Steps.ToArray() } };
      }
      var file = FileOf(id);
      if (file == null) return Fail("gone");
      Log l = null;
      // A long session can take seconds to read the first time.
      lock (reading) if (reading.Contains(id)) return new Map { { "busy", true } }; else reading.Add(id);
      var t2 = new Thread(() => { try { l = Fresh(file); } catch { } finally { lock (reading) reading.Remove(id); } }) { IsBackground = true };
      t2.Start();
      if (!t2.Join(700)) return new Map { { "busy", true } };
      if (l == null) return Fail("gone");
      lock (shelf) return new Map { { "id", id }, { "own", false }, { "project", Leaf(l.Cwd) }, { "text", Short(l.Text, 20000) }, { "problem", "" }, { "prompt", "" },
        { "worked", l.Worked }, { "tokens", l.Tokens }, { "files", l.Files.ToArray() }, { "steps", new object[0] }, { "more", Allowed(l.Cwd) } };
    }

    // ---- The PC's own sessions, for a PC connected by command (an installed Phone Deck has claude-hook.mjs) ----

    const string Mark = "phonedeck-hook.txt";
    static readonly string[] Events = { "UserPromptSubmit", "PermissionRequest", "PostToolUse", "Notification", "Stop", "SessionEnd" };
    static bool hooked;
    static System.Net.Sockets.TcpListener listener;
    static string secret;

    static string SettingsFile { get { return Path.Combine(ClaudeHome, "settings.json"); } }
    static string HookFile { get { return Path.Combine(ClaudeHome, Mark); } }

    static Map Load() {
      if (!File.Exists(SettingsFile)) return new Map();
      var m = Json().DeserializeObject(File.ReadAllText(SettingsFile).TrimStart('\uFEFF')) as Map;
      if (m == null) throw new InvalidDataException("not an object");
      return m;
    }
    static bool Ours(object hook) { return Str(hook as Map, "command").Contains(Mark); }

    static bool HooksOn() {
      try {
        var hooks = Sub(Load(), "hooks");
        if (hooks != null) foreach (var e in hooks) if (e.Value is object[]) foreach (var g in (object[])e.Value) foreach (var h in List(g as Map, "hooks")) if (Ours(h)) return true;
      } catch { }
      return false;
    }

    /** Adds or removes only Phone Deck's own entries. Keeps a copy of the file as it was. */
    static bool Hooks(bool on) {
      Map settings;
      try { settings = Load(); } catch { return false; }
      var hooks = new Map();
      var was = Sub(settings, "hooks");
      if (was != null) foreach (var e in was) {
        var groups = e.Value as object[];
        if (groups == null) { hooks[e.Key] = e.Value; continue; }
        var kept = new List<object>();
        foreach (var g in groups) {
          var group = g as Map;
          var list = new List<object>(List(group, "hooks"));
          if (!list.Exists(Ours)) { kept.Add(g); continue; }
          list.RemoveAll(Ours);
          if (list.Count == 0) continue;
          var copy = new Map(group); copy["hooks"] = list.ToArray();
          kept.Add(copy);
        }
        if (kept.Count > 0) hooks[e.Key] = kept.ToArray();
      }
      if (on) {
        // Works the same in Git Bash and in PowerShell. Without this window the file is not there, and nothing happens.
        var command = "curl.exe -s -K \"" + HookFile.Replace('\\', '/') + "\" --data-binary \"@-\"; exit 0";
        foreach (var e in Events) {
          var hook = new Map { { "type", "command" }, { "command", command } };
          // Only a permission waits for an answer; the rest must not slow Claude down.
          if (e == "PermissionRequest") hook["timeout"] = 1810; else if (e != "SessionEnd") hook["async"] = true;
          object now;
          var list = new List<object>(hooks.TryGetValue(e, out now) && now is object[] ? (object[])now : new object[0]);
          list.Add(new Map { { "hooks", new object[] { hook } } });
          hooks[e] = list.ToArray();
        }
      }
      if (hooks.Count > 0) settings["hooks"] = hooks; else settings.Remove("hooks");
      try {
        Directory.CreateDirectory(ClaudeHome);
        if (File.Exists(SettingsFile)) File.Copy(SettingsFile, SettingsFile + ".phonedeck-backup", true);
        var text = new StringBuilder();
        Pretty(text, settings, "");
        var temp = SettingsFile + ".phonedeck-new";
        File.WriteAllText(temp, text + "\n", new UTF8Encoding(false));
        if (File.Exists(SettingsFile)) File.Replace(temp, SettingsFile, null); else File.Move(temp, SettingsFile);
      } catch { return false; }
      Listen(on);
      return true;
    }

    static void Pretty(StringBuilder s, object v, string pad) {
      var m = v as Map; var a = v as object[];
      if (m != null && m.Count > 0) {
        s.Append("{\n");
        int i = 0;
        foreach (var k in m) { s.Append(pad + "  ").Append(Quote(k.Key)).Append(": "); Pretty(s, k.Value, pad + "  "); s.Append(++i < m.Count ? ",\n" : "\n"); }
        s.Append(pad).Append('}');
      } else if (a != null && a.Length > 0) {
        s.Append("[\n");
        for (int i = 0; i < a.Length; i++) { s.Append(pad + "  "); Pretty(s, a[i], pad + "  "); s.Append(i + 1 < a.Length ? ",\n" : "\n"); }
        s.Append(pad).Append(']');
      } else if (v is string) s.Append(Quote((string)v));
      else s.Append(Json().Serialize(v));
    }
    static string Quote(string t) {
      var s = new StringBuilder("\"");
      foreach (var c in t) {
        if (c == '"' || c == '\\') s.Append('\\').Append(c);
        else if (c == '\n') s.Append("\\n"); else if (c == '\r') s.Append("\\r"); else if (c == '\t') s.Append("\\t");
        else if (c < 32) s.Append("\\u").Append(((int)c).ToString("x4")); else s.Append(c);
      }
      return s.Append('"').ToString();
    }

    static void Listen(bool on) {
      lock (gate) {
        hooked = on;
        if (!on) {
          foreach (var a in outside.ToArray()) { outside.Remove(a); a.Reply(""); }
          sessions.Clear();
          if (listener != null) { listener.Stop(); listener = null; }
          try { File.Delete(HookFile); } catch { }
          return;
        }
        if (listener != null) return;
        var key = new byte[24];
        using (var rng = System.Security.Cryptography.RandomNumberGenerator.Create()) rng.GetBytes(key);
        secret = BitConverter.ToString(key).Replace("-", "").ToLowerInvariant();
        var l = new System.Net.Sockets.TcpListener(System.Net.IPAddress.Loopback, 0);
        l.Start();
        listener = l;
        int port = ((System.Net.IPEndPoint)l.LocalEndpoint).Port;
        File.WriteAllText(HookFile, "url = \"http://127.0.0.1:" + port + "/hook\"\nheader = \"Authorization: Bearer " + secret + "\"\nheader = \"Content-Type: application/json\"\nheader = \"Expect:\"\nnoproxy = \"*\"\nmax-time = 1805\n");
        new Thread(() => {
          while (true) {
            System.Net.Sockets.TcpClient c;
            try { c = l.AcceptTcpClient(); } catch { return; }
            new Thread(() => { try { using (c) Serve(c); } catch { } }) { IsBackground = true }.Start();
          }
        }) { IsBackground = true }.Start();
      }
    }

    /** This window is closing: the hooks stay in Claude Code's settings and simply find nobody. */
    public static void Close() {
      lock (gate) { foreach (var t in tasks) Stop(t); if (chat != null) Stop(chat); if (listener != null) { listener.Stop(); listener = null; try { File.Delete(HookFile); } catch { } } }
    }

    static void Serve(System.Net.Sockets.TcpClient c) {
      var s = c.GetStream();
      s.ReadTimeout = 10000;
      var head = new StringBuilder();
      while (!head.ToString().EndsWith("\r\n\r\n")) { int b = s.ReadByte(); if (b < 0 || head.Length > 16000) return; head.Append((char)b); }
      var text = head.ToString();
      var len = Regex.Match(text, @"^content-length:\s*(\d+)\s*$", RegexOptions.IgnoreCase | RegexOptions.Multiline);
      int size = len.Success ? int.Parse(len.Groups[1].Value) : 0;
      if (!text.StartsWith("POST /hook ") || !text.Contains("Authorization: Bearer " + secret + "\r\n") || size <= 0 || size > 20000000) { Reply(s, 401, "{}"); return; }
      var body = new byte[size];
      for (int at = 0, n; at < size; at += n) if ((n = s.Read(body, at, size - at)) <= 0) return;
      var e = Json().DeserializeObject(Encoding.UTF8.GetString(body)) as Map;
      using (var done = new ManualResetEvent(false)) {
        string answer = "{}";
        var held = Event(e, r => { answer = r; try { done.Set(); } catch { } });
        // Claude Code closes the connection when the question is answered on the computer.
        if (held != null) {
          var until = DateTime.UtcNow.AddMinutes(30);
          while (!done.WaitOne(300)) {
            bool gone = c.Client.Poll(0, System.Net.Sockets.SelectMode.SelectRead) && c.Client.Available == 0;
            if (!gone && DateTime.UtcNow < until) continue;
            lock (gate) outside.Remove(held);
            if (gone) return;
            break;
          }
        }
        Reply(s, 200, answer);
      }
    }
    static void Reply(Stream s, int code, string body) {
      // Nothing to say is an empty answer: curl prints it, and Claude Code reads what is printed.
      var b = Encoding.UTF8.GetBytes(body == "{}" ? "" : body);
      var h = Encoding.ASCII.GetBytes("HTTP/1.1 " + code + " OK\r\nContent-Type: application/json\r\nContent-Length: " + b.Length + "\r\nConnection: close\r\n\r\n");
      s.Write(h, 0, h.Length); s.Write(b, 0, b.Length); s.Flush();
    }

    /** An event of a session. Gives back the question when it has to wait for the panel's answer. */
    static Ask Event(Map e, Action<string> reply) {
      var sid = Str(e, "session_id");
      if (sid == "" || sid.Length > 100) return null;
      var id = "claude:" + sid;
      var name = Str(e, "hook_event_name");
      lock (gate) {
        Seen s;
        if (!sessions.TryGetValue(id, out s)) s = new Seen { Id = id, State = "", Since = Now };
        s.Project = Leaf(Str(e, "cwd")); s.Path = Str(e, "transcript_path");
        Action<string> set = state => { if (s.State != state) { s.State = state; s.Since = Now; } sessions[id] = s; };
        // Any news from the session itself means its question was settled on the computer.
        Action settle = () => { foreach (var a in outside.FindAll(x => x.Session == id)) { outside.Remove(a); a.Reply(""); } };
        if (name == "SessionEnd") { settle(); sessions.Remove(id); }
        else if (name == "Stop") { settle(); set("done"); }
        else if (name == "Notification") { if (Str(e, "notification_type") == "permission_prompt") set("waiting"); }
        else if (name == "UserPromptSubmit") { settle(); set("working"); }
        // A subagent can go on working while the main session waits.
        else if (name == "PostToolUse") { if (!outside.Exists(x => x.Session == id)) set("working"); }
        else if (name == "PermissionRequest") {
          set("waiting");
          var tool = Str(e, "tool_name");
          var a = Describe(tool, Sub(e, "tool_input") ?? new Map());
          bool asks = tool == "AskUserQuestion" || tool == "ExitPlanMode";
          if (asks && !Consult(a, Sub(e, "tool_input"))) return null;
          a.Id = Guid.NewGuid().ToString(); a.Session = id; a.Project = s.Project;
          var words = new List<string>();
          foreach (var x in List(e, "permission_suggestions")) {
            // Only "allow this from now on" rules: never a change of mode or of folders.
            var g = x as Map;
            if (asks || Str(g, "type") != "addRules" || Str(g, "behavior") != "allow" || List(g, "rules").Length == 0) continue;
            a.Rules.Add(g);
            foreach (var y in List(g, "rules")) words.Add(Str(y as Map, "ruleContent") == "" ? Str(y as Map, "toolName") : Str(y as Map, "toolName") + "(" + Str(y as Map, "ruleContent") + ")");
          }
          a.Always = a.Cut ? "" : string.Join(", ", words.ToArray());
          a.Reply = answer => {
            if (answer == "") { reply("{}"); return; }
            var d = answer == "deny" ? new Map { { "behavior", "deny" }, { "message", a.Plan != null && a.Words != "" ? "The user wants changes to the plan: " + a.Words : "The user denied this from the Phone Deck panel." } } : new Map { { "behavior", "allow" } };
            // These two need their input back, with the answers in it.
            if (asks && answer != "deny") d["updatedInput"] = Filled(a);
            if (answer == "always") d["updatedPermissions"] = a.Rules;
            reply(Json().Serialize(new Map { { "hookSpecificOutput", new Map { { "hookEventName", "PermissionRequest" }, { "decision", d } } } }));
          };
          outside.Add(a);
          return a;
        }
      }
      return null;
    }
  }
}
