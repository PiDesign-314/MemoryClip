@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0.."
echo 正在启动记忆夹本机助手服务 (Codex / DSH)...
python "%~dp0chat_bridge.py"
if errorlevel 1 (
  echo.
  echo 启动失败，请确认已安装 Python 3 并可在终端运行 python。
  pause
)
