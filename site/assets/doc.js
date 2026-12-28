// The old address of the guides, doc.html?doc=<file>.md#<heading>, leads to the page of the guide.
// The apps and printed codes use it, so it stays.
(() => {
  const { guides, home } = document.currentScript.dataset;
  const name = /^(.+)\.md$/.exec(new URLSearchParams(location.search).get("doc") || "README.md")?.[1];
  if (name && guides.split(" ").includes(name)) {
    // The Russian guide has one page only.
    const folder = name === "clients-ru" ? new URL("..", document.currentScript.src) : new URL(home, location.href);
    location.replace(new URL(name === "README" ? "guides/" : `guides/${name}/`, folder) + location.hash);
    return;
  }
  document.addEventListener("DOMContentLoaded", () => {
    document.querySelector("#doc-content h1").textContent = t("There is no such guide");
  });
})();
