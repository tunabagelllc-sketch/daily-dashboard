@echo off
setlocal
title Office TV setup (Daily Dashboard)
echo.
echo  ============================================================
echo   Office TV setup - turns the Raspberry Pi into the TV screen
echo  ============================================================
echo.
echo  Before you start:
echo   - The Pi is on, plugged into the TV, and on the same network
echo     as this PC (it was set up with Raspberry Pi Imager, SSH on).
echo   - You copied the TV link: dashboard, Settings, Office TV,
echo     Make a TV link, Copy just the link.
echo.

where ssh >nul 2>nul
if errorlevel 1 (
  echo  This PC has no SSH. In Windows Settings, open Apps, Optional features,
  echo  add "OpenSSH Client", then run this file again.
  goto :end
)

set "PIHOST="
set /p "PIHOST= Pi name from Imager [press Enter for office-tv]: "
if "%PIHOST%"=="" set "PIHOST=office-tv"
set "PIUSER="
set /p "PIUSER= Pi username from Imager [press Enter for tv]: "
if "%PIUSER%"=="" set "PIUSER=tv"
echo.
set "TVLINK="
set /p "TVLINK= Paste the TV link (right-click to paste), then Enter: "
echo %TVLINK%| findstr /r /c:"^https://script\.google\.com/.*?tv=[0-9a-f]*$" >nul
if errorlevel 1 (
  echo.
  echo  That doesn't look like a TV link. It starts with https://script.google.com
  echo  and ends with ?tv= and a long code. Copy it again from Settings, Office TV.
  goto :end
)

set "TARGET=%PIHOST%"
echo %PIHOST%| findstr /r /c:"^[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*$" >nul
if errorlevel 1 set "TARGET=%PIHOST%.local"

echo.
echo  Connecting to %PIUSER%@%TARGET% ...
echo  If it asks "Are you sure you want to continue connecting", type yes and Enter.
echo  Then type the Pi password from Imager (nothing shows while you type) and Enter.
echo.
ssh -o StrictHostKeyChecking=accept-new -t %PIUSER%@%TARGET% "curl -fsSL https://raw.githubusercontent.com/tunabagelllc-sketch/daily-dashboard/main/kiosk/install.sh | bash -s -- '%TVLINK%'"
if errorlevel 1 (
  echo.
  echo  It didn't finish. Common fixes:
  echo   - "Could not resolve hostname": run this again and type the Pi's IP address
  echo     instead of its name (find it in your router's list of devices).
  echo   - "Permission denied": the username or password doesn't match what you set in Imager.
  echo   - "Connection refused" or timed out: SSH wasn't turned on in Imager, or the Pi
  echo     isn't on the network yet. Wait a minute after it boots and try again.
  goto :end
)
echo.
echo  Done. The Pi restarts and opens the dashboard full screen on the TV.
echo  From now on it does that every time it's turned on.

:end
echo.
pause
