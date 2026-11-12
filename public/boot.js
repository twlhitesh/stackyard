// Runs before anything is painted: tells the page which screen it is on, so the background is already right
// (cream for the website, the dark desk for the computer) and there is no flash of the wrong colour.
// A file of its own, rather than inline, so the site's Content Security Policy can forbid inline scripts.
(function () {
  var app = location.pathname.indexOf("/stackyard") === 0;
  document.documentElement.dataset.route = app ? "app" : "home";
  var m = document.querySelector('meta[name="theme-color"]');
  if (m && app) m.setAttribute("content", "#15110e");
})();
