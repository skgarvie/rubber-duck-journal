// Small localStorage-backed settings store. Never throws (private mode etc.).

const PREFIX = 'rubber-duck.';

const DEFAULTS = Object.freeze({
  reminderEnabled: true,
  reminderTime: '21:00',
  draft: null,
  // Endpoint of the push subscription last copied to the PUSH_SUBSCRIPTION secret.
  pushCopiedEndpoint: null,
});

export function getSetting(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? DEFAULTS[key] : JSON.parse(raw);
  } catch {
    return DEFAULTS[key];
  }
}

export function setSetting(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage unavailable: setting just won't persist */
  }
}

/** Remove every rubber-duck setting (local and session), restoring defaults. */
export function clearAllSettings() {
  for (const storage of [localStorage, sessionStorage]) {
    try {
      Object.keys(storage)
        .filter((key) => key.startsWith(PREFIX))
        .forEach((key) => storage.removeItem(key));
    } catch {
      /* ignore */
    }
  }
}

export function removeSetting(key) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
}
