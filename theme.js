// Dark by default; remembers a manual switch to light.
(function () {
  var root = document.documentElement;
  try { if (localStorage.getItem("theme") === "light") root.setAttribute("data-theme", "light"); } catch (e) {}
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest(".theme-btn");
    if (!b) return;
    var light = root.getAttribute("data-theme") === "light";
    if (light) root.removeAttribute("data-theme"); else root.setAttribute("data-theme", "light");
    try { localStorage.setItem("theme", light ? "dark" : "light"); } catch (e) {}
  });
})();
