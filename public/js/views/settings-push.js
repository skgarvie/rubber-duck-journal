// Settings → Push notifications. Subscribes this device and shows the
// subscription JSON to paste into the repo secret PUSH_SUBSCRIPTION.

import { getSetting, setSetting } from '../settings.js';
import { escapeHtml, isStandalone, showToast } from '../ui.js';
import { isPushSupported, permission, getSubscription, subscribe, unsubscribe } from '../push.js';

// The app can't read the repo variable, so this assumes the default REMINDER_TIME (21:00).
const TIMING_HELP = 'Sent once a day, usually between 9:15 and 9:45 pm: the workflow checks twice an hour and GitHub often starts it late. If you’ve already written today, it says so instead. The time comes from the <strong>REMINDER_TIME</strong> repo variable, not the pop-up time above.';

export async function renderPushSection(container) {
  if (!isPushSupported()) {
    container.innerHTML = stack(isStandalone()
      ? 'This device doesn’t support push notifications.'
      : 'Add rubber-duck to your Home Screen to turn on push notifications. iOS only allows them for installed apps.');
    return;
  }

  if (permission() === 'denied') {
    container.innerHTML = stack('Notifications are blocked. Turn them on in iOS Settings → Notifications → rubber-duck, then come back here.');
    return;
  }

  let subscription = null;
  try {
    subscription = await getSubscription();
  } catch (err) {
    console.error('Couldn’t read push subscription', err);
  }

  if (!subscription) {
    container.innerHTML = `
      <div class="setting-stack">
        <span class="setting-help">Get the daily reminder even when the app is closed. It’s sent by a GitHub Actions workflow, so this needs a one-time copy and paste into the repo.</span>
        <span class="setting-help">${TIMING_HELP}</span>
        <button type="button" class="btn btn-primary" data-enable>Enable notifications</button>
      </div>`;
    container.querySelector('[data-enable]').addEventListener('click', async (event) => {
      event.currentTarget.disabled = true;
      try {
        await subscribe();
        showToast('Notifications enabled');
      } catch (err) {
        console.error('Push subscribe failed', err);
        showToast(err.name === 'NotAllowedError' ? 'Permission not granted.' : 'Couldn’t enable notifications.');
      }
      renderPushSection(container);
    });
    return;
  }

  const json = JSON.stringify(subscription);
  const copied = getSetting('pushCopiedEndpoint');
  let status;
  if (copied === subscription.endpoint) {
    status = '<span class="status-good">Copied</span>';
  } else if (copied) {
    status = '<span class="status-warn">Changed: copy it again</span>';
  } else {
    status = '<span class="status-warn">Not copied yet</span>';
  }

  container.innerHTML = `
    <div class="setting-stack">
      <span class="setting-help">${TIMING_HELP}</span>
    </div>
    <div class="setting-row">
      <span class="setting-label">Subscription</span>
      <span class="setting-help">${status}</span>
    </div>
    <div class="setting-stack">
      <span class="setting-help">Copy this and paste it into the repo secret <strong>PUSH_SUBSCRIPTION</strong> (Settings → Secrets and variables → Actions). Copy it again if this ever says it changed.</span>
      <pre class="push-json" data-json>${escapeHtml(json)}</pre>
      <button type="button" class="btn btn-secondary" data-copy>Copy subscription</button>
      <button type="button" class="btn btn-danger-outline" data-disable>Turn off notifications</button>
    </div>`;

  container.querySelector('[data-copy]').addEventListener('click', async () => {
    if (await copyText(json, container.querySelector('[data-json]'))) {
      setSetting('pushCopiedEndpoint', subscription.endpoint);
      showToast('Copied. Paste it into PUSH_SUBSCRIPTION');
      renderPushSection(container);
    } else {
      showToast('Couldn’t copy. Select the text and copy it by hand.');
    }
  });

  container.querySelector('[data-disable]').addEventListener('click', async () => {
    try {
      await unsubscribe();
      setSetting('pushCopiedEndpoint', null);
      showToast('Notifications turned off');
    } catch (err) {
      console.error('Push unsubscribe failed', err);
      showToast('Couldn’t turn off notifications.');
    }
    renderPushSection(container);
  });
}

function stack(message) {
  return `<div class="setting-stack"><span class="setting-help">${escapeHtml(message)}</span></div>`;
}

async function copyText(text, fallbackEl) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback: select the text so it can be copied from the edit menu.
    const range = document.createRange();
    range.selectNodeContents(fallbackEl);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    }
  }
}
