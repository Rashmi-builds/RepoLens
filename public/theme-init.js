// Runs in the document head before first paint so a saved light preference
// never flashes dark (and dark stays the default when nothing is saved).
// Loaded as an external script with the request nonce under strict CSP.
(function () {
  try {
    var theme = localStorage.getItem("repolens-theme");
    var isDark = theme !== "light";
    document.documentElement.classList.toggle("dark", isDark);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", isDark ? "#070b12" : "#f6f8fc");
  } catch {
    document.documentElement.classList.add("dark");
  }
})();
