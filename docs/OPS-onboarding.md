# Venue onboarding & player kiosk setup

Last reviewed: 2026-06-05.

End-to-end procedure for getting a new venue from "yes, we want it" to
"taking bids on Friday night."

---

## Pre-arrival (T−24h)

Do these from a laptop before showing up at the venue.

1. **Create the venue** in `/admin/venues`. Slug should be short and
   recognisable (e.g. `guilty-lisbon`, not `guilty-lounge-bar-lisbon-2`).
2. **Capture the join code** shown in the venue row. SMS / WhatsApp it to
   the owner with this template:

   > Welcome to Jukey 🎵 Your join code is **`<CODE>`**. Open
   > https://jukey.music/dashboard/join?code=`<CODE>` on your phone, sign
   > in via email, and you'll be linked to {Venue Name}. From there you
   > can see revenue + set hours + manage your blocklist.

3. **Generate a player token** at `/admin/players` → select venue →
   "Generate token". Label it after the device it'll live on (e.g.
   `main-tv-samsung`). Copy the raw token to your password manager — it's
   only shown once.
4. **Print the QR sheet** from `/admin/qr/<venueId>`. 12 copies per A4 is
   the default; print one per table + a few spares. Use 80gsm paper for
   table tents, 200gsm + lamination for permanent placement.
5. **Confirm Stripe Connect** is started. Walk the owner through
   `/dashboard/payouts` → **Connect with Stripe**. They complete onboarding
   from their phone before you arrive (so you don't have to wait at the
   venue while they enter their tax ID).

---

## On-site setup checklist

The whole flow at the venue takes 30-45 minutes if the device is already
unboxed and the wifi works.

### 1. Identify the player device

Owner provides the device. Options ranked by reliability:

| Device | Pros | Cons |
|---|---|---|
| **Mac mini / laptop** (Recommended) | Strong CPU, real audio out (3.5mm + HDMI), keyboard for setup, hard to crash | Owner has to keep it dedicated to Jukey |
| **Android tablet ≥ 10"** | Cheap, simple | Speakers tinny; needs aux-to-bar-mixer cable |
| **iPad** | Polished UX, owner's existing iPad often works | Safari Guided Access is fiddly; iPad audio routing limited |
| **Old smartphone** | Free if owner has one in a drawer | Don't. Screen too small to verify queue, sleep-locks aggressively |

### 2. Connect to wifi + audio

- Wifi: confirm > 1 Mbit/s sustained via fast.com or speedtest.net.
- Audio: 3.5mm aux into the bar's mixer is the gold standard. Bluetooth
  audio works but adds latency + risk of disconnect. HDMI to a TV with
  audio passthrough also works.

### 3. Open the player

Browser: **Chrome** (or Safari on iOS). Edge / Firefox untested.

- Open `https://jukey.music/<slug>/setup` in a new tab.
- Paste the player token you generated in pre-arrival.
- Click **Pair device** → you'll land on the player screen.
- Click **🔊 Test audio** — confirm the bar's speakers play the test tone.
- Click **Start the night** to unlock browser autoplay. You can do this any
  time before the first bid; doing it now means the first bid plays without
  delay.

### 4. Kiosk mode (per device)

The point: prevent accidental tab-close, prevent sleep, hide the URL bar.

#### Mac mini / laptop

```bash
# Chrome kiosk shortcut — opens fullscreen, no chrome
open -a "Google Chrome" --args --kiosk https://jukey.music/<slug>?display=tv
```

Prevent sleep:
```bash
# Disable sleep until restart
sudo pmset -a sleep 0 displaysleep 0
caffeinate -di &        # alternative: per-session
```

Persistent: System Settings → Battery → Power Adapter → "Prevent automatic sleeping" = ON, display off after = Never.

#### Android tablet (Chrome)

1. Chrome → open the player URL → tap **⋮** → **Add to Home Screen** with name `Jukey Player`.
2. Tap the new home-screen icon → loads in app-like mode (no URL bar).
3. Settings → Display → Sleep → Never (or 30 min if device gets too hot).
4. Settings → Display → Stay awake while charging = ON.
5. If owner wants true kiosk: install **Fully Kiosk Browser Lockdown**
   (free for basic use), set the start URL, enable "Keep screen on", set
   PIN to exit. Five minutes to set up, completely locks the tablet.

#### iPad (Safari Guided Access)

1. Settings → Accessibility → Guided Access → ON. Set a passcode.
2. Open Safari → load `https://jukey.music/<slug>?display=tv`.
3. Triple-click side button → Guided Access starts. Tap **Start**.
4. Now the tablet is locked to that Safari tab.
5. Audio: AirPlay to a Bluetooth speaker / connect to bar mixer via
   Lightning-to-3.5mm or USB-C-to-3.5mm dongle.
6. To exit (only the owner / staff with passcode): triple-click side
   button → enter passcode.

Prevent sleep: Settings → Display & Brightness → Auto-Lock → Never.

#### Mac with Chrome only (no kiosk mode wanted)

Less locked-down, more recoverable. Use this if the device is in a staff
office, not visible to patrons:

- Open the player URL in a normal Chrome window.
- **Cmd-Shift-F** for fullscreen.
- Pin the tab (right-click → Pin) so it survives accidental closes.
- Disable sleep as above.

### 5. Verify end-to-end

Run this with the owner watching so they see how it works:

1. From your phone, scan a QR from the bar's table.
2. Sign in via magic link (your email).
3. Bid €0.50 on a song.
4. Watch the bar's speakers play it within ~3 seconds.
5. Refund yourself via `/admin/users`.

### 6. Brief the staff

5-minute walkthrough:

- "Customers scan the QR and bid. Highest bid plays next."
- "If a song is offensive / wrong vibe, tell the manager — they can block
  it from `/dashboard/blocklist`."
- "If the music stops mid-song, the player will recover on its own. If it
  doesn't within 30 seconds, refresh the tab — it'll resume the next song."
- "Don't close the tab. Don't change the wifi. Don't unplug the device."

### 7. Owner training

10-minute walkthrough on the owner's phone:

- `/dashboard` overview — show today's revenue.
- `/dashboard/settings` — let them set hours.
- `/dashboard/blocklist` — show how to add an artist.
- `/dashboard/staff` — show how to create a staff kickback code.
- `/dashboard/payouts` — confirm Connect is "Connected" status. Explain
  payouts go weekly (we trigger from `/admin/payouts`).

---

## Post-night sweep (next morning)

15-minute call with the owner over coffee.

- Pull up `/dashboard` for their venue → walk through the numbers.
- Ask:
  - "Any songs you wish hadn't played?" → add to blocklist together.
  - "Any songs played that customers loved?" → note in your CRM.
  - "Anything that broke / surprised you?" → triage.
- Pull up `/admin/queue?venueId=<id>` → review the "Recently finished"
  list with them. Look for anomalies: long runs of `skipped`, gaps where
  the player went offline, etc.
- Set their next checkpoint (typically: 1 week later).

---

## Removing a venue

If a venue leaves the pilot:

1. `/admin/venues` → click **Pause**. is_active goes false; bidding stops
   immediately.
2. Wait at least 30 days before archiving — Stripe disputes can land late.
3. To archive permanently: update the venue row with a `archived_at`
   timestamp via Supabase Studio. We don't currently surface "archived"
   in the UI — paused is good enough for pilot.
