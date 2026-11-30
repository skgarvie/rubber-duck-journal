// Web Push subscription helpers. There's no backend: the subscription JSON is
// copied by hand into the repo secret PUSH_SUBSCRIPTION, and the scheduled
// workflow (.github/workflows/reminder.yml) sends the pushes.

import { VAPID_PUBLIC_KEY } from './push-config.js';

/** iOS only exposes PushManager to apps installed on the Home Screen. */
export function isPushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export function permission() {
  return 'Notification' in window ? Notification.permission : 'unsupported';
}

export async function getSubscription() {
  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.getSubscription();
}

/**
 * Ask for permission and subscribe. Must be called straight from a tap:
 * iOS rejects requestPermission() without a user gesture, so it runs before
 * anything else is awaited.
 */
export async function subscribe() {
  const result = await Notification.requestPermission();
  if (result !== 'granted') {
    throw Object.assign(new Error('Notification permission was not granted'), { name: 'NotAllowedError' });
  }
  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  if (existing) return existing;
  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: base64UrlToBytes(VAPID_PUBLIC_KEY),
  });
}

export async function unsubscribe() {
  const subscription = await getSubscription();
  if (subscription) await subscription.unsubscribe();
}

function base64UrlToBytes(value) {
  const base64 = (value + '='.repeat((4 - (value.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}
