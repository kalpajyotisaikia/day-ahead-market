// Switches between the Yearly Data, Analysis and Savings sections, and runs the white scroll menu.
const NAV_PAGES = {
  yearly: document.getElementById("yearlyPage"),
  analysis: document.getElementById("analysisPage"),
  savings: document.getElementById("savingsPage")
};
const stickyNav = document.getElementById("stickyNav");
const bannerMenu = document.querySelector(".banner-menu");
const menuToggle = document.getElementById("menuToggle");

function closeMenu() {
  bannerMenu.classList.remove("open");
  menuToggle.setAttribute("aria-expanded", "false");
}

let currentKey = "";
const groupSelect = document.getElementById("chartGroup");

function showPage() {
  const hash = location.hash.slice(1);
  const key = Object.prototype.hasOwnProperty.call(NAV_PAGES, hash) ? hash : "yearly";

  // Coming back to Analysis: "Group by" always starts again at 15-minute slot.
  if (key === "analysis" && currentKey !== "analysis" && groupSelect.value !== "slot") {
    groupSelect.value = "slot";
    groupSelect.dispatchEvent(new Event("change"));
  }
  currentKey = key;

  Object.keys(NAV_PAGES).forEach(function (k) {
    NAV_PAGES[k].hidden = k !== key;
  });
  document.querySelectorAll(".nav-tab").forEach(function (tab) {
    const on = tab.getAttribute("data-page") === key;
    tab.classList.toggle("active", on);
    if (on) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });

  document.title = "Day Ahead Market";
  closeMenu();
  if (window.scrollY > 0) window.scrollTo(0, 0);
}

// The white menu slides in as soon as the page is scrolled.
function onScroll() {
  stickyNav.classList.toggle("sticky-appear", window.scrollY > 0);
}

menuToggle.addEventListener("click", function () {
  const open = bannerMenu.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(open));
});
window.addEventListener("scroll", onScroll, { passive: true });
window.addEventListener("hashchange", showPage);
showPage();
onScroll();
