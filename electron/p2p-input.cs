using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class ToasP2PInput
{
    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool SetCursorPos(int X, int Y);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

    [DllImport("user32.dll")]
    private static extern bool SetProcessDpiAwarenessContext(IntPtr value);

    [DllImport("user32.dll")]
    private static extern bool SetProcessDPIAware();

    private const uint INPUT_MOUSE = 0;
    private const uint INPUT_KEYBOARD = 1;

    private const uint MOUSEEVENTF_LEFTDOWN = 0x0002;
    private const uint MOUSEEVENTF_LEFTUP = 0x0004;
    private const uint MOUSEEVENTF_RIGHTDOWN = 0x0008;
    private const uint MOUSEEVENTF_RIGHTUP = 0x0010;
    private const uint MOUSEEVENTF_MIDDLEDOWN = 0x0020;
    private const uint MOUSEEVENTF_MIDDLEUP = 0x0040;
    private const uint MOUSEEVENTF_WHEEL = 0x0800;
    private const uint KEYEVENTF_EXTENDEDKEY = 0x0001;
    private const uint KEYEVENTF_KEYUP = 0x0002;

    [StructLayout(LayoutKind.Sequential)]
    private struct MOUSEINPUT
    {
        public int dx;
        public int dy;
        public uint mouseData;
        public uint dwFlags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct KEYBDINPUT
    {
        public ushort wVk;
        public ushort wScan;
        public uint dwFlags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [StructLayout(LayoutKind.Explicit)]
    private struct INPUTUNION
    {
        [FieldOffset(0)]
        public MOUSEINPUT mi;
        [FieldOffset(0)]
        public KEYBDINPUT ki;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct INPUT
    {
        public uint type;
        public INPUTUNION u;
    }

    private static bool DpiReady;

    private static void EnsureDpi()
    {
        if (DpiReady) return;
        DpiReady = true;
        try
        {
            if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return;
        }
        catch
        {
        }
        try { SetProcessDPIAware(); } catch { }
    }

    private static void MouseInput(uint flags, int data)
    {
        INPUT input = new INPUT();
        input.type = INPUT_MOUSE;
        input.u.mi.dwFlags = flags;
        input.u.mi.mouseData = unchecked((uint)data);
        SendInput(1, new INPUT[] { input }, Marshal.SizeOf(typeof(INPUT)));
    }

    private static bool IsExtended(byte vk)
    {
        return (vk >= 0x21 && vk <= 0x2E) || vk == 0x5B || vk == 0x5C || vk == 0x5D || vk == 0x6F || vk == 0x90 || vk == 0xA3 || vk == 0xA5;
    }

    private static void KeyInput(byte vk, bool down)
    {
        INPUT input = new INPUT();
        input.type = INPUT_KEYBOARD;
        input.u.ki.wVk = vk;
        input.u.ki.wScan = 0;
        uint flags = 0;
        if (IsExtended(vk)) flags |= KEYEVENTF_EXTENDEDKEY;
        if (!down) flags |= KEYEVENTF_KEYUP;
        input.u.ki.dwFlags = flags;
        SendInput(1, new INPUT[] { input }, Marshal.SizeOf(typeof(INPUT)));
    }

    private static int ParseInt(string text, int start, int end, int fallback)
    {
        if (start < 0 || end <= start) return fallback;
        bool negative = false;
        int i = start;
        if (text[i] == '-')
        {
            negative = true;
            i++;
        }
        if (i >= end) return fallback;
        int value = 0;
        for (; i < end; i++)
        {
            char c = text[i];
            if (c < '0' || c > '9') return fallback;
            value = value * 10 + (c - '0');
        }
        return negative ? -value : value;
    }

    private static void HandleLine(string line)
    {
        line = line.Trim();
        if (line.Length == 0) return;

        int firstSpace = line.IndexOf(' ');
        if (firstSpace <= 0) return;
        string cmd = line.Substring(0, firstSpace);
        string rest = line.Substring(firstSpace + 1).Trim();

        if (cmd == "move")
        {
            int sp = rest.IndexOf(' ');
            if (sp <= 0) return;
            int x = ParseInt(rest, 0, sp, int.MinValue);
            int y = ParseInt(rest, sp + 1, rest.Length, int.MinValue);
            if (x != int.MinValue && y != int.MinValue) SetCursorPos(x, y);
            return;
        }
        if (cmd == "down" || cmd == "up")
        {
            bool press = cmd == "down";
            uint flag = 0;
            if (rest == "left") flag = press ? MOUSEEVENTF_LEFTDOWN : MOUSEEVENTF_LEFTUP;
            else if (rest == "right") flag = press ? MOUSEEVENTF_RIGHTDOWN : MOUSEEVENTF_RIGHTUP;
            else if (rest == "middle") flag = press ? MOUSEEVENTF_MIDDLEDOWN : MOUSEEVENTF_MIDDLEUP;
            if (flag != 0) MouseInput(flag, 0);
            return;
        }
        if (cmd == "wheel")
        {
            int delta = ParseInt(rest, 0, rest.Length, 0);
            if (delta != 0) MouseInput(MOUSEEVENTF_WHEEL, delta);
            return;
        }
        if (cmd == "keydown" || cmd == "keyup")
        {
            int vk = ParseInt(rest, 0, rest.Length, 0);
            if (vk > 0 && vk < 256) KeyInput((byte)vk, cmd == "keydown");
            return;
        }
        if (cmd == "key")
        {
            int sp = rest.IndexOf(' ');
            if (sp <= 0) return;
            int vk = ParseInt(rest, 0, sp, 0);
            int mods = ParseInt(rest, sp + 1, rest.Length, 0);
            if (vk <= 0 || vk >= 256) return;
            byte[] downed = new byte[4];
            int count = 0;
            if ((mods & 4) != 0) { KeyInput(0x10, true); downed[count++] = 0x10; }
            if ((mods & 1) != 0) { KeyInput(0x11, true); downed[count++] = 0x11; }
            if ((mods & 2) != 0) { KeyInput(0x12, true); downed[count++] = 0x12; }
            if ((mods & 8) != 0) { KeyInput(0x5B, true); downed[count++] = 0x5B; }
            KeyInput((byte)vk, true);
            Thread.Sleep(15);
            KeyInput((byte)vk, false);
            for (int i = count - 1; i >= 0; i--) KeyInput(downed[i], false);
        }
    }

    public static int Main()
    {
        EnsureDpi();
        try
        {
            Process.GetCurrentProcess().PriorityClass = ProcessPriorityClass.High;
        }
        catch
        {
        }
        try
        {
            using (StreamReader reader = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false), false, 4096))
            {
                string line;
                while ((line = reader.ReadLine()) != null)
                {
                    try
                    {
                        HandleLine(line);
                    }
                    catch
                    {
                    }
                }
            }
        }
        catch
        {
        }
        return 0;
    }
}
