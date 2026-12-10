// Fills any .rating-block[data-school-id] that the server didn't already fill
// (no data-ssr), e.g. the guide's sidebar, with approved review data.
(function () {
  const blocks = Array.from(document.querySelectorAll(".rating-block[data-school-id]:not([data-ssr])"));
  if (!blocks.length) return;

  const SUPABASE_URL = "https://vprltwjduekabkizlbkv.supabase.co";
  const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZwcmx0d2pkdWVrYWJraXpsYmt2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc2NDE3MzEsImV4cCI6MjA5MzIxNzczMX0.oHNRX6q9jXbR8W3yULzWf1bstHVulYJOGghmthQazTA";

  const ids = blocks.map((b) => b.dataset.schoolId);
  const filter = ids.map((id) => `"${id}"`).join(",");

  fetch(`${SUPABASE_URL}/rest/v1/reviews?select=school_id,rating&status=eq.approved&school_id=in.(${filter})`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
  })
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then((reviews) => {
      const byId = {};
      reviews.forEach((r) => {
        (byId[r.school_id] = byId[r.school_id] || []).push(r.rating);
      });

      blocks.forEach((block) => {
        const list = byId[block.dataset.schoolId] || [];
        const numEl = block.querySelector(".rating-block__num");
        const starsEl = block.querySelector(".rating-block__stars");
        const countEl = block.querySelector(".rating-block__count");

        if (!list.length) {
          if (numEl) numEl.hidden = true;
          if (starsEl) {
            starsEl.hidden = true;
            starsEl.textContent = "";
          }
          if (countEl) countEl.textContent = "No published reviews yet";
          return;
        }

        const avg = list.reduce((s, r) => s + r, 0) / list.length;
        const rounded = Math.round(avg);
        if (numEl) {
          numEl.textContent = avg.toFixed(1);
          numEl.hidden = false;
        }
        if (starsEl) {
          starsEl.hidden = false;
          starsEl.textContent = "★".repeat(rounded) + "☆".repeat(5 - rounded);
        }
        if (countEl) countEl.textContent = `${list.length} published review${list.length === 1 ? "" : "s"}`;
      });
    })
    .catch((error) => {
      // Keep whatever the page already says ("Reviews unavailable right now").
      console.error("Could not load school ratings:", error);
    });
})();
