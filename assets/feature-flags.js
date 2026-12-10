/* Feature flags — the one list for the whole site.
 *
 * Works as a classic <script src>, as a side-effect module import
 * (import "./feature-flags.js?v=…"), and from Node (api/ functions, tests).
 * Read a flag with ISR_FLAGS.<name> === true; a missing flag means off.
 * After changing this file run: node scripts/stamp-assets.mjs
 */
globalThis.ISR_FLAGS = Object.freeze({
  // "Verified" badge. Meaning: the school claimed its listing, confirmed it by
  // school-domain email or document, and an admin approved the claim.
  // Off until the claim flow exists. While off, no page shows "Verified" and
  // the directory does not sort verified listings first.
  verifiedBadge: false,
});
