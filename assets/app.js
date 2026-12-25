// The site now starts from boot.js. A browser that kept the page from before comes here once and gets the new page.
fetch(location.pathname + location.search, { cache: "reload" }).then(() => {
  if (sessionStorage.getItem("tdp-split")) return;
  sessionStorage.setItem("tdp-split", "1"); location.reload();
});
