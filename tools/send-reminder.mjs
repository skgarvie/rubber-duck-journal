// Sends rubber-duck push notifications. Run by .github/workflows/reminder.yml.
//
//   node tools/send-reminder.mjs check   → is the daily reminder due now?
//                                          writes due=true|false and date=YYYY-MM-DD to $GITHUB_OUTPUT
//   node tools/send-reminder.mjs send    → sends the notification(s)
//
// Two notifications:
//   daily      "How was your day?" — once a day, at the first run at or after
//              REMINDER_TIME in REMINDER_TZ (the workflow dedupes per local date).
//   keepalive  "Push a commit" — sent alongside the daily one when the last
//              commit (= last Pages deploy, since every push to main deploys)
//              is KEEPALIVE_DAYS or more old. GitHub disables scheduled
//              workflows after 60 days without repo activity.
//
// Environment:
//   REMINDER_TIME      HH:MM local time (default 21:00)
//   REMINDER_TZ        IANA timezone, e.g. Africa/Johannesburg (default UTC)
//   WINDOW_MINUTES     how long after REMINDER_TIME a late run may still send (default 120)
//   KEEPALIVE_DAYS     default 50
//   KIND               auto (scheduled) | daily | keepalive | both (manual runs)
//   VAPID_PRIVATE_KEY  secret
//   PUSH_SUBSCRIPTION  secret: the JSON copied from Settings → Push notifications
//   VAPID_SUBJECT      optional; defaults to the repo URL
//   GITHUB_REPOSITORY, GITHUB_SERVER_URL, GITHUB_OUTPUT  set by Actions

import { readFileSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const env = (name, fallback) => (process.env[name] || '').trim() || fallback;

const REMINDER_TIME = env('REMINDER_TIME', '21:00');
const REMINDER_TZ = env('REMINDER_TZ', 'UTC');
const WINDOW_MINUTES = Number(env('WINDOW_MINUTES', '120'));
const KEEPALIVE_DAYS = Number(env('KEEPALIVE_DAYS', '50'));
const DISABLE_AFTER_DAYS = 60;
const KIND = env('KIND', 'auto');
const DAY_MS = 86_400_000;

const repoUrl = `${env('GITHUB_SERVER_URL', 'https://github.com')}/${env('GITHUB_REPOSITORY', 'skgarvie/rubber-duck-journal')}`;

function fail(message) {
  console.error(`::error::${message}`);
  process.exit(1);
}

function setOutput(name, value) {
  console.log(`${name}=${value}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
}

/** Local date and minutes-since-midnight in the given timezone. */
function localNow(timeZone, now = new Date()) {
  let parts;
  try {
    parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', {
        timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      }).formatToParts(now).map((p) => [p.type, p.value])
    );
  } catch {
    fail(`REMINDER_TZ "${timeZone}" is not a valid IANA timezone (e.g. Africa/Johannesburg).`);
  }
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    time: `${parts.hour}:${parts.minute}`,
  };
}

function parseTime(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) fail(`REMINDER_TIME "${value}" must be HH:MM (24-hour), e.g. 21:00.`);
  return Number(match[1]) * 60 + Number(match[2]);
}

function check() {
  const now = localNow(REMINDER_TZ);
  if (KIND !== 'auto') {
    setOutput('due', 'true');
    setOutput('date', now.date);
    return;
  }
  const start = parseTime(REMINDER_TIME);
  // Capped at midnight so a late run never counts towards the next day.
  const end = Math.min(start + WINDOW_MINUTES, 24 * 60);
  const due = now.minutes >= start && now.minutes < end;
  console.log(`Local time ${now.date} ${now.time} (${REMINDER_TZ}); reminder ${REMINDER_TIME}; due: ${due}`);
  setOutput('due', String(due));
  setOutput('date', now.date);
}

function lastCommitDate() {
  const iso = execFileSync('git', ['log', '-1', '--format=%cI'], { encoding: 'utf8' }).trim();
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) fail(`Couldn't read the last commit date (got "${iso}").`);
  return date;
}

function readVapidPublicKey() {
  const file = fileURLToPath(new URL('../public/js/push-config.js', import.meta.url));
  const match = /VAPID_PUBLIC_KEY\s*=\s*'([A-Za-z0-9_-]+)'/.exec(readFileSync(file, 'utf8'));
  if (!match) fail('VAPID_PUBLIC_KEY not found in public/js/push-config.js.');
  return match[1];
}

function formatDate(date) {
  return date.toLocaleDateString('en-GB', { timeZone: REMINDER_TZ, day: 'numeric', month: 'short', year: 'numeric' });
}

async function send() {
  const privateKey = env('VAPID_PRIVATE_KEY');
  const rawSubscription = env('PUSH_SUBSCRIPTION');
  if (!privateKey) fail('Repo secret VAPID_PRIVATE_KEY is not set.');
  if (!rawSubscription) fail('Repo secret PUSH_SUBSCRIPTION is not set. Copy it from the app: Settings → Push notifications.');

  let subscription;
  try {
    subscription = JSON.parse(rawSubscription);
  } catch {
    fail('PUSH_SUBSCRIPTION is not valid JSON. Copy it again from the app.');
  }
  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    fail('PUSH_SUBSCRIPTION is missing endpoint or keys. Copy it again from the app.');
  }

  const { default: webpush } = await import('web-push');
  webpush.setVapidDetails(env('VAPID_SUBJECT', repoUrl), readVapidPublicKey(), privateKey);

  const messages = [];

  if (['auto', 'daily', 'both'].includes(KIND)) {
    messages.push({
      payload: { type: 'daily', title: 'rubber-duck 🦆', body: 'How was your day? Tell the duck.', url: './#/today', tag: 'daily' },
      ttl: 4 * 3600, // stale after a few hours: no point arriving tomorrow morning
    });
  }

  const lastCommit = lastCommitDate();
  const daysSince = Math.floor((Date.now() - lastCommit.getTime()) / DAY_MS);
  const disableOn = new Date(lastCommit.getTime() + DISABLE_AFTER_DAYS * DAY_MS);
  console.log(`Last commit ${lastCommit.toISOString()} (${daysSince} days ago); scheduled workflows stop around ${disableOn.toISOString()}.`);

  if (KIND === 'keepalive' || KIND === 'both' || (KIND === 'auto' && daysSince >= KEEPALIVE_DAYS)) {
    const daysLeft = Math.max(0, DISABLE_AFTER_DAYS - daysSince);
    messages.push({
      payload: {
        type: 'keepalive',
        title: 'rubber-duck: repo needs a commit',
        body: `No commits for ${daysSince} days. GitHub pauses the reminder workflow ~${formatDate(disableOn)} (${daysLeft} days left). Push any commit to keep it running.`,
        url: `${repoUrl}/actions/workflows/reminder.yml`,
        tag: 'keepalive',
      },
      ttl: 24 * 3600,
    });
  }

  let failed = false;
  for (const { payload, ttl } of messages) {
    try {
      const res = await webpush.sendNotification(subscription, JSON.stringify(payload), { TTL: ttl, urgency: 'normal' });
      console.log(`Sent ${payload.type} (HTTP ${res.statusCode}).`);
    } catch (err) {
      failed = true;
      if (err.statusCode === 404 || err.statusCode === 410) {
        console.error(`::error::Subscription expired (HTTP ${err.statusCode}). Open the app → Settings → Push notifications, enable again and update PUSH_SUBSCRIPTION.`);
      } else {
        console.error(`::error::Sending ${payload.type} failed: HTTP ${err.statusCode ?? '?'} ${err.body || err.message}`);
      }
    }
  }
  if (failed) process.exit(1);
}

const mode = process.argv[2];
if (mode === 'check') check();
else if (mode === 'send') await send();
else fail('Usage: node tools/send-reminder.mjs check|send');
