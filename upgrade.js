/* UOEM Mulembe Union — 2026 advanced upgrade behaviours.
   Progressive enhancement only: reading progress, reveal motion, page/photo
   sharing, back-to-top, and arrow-key navigation in the existing public
   search. No data is collected or sent anywhere. */
(() => {
  "use strict";
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Toast */
  const toastEl = document.createElement("div");
  toastEl.className = "up-toast";
  toastEl.setAttribute("role", "status");
  document.body.appendChild(toastEl);
  let toastTimer;
  const toast = (msg) => {
    toastEl.textContent = msg;
    toastEl.classList.add("up-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("up-show"), 3200);
  };

  /* Reading progress + header shadow + back to top */
  const progress = document.createElement("div");
  progress.className = "up-progress";
  progress.setAttribute("aria-hidden", "true");
  document.body.appendChild(progress);
  const top = document.createElement("button");
  top.type = "button";
  top.className = "up-backtop";
  top.setAttribute("aria-label", "Back to top");
  top.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
  top.addEventListener("click", () =>
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }));
  document.body.appendChild(top);
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.width = max > 0 ? `${Math.min(100, (window.scrollY / max) * 100)}%` : "0";
    document.body.classList.toggle("up-scrolled", window.scrollY > 12);
    top.classList.toggle("up-show", window.scrollY > 650);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  onScroll();

  /* Reveal on scroll */
  if (!reduceMotion && "IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("up-in"); io.unobserve(e.target); }
    }), { threshold: 0.1, rootMargin: "0px 0px -5% 0px" });
    document.querySelectorAll(
      "main section, .quick-card, .activity-card, .document-card, .service-card, " +
      ".leader-card, .role-card, .challenge-card, .gallery-card, .status-card"
    ).forEach((el) => { el.classList.add("up-reveal"); io.observe(el); });
  }

  /* Share this page (native share sheet, clipboard fallback) */
  const share = async (title, text, url) => {
    try {
      if (navigator.share) await navigator.share({ title, text, url });
      else { await navigator.clipboard.writeText(url); toast("Link copied — share it anywhere."); }
    } catch { /* user dismissed the share sheet */ }
  };
  const actions = document.querySelector(".topbar-actions");
  if (actions) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "up-share-btn";
    btn.setAttribute("aria-label", "Share this page");
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>';
    btn.addEventListener("click", () =>
      share(document.title, "University of Embu Mulembe Union", window.location.href));
    actions.prepend(btn);
  }

  /* Arrow-key navigation inside the existing public search */
  const searchInput = document.querySelector("#site-search");
  const searchResults = document.querySelector("#search-results");
  if (searchInput && searchResults) {
    let active = -1;
    const links = () => [...searchResults.querySelectorAll(".search-result")];
    const paint = () => links().forEach((l, i) => l.classList.toggle("up-active", i === active));
    searchInput.addEventListener("input", () => { active = -1; });
    searchInput.addEventListener("keydown", (e) => {
      const list = links();
      if (!list.length) return;
      if (e.key === "ArrowDown") { e.preventDefault(); active = Math.min(active + 1, list.length - 1); paint(); list[active]?.focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); active = Math.max(active - 1, 0); paint(); list[active]?.focus(); }
      else if (e.key === "Enter" && active >= 0 && list[active]) { e.preventDefault(); window.location.href = list[active].href; }
    });
    searchResults.addEventListener("keydown", (e) => {
      const list = links();
      const i = list.indexOf(document.activeElement);
      if (i < 0) return;
      if (e.key === "ArrowDown") { e.preventDefault(); active = Math.min(i + 1, list.length - 1); paint(); list[active]?.focus(); }
      else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (i === 0) { active = -1; paint(); searchInput.focus(); }
        else { active = i - 1; paint(); list[active]?.focus(); }
      }
    });
  }

  /* Gallery viewer: share current photo + preload neighbours */
  const viewer = document.querySelector("#gallery-viewer");
  if (viewer) {
    const topbar = viewer.querySelector(".viewer-topbar");
    const img = viewer.querySelector("[data-viewer-image]");
    if (topbar && img && !viewer.querySelector(".up-viewer-share")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "viewer-close up-viewer-share";
      btn.textContent = "Share";
      btn.setAttribute("aria-label", "Share this photo");
      btn.addEventListener("click", () => {
        const url = img.src || window.location.href;
        share("UOEM Mulembe Union photo", img.alt || "Mulembe Union photo", url);
      });
      topbar.insertBefore(btn, topbar.querySelector("[data-viewer-close]"));
    }
    const preload = () => {
      const visible = [...document.querySelectorAll("[data-gallery-card]:not([hidden]) [data-gallery-open]")];
      const current = visible.findIndex((l) => img && l.href === img.src);
      [current - 1, current + 1].forEach((i) => {
        const link = visible[(i + visible.length) % visible.length];
        if (link) { const pre = new Image(); pre.src = link.href; }
      });
    };
    new MutationObserver(preload).observe(viewer, { attributes: true, attributeFilter: ["open"] });
    if (img) new MutationObserver(preload).observe(img, { attributes: true, attributeFilter: ["src"] });
  }
})();
