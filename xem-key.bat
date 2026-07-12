@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"

title grokbuild - Xem key
echo ========================================
echo   Key dang nhap / ket noi
echo ========================================
echo.

if not exist "data\meta.json" (
    echo [LOI] Chua co data\meta.json
    echo       Hay chay start.bat mot lan de tao key.
    echo.
    pause
    exit /b 1
)

powershell -NoProfile -Command ^
  "$m = Get-Content 'data\meta.json' -Raw | ConvertFrom-Json;" ^
  "Write-Host 'Admin key  (dang nhap /admin):';" ^
  "Write-Host $m.admin_key;" ^
  "Write-Host '';" ^
  "Write-Host 'API key    (Claude Code / OpenAI - mac dinh):';" ^
  "Write-Host $m.api_key;" ^
  "Write-Host '';" ^
  "Write-Host 'Admin UI: http://127.0.0.1:3012/admin';" ^
  "Write-Host 'API:      http://127.0.0.1:3012';"

echo.
echo [CANH BAO] Khong chia se cac key nay.
echo.
pause
