// Cookie notice. "essential" keeps only what sign-in needs; "all" also counts the visit.
(function () {
  var choice;
  try { choice = localStorage.getItem("consent"); } catch (e) {}
  if (choice) return;
  var box = document.createElement("div");
  box.className = "consent";
  box.innerHTML = 'We use browser storage to keep you signed in. With your OK, we also count your visit. See our <a href="privacy.html">Privacy Policy</a>.<br><button data-c="all">Accept all</button><button data-c="essential">Essential only</button>';
  box.onclick = function (e) {
    var c = e.target.getAttribute("data-c");
    if (!c) return;
    try { localStorage.setItem("consent", c); } catch (err) {}
    box.remove();
    dispatchEvent(new Event("consent"));
  };
  document.body.appendChild(box);
})();
