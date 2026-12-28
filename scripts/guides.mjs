// Makes one plain page for every guide of XrayKeeper and every article of this site, and the
// old address doc.html, which leads to them. scripts/translate.mjs calls it, because the pages
// take their header, menu and footer from templates/guide.html in each language.
//
//   guides/            the index, from docs/README.md of the release
//   guides/<name>/     a guide, from docs/<name>.md; also under ru/ and zh/ around the same text
//   articles/<name>/   from articles/<name>.md of this repository; <name>-ru is in Russian
//
// A Russian text has one page only, without ru/ before it.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";
import { escapeHtml, plain, readIndex, render } from "./markdown.mjs";

const site = "https://agentram.github.io/xraykeeper/";
const repository = "https://github.com/agentram/xraykeeper/";
const articlesRepository = "https://github.com/agentram/xraykeeper-site/";
const index = "README.md";
const russian = new Set(["clients-ru.md"]);
const russianTitle = "Инструкция по подключению";
// The one guide that exists in two languages.
const pair = { en: "clients.md", ru: "clients-ru.md" };
const about = "Guides for XrayKeeper: connecting a phone or computer, running servers, monitoring, backups and security.";

// Texts written here that need a translation, besides those of the template and the menu.
export const guideTexts = ["All guides", "Table", "XrayKeeper documentation", about];

const slug = (name) => name.replace(/\.md$/, "");
const guidePath = (name) => (name === index ? "guides/" : `guides/${slug(name)}/`);
const isPage = (path) => /^(?:(?:demo|support|donate|guides)\/|$)/.test(path);
const relative = (from, to) => {
  const path = posix.relative(posix.dirname(from), to || ".") || ".";
  return to === "" || to.endsWith("/") ? `${path}/` : path;
};

export function guidePages({ docs, templates, words, languages, languageLinks }) {
  const guides = readdirSync(docs).filter((name) => name.endsWith(".md"));
  const groups = readIndex(readFileSync(`${docs}${index}`, "utf8"));
  const articlesDir = process.env.ARTICLES_DIR || fileURLToPath(new URL("../articles", import.meta.url));
  const articles = existsSync(articlesDir) ? readdirSync(articlesDir).filter((name) => name.endsWith(".md") && name !== index) : [];
  const files = new Map();
  const sitemap = [];

  // Where a link of a Markdown file leads: an address elsewhere, or a path of this site.
  function target(raw, article) {
    const href = raw.trim().replace(`${repository}blob/main/`, "/");
    // A file of XrayKeeper, also when an article names it.
    if (article && href !== raw.trim()) return target(raw, false);
    if (href.startsWith(site)) {
      const rest = href.slice(site.length);
      const old = /^((?:ru\/|zh\/)?)doc\.html(?:\?doc=([\w.-]+))?(#.*)?$/.exec(rest);
      return { local: old ? `${old[1]}${guidePath(old[2] || index)}${old[3] || ""}` : rest };
    }
    if (/^(https?:|mailto:|#)/i.test(href)) return { external: href };
    if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return { external: "#" };
    const { pathname, hash } = new URL(href, `http://repository/${article ? "articles" : "docs"}/`);
    const name = pathname.slice(pathname.lastIndexOf("/") + 1);
    if (article) {
      if (pathname === `/articles/${name}` && articles.includes(name)) return { local: `articles/${slug(name)}/${hash}` };
      return { external: `${articlesRepository}blob/main/${pathname.slice(1)}${hash}` };
    }
    if (pathname === "/README.md" && /^#(quick-start|\d-)/.test(hash)) return { local: "#quick-start" };
    if (pathname === `/docs/${name}` && guides.includes(name)) return { local: `${guidePath(name)}${hash}` };
    return { external: `${repository}blob/main/${pathname.slice(1)}${hash}` };
  }

  // The address to write on a page for a path of this site: the reader stays in one language.
  function address(page, dir, local) {
    const [, path, hash = ""] = /^([^#]*)(#.*)?$/.exec(local);
    const shared = !isPage(path) || [...russian].some((name) => path === guidePath(name));
    return relative(page, shared ? path : dir + path) + hash;
  }

  // Moves the links of a template from the page it was made for to another one.
  const rebase = (html, from, to) => html.replace(/\s(href|src)="([^"#][^"]*)"/g, (all, name, url) => {
    if (/^[a-z]+:/i.test(url)) return all;
    const found = new URL(url, `http://site/${from}`);
    return ` ${name}="${relative(to, found.pathname.slice(1))}${found.search}${found.hash}"`;
  });

  function menu(page, language, current, headings) {
    const { dir } = languages[language];
    const word = (text) => words[language][text] || text;
    const sections = headings.filter(({ level }) => level === 2);
    const link = (name) => escapeHtml(address(page, dir, name));
    const home = `<ul><li><a href="${link("guides/")}"${current === index ? ' aria-current="page"' : ""}>${escapeHtml(word("All guides"))}</a></li></ul>`;
    return home + groups.map(([group, entries]) => `<h2>${escapeHtml(word(`menu: ${group}`).replace(/^menu: /, ""))}</h2><ul>${
      entries.map(([file, title]) => {
        const here = file === current;
        const found = target(file, false);
        const href = found.external ?? address(page, dir, found.local);
        const inside = here && sections.length > 1
          ? `<ul>${sections.map((part) => `<li><a href="#${escapeHtml(part.name)}">${escapeHtml(part.title)}</a></li>`).join("")}</ul>`
          : "";
        const name = russian.has(file) ? russianTitle : word(title);
        return `<li${russian.has(file) ? ' lang="ru"' : ""}><a href="${escapeHtml(href)}"${here ? ' aria-current="page"' : ""}>${escapeHtml(name)}</a>${inside}</li>`;
      }).join("")
    }</ul>`).join("");
  }

  // The first words of the text, for search engines.
  function summary(html) {
    let text = "";
    for (const [, paragraph] of html.matchAll(/<p>([\s\S]*?)<\/p>/g)) {
      text += ` ${paragraph.replace(/<[^>]+>/g, "")}`;
      // A lead-in to an example does not describe the page.
      if (text.trim().length >= 60 && !text.trim().endsWith(":")) break;
    }
    text = text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#96;/g, "`").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
    return text.length > 160 ? `${text.slice(0, 160).replace(/\s+\S*$/, "").replace(/[\s,.:;–-]+$/, "")}…` : text;
  }

  function head(language, path, title, description, alternates, canonical) {
    const url = escapeHtml(`${site}${canonical}`);
    return [
      `<title>${escapeHtml(title)}</title>`,
      `<meta name="description" content="${escapeHtml(description)}">`,
      `<link rel="canonical" href="${url}">`,
      ...alternates.map(([tag, other]) => `<link rel="alternate" hreflang="${tag}" href="${site}${other}">`),
      `<meta property="og:url" content="${escapeHtml(`${site}${path}`)}">`,
      `<meta property="og:locale" content="${languages[language].locale}">`,
      `<meta property="og:title" content="${escapeHtml(title)}">`,
      `<meta property="og:description" content="${escapeHtml(description)}">`,
    ].join("\n    ");
  }

  const fill = (template, parts) => template.replace(/<!--(head|languages|menu|content|source)-->/g, (_, part) => parts[part]);

  function body(page, language, markdown, article) {
    const { dir } = languages[language];
    return render(markdown, {
      link: (raw) => {
        const found = target(raw, article);
        if (found.external) return found.external;
        return found.local.startsWith("#") ? address(page, dir, "") + found.local : address(page, dir, found.local);
      },
      image: (file) => relative(page, file),
      table: words[language].Table || "Table",
    });
  }

  function source(template, path) {
    const file = `${repository}blob/main/${path}`;
    return template.replace("data-source", `href="${file}"`).replace("data-changes", `href="${repository}commits/main/${path}"`);
  }

  // One page of a guide, a language around it: its file, and its lines of the sitemap.
  function guide(name, language) {
    const { dir } = languages[language];
    const only = russian.has(name);
    const shown = only ? "ru" : language;
    const path = `${only ? "" : dir}${guidePath(name)}`;
    const page = `${path}index.html`;
    const { html, headings } = body(page, shown, readFileSync(`${docs}${name}`, "utf8"), false);
    const title = name === index ? words[shown]["XrayKeeper documentation"] || "XrayKeeper documentation" : `${headings.find(({ level }) => level === 1)?.title || slug(name)} – XrayKeeper`;
    const description = name === index ? words[shown][about] || about : summary(html);
    // The text is the same under every folder, so its English page is the one to be found.
    const canonical = only || language === "en" ? path : guidePath(name);
    const twins = path === canonical && Object.values(pair).includes(name) && Object.values(pair).every((file) => guides.includes(file));
    const alternates = twins ? [["en", guidePath(pair.en)], ["ru", guidePath(pair.ru)], ["x-default", guidePath(pair.en)]] : [];
    let template = rebase(templates[shown], `${languages[shown].dir}guides/guide/index.html`, page);
    if (only) template = template.replace(/ *<p class="doc-language">[\s\S]*?<\/p>\n/, "");
    let switcher = languageLinks(shown, `${guidePath(name)}index.html`, words[shown]);
    const links = (code, to) => {
      switcher = switcher.replace(new RegExp(`href="[^"]*"(?= lang="${languages[code].tag}")`), `href="${relative(page, to)}"`);
    };
    if (only) {
      // It was written for ru/; the Russian text stands without it.
      for (const [code, { dir: folder }] of Object.entries(languages)) links(code, code === "ru" ? path : folder + guidePath(pair.en));
    } else if (name === pair.en && guides.includes(pair.ru) && language !== "ru") links("ru", guidePath(pair.ru));
    files.set(page, fill(template, {
      head: head(shown, path, title, description, alternates, canonical),
      languages: switcher,
      menu: menu(page, shown, name, headings),
      content: `<article id="doc-content" lang="${only ? "ru" : "en"}">\n${html}\n</article>`,
      source: source(template.match(/<p class="doc-source">[\s\S]*?<\/p>/)[0], `docs/${name}`),
    }).replace(/ *<p class="doc-source">[\s\S]*?<\/p>(?=[\s\S]*<p class="doc-source">)/, ""));
    if (path === canonical) sitemap.push({ path, alternates });
  }

  for (const name of guides) {
    for (const language of Object.keys(languages)) if (language === "en" || !russian.has(name)) guide(name, language);
  }

  // doc.html?doc=<name> is the address of the apps and of printed codes. assets/doc.js sends it
  // on; without scripts it is the index of the guides.
  const names = guides.map(slug).join(" ");
  for (const [language, { dir }] of Object.entries(languages)) {
    const page = `${dir}doc.html`;
    const { html, headings } = body(page, language, readFileSync(`${docs}${index}`, "utf8"), false);
    const template = rebase(templates[language], `${dir}guides/guide/index.html`, page)
      .replace(/^( *)<!--head-->/m, `$1<!--head-->\n$1<script src="${relative(page, "assets/doc.js")}" data-guides="${names}" data-home="${relative(page, dir)}"></script>`);
    const title = words[language]["XrayKeeper documentation"] || "XrayKeeper documentation";
    files.set(page, fill(template, {
      head: head(language, `${dir}guides/`, title, words[language][about] || about, [], "guides/"),
      languages: languageLinks(language, "doc.html", words[language]),
      menu: menu(page, language, index, headings),
      content: `<article id="doc-content" lang="en">\n${html}\n</article>`,
      source: "",
    }).replace(/ *<p class="doc-source">[\s\S]*?<\/p>\n/, ""));
  }

  for (const name of articles) {
    if (!/^[\w-]+\.md$/.test(name)) throw new Error(`articles/${name}: use letters, digits, - and _ in the name`);
    const language = slug(name).endsWith("-ru") ? "ru" : "en";
    const path = `articles/${slug(name)}/`;
    const page = `${path}index.html`;
    const { html, headings } = body(page, language, readFileSync(`${articlesDir}/${name}`, "utf8"), true);
    const titles = headings.filter(({ level }) => level === 1);
    if (titles.length !== 1) throw new Error(`articles/${name} needs one "# Title"`);
    const template = rebase(templates[language], `${languages[language].dir}guides/guide/index.html`, page)
      .replace(/ *<p class="doc-language">[\s\S]*?<\/p>\n/, "").replace(/ *<p class="doc-source">[\s\S]*?<\/p>\n/, "")
      .replace('href="../../guides/" aria-current="page"', 'href="../../guides/"');
    files.set(page, fill(template, {
      head: head(language, path, `${plain(titles[0].title)} – XrayKeeper`, summary(html), [], path),
      languages: "",
      menu: menu(page, language, "", []),
      content: `<article id="doc-content" lang="${language}">\n${html}\n</article>`,
      source: "",
    }));
    sitemap.push({ path, alternates: [] });
  }
  return { files, sitemap };
}
