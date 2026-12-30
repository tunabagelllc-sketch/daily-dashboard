# Daily Dashboard

One page that shows, for every company: open Paymo tasks assigned to you (due today and overdue) from two Paymo accounts, unread and inbox counts from every Gmail account, and a button to that company's Muse AI chat.

## How it works

- **Paymo:** every 15 minutes it reads open tasks assigned to the owner of each API key, with their projects and clients. Tasks due today and overdue are counted; later and undated ones are noted on each company card.
- **Which company a task belongs to,** in this order: a rule set for that task, its project or its client, then a client or project whose name contains a company name (for example "Fleishigs Magazine" → Fleishigs). Anything else shows under **Needs a company**, where you pick the company once. "Always use this" saves it for the whole client, so future tasks land there by themselves.
- **Gmail:** `reporter.gs` runs inside each Gmail account and, every 15 minutes, sends one number to the dashboard: unread conversations in the inbox. It uses a shared secret. Once a minute it also asks whether the refresh button next to that inbox was pressed, and if so reports right away.
- **Linking a Gmail account:** a company card with no Gmail shows **Link a Gmail account**, which copies the script with that company's name already filled in (also in Settings under each company).
- **Show tasks:** each company card opens to list its tasks due today and overdue.
- **Companies:** Mann Sales, Fleishigs, Bonus, Show and Sell, Shul (Hechel Melech Dinev) and Tuna Bagel to start. Rename, reorder, add and set each Muse AI link in Settings.
- **History:** one row a day with the totals, in the History tab.
- **Logins:** email + 6-digit PIN, 90 days per device, same as Paymo Unbilled.

## 2.0: TV view, Google Tasks, calendar, personal

- **TV view** (any screen 1200 px wide or more, or "TV view" at the bottom of the phone page): one full screen, nothing to click, refreshes itself every 2 minutes. Lists that don't fit end with "+ N more".
- **Google Tasks** from every linked Gmail account show with the Paymo tasks, under that inbox's company. Undated ones show under Today. Each task has a button that opens it in Paymo or Google Tasks so you can mark it done.
- **Calendar:** events from every linked Google account, today through 7 days out. The same meeting on two calendars shows once.
- **Personal:** the personal Gmail (Settings → Gmail accounts → Personal Gmail) gets its own green section. Its unread count, calendar and Google Tasks never count in the work totals.
- Each Gmail account needs **reporter.gs version 2** pasted again, plus the Google Tasks API service (Services + → Google Tasks API → Add). Settings marks accounts still on the old script.

## 2.9: Servers

- Shows whether each site is up and when it was last checked. Edit the list in **Settings → Servers**. 
- It has no timer of its own. An open dashboard asks for a check every 10 minutes, and the 15-minute Paymo timer covers the rest, so it uses almost none of Google's daily timer limit.
- **Settings → Google limits** shows this dashboard's own timer minutes and the emails left today.

## 3.0: Alerts

- **Settings → Alerts**: email, text and phone call when a site goes down; email and text when it comes back. Texts and calls go through Twilio and stay off until its four details are saved. The Auth Token is kept in Script Properties, never in this repo.
- **Quiet times (3.1):** nothing is sent every night from midnight to 6:00 AM, or from Friday sundown until 15 minutes after sundown on Saturday (sundown is calculated for the weather location). A site still down when quiet time ends is alerted then; one that recovered during it is not. **Yom Tov (3.2)** works the same way, two days as outside Israel, worked out from the Hebrew calendar.

## 3.3: Adding tasks

- **Add task** (computer and phone) takes the task, company, due date and notes. It shows at once and is saved in one Gmail account's Google Tasks within about a minute: Tuna Bagel's, or the one picked in **Settings → Adding tasks**. Only that account needs `reporter.gs` version 3.
- The company you pick is kept in the TaskQueue tab, matched by the task's Google ID, and written in the task's notes ("Company: Fleishigs"). A task typed in Google itself goes under that inbox's company.
- Google tasks in that account can be checked off here, with Undo.
- **Link for Claude Duet:** Settings → Adding tasks → Show the link. Opened alone it explains itself; with `&title=…&company=…&due=…` it adds a task. It can only add tasks (up to 60 an hour). The code is kept in Script Properties, never in this repo.

## Office TV on a Raspberry Pi

1. Flash **Raspberry Pi OS (64-bit, with desktop)** with Raspberry Pi Imager. In its settings, set the username, password and Wi-Fi.
2. On the dashboard: **Settings → Office TV → Make a TV link → Copy the command**.
3. On the Pi, open **Terminal**, paste the command, press Enter. It restarts and opens the TV view full screen at every power-on, with no login.

`kiosk/install.sh` turns on automatic desktop login, turns off screen blanking, starts Chromium in kiosk mode (and reopens it if it closes), and restarts the Pi nightly at 4:00 AM. Undo with `bash ~/dashboard-kiosk/uninstall.sh`. **Settings → Office TV → Sign out all TVs** stops every TV link.


| File | What it is |
|---|---|
| `loader.gs` | Pasted once into the sheet's Apps Script. Downloads `app.js` and `index.html` from this repo on each run (cached about 2 minutes), so pushes go live by themselves. |
| `app.js` | Server code: Paymo sync, company matching, Gmail reports, logins. |
| `index.html` | The website. |
| `reporter.gs` | Pasted into each Gmail account. Copy it from Settings, where the address and secret are filled in. |
| `tests/` | `cd tests && npm install && npm test` runs the server and the website against fake Paymo accounts. |

## One-time setup

1. Create a Google Sheet named **Daily Dashboard**, then **Extensions → Apps Script**. Replace everything in `Code.gs` with `loader.gs` and save.
2. Pick **setup** in the function list, click **Run**, and approve the permissions.
3. **Deploy → New deployment →** type **Web app**, *Execute as:* **Me**, *Who has access:* **Anyone**, then **Deploy**. Open the web app URL.
4. Log in, open **Settings**, and paste an API key for each Paymo account.
5. Paste each company's Muse AI link in Settings.
6. For each Gmail account: click **Link a Gmail account** on the company's card, paste into a new project at script.google.com signed in as that account, run **setup** and approve.

## Notes

- The app only reads Gmail. In Paymo it only marks tasks done (or reopens them). In Google Tasks it adds, checks off and reopens tasks, in the one account picked for that.
- The unread count is conversations (threads), like Gmail's own count.
- Anyone who can push to this repo can run code in the owner's Google account. Keep push access to the owner only.
