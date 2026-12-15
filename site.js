// Theme switch (light by default, remembers a switch to dark), scroll reveal, back-to-top.
(function () {
  var root = document.documentElement;
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest(".theme-btn");
    if (!b) return;
    var dark = root.getAttribute("data-theme") === "dark";
    if (dark) root.removeAttribute("data-theme"); else root.setAttribute("data-theme", "dark");
    try { localStorage.setItem("theme", dark ? "light" : "dark"); } catch (e) {}
  });

  var items = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window)) {
    items.forEach(function (el) { el.classList.add("in"); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    items.forEach(function (el) { io.observe(el); });
  }

  var top = document.querySelector(".to-top");
  if (top) {
    var onScroll = function () { top.classList.toggle("show", window.scrollY > 500); };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }
})();
