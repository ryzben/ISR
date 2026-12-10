/* School logic and HTML shared by the server (api/ functions render the
 * homepage, directory and profiles) and the browser (which refreshes them),
 * so both always produce the same counts, wording and markup.
 *
 * Plain script on purpose (no import/export), like us-states.js:
 *   - browser:  import "./school-core.js";  (after us-states.js and feature-flags.js)
 *   - Node:     import core from "../../assets/school-core.js";
 * Sets globalThis.ISR_CORE.
 * After changing this file run: node scripts/stamp-assets.mjs
 */
(function (root) {
  "use strict";

  var US = root.ISR_US_STATES || (typeof require === "function" ? require("./us-states.js") : null);
  var NOT_PROVIDED = "Not provided";

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // ---- Flags and listing status ------------------------------------------
  function flagOn(name) { return !!(root.ISR_FLAGS && root.ISR_FLAGS[name] === true); }
  function showVerified(s) { return flagOn("verifiedBadge") && !!(s && s.verified); }
  function status(s) {
    if (showVerified(s)) return "Verified";
    if (s && s.claimed) return "Claimed";
    return "Unclaimed";
  }
  // Plain-language meaning of the status above (listing ownership only; says
  // nothing about the facts or accreditation, which have their own sources).
  function statusNote(s) {
    var st = status(s);
    if (st === "Verified") return "A school representative claimed this listing, confirmed it, and it was approved by our team.";
    if (st === "Claimed") return "This listing has been claimed by a school representative.";
    return "This listing has not been claimed by a school representative.";
  }

  // ---- Names and paths ----------------------------------------------------
  function slug(value) {
    return String(value == null ? "" : value).normalize("NFD").replace(/\p{M}/gu, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  function pagePath(id) {
    var s = slug(id);
    return s ? "schools/" + s : "directory";
  }
  function initials(name) {
    var value = String(name || "").normalize("NFD").replace(/\p{M}/gu, "").trim();
    var words = value.match(/[\p{L}\p{N}]+/gu) || [];
    if (/^al[-‐-―]/i.test(value)) words.shift();
    if (!words.length) return "?";
    if (words.length === 1) return Array.from(words[0]).slice(0, 2).join("").toUpperCase();
    return (Array.from(words[0])[0] + Array.from(words[1])[0]).toUpperCase();
  }
  function stateName(code) { return US ? US.name(code) : String(code || ""); }
  function cityLine(s) { return [s.city, s.state].filter(Boolean).join(", "); }

  // ---- Counts: the one definition used by the homepage and directory -----
  // schools: every published listing. states: the 50 states + DC that have at
  // least one listing (the same states that have a /states page).
  function stats(schools) {
    var list = Array.isArray(schools) ? schools : [];
    var seen = {};
    list.forEach(function (s) {
      var code = US ? US.code(s.state) : String(s.state || "");
      if (code) seen[code] = true;
    });
    var states = Object.keys(seen).sort();
    return { schools: list.length, states: states, stateCount: states.length };
  }

  // ---- Reviews ------------------------------------------------------------
  function ratingsBySchool(reviews) {
    var byId = {};
    (reviews || []).forEach(function (r) {
      if (!r || r.rating == null) return;
      (byId[r.school_id] = byId[r.school_id] || []).push(Number(r.rating));
    });
    return byId;
  }
  function reviewSummary(list) {
    var n = (list || []).length;
    if (!n) return { count: 0, avg: 0, text: "No published reviews yet" };
    var avg = list.reduce(function (a, b) { return a + b; }, 0) / n;
    return { count: n, avg: avg, text: n + " published review" + (n === 1 ? "" : "s") };
  }

  // ---- Tuition --------------------------------------------------------------
  // value: what to show; sub: the line under it. The school year comes from
  // tuition_school_year (migration 08) when present.
  function tuition(s) {
    var range = String((s && s.tuition_range) || "").trim();
    var year = String((s && s.tuition_school_year) || "").trim();
    if (!range) return { known: false, value: "Tuition not provided", sub: "Contact the school for current tuition" };
    return { known: true, value: range, sub: year ? "Annual tuition, " + year + " school year" : "Annual tuition (school year not provided)" };
  }

  // ---- Accreditation (shown only with a recorded source) -------------------
  function formatDay(value) {
    var day = String(value || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
    var d = new Date(day + "T12:00:00Z");
    return isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  }
  function accreditationText(s) {
    if (!s || !s.accreditation) return NOT_PROVIDED;
    var source = String(s.accreditation_source || "").replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
    var checked = formatDay(s.accreditation_checked);
    return s.accreditation + " (source: " + source + (checked ? ", checked " + checked : "") + ")";
  }

  // ---- Listing source (migration 07 columns) ------------------------------
  function listingSource(s) {
    return {
      source: String((s && s.source) || "").trim(),
      url: /^https?:\/\//i.test(String((s && s.source_url) || "")) ? String(s.source_url) : "",
      checked: formatDay(s && s.last_checked),
    };
  }

  // ---- Filtering ------------------------------------------------------------
  function matchesGrade(s, grade) {
    if (!grade || grade === "all") return true;
    var g = String(s.grades || "").toLowerCase();
    var flat = g.replace(/[\s–—-]+/g, "");
    if (grade === "elementary") {
      return /\bprek\b|\bpre-?k\b|kindergarten|^k\b|grade[s]?(1|2|3|4|5)|\b(k|1|2|3|4|5)\b/.test(g)
        || flat.indexOf("prek") !== -1 || flat.indexOf("kg") !== -1;
    }
    if (grade === "middle") return /6|7|8|middle/.test(g);
    if (grade === "high") return /9|10|11|12|high/.test(g);
    return true;
  }
  function filter(schools, c) {
    c = c || {};
    var q = String(c.q || "").trim().toLowerCase();
    var state = String(c.state || "").trim();
    var city = String(c.city || "").trim().toLowerCase();
    var grade = String(c.grade || "").trim().toLowerCase();
    return (schools || []).filter(function (s) {
      if (state && s.state !== state) return false;
      if (city && String(s.city || "").toLowerCase() !== city) return false;
      if (!matchesGrade(s, grade)) return false;
      if (q) {
        var hay = [s.name, s.city, s.state, s.description, s.grades].filter(Boolean).join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }
  // A–Z; verified listings first only while the verifiedBadge flag is on.
  function sortDefault(schools) {
    return schools.slice().sort(function (a, b) {
      var d = (showVerified(b) ? 1 : 0) - (showVerified(a) ? 1 : 0);
      return d || String(a.name || "").localeCompare(String(b.name || ""));
    });
  }
  function sortBy(schools, mode) {
    if (mode === "state") {
      return schools.slice().sort(function (a, b) {
        return String(a.state || "").localeCompare(String(b.state || "")) || String(a.name).localeCompare(String(b.name));
      });
    }
    return sortDefault(schools);
  }

  // Homepage hero sends grade values like "High school"; map them to filter keys.
  function normalizeGrade(g) {
    var v = String(g || "").trim().toLowerCase();
    if (!v || v === "any grade" || v === "any" || v === "all") return "";
    if (v.indexOf("high") !== -1) return "high";
    if (v.indexOf("middle") !== -1) return "middle";
    if (v.indexOf("element") !== -1 || v.indexOf("preschool") !== -1 || v === "k") return "elementary";
    return ["elementary", "middle", "high"].indexOf(v) !== -1 ? v : "";
  }
  function escapeRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

  // Directory criteria from URL parameters (get(name) -> string|null), as the
  // server and the browser both read them. Pulls a state or a known city out
  // of free text ("Cambridge, MA", "jacksonville, fl", "schools in Texas").
  function parseCriteria(get, knownCities) {
    var c = {
      q: String(get("q") || "").trim(),
      state: String(get("state") || "").trim().toUpperCase(),
      city: String(get("city") || "").trim(),
      grade: normalizeGrade(get("grade")),
    };
    if (c.state && US) c.state = US.code(c.state) || c.state;
    var stateText = "", stateAtEnd = false;
    if (c.q && !c.state && US) {
      var byLength = US.list.slice().sort(function (a, b) { return b.name.length - a.name.length; });
      var named = byLength.find(function (s) { return new RegExp("\\b" + s.name + "\\b", "i").test(c.q); });
      var coded = c.q.match(/,\s*([A-Za-z]{2})\s*$/) || c.q.match(/^\s*([A-Z]{2})\s*$/);
      if (named) { c.state = named.code; stateText = named.name; }
      else if (coded && US.isCode(coded[1].toUpperCase())) { c.state = coded[1].toUpperCase(); stateText = coded[1]; stateAtEnd = true; }
    }
    if (c.q && !c.city) {
      var lower = c.q.toLowerCase();
      var match = (knownCities || []).find(function (k) { return lower.indexOf(String(k).toLowerCase()) !== -1; });
      if (match) c.city = match;
    }
    if (c.city) {
      // A city typed with other casing ("jacksonville") uses the listed spelling.
      var listed = (knownCities || []).find(function (k) { return String(k).toLowerCase() === c.city.toLowerCase(); });
      if (listed) c.city = listed;
      c.q = c.q.replace(new RegExp(escapeRe(c.city) + "[\\s,]*", "i"), "").trim();
    }
    if (stateText) {
      c.q = c.q.replace(new RegExp(stateAtEnd ? ",?\\s*\\b" + escapeRe(stateText) + "\\s*$" : "\\b" + escapeRe(stateText) + "\\b[,\\s]*", "i"), "").trim();
    }
    c.q = c.q.replace(/^[,\s]+|[,\s]+$/g, "").trim();
    return c;
  }
  function criteriaQuery(c) {
    var parts = [];
    ["q", "state", "city", "grade"].forEach(function (k) {
      if (c[k]) parts.push(k + "=" + encodeURIComponent(c[k]));
    });
    return parts.length ? "?" + parts.join("&") : "";
  }
  function uniqueCities(schools, stateCode) {
    var seen = {};
    (schools || []).forEach(function (s) {
      if (s.city && (!stateCode || s.state === stateCode)) seen[s.city] = true;
    });
    return Object.keys(seen).sort(function (a, b) { return a.localeCompare(b); });
  }

  // ---- Directory markup (server-rendered, then re-rendered by the browser) --
  function gradientFor(name) {
    var h = 0;
    Array.from(String(name || "")).forEach(function (ch) { h = (h * 31 + ch.charCodeAt(0)) & 0xffffffff; });
    var palettes = [
      ["#0F5132", "#1d7a4e"], ["#B8823A", "#d29c51"], ["#1f3b54", "#3d6793"], ["#6B4E2E", "#8a6a44"],
      ["#3e5e48", "#5a8666"], ["#5c2e2e", "#894848"], ["#2d5f3a", "#4a8a5c"], ["#3a2d5f", "#5c4a8a"],
      ["#1d5f55", "#2d8a7c"], ["#5a6b35", "#8a9f51"],
    ];
    var p = palettes[Math.abs(h) % palettes.length];
    return "linear-gradient(135deg, " + p[0] + " 0%, " + p[1] + " 100%)";
  }
  var ICON_PIN = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:inline-block;vertical-align:-2px;"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';
  var ICON_HEART = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>';

  function directoryCard(s, ratings) {
    var coverIsLogo = Array.isArray(s.photos) && s.photos[0] && s.photos[0].logo === true && s.photos[0].url === s.photo_url;
    var photo = s.photo_url
      ? (coverIsLogo
          ? 'style="background-image:url(\'' + esc(s.photo_url) + '\');" data-photo="' + esc(s.photo_url) + '"'
          : 'style="background-image:url(\'' + esc(s.photo_url) + '\'), ' + gradientFor(s.name) + ';" data-photo="' + esc(s.photo_url) + '"')
      : 'style="background:' + gradientFor(s.name) + ';"';
    var photoCls = s.photo_url ? "result__media result__media--photo" + (coverIsLogo ? " result__media--logo" : "") : "result__media";
    var verifiedBadge = showVerified(s) ? '<span class="badge badge--accent result__badge-top badge--verified">Verified</span>' : "";
    var grades = s.grades ? " · " + esc(s.grades) : "";
    var websiteLine = s.website ? ' · <span style="text-decoration:underline;">' + esc(String(s.website).replace(/^https?:\/\//, "")) + "</span>" : "";
    var t = tuition(s);
    var tuitionHtml = t.known
      ? "<strong>" + esc(t.value) + '</strong><span class="small muted">Annual tuition</span>'
      : '<strong>Not provided</strong><span class="small muted">Tuition</span>';
    // ratings: this school's approved ratings; null when reviews couldn't load.
    var r = reviewSummary(ratings || []);
    var ratingHtml = ratings === null ? ""
      : r.count
      ? '<span class="rating"><span class="rating__star">★</span> ' + r.avg.toFixed(1) + ' <span class="rating__count">(' + r.count + " review" + (r.count === 1 ? "" : "s") + ")</span></span>"
      : '<span class="rating"><span class="rating__count">' + r.text + "</span></span>";
    return '\n      <a href="' + pagePath(s.id) + '" class="result" data-school-id="' + esc(s.id) + '"'
      + ' data-city="' + esc(s.city || "") + '" data-state="' + esc(s.state || "") + '">'
      + '\n        <div class="' + photoCls + '" ' + photo + ">"
      + "\n          <span>" + esc(initials(s.name)) + "</span>"
      + "\n          " + verifiedBadge
      + '\n          <button type="button" class="result__fav" data-fav="' + esc(s.id) + '" aria-pressed="false"'
      + ' aria-label="Save ' + esc(s.name) + ' to your account">' + ICON_HEART + "</button>"
      + "\n        </div>"
      + '\n        <div class="result__body">'
      + '\n          <h3 class="result__title">' + esc(s.name) + "</h3>"
      + '\n          <div class="result__loc">' + ICON_PIN + " " + esc(cityLine(s)) + grades + websiteLine + "</div>"
      + '\n          <div class="result__rating-row">' + ratingHtml + ' <span class="small muted">' + esc(status(s)) + "</span></div>"
      + '\n          <p class="result__snippet">' + esc(s.description || "") + "</p>"
      + "\n        </div>"
      + '\n        <div class="result__side">'
      + '\n          <div class="result__tuition">' + tuitionHtml + "</div>"
      + '\n          <div class="result__actions">'
      + '\n            <span class="btn btn--primary btn--sm">View school</span>'
      + '\n            <button type="button" class="btn btn--ghost btn--sm compare-btn" data-id="' + esc(s.id) + '" data-name="' + esc(s.name) + '"'
      + ' onclick="event.preventDefault(); event.stopPropagation(); toggleCompare(this);">+ Compare</button>'
      + "\n          </div>"
      + "\n        </div>"
      + "\n      </a>";
  }

  function directoryCount(n, c) {
    if (!n) return "No matching schools";
    var parts = [];
    if (c.state) parts.push(stateName(c.state));
    if (c.city) parts.push(c.city);
    if (c.grade) parts.push(c.grade.charAt(0).toUpperCase() + c.grade.slice(1));
    if (c.q) parts.push('matching "' + c.q + '"');
    return n + " school" + (n === 1 ? "" : "s") + " <span>" + esc(parts.length ? parts.join(" · ") : "across the U.S.") + "</span>";
  }

  // No school matches: say so and offer next steps that work without JavaScript.
  function directoryEmpty(c, schools) {
    var steps = ['<a class="btn btn--primary btn--sm" href="/directory" data-clear-filters>Clear all filters</a>'];
    if (c.state && (c.city || c.grade || c.q)) {
      var n = filter(schools, { state: c.state }).length;
      if (n) steps.push('<a class="btn btn--ghost btn--sm" href="/directory?state=' + esc(c.state) + '">See all ' + n + " in " + esc(stateName(c.state)) + "</a>");
    }
    var others = stats(schools).states.filter(function (code) { return code !== c.state; });
    var stateLinks = others.length
      ? '<p class="small" style="margin-top:14px;">Or try a state with listings: '
        + others.map(function (code) { return '<a href="/directory?state=' + code + '">' + esc(stateName(code)) + "</a>"; }).join(" · ") + "</p>"
      : "";
    return '\n        <div class="empty-state" data-directory-state="empty">'
      + "\n          <h3>No matching schools</h3>"
      + "\n          <p>No listed school matches these filters. Try removing a filter or searching another state.</p>"
      + '\n          <p style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">' + steps.join(" ") + "</p>"
      + "\n          " + stateLinks
      + "\n        </div>";
  }

  // The list couldn't load: offer a retry and a way to browse that still works.
  function directoryError() {
    return '\n        <div class="error-state" data-directory-state="error">'
      + "\n          <h3>We couldn't load the school list</h3>"
      + "\n          <p>This is usually a connection problem. Please try again.</p>"
      + '\n          <p style="display:flex;gap:8px;flex-wrap:wrap;"><a class="btn btn--primary btn--sm" href="" data-retry>Try again</a>'
      + ' <a class="btn btn--ghost btn--sm" href="#browse-by-state">Browse by state</a></p>'
      + "\n        </div>";
  }

  function directoryLoading() {
    var row = '<div class="skel"><div class="skel__media"></div><div class="skel__body"><div class="skel__line skel__line--lg"></div><div class="skel__line skel__line--md"></div><div class="skel__line skel__line--sm"></div><div class="skel__line skel__line--sm"></div></div></div>';
    return '<div class="skel-list" data-directory-state="loading" aria-label="Loading schools">' + row + row + row + "</div>";
  }

  // ---- State links ("Browse schools by state") ------------------------------
  // Only the 50 states + DC that have listings; each links to its state page.
  function stateLinks(schools) {
    var counts = {};
    (schools || []).forEach(function (s) {
      var code = US ? US.code(s.state) : "";
      if (code) counts[code] = (counts[code] || 0) + 1;
    });
    return Object.keys(counts).sort().map(function (code) {
      return { code: code, name: stateName(code), count: counts[code], href: "/states/" + code };
    });
  }
  function stateLinksList(schools) {
    return stateLinks(schools).map(function (s) {
      return '<li><a href="' + s.href + '">' + esc(s.name) + " (" + esc(s.code) + ")</a></li>";
    }).join("\n        ");
  }

  // ---- Reviews (profile) ----------------------------------------------------
  var ROLE_LABELS = { parent: "Parent", student: "Student", alumnus: "Alumnus", staff: "Staff" };
  var GRADE_CATEGORIES = [
    ["rating_academics", "Academics"],
    ["rating_islamic", "Islamic environment"],
    ["rating_community", "Community & culture"],
    ["rating_communication", "Communication"],
    ["rating_value", "Value for tuition"],
  ];
  function stars(n) {
    var r = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
    return new Array(r + 1).join("★") + new Array(6 - r).join("☆");
  }
  // reviews: approved reviews, or null when they could not be loaded.
  function reviewsSummaryHtml(reviews) {
    if (reviews == null) return "Reviews couldn't be loaded right now.";
    var r = reviewSummary(reviews.map(function (x) { return Number(x.rating); }));
    if (!r.count) return esc(r.text);
    var avg = r.avg.toFixed(1);
    return '<span class="rating-avg"><span class="stars" aria-hidden="true">' + stars(avg) + "</span> " + avg + " · " + esc(r.text) + "</span>";
  }
  function gradeBarsHtml(reviews) {
    return GRADE_CATEGORIES.map(function (pair) {
      var vals = (reviews || []).map(function (r) { return r[pair[0]]; }).filter(function (v) { return v >= 1 && v <= 5; });
      if (!vals.length) return "";
      var avg = vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
      return '\n        <div class="grade-bar">'
        + '\n          <span class="grade-bar__label">' + esc(pair[1]) + "</span>"
        + '\n          <span class="grade-bar__track"><span class="grade-bar__fill" style="--fill:' + (avg / 5).toFixed(3) + '"></span></span>'
        + '\n          <span class="grade-bar__value">' + avg.toFixed(1) + "</span>"
        + "\n        </div>";
    }).join("");
  }
  function reviewCard(r, voted) {
    var rating = Math.max(0, Math.min(5, Number(r.rating) || 0));
    var d = new Date(r.created_at);
    var date = isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
    var name = esc(r.user_name || "Anonymous");
    var initial = String(r.user_name || "A").trim().charAt(0).toUpperCase() || "A";
    var roleBits = [ROLE_LABELS[r.reviewer_role] || null, r.years_attended || null].filter(Boolean).join(" · ");
    return '\n          <article class="review-card">'
      + '\n            <div class="review-card__head">'
      + '\n              <div class="review-card__author">'
      + '\n                <span class="review-card__avatar" aria-hidden="true">' + esc(initial) + "</span>"
      + "\n                <span>" + name + (roleBits ? ' <span class="review-card__chip"> · ' + esc(roleBits) + "</span>" : "") + "</span>"
      + "\n              </div>"
      + "\n            </div>"
      + '\n            <div class="review-card__stars" aria-label="Rated ' + rating + ' out of 5">' + stars(rating) + "</div>"
      + '\n            <h3 class="review-card__title">' + esc(r.title || "") + "</h3>"
      + '\n            <p class="review-card__body">' + esc(r.content || "") + "</p>"
      + '\n            <div class="review-card__foot">'
      + "\n              <span>" + (date ? "Posted " + esc(date) : "") + "</span>"
      + '\n              <button type="button" class="vote-btn" data-vote-review="' + esc(r.id) + '" aria-pressed="' + (voted ? "true" : "false") + '">'
      + '\n                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>'
      + '\n                Helpful (<span data-vote-count>' + (Number(r.helpful_count) || 0) + "</span>)"
      + "\n              </button>"
      + "\n            </div>"
      + "\n          </article>";
  }
  function reviewsEmptyHtml(writeUrl) {
    return '\n          <div class="empty-state">'
      + "\n            <h3>No published reviews yet</h3>"
      + "\n            <p>If your family has been part of this school, your review can help the next family decide.</p>"
      + '\n            <a href="' + esc(writeUrl) + '" class="btn btn--primary btn--sm">Write a review</a>'
      + "\n          </div>";
  }

  // ---- Profile (server-rendered; the browser only adds photos, votes, save, compare) --
  function fact(label, value) {
    return '<div class="fact"><span>' + esc(label) + "</span><span>" + esc(value) + "</span></div>";
  }
  function factHtml(label, html) {
    return '<div class="fact"><span>' + esc(label) + "</span><span>" + html + "</span></div>";
  }
  function quickFact(label, value) {
    return '<div class="qf"><div class="qf__label">' + esc(label) + '</div><div class="qf__value">' + esc(value) + "</div></div>";
  }
  function telHref(phone) { return "tel:" + String(phone || "").replace(/[^\d+]/g, ""); }
  function websiteUrl(s) { return /^https?:\/\//i.test(String((s && s.website) || "")) ? String(s.website) : ""; }
  function websiteLabel(url) { return String(url).replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, ""); }
  var ICON_PIN_SM = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:inline-block;vertical-align:-2px;"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';

  function profileLinks(s, siteUrl) {
    var url = (siteUrl || "") + "/" + pagePath(s.id);
    var path = "/" + pagePath(s.id);
    var enc = encodeURIComponent;
    return {
      url: url,
      contact: "contact?school_name=" + enc(s.name) + "&school_url=" + enc(url) + "&topic=" + enc("A specific school"),
      claim: "claim?school_id=" + enc(s.id) + "&school_name=" + enc(s.name),
      review: "write-review?school_id=" + enc(s.id) + "&school_name=" + enc(s.name) + "&next=" + enc(path),
    };
  }

  // Every piece of the profile body, as HTML, keyed by its <!--ssr:key--> marker.
  function profileParts(s, ctx) {
    ctx = ctx || {};
    var links = profileLinks(s, ctx.site);
    var code = US ? US.code(s.state) : "";
    var sName = code ? stateName(code) : String(s.state || "");
    var where = [s.city, s.state].filter(Boolean).join(", ");
    var stateHref = code ? "states/" + code : "directory";
    var cityHref = s.city && code ? "cities/" + code + "/" + slug(s.city) : stateHref;
    var web = websiteUrl(s);
    var t = tuition(s);
    var st = status(s);
    var src = listingSource(s);
    var reviews = ctx.reviews === undefined ? null : ctx.reviews;

    var loc = [];
    if (s.address || where) loc.push(ICON_PIN_SM + " " + esc(s.address || where));
    if (s.phone) loc.push('<a href="' + esc(telHref(s.phone)) + '" data-track="phone">' + esc(s.phone) + "</a>");
    if (web) loc.push('<a href="' + esc(web) + '" target="_blank" rel="noopener" data-track="website">Visit website</a>');

    var qf = [
      quickFact("Grades", s.grades || NOT_PROVIDED),
      quickFact("Tuition", t.known ? t.value : NOT_PROVIDED),
      quickFact("Location", where || NOT_PROVIDED),
    ];

    var sourceText;
    if (src.source || src.url) {
      var srcLabel = esc(src.source || websiteLabel(src.url));
      sourceText = "<strong>Source:</strong> " + (src.url ? '<a href="' + esc(src.url) + '" target="_blank" rel="noopener noreferrer">' + srcLabel + "</a>" : srcLabel)
        + "<br><strong>Last checked:</strong> " + esc(src.checked || NOT_PROVIDED);
    } else {
      sourceText = "<strong>Source:</strong> " + NOT_PROVIDED
        + (src.checked ? "<br><strong>Last checked:</strong> " + esc(src.checked) : "<br><strong>Last checked:</strong> " + NOT_PROVIDED);
    }

    var facts = [
      fact("Grades served", s.grades || NOT_PROVIDED),
      fact("Location", where || NOT_PROVIDED),
      fact("Tuition", t.known ? t.value + (s.tuition_school_year ? " (" + s.tuition_school_year + ")" : "") : NOT_PROVIDED),
    ];
    if (s.programs) facts.push(fact("Programs", s.programs));
    if (s.enrollment) facts.push(fact("Enrollment", s.enrollment));

    var email = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(String(s.email || "")) ? String(s.email) : "";
    var contact = [
      fact("Address", s.address || NOT_PROVIDED),
      s.phone ? factHtml("Phone", '<a href="' + esc(telHref(s.phone)) + '" data-track="phone">' + esc(s.phone) + "</a>") : fact("Phone", NOT_PROVIDED),
      web ? factHtml("Website", '<a href="' + esc(web) + '" target="_blank" rel="noopener" data-track="website">' + esc(websiteLabel(web)) + "</a>") : fact("Website", NOT_PROVIDED),
      email ? factHtml("Email", '<a href="mailto:' + esc(email) + '">' + esc(email) + "</a>") : fact("Email", NOT_PROVIDED),
    ];

    var sideActions = (web
        ? '<a id="schoolWebsiteLink" href="' + esc(web) + '" class="btn btn--primary btn--block" target="_blank" rel="noopener" data-track="website">Visit school website</a>'
        : '<p class="small muted" id="schoolWebsiteLink" style="margin:0;">Website: ' + NOT_PROVIDED + "</p>")
      + (s.phone
        ? '\n            <a id="schoolPhoneLink" href="' + esc(telHref(s.phone)) + '" class="btn btn--ghost btn--block" style="margin-top:8px;" data-track="phone">Call ' + esc(s.phone) + "</a>"
        : '\n            <p class="small muted" id="schoolPhoneLink" style="margin:8px 0 0;">Phone: ' + NOT_PROVIDED + "</p>");

    var verified = showVerified(s);
    var banners = verified
      ? '<div class="claim-banner" id="schoolVerifiedBanner" style="background: var(--primary-soft); border-color: var(--primary);">'
        + '<span style="font-size: 1.5rem;">✓</span><div style="flex:1;"><strong>Verified listing</strong><p>Confirm current details directly with the school.</p></div></div>'
      : (s.claimed ? "" : '<div class="claim-banner" id="schoolPreviewBanner">'
        + '<span style="font-size: 1.5rem;"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/></svg></span>'
        + '<div style="flex:1;"><strong>Is this your school?</strong><p>' + esc(s.name) + " can submit a claim request. Requests are reviewed manually by our team.</p></div>"
        + '<a id="schoolClaimLink" href="' + esc(links.claim) + '" class="btn btn--accent btn--sm">Claim this listing →</a></div>');

    var list = reviews == null ? "" : (reviews.length
      ? reviews.map(function (r) { return reviewCard(r, false); }).join("")
      : reviewsEmptyHtml(links.review));

    return {
      breadcrumbs: '<a href="index">Home</a> · <a href="directory">Directory</a>'
        + (sName ? ' · <a href="' + stateHref + '">' + esc(sName) + "</a>" : "")
        + (s.city ? ' · <a href="' + cityHref + '">' + esc(s.city) + "</a>" : "")
        + " · <span>" + esc(s.name) + "</span>",
      name: esc(s.name),
      badge: '<span class="badge' + (verified ? " badge--accent" : "") + '" id="schoolStatusBadge">' + esc(st) + "</span>",
      statusNote: esc(statusNote(s)),
      location: loc.join(" · "),
      initials: esc(initials(s.name)),
      quickFacts: qf.join(""),
      banners: banners,
      tuition: '<div class="tuition" id="schoolTuition">' + esc(t.value) + '</div>\n            <div class="tuition-sub" id="schoolTuitionSub">' + esc(t.sub) + "</div>",
      sideActions: sideActions,
      aboutHeading: "About " + esc(s.name),
      description: esc(s.description || "No description provided yet. Contact the school directly using the details below, or suggest a correction if you have current information."),
      facts: facts.join(""),
      ownership: "<strong>" + esc(st) + ".</strong> " + esc(statusNote(s))
        + (st === "Unclaimed" ? ' <a href="' + esc(links.claim) + '">Claim this listing</a> (requests are reviewed manually).' : ""),
      sources: sourceText,
      accreditation: s.accreditation
        ? esc(s.accreditation) + ' <span class="muted small">(source: ' + esc(String(s.accreditation_source || "").replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, ""))
          + (formatDay(s.accreditation_checked) ? ", checked " + esc(formatDay(s.accreditation_checked)) : "") + ")</span>"
        : NOT_PROVIDED + '. <span class="muted small">Accreditation is shown only when we have a source for it.</span>',
      contact: contact.join(""),
      reviewsSummary: reviewsSummaryHtml(reviews),
      gradeBars: reviews && reviews.length ? gradeBarsHtml(reviews) : "",
      reviewsList: list,
    };
  }

  function similarCard(s) {
    var where = [s.city, s.state].filter(Boolean).join(", ");
    var cover = Array.isArray(s.photos) ? s.photos[0] : null;
    var coverIsLogo = !!(cover && cover.logo === true && cover.url === s.photo_url);
    var photo = s.photo_url
      ? (coverIsLogo
          ? 'style="background:#fff url(\'' + esc(s.photo_url) + '\') center / contain no-repeat; background-origin:content-box; padding:12px; border-bottom:1px solid var(--line);"'
          : 'style="background-image:url(\'' + esc(s.photo_url) + '\'); background-size:cover; background-position:center;"')
      : 'style="background: linear-gradient(135deg, var(--primary) 0%, #1d7a4e 100%);"';
    return '\n      <a href="' + pagePath(s.id) + '" class="card school-card">'
      + '\n        <div class="card__media" ' + photo + ">" + (s.photo_url ? "" : "<span>" + esc(initials(s.name)) + "</span>") + "</div>"
      + '\n        <div class="card__body">'
      + '\n          <h3 class="card__title">' + esc(s.name) + "</h3>"
      + '\n          <div class="card__meta">' + ICON_PIN_SM + " " + esc(where) + (s.grades ? " · " + esc(s.grades) : "") + "</div>"
      + '\n          <span class="rating"><span class="rating__count">' + esc(status(s)) + "</span></span>"
      + "\n        </div>"
      + "\n      </a>";
  }
  // Up to 3 schools in the same state; if there are none, the newest listings,
  // under an honest heading.
  function similar(s, all) {
    var others = (all || []).filter(function (o) { return o.id !== s.id; });
    var picks = sortDefault(others.filter(function (o) { return o.state === s.state; })).slice(0, 3);
    if (picks.length) return { heading: "Similar schools", schools: picks };
    picks = others.slice().sort(function (a, b) { return String(b.created_at || "").localeCompare(String(a.created_at || "")); }).slice(0, 3);
    return { heading: picks.length ? "Other schools on ISR" : "Similar schools", schools: picks };
  }

  var api = {
    NOT_PROVIDED: NOT_PROVIDED,
    stateLinks: stateLinks, stateLinksList: stateLinksList,
    stars: stars, reviewsSummaryHtml: reviewsSummaryHtml, gradeBarsHtml: gradeBarsHtml, reviewCard: reviewCard,
    reviewsEmptyHtml: reviewsEmptyHtml, profileLinks: profileLinks, profileParts: profileParts,
    similarCard: similarCard, similar: similar, websiteUrl: websiteUrl, telHref: telHref,
    esc: esc, flagOn: flagOn, showVerified: showVerified, status: status, statusNote: statusNote,
    slug: slug, pagePath: pagePath, initials: initials, stateName: stateName, cityLine: cityLine,
    stats: stats, ratingsBySchool: ratingsBySchool, reviewSummary: reviewSummary, tuition: tuition,
    formatDay: formatDay, accreditationText: accreditationText, listingSource: listingSource,
    matchesGrade: matchesGrade, filter: filter, sortDefault: sortDefault, sortBy: sortBy,
    normalizeGrade: normalizeGrade, parseCriteria: parseCriteria, criteriaQuery: criteriaQuery, uniqueCities: uniqueCities,
    directoryCard: directoryCard, directoryCount: directoryCount, directoryEmpty: directoryEmpty,
    directoryError: directoryError, directoryLoading: directoryLoading,
  };
  root.ISR_CORE = api;
  if (typeof module === "object" && module && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
