@echo off
chcp 65001 >nul
cd /d "%~dp0"

if not exist "node_modules" (
  echo 首次运行，正在安装依赖...
  call npm install
  if errorlevel 1 (
    echo 依赖安装失败，请检查 Node.js 与网络。
    pause
    exit /b 1
  )
)

echo 正在启动ToAS工具箱调试模式（Vite + Electron）...
echo 关闭应用窗口后调试服务会自动结束。
call npm run dev

if errorlevel 1 (
  echo.
  echo 启动失败，请查看上方错误信息。
  pause
)
