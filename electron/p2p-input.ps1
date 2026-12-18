Add-Type @"
using System;
using System.Runtime.InteropServices;

public static class ToasP2PInput
{
    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool SetCursorPos(int X, int Y);

    [DllImport("user32.dll", SetLastError = true)]
    public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtraInfo);

    [DllImport("user32.dll", SetLastError = true)]
    public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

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

    public static void Mouse(uint flags, int data)
    {
        EnsureDpi();
        mouse_event(flags, 0, 0, unchecked((uint)data), UIntPtr.Zero);
    }

    public static void KeyDown(byte vk)
    {
        EnsureDpi();
        keybd_event(vk, 0, IsExtended(vk) ? 1u : 0u, UIntPtr.Zero);
    }

    public static void KeyUp(byte vk)
    {
        EnsureDpi();
        keybd_event(vk, 0, IsExtended(vk) ? 3u : 2u, UIntPtr.Zero);
    }

    private static bool IsExtended(byte vk)
    {
        return (vk >= 0x21 && vk <= 0x2E) || vk == 0x5B || vk == 0x5C || vk == 0x5D || vk == 0x6F || vk == 0x90 || vk == 0xA3 || vk == 0xA5;
    }
}
"@

$ErrorActionPreference = 'SilentlyContinue'
[ToasP2PInput]::EnsureDpi()

while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line) { break }
    $parts = $line.Trim().Split(' ')
    if ($parts.Length -lt 2) { continue }
    switch ($parts[0]) {
        'move' {
            if ($parts.Length -ge 3) {
                [void][ToasP2PInput]::SetCursorPos([int]$parts[1], [int]$parts[2])
            }
        }
        'down' {
            $flag = 0
            switch ($parts[1]) {
                'left' { $flag = 0x0002 }
                'right' { $flag = 0x0008 }
                'middle' { $flag = 0x0020 }
            }
            if ($flag) { [ToasP2PInput]::Mouse([uint32]$flag, 0) }
        }
        'up' {
            $flag = 0
            switch ($parts[1]) {
                'left' { $flag = 0x0004 }
                'right' { $flag = 0x0010 }
                'middle' { $flag = 0x0040 }
            }
            if ($flag) { [ToasP2PInput]::Mouse([uint32]$flag, 0) }
        }
        'wheel' {
            [ToasP2PInput]::Mouse([uint32]0x0800, [int]$parts[1])
        }
        'keydown' {
            [ToasP2PInput]::KeyDown([byte][int]$parts[1])
        }
        'keyup' {
            [ToasP2PInput]::KeyUp([byte][int]$parts[1])
        }
        'key' {
            if ($parts.Length -ge 3) {
                $vk = [byte][int]$parts[1]
                $mods = [int]$parts[2]
                $downed = @()
                if ($mods -band 4) {
                    [ToasP2PInput]::KeyDown([byte]0x10)
                    $downed += [byte]0x10
                }
                if ($mods -band 1) {
                    [ToasP2PInput]::KeyDown([byte]0x11)
                    $downed += [byte]0x11
                }
                if ($mods -band 2) {
                    [ToasP2PInput]::KeyDown([byte]0x12)
                    $downed += [byte]0x12
                }
                if ($mods -band 8) {
                    [ToasP2PInput]::KeyDown([byte]0x5B)
                    $downed += [byte]0x5B
                }
                [ToasP2PInput]::KeyDown($vk)
                Start-Sleep -Milliseconds 15
                [ToasP2PInput]::KeyUp($vk)
                for ($i = $downed.Length - 1; $i -ge 0; $i--) {
                    [ToasP2PInput]::KeyUp($downed[$i])
                }
            }
        }
    }
}
