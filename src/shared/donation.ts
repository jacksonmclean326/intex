// Donation labels and validation are shared by checkout and admin screens.
export const DONATION_CURRENCY = 'usd';
export const DONATION_PRESET_DOLLARS = [25, 50, 100, 250] as const;
export const DONATION_MIN_CENTS = 500;
// Stripe's maximum for a single USD charge.
export const DONATION_MAX_CENTS = 99_999_999;
// Marks Checkout Sessions and subscriptions created by this site, so the
// webhook ignores unrelated payments in the same Stripe account.
export const DONATION_SOURCE = 'srca-website-donation';
// Stripe metadata key holding the chosen project's id.
export const DONATION_PROJECT_KEY = 'project_id';
