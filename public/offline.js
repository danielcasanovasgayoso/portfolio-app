// Script of offline.html, kept out of the page so its CSP needs no
// 'unsafe-inline'. Applies the saved theme and wires the retry button.
(function () {
  try {
    var t = localStorage.getItem("theme") || "system";
    var d =
      t === "system"
        ? window.matchMedia("(prefers-color-scheme:dark)").matches
          ? "dark"
          : "light"
        : t;
    document.documentElement.classList.add(d);
  } catch (e) {}
  document.addEventListener("DOMContentLoaded", function () {
    var button = document.getElementById("retry");
    if (button) {
      button.addEventListener("click", function () {
        window.location.reload();
      });
    }
  });
})();
