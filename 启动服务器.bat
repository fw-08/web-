@echo off
chcp 65001 >nul
cd /d "%~dp0"
title GameAtlas 服务端

where node >nul 2>nul
if errorlevel 1 (
  if exist "C:\Program Files\nodejs\node.exe" (
    set "PATH=C:\Program Files\nodejs;%PATH%"
  ) else (
    echo [!] 未检测到 Node.js，请先安装 LTS 版本：https://nodejs.org/
    pause
    exit /b 1
  )
)

if not exist "server\node_modules" (
  echo [*] 首次运行，正在安装服务端依赖，请稍候…
  pushd server
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo [!] 依赖安装失败，请检查网络后重试。
    popd
    pause
    exit /b 1
  )
  popd
)

curl.exe -s --max-time 2 http://127.0.0.1:3000/api/health >nul 2>nul
if not errorlevel 1 (
  echo [i] 检测到 GameAtlas 已经在运行，直接打开页面。
  start "" http://localhost:3000/index.html
  ping -n 2 127.0.0.1 >nul
  exit /b 0
)

echo [*] 正在启动 GameAtlas 服务端：http://localhost:3000/index.html
echo     关闭本窗口或按 Ctrl+C 可停止服务。
start "" cmd /c "ping -n 3 127.0.0.1 >nul & start http://localhost:3000/index.html"
node server\server.js

echo.
echo [!] 服务已退出。若上方提示端口被占用或 MySQL 连接失败，请按提示处理后重试。
pause
