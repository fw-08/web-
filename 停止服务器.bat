@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
title 停止 GameAtlas 服务端

set FOUND=0
set LAST=
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /R /C:"TCP.*:3000 .*LISTENING"') do (
  if not "%%p"=="!LAST!" (
    echo [*] 正在结束占用 3000 端口的进程 PID=%%p
    taskkill /PID %%p /F >nul 2>nul
    set FOUND=1
  )
  set LAST=%%p
)

if "%FOUND%"=="0" (
  echo [i] 没有发现正在运行的 GameAtlas 服务（端口 3000 空闲）。
) else (
  echo [i] GameAtlas 服务已停止。
)
ping -n 2 127.0.0.1 >nul
