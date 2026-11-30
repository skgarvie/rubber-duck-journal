// VAPID public key for Web Push. Safe to publish: only the matching private
// key (repo secret VAPID_PRIVATE_KEY) can send pushes to subscriptions made
// with it. tools/send-reminder.mjs reads this file too, so the two can't drift.
//
// If you rotate the key pair, every device must re-subscribe and the
// PUSH_SUBSCRIPTION secret must be updated.
export const VAPID_PUBLIC_KEY = 'BGWvsueddCytsPVr-x4TfSWhqEUkAAy_k57Jj45N-IulroIdjO2hE4mjSMy7Mfc5-75fypa1fZ2OSJBEEdJxlyo';
