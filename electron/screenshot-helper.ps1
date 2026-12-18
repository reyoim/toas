Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public static class ToasScreenshot
{
    [DllImport("user32.dll")]
    private static extern bool SetProcessDpiAwarenessContext(IntPtr value);

    [DllImport("user32.dll")]
    private static extern bool SetProcessDPIAware();

    private static bool DpiReady = false;

    public static void EnsureDpi()
    {
        if (DpiReady) return;
        DpiReady = true;
        try
        {
            if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return;
        }
        catch { }
        try { SetProcessDPIAware(); } catch { }
    }

    public static string Capture(int sx, int sy, int sw, int sh)
    {
        EnsureDpi();
        if (sw <= 0 || sh <= 0) throw new ArgumentException("invalid size");
        using (Bitmap bmp = new Bitmap(sw, sh, PixelFormat.Format24bppRgb))
        {
            using (Graphics g = Graphics.FromImage(bmp))
            {
                g.CopyFromScreen(sx, sy, 0, 0, new Size(sw, sh), CopyPixelOperation.SourceCopy);
            }
            using (MemoryStream ms = new MemoryStream())
            {
                bmp.Save(ms, ImageFormat.Png);
                return Convert.ToBase64String(ms.ToArray());
            }
        }
    }
}
"@ -ReferencedAssemblies System.Drawing

$ErrorActionPreference = 'SilentlyContinue'
[ToasScreenshot]::EnsureDpi()
[Console]::Out.WriteLine('ready')
[Console]::Out.Flush()

while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line) { break }
    $parts = $line.Trim().Split(' ')
    if ($parts.Length -lt 5 -or $parts[0] -ne 'capture') { continue }
    try {
        $sx = [int]$parts[1]
        $sy = [int]$parts[2]
        $sw = [int]$parts[3]
        $sh = [int]$parts[4]
        $data = [ToasScreenshot]::Capture($sx, $sy, $sw, $sh)
        [Console]::Out.WriteLine('ok ' + $data)
        [Console]::Out.Flush()
    } catch {
        $msg = $_.Exception.Message -replace '[\r\n]+', ' '
        [Console]::Out.WriteLine('err ' + $msg)
        [Console]::Out.Flush()
    }
}
