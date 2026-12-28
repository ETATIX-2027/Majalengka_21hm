(function () {
  "use strict";

  var params = new URLSearchParams(window.location.search);
  var category = (params.get("category") || "").toLowerCase();
  var search = (params.get("search") || "").trim();

  var strip = document.querySelector(".category-strip");
  if (strip) {
    var target = null;
    strip.querySelectorAll("a").forEach(function (a) {
      a.removeAttribute("aria-current");
      var href = a.getAttribute("href") || "";
      var m = href.match(/[?&]category=([a-z]+)/i);
      if (!m && href.indexOf("?") === -1 && !category) target = a;
      if (m && m[1].toLowerCase() === category) target = a;
    });
    if (target) target.setAttribute("aria-current", "page");
  }

  var form = document.querySelector(".explore-filter-form");
  if (form) {
    var catSelect = form.querySelector('select[name="category"]');
    var citySelect = form.querySelector('select[name="city"]');
    var searchInput = form.querySelector('input[name="search"]');
    if (catSelect && category) catSelect.value = category;
    if (searchInput && search) searchInput.value = search;
    var city = params.get("city");
    if (citySelect && city) citySelect.value = city;
  }

  var navSearch = document.querySelector('[data-nav-search]');
  if (navSearch) {
    var action = navSearch.getAttribute("action") || "";
    if (action.indexOf("jelajahi-event") !== -1) {
      navSearch.addEventListener("submit", function (e) {
        e.preventDefault();
        var q = navSearch.querySelector("input[name='search']");
        var base = action.split("?")[0];
        window.location.href = q && q.value.trim()
          ? base + "?search=" + encodeURIComponent(q.value.trim())
          : base;
      });
    }
  }
})();
