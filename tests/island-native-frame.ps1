# Fails if Windows paints its own title bar behind the transparent island edges.
# WebView captures cannot see that paint, so this reads the composed screen.
param([Parameter(Mandatory)][int]$ProcessId)

$ErrorActionPreference = 'Stop'

if (-not ('MoonNativeFrameProbe' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Threading;

public static class MoonNativeFrameProbe
{
    [StructLayout(LayoutKind.Sequential)]
    struct Point { public int X, Y; public Point(int x, int y) { X = x; Y = y; } }

    [StructLayout(LayoutKind.Sequential)]
    struct Rect { public int Left, Top, Right, Bottom; }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct WindowClass
    {
        public uint Style;
        public IntPtr Procedure;
        public int ClassExtra, WindowExtra;
        public IntPtr Instance, Icon, Cursor, Background;
        public string Menu, Name;
    }

    const uint WM_NCACTIVATE = 0x0086;
    const uint GA_ROOT = 2;
    const uint WS_POPUP = 0x80000000;
    const uint WS_EX_NOACTIVATE = 0x08000000;
    const uint WS_EX_TOOLWINDOW = 0x00000080;
    const uint SWP_NOACTIVATE = 0x0010;
    const uint SWP_SHOWWINDOW = 0x0040;
    const uint SMTO_ABORTIFHUNG = 0x0002;
    const uint SRCCOPY_CAPTUREBLT = 0x40CC0020;
    const int BLACK_BRUSH = 4;

    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out Rect bounds);
    [DllImport("user32.dll")] static extern int GetWindowRgnBox(IntPtr window, out Rect bounds);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr window, uint flags);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point point);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern ushort RegisterClassW(ref WindowClass definition);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr CreateWindowExW(uint exStyle, string className, string name, uint style,
        int x, int y, int width, int height, IntPtr parent, IntPtr menu, IntPtr instance, IntPtr init);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window, IntPtr insertAfter,
        int x, int y, int width, int height, uint flags);
    [DllImport("user32.dll")] static extern bool UpdateWindow(IntPtr window);
    [DllImport("user32.dll")] static extern bool DestroyWindow(IntPtr window);
    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeoutW(IntPtr window, uint message,
        IntPtr wparam, IntPtr lparam, uint flags, uint timeout, out IntPtr result);
    [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr window);
    [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr window, IntPtr dc);
    [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleDC(IntPtr dc);
    [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleBitmap(IntPtr dc, int width, int height);
    [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr dc, IntPtr item);
    [DllImport("gdi32.dll")] static extern bool BitBlt(IntPtr target, int x, int y, int width, int height,
        IntPtr source, int sourceX, int sourceY, uint operation);
    [DllImport("gdi32.dll")] static extern uint GetPixel(IntPtr dc, int x, int y);
    [DllImport("gdi32.dll")] static extern IntPtr GetStockObject(int item);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr item);
    [DllImport("gdi32.dll")] static extern bool DeleteDC(IntPtr dc);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr GetModuleHandleW(string name);
    [DllImport("kernel32.dll", CharSet = CharSet.Ansi)] static extern IntPtr GetProcAddress(IntPtr module, string name);
    [DllImport("dwmapi.dll")] static extern int DwmFlush();

    // The darkest channel of a light pixel is high. The island's rim and glow stay below this.
    static int Lightness(uint color)
    {
        if (color == 0xFFFFFFFF) throw new InvalidOperationException("Could not read the screen capture.");
        return (int)Math.Min(color & 255, Math.Min((color >> 8) & 255, (color >> 16) & 255));
    }

    // Counts light pixels in the outer strips, just inside the island's native region.
    static int LightEdgePixels(Rect shape)
    {
        const int strip = 5, margin = 12;
        int width = shape.Right - shape.Left + 2 * margin, height = shape.Bottom - shape.Top;
        IntPtr screen = GetDC(IntPtr.Zero), memory = CreateCompatibleDC(screen);
        IntPtr bitmap = CreateCompatibleBitmap(screen, width, height), previous = SelectObject(memory, bitmap);
        try
        {
            if (!BitBlt(memory, 0, 0, width, height, screen, shape.Left - margin, shape.Top, SRCCOPY_CAPTUREBLT))
                throw new InvalidOperationException("Could not capture the screen.");
            if (Lightness(GetPixel(memory, 2, height / 2)) > 40 || Lightness(GetPixel(memory, width - 3, height / 2)) > 40)
                throw new InvalidOperationException("The dark backdrop is not visible around the island.");
            int count = 0;
            for (int y = 0; y < height; y++)
                for (int x = 0; x < strip; x++)
                {
                    if (Lightness(GetPixel(memory, margin + x, y)) > 130) count++;
                    if (Lightness(GetPixel(memory, width - margin - 1 - x, y)) > 130) count++;
                }
            return count;
        }
        finally
        {
            SelectObject(memory, previous);
            DeleteObject(bitmap);
            DeleteDC(memory);
            ReleaseDC(IntPtr.Zero, screen);
        }
    }

    public static bool Ready(IntPtr moon)
    {
        Rect shape;
        return moon != IntPtr.Zero && IsWindowVisible(moon) && GetWindowRgnBox(moon, out shape) > 1;
    }

    public static string Verify(IntPtr moon)
    {
        IntPtr oldDpi = SetThreadDpiAwarenessContext(new IntPtr(-4)); // Per-monitor aware v2.
        if (oldDpi == IntPtr.Zero)
            throw new InvalidOperationException("Could not use physical window coordinates.");
        IntPtr backdrop = IntPtr.Zero;
        try
        {
            Rect outer, shape;
            if (!GetWindowRect(moon, out outer) || GetWindowRgnBox(moon, out shape) <= 1)
                throw new InvalidOperationException("Could not read Moon's window shape.");
            shape.Left += outer.Left; shape.Right += outer.Left;
            shape.Top += outer.Top; shape.Bottom += outer.Top;

            var definition = new WindowClass {
                Procedure = GetProcAddress(GetModuleHandleW("user32.dll"), "DefWindowProcW"),
                Background = GetStockObject(BLACK_BRUSH), Name = "MoonFrameBackdrop"
            };
            RegisterClassW(ref definition);
            int width = outer.Right - outer.Left, height = outer.Bottom - outer.Top;
            backdrop = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, "MoonFrameBackdrop", "", WS_POPUP,
                outer.Left, outer.Top, width, height, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
            if (backdrop == IntPtr.Zero || !SetWindowPos(backdrop, moon, outer.Left, outer.Top, width, height,
                SWP_NOACTIVATE | SWP_SHOWWINDOW))
                throw new InvalidOperationException("Could not place the dark backdrop.");
            UpdateWindow(backdrop);

            var center = new Point((shape.Left + shape.Right) / 2, (shape.Top + shape.Bottom) / 2);
            if (GetAncestor(WindowFromPoint(center), GA_ROOT) != moon)
                throw new InvalidOperationException("Another window covers the island.");

            // Gaining and losing focus are what make Windows repaint a title bar.
            foreach (int active in new[] { 0, 1, 0 })
            {
                IntPtr result;
                if (SendMessageTimeoutW(moon, WM_NCACTIVATE, new IntPtr(active), IntPtr.Zero,
                    SMTO_ABORTIFHUNG, 5000, out result) == IntPtr.Zero)
                    throw new InvalidOperationException("Moon did not answer the focus change.");
                Thread.Sleep(300);
                DwmFlush();
                int light = LightEdgePixels(shape);
                if (light > 0)
                    throw new InvalidOperationException("Windows painted " + light +
                        " title bar pixels beside the island after it " + (active == 1 ? "gained" : "lost") + " focus.");
            }
            return "No native title bar showed beside the island after three focus changes.";
        }
        finally
        {
            if (backdrop != IntPtr.Zero) DestroyWindow(backdrop);
            SetThreadDpiAwarenessContext(oldDpi);
        }
    }
}
'@
}

$window = [IntPtr]::Zero
for ($attempt = 0; $attempt -lt 60; $attempt++) {
    $window = (Get-Process -Id $ProcessId).MainWindowHandle
    if ([MoonNativeFrameProbe]::Ready($window)) { break }
    Start-Sleep -Milliseconds 500
}
if (-not [MoonNativeFrameProbe]::Ready($window)) { throw "Moon process $ProcessId did not show its island." }
Start-Sleep -Seconds 1 # Let the entrance animation settle.
[MoonNativeFrameProbe]::Verify($window)
