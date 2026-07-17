@echo off
REM MiMoCode 离线构建脚本 (Windows)
REM 用法: offline-build.bat [options]
REM   无参数  : 构建当前平台
REM   --all   : 构建所有平台

setlocal enabledelayedexpansion

echo ============================================
echo   MiMoCode 离线构建
echo ============================================
echo.

REM 检查 bun 是否安装
where bun >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [错误] 未找到 bun，请确保已安装 Bun 1.3.14+
    echo 安装: powershell -c "irm bun.sh/install.ps1 | iex"
    pause
    exit /b 1
)

echo [1/2] 环境信息...
echo   Bun: 
bun --version
echo   Node.js:
node --version 2>nul || echo   (可选，Bun 自带运行时)
echo.

REM 切换到脚本所在目录
cd /d "%~dp0"

echo [2/2] 开始构建...
echo.

if "%1"=="--all" (
    echo 构建所有平台...
    set MIMOCODE_CHANNEL=latest
    bun run --cwd packages/opencode build
) else (
    echo 构建当前平台 ^(Windows x64^)...
    set MIMOCODE_CHANNEL=latest
    bun run --cwd packages/opencode build --single --skip-install
)

echo.
echo ============================================
if %ERRORLEVEL% EQU 0 (
    echo   构建成功!
    echo   输出: packages\opencode\dist\
) else (
    echo   构建失败，请查看错误信息
)
echo ============================================
echo.
pause
