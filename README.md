# rubber-duck 🦆

A tiny daily journal that runs as a Progressive Web App (PWA). Once a day you tell the duck how it went: pick a mood, note the standouts, and add anything else.

- Built for the **iPhone 12 mini**, portrait only (works on any modern phone).
- Plain **HTML, CSS and JavaScript** (ES modules). No framework, no dependencies, no build step.
- **Offline-first.** Entries are stored only on your phone (IndexedDB). Nothing is sent anywhere.
- Hosted as static files on **GitHub Pages**.

## Features

- **Today**: a mood dropdown (Terrible → Bad → Okay → Good → Fantastic), plus Notes and Standouts fields. The form's colour follows the selected mood, and unsaved text is kept as a draft.
- **One entry per day, locked once saved.** You confirm before saving. Once an entry exists for a date, it can't be overwritten.
- **Past entries**, read-only, with two views:
  - **Calendar** (the default): a month grid on a slate-navy card (`#3a4a6a`), where each day with an entry is filled with its mood colour. Swipe or use ‹ › to change month.
  - **List**: newest first, each card coloured by mood from black through blue to green.

  Tap a card or a day to see the full entry. Empty fields are left out of cards and entries.
- **In-app reminder**: after your chosen time (default 21:00), opening the app shows a "How was your day?" prompt if you haven't written today. **Later** dismisses it until the next time you open the app. It never appears once today's entry is saved.
- **Push notifications** (installed app only): a daily "How was your day?" push around 21:00 even when the app is closed, sent by a scheduled GitHub Actions workflow. If today's entry is already written, the notification says so instead. A second push warns you once the repo has gone 50 days without a commit, before GitHub pauses scheduled workflows at 60. See [Push notifications](#5-push-notifications).
- **Mood-coloured header**: on Today, the top bar takes on the colour of the mood you pick (or the mood you saved).
- **Settings**: turn the reminder on or off and set its time, export all entries as JSON, and check whether storage is protected.
- **Testing tools**: Settings → Testing can add 60 sample entries or clear all data. Today has a **TEST: DELETE ENTRY** button once today's entry is saved, so you can write it again.

| Mood | Colour |
|---|---|
| Terrible | `#0b0b0f` |
| Bad | `#1e2a6b` |
| Okay | `#2563eb` |
| Good | `#0d7f74` |
| Fantastic | `#15803d` |

## Project structure

```
.
├── .github/workflows/
│   ├── pages.yml           # GitHub Pages deploy (publishes public/)
│   └── reminder.yml        # scheduled push notifications
├── PLAN.md                 # design plan and roadmap
├── tools/
│   ├── make-icons.py       # regenerates the PNG icons (stdlib only)
│   └── send-reminder.mjs   # sends the pushes (run by reminder.yml)
└── public/                 # everything that gets deployed
    ├── index.html          # app shell, dialogs, drawer
    ├── manifest.webmanifest
    ├── sw.js               # service worker (offline cache)
    ├── css/app.css
    ├── icons/
    └── js/
        ├── app.js          # boot, routing, drawer, reminder checks
        ├── router.js       # hash router (#/today, #/entries, …)
        ├── db.js           # IndexedDB wrapper
        ├── moods.js        # mood scale and colours
        ├── settings.js     # localStorage settings and draft
        ├── reminder.js     # in-app reminder logic and UI
        ├── push.js         # Web Push subscribe/unsubscribe
        ├── push-config.js  # VAPID public key
        ├── dates.js        # local-date helpers
        ├── ui.js           # escaping, confirm dialog, toast
        ├── components.js   # shared entry card, detail HTML, List/Calendar tabs
        ├── dev-seed.js     # ?seed / ?unseed sample data (dev only)
        └── views/          # today, entries, calendar, entry-detail, settings
```

## Setup

### Prerequisites

- **git**
- Any static file server. Both of these work:
  - Python 3 (`python3 -m http.server`), or
  - Node.js (`npx serve`)
- Safari on an iPhone for real-device testing. A Mac with Safari is useful for remote debugging.

Nothing needs installing: there is no `npm install` and no build.

### 1. Get the code

```sh
git clone https://github.com/<username>/rubber-duck-journal.git
cd rubber-duck-journal
```

### 2. Run locally

Serve the **project root** and open the app under `/public/`. This mimics the GitHub Pages sub-path (`/rubber-duck-journal/`), so any URL that wrongly starts with `/` breaks locally first:

```sh
python3 -m http.server 8000
# open http://localhost:8000/public/
```

Or serve `public/` directly:

```sh
npx serve public
```

Service workers are allowed on `localhost` without HTTPS. For a phone-sized view in desktop Chrome, open DevTools → device toolbar → **iPhone 12 mini** (375×812).

> **Tip:** the service worker caches aggressively. While developing, tick **DevTools → Application → Service workers → Update on reload**, or use **Disable cache** in the Network tab, so you always see your latest changes.

### Sample data

The quickest way is **Settings → Testing**:

- **Add 60 sample entries** fills empty past days. It never replaces a day you've written.
- **Clear all data** deletes **every** entry, real ones included, and resets all settings. It asks for confirmation first.

You can also use URL flags:

To try out the list and calendar without writing entries by hand, add a flag to the URL:

| URL | Effect |
|---|---|
| `http://localhost:8000/public/?seed` | Adds 20 sample entries to empty past days, with a few gaps left in |
| `http://localhost:8000/public/?seed=60` | Adds 60 sample entries |
| `http://localhost:8000/public/?unseed` | Removes all sample entries |

- Sample entries are flagged `sample: true`. Seeding never touches today or any day that already has an entry, and `?unseed` removes only sample entries, so your real entries are safe.
- The flag is removed from the address bar afterwards, so reloading doesn't seed again.
- This works on the deployed site too (e.g. `https://<username>.github.io/rubber-duck-journal/?seed`).

### 3. Deploy to GitHub Pages

The workflow in [`.github/workflows/pages.yml`](.github/workflows/pages.yml) publishes the `public/` folder as the site root. It runs on every push to `main` and can also be run by hand from the **Actions** tab.

One-time setup:

1. In the GitHub repo, go to **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**. (Not "Deploy from a branch": that can only publish the repo root or `/docs`, which would put the app at `…/public/`.)
3. Push to `main`, or run the workflow from the **Actions** tab.
4. When the **Deploy to GitHub Pages** run finishes, the site is live at `https://<username>.github.io/rubber-duck-journal/`. The URL is also shown on the run and under **Settings → Pages**.

The app uses only relative URLs, so it also works on a custom domain at the root.

> GitHub Pages sites are publicly reachable, even when the repo is private, unless you're on GitHub Enterprise Cloud with private Pages. That's fine here: the site is only the app code, and entries never leave your phone.

### 4. Install on the iPhone

1. Open the Pages URL in **Safari**.
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Launch **rubber-duck** from the Home Screen.

Installing matters. The app then runs full-screen and works offline, and Safari won't clear its storage. Settings → Storage shows whether your entries are protected.

### 5. Push notifications

iOS can't schedule notifications on the device, so [`.github/workflows/reminder.yml`](.github/workflows/reminder.yml) sends them. It runs every half hour (cron is UTC and often runs late), and [`tools/send-reminder.mjs`](tools/send-reminder.mjs) only sends once local time reaches `REMINDER_TIME`. An Actions cache entry per local date stops it sending twice in one day.

It sends two notifications:

| Notification | When | Tapping it opens |
|---|---|---|
| **Daily reminder** | The first run at or after `REMINDER_TIME` (default 21:00), within a 2-hour window | Today |
| **Keep-alive** | With the daily reminder, every day once the last commit on `main` is 50+ days old (`KEEPALIVE_DAYS`). Every push to `main` deploys, so this is also the last deploy. | The workflow on GitHub |

GitHub disables scheduled workflows in public repos after 60 days without activity. Any commit resets the counter. If they do get disabled, re-enable the workflow from the **Actions** tab.

One-time setup:

1. **VAPID keys.** The public key is in [`public/js/push-config.js`](public/js/push-config.js). Add the matching private key as the repo secret `VAPID_PRIVATE_KEY`. To rotate the pair, run `npx web-push generate-vapid-keys`, update both, and re-subscribe.
2. **Variables** (Settings → Secrets and variables → Actions → Variables):
   - `REMINDER_TZ`: your IANA timezone, e.g. `Africa/Johannesburg`. Defaults to UTC.
   - Optional: `REMINDER_TIME` (default `21:00`), `KEEPALIVE_DAYS` (default `50`), and `VAPID_SUBJECT` (defaults to the repo URL).
3. **Subscribe.** In the installed app, go to **Settings → Push notifications → Enable notifications**, then **Copy subscription**. Paste it into the repo secret `PUSH_SUBSCRIPTION`.
4. **Test.** Go to **Actions → Push reminder → Run workflow**, choose `daily`, `keepalive` or `both`, and close the app first. Manual runs ignore the time window and don't count as the day's reminder.

If a run fails with "Subscription expired", enable notifications again in the app and update `PUSH_SUBSCRIPTION`. GitHub emails you when a run fails. Settings flags the subscription as **Changed** if it no longer matches the one you last copied.

The push time is set in the repo, not the app. Settings → **In-app reminder** only controls the pop-up you see when opening the app, and Settings → **Push notifications** shows the rough push time.

## Releasing updates

The service worker serves files cache-first, so installed apps won't pick up changes until the cache version changes. For every release:

1. Bump `CACHE_VERSION` in [`public/sw.js`](public/sw.js) (e.g. `'v1'` → `'v2'`).
2. If you added files, add them to the `ASSETS` list in the same file.
3. Commit and push. The next time the app is opened, it downloads the new version and shows **"A new version is ready. Reload"**.

## Testing on a device

- Debug the installed app from a Mac: on the iPhone, turn on **Settings → Safari → Advanced → Web Inspector**. Connect the phone, then in Mac Safari go to **Develop → [your iPhone] → rubber-duck**.
- To test the reminder, set the reminder time a minute in the past, then background and reopen the app:
  - the prompt should appear,
  - after **Later** and reopening, it should appear again,
  - after saving today's entry, it shouldn't appear.
- To test offline, turn on Airplane Mode and relaunch from the Home Screen.

## Your data

- Entries live in IndexedDB on the device (database `rubber-duck`, store `entries`, keyed by local date `YYYY-MM-DD`). Settings and the unsaved draft live in `localStorage`.
- **There is no sync or cloud backup.** Use **Settings → Export** regularly, and be careful with **Settings → Testing → Clear all data**, which can't be undone. On iOS this opens the share sheet, where you can choose **Save to Files**.
- Deleting the Home Screen app deletes its data.

Export format:

```json
{
  "app": "rubber-duck",
  "format": 1,
  "exportedAt": "2026-11-17T10:00:00.000Z",
  "entries": [
    { "date": "2026-11-17", "mood": 4, "standouts": "…", "notes": "…", "createdAt": 1763370000000 }
  ]
}
```

## Icons

The PNG icons in `public/icons/` are generated from simple shapes that match `icon.svg`. To regenerate them after changing colours or shapes in the script:

```sh
python3 tools/make-icons.py
```

## Roadmap

See [PLAN.md §8](PLAN.md#8-roadmap). Push notifications are done (GitHub Actions + Web Push). Other ideas: JSON import and mood stats.
