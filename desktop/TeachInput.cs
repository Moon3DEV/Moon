using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;
using System.Windows.Automation;
using System.Windows.Forms;
using System.Web.Script.Serialization;

internal static partial class InputControl {
    static readonly JavaScriptSerializer TeachSerializer = new JavaScriptSerializer { MaxJsonLength = 100000 };
    static readonly object TeachFileLock = new object();
    static readonly System.Text.RegularExpressions.Regex TeachSensitive = new System.Text.RegularExpressions.Regex(
        @"password|passcode|secret|api\s*key|access\s*token|security\s*code|one.time\s*code|\botp\b|\b2fa\b",
        System.Text.RegularExpressions.RegexOptions.IgnoreCase | System.Text.RegularExpressions.RegexOptions.Compiled);

    static void TeachWrite(string path, object value) {
        lock (TeachFileLock) File.AppendAllText(path, TeachSerializer.Serialize(value) + Environment.NewLine, new System.Text.UTF8Encoding(false));
    }
    static string TeachName(AutomationElement element) {
        try {
            var name = (element.Current.Name ?? "").Trim();
            if (element.Current.IsPassword || element.Current.IsOffscreen || name.Length == 0 || TeachSensitive.IsMatch(name)) return "";
            if (element.Current.BoundingRectangle.IsEmpty) return "";
            return name.Length > 120 ? name.Substring(0, 120) : name;
        } catch { return ""; }
    }
    static bool TeachBelongs(AutomationElement element, int pid) {
        try { return element != null && element.Current.ProcessId == pid && !element.Current.IsPassword && !element.Current.IsOffscreen; }
        catch { return false; }
    }
    internal static void Teach(string target, string lease, string log) {
        lease = Path.GetFullPath(lease); log = Path.GetFullPath(log);
        if (!lease.EndsWith(".lease", StringComparison.OrdinalIgnoreCase) || !log.EndsWith(".jsonl", StringComparison.OrdinalIgnoreCase) ||
            !String.Equals(Path.GetDirectoryName(lease), Path.GetDirectoryName(log), StringComparison.OrdinalIgnoreCase))
            throw new Exception("Invalid local recording paths.");
        bound = DisplayControl.Resolve(target);
        var root = AutomationElement.FromHandle(bound); var pid = root.Current.ProcessId;
        var process = Process.GetProcessById(pid);
        if (process.ProcessName.Equals("moon", StringComparison.OrdinalIgnoreCase) ||
            new[] { "cmd", "powershell", "pwsh", "windowsterminal", "regedit", "mmc", "wscript", "cscript" }.Contains(process.ProcessName.ToLowerInvariant()))
            throw new Exception("Choose a regular app window for Teach mode.");
        var title = root.Current.Name ?? "Selected app";
        TeachWrite(log, new { kind = "started", title = title.Substring(0, Math.Min(title.Length, 120)), process = process.ProcessName, at = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() });
        var started = DateTime.UtcNow; var step = 0; var leftWasDown = false; string lastFocus = "";
        var values = new Dictionary<string, string>();
        while (File.Exists(lease) && DateTime.UtcNow - started < TimeSpan.FromMinutes(10)) {
            if (GetAsyncKeyState(27) < 0) break;
            bool foreground = GetForegroundWindow() == bound;
            bool leftDown = GetAsyncKeyState(1) < 0;
            if (foreground) {
                if (leftDown && !leftWasDown) {
                    var point = Cursor.Position;
                    if (GetAncestor(WindowFromPoint(new Point { x = point.X, y = point.Y }), 2) == bound) {
                        try {
                            var el = AutomationElement.FromPoint(new System.Windows.Point(point.X, point.Y));
                            if (TeachBelongs(el, pid)) {
                                var name = TeachName(el);
                                if (name.Length > 0) TeachWrite(log, new { kind = "click", element = name, role = el.Current.ControlType.ProgrammaticName, method = "UI Automation", step = ++step, at = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() });
                            }
                        } catch { }
                    }
                }
                try {
                    var focused = AutomationElement.FocusedElement;
                    if (TeachBelongs(focused, pid)) {
                        var name = TeachName(focused); var role = focused.Current.ControlType.ProgrammaticName;
                        var key = focused.Current.AutomationId + "|" + role + "|" + name;
                        if (name.Length > 0 && key != lastFocus) {
                            TeachWrite(log, new { kind = "focus", element = name, role, method = "UI Automation", step = ++step, at = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() });
                            lastFocus = key;
                        }
                        if (focused.Current.ControlType == ControlType.Edit && !focused.Current.IsPassword && !focused.Current.IsOffscreen && !TeachSensitive.IsMatch(name)) {
                            object pattern;
                            if (focused.TryGetCurrentPattern(ValuePattern.Pattern, out pattern)) {
                                var value = ((ValuePattern)pattern).Current.Value ?? "";
                                if (value.Length > 500) value = value.Substring(0, 500);
                                string previous;
                                if (values.TryGetValue(key, out previous) && previous != value && value.Length > 0)
                                    TeachWrite(log, new { kind = "type", element = name, role, text = value, method = "UI Automation", step = ++step, at = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() });
                                values[key] = value;
                            }
                        }
                    } else lastFocus = "";
                } catch { }
            } else lastFocus = "";
            leftWasDown = leftDown;
            Thread.Sleep(35);
        }
        var reason = GetAsyncKeyState(27) < 0 ? "Escape" : File.Exists(lease) ? "10 minute limit" : "Stopped";
        TeachWrite(log, new { kind = "ended", reason, at = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() });
    }
}
