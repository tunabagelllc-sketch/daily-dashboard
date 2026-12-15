#!/bin/bash
# Daily Dashboard - Raspberry Pi kiosk setup.
# Run once on Raspberry Pi OS (with desktop), as the normal user (not root):
#   curl -fsSL https://raw.githubusercontent.com/tunabagelllc-sketch/daily-dashboard/main/kiosk/install.sh | bash -s -- 'TV-LINK'
# Get TV-LINK from the dashboard: Settings -> Office TV -> Make a TV link.
#
# What it does:
#  - logs into the desktop automatically at power-on (no password),
#  - turns off screen blanking,
#  - opens the dashboard full screen in Chromium at every boot, and reopens it if it ever closes,
#  - restarts the Pi every night at 4:00 AM so it always runs the newest version.
# To undo: bash ~/dashboard-kiosk/uninstall.sh
set -e

URL="$1"
if [ -z "$URL" ] || ! echo "$URL" | grep -Eq '^https://script\.google\.com/.+\?tv=[a-f0-9]{64}$'; then
  echo "Give the TV link from Settings -> Office TV, in quotes, after 'bash -s --'." >&2
  exit 1
fi
if [ "$(id -u)" = "0" ]; then echo "Run this as your normal user, not with sudo." >&2; exit 1; fi

echo "== Daily Dashboard kiosk setup =="
DIR="$HOME/dashboard-kiosk"
mkdir -p "$DIR" "$HOME/.config/labwc"

BROWSER="$(command -v chromium || command -v chromium-browser || true)"
if [ -z "$BROWSER" ]; then
  echo "Installing Chromium..."
  sudo apt-get update -y && (sudo apt-get install -y chromium || sudo apt-get install -y chromium-browser)
  BROWSER="$(command -v chromium || command -v chromium-browser)"
fi

echo "$URL" > "$DIR/url"
chmod 600 "$DIR/url"

cat > "$DIR/start.sh" <<SCRIPT
#!/bin/bash
# Waits for the internet, then keeps the dashboard open full screen.
URL="\$(cat "$DIR/url")"
for i in \$(seq 1 60); do ping -c1 -W2 script.google.com >/dev/null 2>&1 && break; sleep 2; done
PROFILE="$DIR/chromium"
while true; do
  # Clear the "Chromium didn't shut down correctly" bubble after a power cut.
  sed -i 's/"exited_cleanly":false/"exited_cleanly":true/; s/"exit_type":"[^"]*"/"exit_type":"Normal"/' "\$PROFILE/Default/Preferences" 2>/dev/null || true
  "$BROWSER" --kiosk --noerrdialogs --disable-infobars --no-first-run --disable-session-crashed-bubble \\
    --disable-features=Translate,TranslateUI --password-store=basic --check-for-update-interval=31536000 \\
    --ozone-platform-hint=auto --user-data-dir="\$PROFILE" "\$URL"
  sleep 5
done
SCRIPT
chmod +x "$DIR/start.sh"

# Start it when the desktop starts (labwc, the default desktop on current Raspberry Pi OS).
AUTO="$HOME/.config/labwc/autostart"
touch "$AUTO"
grep -q 'dashboard-kiosk/start.sh' "$AUTO" || echo "$DIR/start.sh &" >> "$AUTO"
# Older desktops (X11 / LXDE) use this instead.
mkdir -p "$HOME/.config/autostart"
cat > "$HOME/.config/autostart/dashboard-kiosk.desktop" <<DESK
[Desktop Entry]
Type=Application
Name=Daily Dashboard
Exec=sh -c 'pgrep -f dashboard-kiosk/start.sh >/dev/null || $DIR/start.sh'
X-GNOME-Autostart-enabled=true
DESK

echo "Turning on automatic desktop login and turning off screen blanking..."
if command -v raspi-config >/dev/null; then
  sudo raspi-config nonint do_boot_behaviour B4 || true   # desktop, logged in automatically
  sudo raspi-config nonint do_blanking 1 || true          # never blank the screen
fi

echo "Nightly restart at 4:00 AM..."
( sudo crontab -l 2>/dev/null | grep -v 'dashboard-kiosk' ; echo "0 4 * * * /sbin/shutdown -r now # dashboard-kiosk" ) | sudo crontab -

cat > "$DIR/uninstall.sh" <<UN
#!/bin/bash
sed -i '/dashboard-kiosk\/start.sh/d' "$AUTO"
rm -f "$HOME/.config/autostart/dashboard-kiosk.desktop"
( sudo crontab -l 2>/dev/null | grep -v 'dashboard-kiosk' ) | sudo crontab -
echo "Kiosk removed. Restart to get the normal desktop back."
UN
chmod +x "$DIR/uninstall.sh"

echo
echo "Done. The Pi restarts in 10 seconds and then opens the dashboard on the TV."
# Scheduled outside this session, so it still happens when this runs over SSH from a PC.
sudo systemd-run --on-active=10 /bin/systemctl reboot >/dev/null 2>&1 || sudo shutdown -r +1 >/dev/null 2>&1 || true
exit 0
