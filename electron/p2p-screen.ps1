Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public static class ToasP2PScreen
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

    [StructLayout(LayoutKind.Sequential)]
    private struct POINT
    {
        public int X;
        public int Y;
    }

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool GetCursorPos(out POINT lpPoint);

    public static string Capture(int sx, int sy, int sw, int sh, int tw, int th, int quality)
    {
        EnsureDpi();
        if (sw <= 0 || sh <= 0) throw new ArgumentException("invalid source size");
        if (tw <= 0 || th <= 0) { tw = sw; th = sh; }
        using (Bitmap full = new Bitmap(sw, sh, PixelFormat.Format24bppRgb))
        {
            using (Graphics g = Graphics.FromImage(full))
            {
                g.CopyFromScreen(sx, sy, 0, 0, new Size(sw, sh), CopyPixelOperation.SourceCopy);
            }
            Bitmap target = full;
            try
            {
                if (tw != sw || th != sh)
                {
                    target = new Bitmap(tw, th, PixelFormat.Format24bppRgb);
                    using (Graphics g2 = Graphics.FromImage(target))
                    {
                        g2.InterpolationMode = InterpolationMode.Bilinear;
                        g2.PixelOffsetMode = PixelOffsetMode.HighSpeed;
                        g2.CompositingQuality = CompositingQuality.HighSpeed;
                        g2.DrawImage(full, new Rectangle(0, 0, tw, th), new Rectangle(0, 0, sw, sh), GraphicsUnit.Pixel);
                    }
                }
                using (MemoryStream ms = new MemoryStream())
                {
                    ImageCodecInfo jpeg = null;
                    foreach (ImageCodecInfo codec in ImageCodecInfo.GetImageEncoders())
                    {
                        if (codec.MimeType == "image/jpeg") { jpeg = codec; break; }
                    }
                    EncoderParameters ep = new EncoderParameters(1);
                    int q = Math.Max(20, Math.Min(95, quality));
                    ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, (long)q);
                    target.Save(ms, jpeg, ep);
                    POINT pt;
                    int cx = -1;
                    int cy = -1;
                    if (GetCursorPos(out pt))
                    {
                        cx = pt.X;
                        cy = pt.Y;
                    }
                    return cx + " " + cy + " " + Convert.ToBase64String(ms.ToArray());
                }
            }
            finally
            {
                if (target != full) target.Dispose();
            }
        }
    }
}
"@ -ReferencedAssemblies System.Drawing

$ErrorActionPreference = 'SilentlyContinue'
[ToasP2PScreen]::EnsureDpi()
[Console]::Out.WriteLine('ready')
[Console]::Out.Flush()

while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line) { break }
    $parts = $line.Trim().Split(' ')
    if ($parts.Length -lt 8 -or $parts[0] -ne 'capture') { continue }
    try {
        $sx = [int]$parts[1]
        $sy = [int]$parts[2]
        $sw = [int]$parts[3]
        $sh = [int]$parts[4]
        $tw = [int]$parts[5]
        $th = [int]$parts[6]
        $quality = [int]$parts[7]
        $data = [ToasP2PScreen]::Capture($sx, $sy, $sw, $sh, $tw, $th, $quality)
        [Console]::Out.WriteLine('ok ' + $data)
        [Console]::Out.Flush()
    } catch {
        $msg = $_.Exception.Message -replace '[\r\n]+', ' '
        [Console]::Out.WriteLine('err ' + $msg)
        [Console]::Out.Flush()
    }
}
