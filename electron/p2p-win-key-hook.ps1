$ErrorActionPreference = 'SilentlyContinue'

$code = @"
using System;
using System.Runtime.InteropServices;
using System.Threading;

public static class ToasWinKeyHook
{
    private delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);

    [StructLayout(LayoutKind.Sequential)]
    private struct KBDLLHOOKSTRUCT
    {
        public uint vkCode;
        public uint scanCode;
        public uint flags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MSG
    {
        public IntPtr hwnd;
        public uint message;
        public IntPtr wParam;
        public IntPtr lParam;
        public uint time;
        public int ptX;
        public int ptY;
    }

    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelKeyboardProc lpfn, IntPtr hMod, uint dwThreadId);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool UnhookWindowsHookEx(IntPtr hhk);

    [DllImport("user32.dll")]
    private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern int GetMessage(out MSG lpMsg, IntPtr hWnd, uint wMsgFilterMin, uint wMsgFilterMax);

    [DllImport("user32.dll")]
    private static extern bool TranslateMessage(ref MSG lpMsg);

    [DllImport("user32.dll")]
    private static extern IntPtr DispatchMessage(ref MSG lpMsg);

    private const int WH_KEYBOARD_LL = 13;
    private const int WM_KEYDOWN = 0x0100;
    private const int WM_KEYUP = 0x0101;
    private const int WM_SYSKEYDOWN = 0x0104;
    private const int WM_SYSKEYUP = 0x0105;
    private const int VK_LWIN = 0x5B;
    private const int VK_RWIN = 0x5C;

    private static volatile bool Enabled = false;
    private static LowLevelKeyboardProc Proc;
    private static IntPtr Hook = IntPtr.Zero;
    private static bool LeftDown = false;
    private static bool RightDown = false;

    private static object EmitLock = new object();

    private static void Emit(string line)
    {
        try
        {
            lock (EmitLock)
            {
                Console.Out.WriteLine(line);
                Console.Out.Flush();
            }
        }
        catch
        {
        }
    }

    private static IntPtr HookProc(int nCode, IntPtr wParam, IntPtr lParam)
    {
        if (nCode >= 0)
        {
            int msg = (int)wParam;
            bool isDown = msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN;
            bool isUp = msg == WM_KEYUP || msg == WM_SYSKEYUP;
            if (isDown || isUp)
            {
                KBDLLHOOKSTRUCT info = (KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(KBDLLHOOKSTRUCT));
                int vk = (int)info.vkCode;
                if (vk == VK_LWIN || vk == VK_RWIN)
                {
                    bool down = vk == VK_LWIN ? LeftDown : RightDown;
                    if (isDown)
                    {
                        if (vk == VK_LWIN) LeftDown = true;
                        else RightDown = true;
                    }
                    else
                    {
                        if (vk == VK_LWIN) LeftDown = false;
                        else RightDown = false;
                    }
                    if (Enabled)
                    {
                        if (isDown)
                        {
                            if (!down) Emit("win down " + vk);
                        }
                        else
                        {
                            if (down) Emit("win up " + vk);
                        }
                        return (IntPtr)1;
                    }
                }
            }
        }
        return CallNextHookEx(Hook, nCode, wParam, lParam);
    }

    public static void Run()
    {
        Proc = HookProc;
        Hook = SetWindowsHookEx(WH_KEYBOARD_LL, Proc, IntPtr.Zero, 0);
        if (Hook == IntPtr.Zero)
        {
            Emit("error " + Marshal.GetLastWin32Error());
            return;
        }
        Thread reader = new Thread(delegate()
        {
            string line;
            while ((line = Console.In.ReadLine()) != null)
            {
                line = line.Trim().ToLowerInvariant();
                if (line == "enable")
                {
                    Enabled = true;
                    Emit("enabled");
                }
                else if (line == "disable")
                {
                    Enabled = false;
                    Emit("disabled");
                }
                else if (line == "exit")
                {
                    break;
                }
            }
            // Parent process exited or hook disabled: exit and let OS release the hook
            Environment.Exit(0);
        });
        reader.IsBackground = true;
        reader.Start();
        Emit("ready");
        MSG msg;
        while (GetMessage(out msg, IntPtr.Zero, 0, 0) > 0)
        {
            TranslateMessage(ref msg);
            DispatchMessage(ref msg);
        }
        UnhookWindowsHookEx(Hook);
        Hook = IntPtr.Zero;
    }
}
"@

Add-Type -TypeDefinition $code -Language CSharp
[ToasWinKeyHook]::Run()
