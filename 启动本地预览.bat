@chcp 936 >nul
@echo off
title 3D 玻璃水晶球圣诞贺卡 - 本地预览服务
cd /d "%~dp0"
echo 正在启动本地预览服务 (http://127.0.0.1:18086) ...
echo 如需打开本地定制面板，请在浏览器访问 http://127.0.0.1:18086/?edit=1
echo 按 Ctrl+C 可随时停止服务。
echo.
start "" "http://127.0.0.1:18086/"
npx vite --host 127.0.0.1 --port 18086
pause