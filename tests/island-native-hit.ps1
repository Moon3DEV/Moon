param(
    [Parameter(Mandatory)][int]$ProcessId,
    [Parameter(Mandatory)][string]$GeometryPath
)

$ErrorActionPreference = 'Stop'
$geometry = Get-Content -LiteralPath $GeometryPath -Raw | ConvertFrom-Json
$process = Get-Process -Id $ProcessId
$window = $process.MainWindowHandle
if ($window -eq [IntPtr]::Zero) {
    throw "Moon process $ProcessId has no visible main window."
}

if (-not ('MoonNativeHitProbe' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public static class MoonNativeHitProbe
{
    [StructLayout(LayoutKind.Sequential)]
    struct Point
    {
        public int X, Y;
        public Point(int x, int y) { X = x; Y = y; }
    }

    [StructLayout(LayoutKind.Sequential)]
    struct Rect { public int Left, Top, Right, Bottom; }

    const uint GA_ROOT = 2;
    const uint WS_POPUP = 0x80000000;
    const uint WS_EX_TOPMOST = 0x00000008;
    const uint WS_EX_NOACTIVATE = 0x08000000;
    const uint WS_EX_TOOLWINDOW = 0x00000080;
    const uint SWP_NOACTIVATE = 0x0010;
    const uint SWP_SHOWWINDOW = 0x0040;

    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] static extern int GetDpiForWindow(IntPtr window);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out Rect bounds);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window, out Rect bounds);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr window, ref Point point);
    [DllImport("user32.dll")] static extern int GetWindowRgn(IntPtr window, IntPtr region);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr window, uint flags);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point point);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr CreateWindowEx(uint exStyle, string className, string name, uint style,
        int x, int y, int width, int height, IntPtr parent, IntPtr menu, IntPtr instance, IntPtr init);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window, IntPtr insertAfter,
        int x, int y, int width, int height, uint flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr window, System.Text.StringBuilder text, int length);
    [DllImport("user32.dll")] static extern bool DestroyWindow(IntPtr window);
    [DllImport("gdi32.dll")] static extern IntPtr CreateRectRgn(int left, int top, int right, int bottom);
    [DllImport("gdi32.dll")] static extern int GetRgnBox(IntPtr region, out Rect rect);
    [DllImport("gdi32.dll")] static extern bool PtInRegion(IntPtr region, int x, int y);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr region);

    static int Pixel(double value) => (int)Math.Round(value, MidpointRounding.AwayFromZero);

    public static string Verify(IntPtr moon, double left, double top, double width, double height,
        double radius, double scale, int viewportWidth, int viewportHeight)
    {
        var oldDpi = SetThreadDpiAwarenessContext(new IntPtr(-4)); // Per-monitor aware v2.
        if (oldDpi == IntPtr.Zero)
            throw new InvalidOperationException("Could not use physical window coordinates.");

        IntPtr fixture = IntPtr.Zero;
        IntPtr region = IntPtr.Zero;
        try
        {
            Rect outer, client;
            var origin = new Point(0, 0);
            if (!GetWindowRect(moon, out outer) || !GetClientRect(moon, out client) ||
                !ClientToScreen(moon, ref origin))
                throw new InvalidOperationException("Could not read Moon's window and client bounds.");
            if (Math.Abs(client.Right - viewportWidth * scale) > 2 ||
                Math.Abs(client.Bottom - viewportHeight * scale) > 2)
                throw new InvalidOperationException("The CSS geometry still differs from the native client size.");

            region = CreateRectRgn(0, 0, 0, 0);
            Rect shape;
            if (region == IntPtr.Zero || GetWindowRgn(moon, region) <= 1 || GetRgnBox(region, out shape) <= 1)
                throw new InvalidOperationException("Moon does not have a nonempty native input region.");

            double x0 = left * scale, x1 = (left + width) * scale;
            double y0 = top * scale, y1 = (top + height) * scale;
            double r = Math.Min(radius, Math.Min(width, height) / 2) * scale;
            if (r < 6)
                throw new InvalidOperationException("The compact island was not rounded for the click-through probe.");
            if (Math.Abs(shape.Left - (origin.X - outer.Left + x0)) > 1.1 ||
                Math.Abs(shape.Right - (origin.X - outer.Left + x1)) > 1.1 ||
                Math.Abs(shape.Top - (origin.Y - outer.Top + y0)) > 1.1 ||
                Math.Abs(shape.Bottom - (origin.Y - outer.Top + y1)) > 1.1)
                throw new InvalidOperationException("The native input region does not match the visible island bounds.");

            // Put a real input surface directly below Moon. This never moves the pointer
            // or dispatches a click. It is topmost like Moon, so another window on the
            // machine, such as the GitHub runner's terminal, cannot sit between them. Neither window's focus is changed.
            int fixtureWidth = outer.Right - outer.Left, fixtureHeight = outer.Bottom - outer.Top;
            fixture = CreateWindowEx(WS_EX_TOPMOST | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, "BUTTON", "",
                WS_POPUP, outer.Left, outer.Top, fixtureWidth, fixtureHeight,
                IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
            if (fixture == IntPtr.Zero || !SetWindowPos(fixture, moon, outer.Left, outer.Top,
                fixtureWidth, fixtureHeight, SWP_NOACTIVATE | SWP_SHOWWINDOW))
                throw new InvalidOperationException("Could not place the native click-through fixture.");

            void Expect(string label, double x, double y, bool inside)
            {
                var point = new Point(origin.X + Pixel(x), origin.Y + Pixel(y));
                if (PtInRegion(region, point.X - outer.Left, point.Y - outer.Top) != inside)
                    throw new InvalidOperationException(label + " has incorrect native region membership.");
                var hit = GetAncestor(WindowFromPoint(point), GA_ROOT);
                var expected = inside ? moon : fixture;
                if (hit != expected)
                {
                    var title = new System.Text.StringBuilder(200);
                    GetWindowText(hit, title, 200);
                    throw new InvalidOperationException(label + " did not hit the expected " +
                        (inside ? "Moon window" : "fixture behind Moon") + ". It hit: " + title);
                }
            }

            double centerX = (x0 + x1) / 2, centerY = (y0 + y1) / 2;
            Expect("Center of the pill", centerX, centerY, true);
            Expect("Just outside the left edge", x0 - 3, centerY, false);
            Expect("Just outside the right edge", x1 + 3, centerY, false);
            Expect("Just outside the bottom edge", centerX, y1 + 3, false);

            // A point on the corner diagonal lies radius/sqrt(2) from the circle
            // center along each axis. Allow 3 device pixels for AA and GDI rounding.
            double inner = (r - 3) / Math.Sqrt(2), outerCorner = (r + 3) / Math.Sqrt(2);
            foreach (int side in new[] { -1, 1 })
            foreach (int vertical in new[] { -1, 1 })
            {
                double cx = side < 0 ? x0 + r : x1 - r;
                double cy = vertical < 0 ? y0 + r : y1 - r;
                var corner = (vertical < 0 ? "Top" : "Bottom") + (side < 0 ? " left" : " right");
                Expect(corner + " inside", cx + side * inner, cy + vertical * inner, true);
                Expect(corner + " just outside", cx + side * outerCorner, cy + vertical * outerCorner, false);
            }
            return "Windows hit testing passed at native DPI " + GetDpiForWindow(moon) +
                " for the pill center, four rounded corners, and three outer edges.";
        }
        finally
        {
            if (fixture != IntPtr.Zero) DestroyWindow(fixture);
            if (region != IntPtr.Zero) DeleteObject(region);
            SetThreadDpiAwarenessContext(oldDpi);
        }
    }
}
'@
}

[MoonNativeHitProbe]::Verify($window, $geometry.left, $geometry.top, $geometry.width,
    $geometry.height, $geometry.radius, $geometry.scale,
    $geometry.viewportWidth, $geometry.viewportHeight)
