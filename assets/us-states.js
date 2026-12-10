/* The one list of US states (50 states + DC): code, full name, URL slug, and
 * the page data (title, meta description, breadcrumb) for each state's page.
 *
 * Every state is ready, but a state page is only served, linked or listed in
 * the sitemap while at least one school in that state is in the database
 * (api/seo-page.mjs, scripts/generate-seo-pages.mjs). Cities follow the same rule.
 *
 * Plain script on purpose (no import/export), so the same file works as:
 *   - a browser <script src="/assets/us-states.js">
 *   - a side-effect module import:  import "./us-states.js";
 *   - Node (server functions, build script): import usStates from "../../assets/us-states.js";
 * Each sets globalThis.ISR_US_STATES.
 */
(function (root) {
  "use strict";

  var ROWS = [
    ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"],
    ["CA", "California"], ["CO", "Colorado"], ["CT", "Connecticut"], ["DE", "Delaware"],
    ["DC", "District of Columbia"], ["FL", "Florida"], ["GA", "Georgia"], ["HI", "Hawaii"],
    ["ID", "Idaho"], ["IL", "Illinois"], ["IN", "Indiana"], ["IA", "Iowa"],
    ["KS", "Kansas"], ["KY", "Kentucky"], ["LA", "Louisiana"], ["ME", "Maine"],
    ["MD", "Maryland"], ["MA", "Massachusetts"], ["MI", "Michigan"], ["MN", "Minnesota"],
    ["MS", "Mississippi"], ["MO", "Missouri"], ["MT", "Montana"], ["NE", "Nebraska"],
    ["NV", "Nevada"], ["NH", "New Hampshire"], ["NJ", "New Jersey"], ["NM", "New Mexico"],
    ["NY", "New York"], ["NC", "North Carolina"], ["ND", "North Dakota"], ["OH", "Ohio"],
    ["OK", "Oklahoma"], ["OR", "Oregon"], ["PA", "Pennsylvania"], ["RI", "Rhode Island"],
    ["SC", "South Carolina"], ["SD", "South Dakota"], ["TN", "Tennessee"], ["TX", "Texas"],
    ["UT", "Utah"], ["VT", "Vermont"], ["VA", "Virginia"], ["WA", "Washington"],
    ["WV", "West Virginia"], ["WI", "Wisconsin"], ["WY", "Wyoming"],
  ];

  function slugify(value) {
    return String(value == null ? "" : value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }

  var LIST = ROWS.map(function (row) {
    var code = row[0];
    var name = row[1];
    return Object.freeze({
      code: code,
      name: name,
      slug: slugify(name),
      path: "/states/" + code,
      title: "Islamic schools in " + name + " | Islamic School Review",
      description: "Browse Islamic school listings in " + name + " by city and available school details.",
      heading: "Islamic schools in " + name,
      // Breadcrumb trail for the state page; the last item is the current page.
      breadcrumb: Object.freeze([
        Object.freeze({ label: "Home", href: "/" }),
        Object.freeze({ label: "Directory", href: "/directory" }),
        Object.freeze({ label: name, href: "/states/" + code }),
      ]),
    });
  });

  var BY_CODE = {};
  var BY_KEY = {}; // code, full name or slug (upper-cased) -> entry
  LIST.forEach(function (s) {
    BY_CODE[s.code] = s;
    BY_KEY[s.code] = s;
    BY_KEY[s.name.toUpperCase()] = s;
    BY_KEY[s.slug.toUpperCase()] = s;
  });

  var api = Object.freeze({
    list: Object.freeze(LIST),
    // { FL: "Florida", ... }
    names: Object.freeze(LIST.reduce(function (acc, s) { acc[s.code] = s.name; return acc; }, {})),
    // Entry for a code ("MA"), full name ("Massachusetts") or slug ("new-york"); null if unknown.
    get: function (value) {
      var key = String(value == null ? "" : value).trim().toUpperCase();
      return BY_KEY[key] || BY_KEY[key.replace(/[\s_]+/g, "-")] || null;
    },
    // Two-letter code for any of the above, or "" if unknown.
    code: function (value) {
      var entry = api.get(value);
      return entry ? entry.code : "";
    },
    // Full name for a code; falls back to the value as given.
    name: function (code) {
      var entry = BY_CODE[String(code == null ? "" : code).trim().toUpperCase()];
      return entry ? entry.name : String(code == null ? "" : code);
    },
    isCode: function (code) {
      return Object.prototype.hasOwnProperty.call(BY_CODE, String(code == null ? "" : code));
    },
  });

  root.ISR_US_STATES = api;
  if (typeof module === "object" && module && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
