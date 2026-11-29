/**
 * Feature flags — simple on/off switches for features that exist in the
 * code but should not run in the released app yet.
 *
 * RELEASE-GATE TRACK (Phase 3 in docs/APP_STORE_RELEASE_PROGRESS.md).
 */
export const featureFlags = {
  /**
   * AI photo classification (the check-photo Supabase Edge Function,
   * which sends an uploaded image to a third-party AI provider).
   *
   * OFF for App Store v1. While this is false the app makes NO network
   * call to check-photo at all, so no photo leaves Supabase. Turning it
   * back on requires (a) hardening the Edge Function per the release
   * brief §3 and (b) disclosing the processing in the Privacy Policy and
   * App Store privacy labels first.
   */
  aiPhotoClassificationEnabled: false,

  /**
   * "Secure your family" banner on Settings (UI v2 slice 5, mockup
   * hf-settings). UI is built (SettingsParts.SecureFamilyBanner) but
   * there is nothing to sign in WITH until release-gate Phase 5 (email
   * magic link + account claim) ships. Turn on only as part of Phase 5,
   * together with wiring the banner's "Add email" action in
   * SettingsScreen (`startEmailSignIn`). Both are required for it to
   * appear, so flipping this alone still shows nothing.
   */
  secureFamilyBannerEnabled: false,
} as const;
