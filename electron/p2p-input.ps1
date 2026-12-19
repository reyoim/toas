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

    // Process the full stdin loop in C# to avoid PowerShell per-line overhead.
    public static void Run()
    {
        EnsureDpi();
        try
        {
            System.Diagnostics.Process.GetCurrentProcess().PriorityClass = System.Diagnostics.ProcessPriorityClass.High;
        }
        catch
        {
        }
        string line;
        while ((line = Console.In.ReadLine()) != null)
        {
            line = line.Trim();
            if (line.Length == 0) continue;
            string[] parts = line.Split(' ');
            if (parts.Length < 2) continue;
            string cmd = parts[0];

            if (cmd == "move")
            {
                if (parts.Length >= 3)
                {
                    int x;
                    int y;
                    if (int.TryParse(parts[1], out x) && int.TryParse(parts[2], out y))
                    {
                        SetCursorPos(x, y);
                    }
                }
            }
            else if (cmd == "down" || cmd == "up")
            {
                bool press = cmd == "down";
                uint flag = 0;
                if (parts[1] == "left") flag = press ? 0x0002u : 0x0004u;
                else if (parts[1] == "right") flag = press ? 0x0008u : 0x0010u;
                else if (parts[1] == "middle") flag = press ? 0x0020u : 0x0040u;
                if (flag != 0) Mouse(flag, 0);
            }
            else if (cmd == "wheel")
            {
                int delta;
                if (int.TryParse(parts[1], out delta)) Mouse(0x0800u, delta);
            }
            else if (cmd == "keydown" || cmd == "keyup")
            {
                int vkInt;
                if (int.TryParse(parts[1], out vkInt))
                {
                    byte vk = (byte)vkInt;
                    if (cmd == "keydown") KeyDown(vk);
                    else KeyUp(vk);
                }
            }
            else if (cmd == "key")
            {
                if (parts.Length >= 3)
                {
                    int vkInt;
                    int mods;
                    if (int.TryParse(parts[1], out vkInt) && int.TryParse(parts[2], out mods))
                    {
                        byte vk = (byte)vkInt;
                        byte[] downed = new byte[4];
                        int count = 0;
                        if ((mods & 4) != 0) { KeyDown(0x10); downed[count++] = 0x10; }
                        if ((mods & 1) != 0) { KeyDown(0x11); downed[count++] = 0x11; }
                        if ((mods & 2) != 0) { KeyDown(0x12); downed[count++] = 0x12; }
                        if ((mods & 8) != 0) { KeyDown(0x5B); downed[count++] = 0x5B; }
                        KeyDown(vk);
                        System.Threading.Thread.Sleep(15);
                        KeyUp(vk);
                        for (int i = count - 1; i >= 0; i--) KeyUp(downed[i]);
                    }
                }
            }
        }
    }
}
"@

$ErrorActionPreference = 'SilentlyContinue'
[ToasP2PInput]::Run()
