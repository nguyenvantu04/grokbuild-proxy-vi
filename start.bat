@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"

title grokbuild-proxy :3012
echo ========================================
echo   grokbuild-proxy  -  http://127.0.0.1:3012
echo   Admin UI         -  http://127.0.0.1:3012/admin
echo ========================================
echo.
echo  Xem admin key / api key: double-click xem-key.bat
echo.

REM --- config ---
if not exist "config.yaml" (
    echo [INFO] Chua co config.yaml - copy tu config.example.yaml
    copy /Y "config.example.yaml" "config.yaml" >nul
    powershell -NoProfile -Command ^
      "(Get-Content 'config.yaml') -replace 'listen: \"127.0.0.1:8080\"','listen: \"127.0.0.1:3012\"' | Set-Content 'config.yaml' -Encoding UTF8"
    echo [INFO] Da dat listen = 127.0.0.1:3012
    echo.
)

REM --- chon binary / go ---
set "PROXY_EXE="
if exist "grokbuild-proxy.exe" set "PROXY_EXE=%~dp0grokbuild-proxy.exe"
if exist ".bin\grokbuild-proxy.exe" set "PROXY_EXE=%~dp0.bin\grokbuild-proxy.exe"

if not defined PROXY_EXE (
    echo [INFO] Chua co grokbuild-proxy.exe - dang tai ban Windows...
    if not exist ".bin" mkdir ".bin"
    powershell -NoProfile -Command ^
      "$ErrorActionPreference='Stop';" ^
      "$zip='.bin\grokbuild-proxy_Windows_x86_64.zip';" ^
      "$url='https://github.com/GreyGunG/grokbuild-proxy/releases/latest/download/grokbuild-proxy_Windows_x86_64.zip';" ^
      "Write-Host '[INFO] Download' $url;" ^
      "Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $zip;" ^
      "Expand-Archive -Force -Path $zip -DestinationPath '.bin';" ^
      "if (-not (Test-Path '.bin\grokbuild-proxy.exe')) { throw 'Khong tim thay grokbuild-proxy.exe trong archive' }"
    if errorlevel 1 (
        echo [ERROR] Tai binary that bai.
        echo         Tai thu cong: https://github.com/GreyGunG/grokbuild-proxy/releases
        echo.
        pause
        exit /b 1
    )
    set "PROXY_EXE=%~dp0.bin\grokbuild-proxy.exe"
)

if not exist "%PROXY_EXE%" (
    where go >nul 2>&1
    if errorlevel 1 (
        echo [ERROR] Khong tim thay grokbuild-proxy.exe va cung khong co Go.
        echo.
        pause
        exit /b 1
    )
    echo [INFO] Chay bang: go run ./cmd/grokbuild-proxy
    echo [INFO] Nhan Ctrl+C de dung.
    echo.
    go run ./cmd/grokbuild-proxy
    set "EXITCODE=%ERRORLEVEL%"
    goto :done
)

echo [INFO] Binary: %PROXY_EXE%
echo [INFO] Dang khoi dong...
echo [INFO] Nhan Ctrl+C de dung.
echo.

"%PROXY_EXE%"
set "EXITCODE=%ERRORLEVEL%"

:done
echo.
if not "%EXITCODE%"=="0" (
    echo [ERROR] Thoat voi ma loi %EXITCODE%
) else (
    echo [INFO] Da dung proxy.
)
echo.
pause
exit /b %EXITCODE%
