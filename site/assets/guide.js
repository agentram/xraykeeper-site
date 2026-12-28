// What a guide page adds with scripts. It can be read without them.
(() => {
  const content = document.getElementById("doc-content");
  const menu = document.querySelector(".doc-nav details");
  if (matchMedia("(max-width: 940px)").matches) menu.open = false;

  content.querySelectorAll("pre code").forEach((code) => {
    if (/[─│]/.test(code.textContent)) code.replaceChildren(boxes(code.textContent));
  });
  content.querySelectorAll("pre").forEach((block) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = t("Copy");
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(block.textContent);
        button.textContent = t("Copied");
      } catch {
        button.textContent = t("Select it");
        getSelection().selectAllChildren(block);
      }
      setTimeout(() => { button.textContent = t("Copy"); }, 2000);
    });
    const box = document.createElement("div");
    box.className = "code";
    block.replaceWith(box);
    box.append(button, block);
  });

  // The menu and the buttons above have moved the text, and older links have single hyphens only.
  function land() {
    if (!location.hash) return;
    let wanted = location.hash.slice(1);
    try { wanted = decodeURIComponent(wanted); } catch { /* a broken address: take it as it is */ }
    const short = (id) => id.replace(/-+/g, "-").replace(/^-|-$/g, "");
    (document.getElementById(wanted) || [...content.querySelectorAll("[id]")].find(({ id }) => short(id) === short(wanted)))?.scrollIntoView();
  }
  window.addEventListener("hashchange", land);
  land();
})();
