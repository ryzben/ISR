/* ============================================================
   schools-data.js
   Data-access layer for the ISR school directory.
   SOURCE: Supabase REST API
   ============================================================ */

import "./feature-flags.js?v=a039ecc3c5";
import "./us-states.js?v=cbd2d86a2a";
import "./school-core.js?v=a69ddc403c";

// Shared with the server (api/ functions): one implementation of counts,
// filtering, status and wording. See assets/school-core.js.
const CORE = globalThis.ISR_CORE;

const SUPABASE_URL = 'https://vprltwjduekabkizlbkv.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZwcmx0d2pkdWVrYWJraXpsYmt2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc2NDE3MzEsImV4cCI6MjA5MzIxNzczMX0.oHNRX6q9jXbR8W3yULzWf1bstHVulYJOGghmthQazTA';

async function _loadFromSupabase() {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/schools?order=name.asc`,
    {
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
      },
    }
  );
  if (!res.ok) throw new Error(`Supabase error ${res.status}: ${res.statusText}`);
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error('Unexpected response from Supabase');
  return data.map(normalizeSchool);
}

// Accreditation is shown only when the listing records where it came from
// (accreditation_source). It is never hard-coded or guessed from the description.
// Keep in sync with normalizeSchool in api/_lib/school-page.mjs.
export function normalizeSchool(school) {
  const description = String(school.description || "");
  const enrollment = description.match(/\b(?:serves|serving|with)\s+([\d,]+\+?)\s+students?\b/i);
  const accreditation = String(school.accreditation || "").trim();
  const accreditationSource = String(school.accreditation_source || "").trim();

  return {
    ...school,
    enrollment: school.enrollment || (enrollment ? `${enrollment[1]} students` : ""),
    accreditation: accreditation && accreditationSource ? accreditation : "",
    accreditation_source: accreditation && accreditationSource ? accreditationSource : "",
  };
}

export const NOT_PROVIDED = CORE.NOT_PROVIDED;
/** "Dec 8, 2026" from a date or timestamp string; "" if missing or invalid. */
export const formatDay = CORE.formatDay;
/** Accreditation as plain text, or "Not provided" when it has no recorded source. */
export const accreditationText = CORE.accreditationText;
/** True when a feature flag in assets/feature-flags.js is on. */
export const isFlagOn = CORE.flagOn;
/** Show the "Verified" badge for this school? (Off site-wide until the claim flow exists.) */
export const showVerified = CORE.showVerified;

// One in-flight promise, shared across all callers.
let _cache = null;

/**
 * Returns the full list of schools (cached after first call).
 * @returns {Promise<Array<Object>>}
 */
async function _loadFromStaticCopy() {
  // Fallback: the static copy published with the site (data/schools.json).
  // Used only when Supabase cannot be reached, so visitors never see empty sections.
  const res = await fetch('/data/schools.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Static school data error ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error('Unexpected static school data');
  return data.map(normalizeSchool);
}

async function _loadSchools() {
  try {
    return await _loadFromSupabase();
  } catch (err) {
    console.warn('Supabase unavailable, using static school list:', err);
    return _loadFromStaticCopy();
  }
}

export async function getSchools() {
  if (!_cache) _cache = _loadSchools();
  try {
    return await _cache;
  } catch (err) {
    _cache = null;
    throw err;
  }
}

/**
 * Look up a single school by its `id` slug.
 * @param {string} id
 * @returns {Promise<Object|null>}
 */
export async function getSchoolById(id) {
  if (!id) return null;
  const schools = await getSchools();
  return schools.find((s) => s.id === id) || null;
}

/**
 * @returns {Promise<string[]>} unique state codes sorted A→Z
 */
export async function uniqueStates() {
  const schools = await getSchools();
  return [...new Set(schools.map((s) => s.state).filter(Boolean))].sort();
}

/**
 * Unique city names, optionally filtered to one state.
 * @param {string} [stateCode]
 * @returns {Promise<string[]>}
 */
export async function uniqueCities(stateCode) {
  const schools = await getSchools();
  const cities = schools
    .filter((s) => !stateCode || s.state === stateCode)
    .map((s) => s.city)
    .filter(Boolean);
  return [...new Set(cities)].sort((a, b) => a.localeCompare(b));
}

export const schoolStatus = CORE.status;
export const schoolStatusNote = CORE.statusNote;
export const schoolSlug = CORE.slug;
export const schoolPagePath = CORE.pagePath;
export const schoolInitials = CORE.initials;
/** Filter schools by query, state, city, grade band. */
export const filterSchools = CORE.filter;
/** A–Z; verified first only while the verifiedBadge flag is on. */
export const sortDefault = CORE.sortDefault;
/** Published school and state counts: the one definition (homepage + directory). */
export const siteStats = CORE.stats;

/**
 * Approved review ratings by school id: { "school-id": [5, 4, …] }.
 * Shared by the homepage and the directory. Resolves null if reviews can't load.
 */
let _ratings = null;
export function getReviewRatings() {
  _ratings ??= fetch(`${SUPABASE_URL}/rest/v1/reviews?select=school_id,rating&status=eq.approved`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
  })
    .then((res) => (res.ok ? res.json() : []))
    .then((rows) => CORE.ratingsBySchool(Array.isArray(rows) ? rows : []))
    .catch(() => { _ratings = null; return {}; });
  return _ratings;
}
