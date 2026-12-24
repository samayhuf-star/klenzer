// Apple rejects iPhone builds that name another store or platform (Guideline 2.3.10), and reviewers read the linked pages too.
// Everything store-specific lives here; the other platform's copy is in the sibling file, which never enters this bundle.
export const STORE_NAME = 'App Store';
export const STORE_ACCOUNT = 'Apple ID';
export const STORE_PAYMENT = 'Payment is handled by the Apple App Store using StoreKit on your device.';
export const MANAGE_SUBSCRIPTIONS_URL = 'https://apps.apple.com/account/subscriptions';
export const SHARE_URL = 'https://apps.apple.com/app/id6820685404';
export const PRIVACY_URL = 'https://klenzer.online/klenzer-app/privacy/';
/** Apple's standard licence agreement, which covers every app that does not upload its own. */
export const TERMS_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
export const SUPPORT_URL = 'https://klenzer.online/klenzer-app/support/';
export const DELETE_POLICY =
  'Deleted and converted originals go to Recently Deleted, where you can restore them for up to 30 days. The space is freed once that album is emptied. iOS does not let apps empty it, so Klenzer shows you where it is in Photos.';
export const DELETE_CONFIRM_NOTE = 'Your iPhone asks you to confirm. Nothing is deleted until you agree.';
