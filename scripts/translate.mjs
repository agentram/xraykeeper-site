// Makes the Russian and Chinese pages of the site from the English ones, and the guide pages.
//
//   node scripts/translate.mjs <folder>            write ru/, zh/, the guides, scripts and the sitemap there
//   node scripts/translate.mjs <folder> --check    write nothing; fail when a page is out of date
//   node scripts/translate.mjs <folder> --missing  list the texts without a translation
//
// The folder holds the English pages and the guides; scripts/build.mjs makes it. ru.json and
// zh.json in translations/ hold one translation for every English text. A missing text fails.
// A guide title of the menu that is new in a release of Core only warns and stays in English,
// so that a release never stops the site; --strict makes it fail too. Inside a text, <1>…</1> stands for a tag of the
// English page: keep every number and leave out the attributes. Texts of the scripts are
// the ones written as t("…"); {name} in them is filled in later. Needs only Node.js.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, posix, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { guidePages, guideTexts } from "./guides.mjs";

const [folderName, ...options] = process.argv.slice(2);
if (!folderName || folderName.startsWith("--")) throw new Error("usage: node scripts/translate.mjs <folder> [--check|--missing] [--strict]");
const docs = resolve(folderName) + sep;
const site = "https://agentram.github.io/xraykeeper/";
const languages = {
  en: { dir: "", tag: "en", locale: "en_US" },
  ru: { dir: "ru/", tag: "ru", locale: "ru_RU", font: "overpass-cyrillic-wght-normal.woff2" },
  zh: { dir: "zh/", tag: "zh-Hans", locale: "zh_CN" },
};
const pages = ["index.html", "demo/index.html", "demo/code/index.html", "support/index.html", "donate/index.html"];
const inline = new Set(["a", "b", "code", "em", "i", "span", "strong"]);
const spoken = /\s(?:alt|aria-label|placeholder|title)="([^"]*)"/g;
const metas = /<meta (?:name|property)="(?:description|og:title|og:description|og:image:alt)" content="([^"]*)">/;
const tidy = (text) => text.replace(/\s+/g, " ").trim();
const names = new Set(["amsterdam", "iPhone", "Android",
  "XrayKeeper", "XrayKeeper Desk", "XrayKeeper Tunnel", "GitHub", "SSH", "frankfurt", "helsinki", "emma"]);
const wordy = (text) => !names.has(tidy(text)) && /\p{L}{2}|\d s\b/u.test(text.replace(/<[^>]*>|&\w+;|\{\w+\}/g, ""));

// Splits a page into tags, comments and text, and hands every run of text with its inline
// tags to `use`, which returns what to put there.
function walk(html, use) {
  const tokens = html.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g);
  const nameOf = (token) => token.match(/^<\/?([\w-]+)/)?.[1];
  const out = [];
  let run = [];
  let silent = ""; // inside an element whose text stays as it is
  let depth = 0;

  // Leaves out tags that open or close outside the run, and tags around the whole run.
  function text(part) {
    const pairs = new Map();
    const open = [];
    part.forEach((token, i) => {
      if (token.startsWith("</")) {
        if (open.length) {
          const start = open.pop();
          pairs.set(start, i);
          pairs.set(i, start);
        }
      } else if (token.startsWith("<")) open.push(i);
    });
    const solid = part.map((token, i) => ({ token, i })).filter(({ token }) => token.trim());
    if (!solid.length) return part.join("");
    const lone = part.findIndex((token, i) => token.startsWith("<") && !pairs.has(i));
    if (lone >= 0) return text(part.slice(0, lone)) + part[lone] + text(part.slice(lone + 1));
    // Only elements side by side: each of them is a text of its own.
    const tops = [];
    for (let i = 0; i < part.length; i += 1) {
      if (pairs.has(i)) {
        tops.push([i, pairs.get(i)]);
        i = pairs.get(i);
      } else if (part[i].trim()) tops.push(null);
    }
    if (!tops.includes(null)) {
      let result = "";
      let last = 0;
      for (const [start, end] of tops) {
        // Code, and text that already has a language of its own.
        const same = /^<code|\s(?:translate="no"|lang=")/.test(part[start]);
        result += part.slice(last, start + 1).join("") + (same ? part.slice(start + 1, end).join("") : text(part.slice(start + 1, end))) + part[end];
        last = end + 1;
      }
      return result + part.slice(last).join("");
    }
    const tags = [];
    const numbers = new Map();
    const key = part.map((token, i) => {
      if (!token.startsWith("<")) return token;
      if (!token.startsWith("</")) {
        tags.push([token, part[pairs.get(i)]]);
        numbers.set(pairs.get(i), tags.length);
        return `<${tags.length}>`;
      }
      return `</${numbers.get(i)}>`;
    }).join("");
    if (!wordy(key)) return part.join("");
    const [before, after] = [key.match(/^\s*/)[0], key.match(/\s*$/)[0]];
    return before + use(tidy(key)).replace(/<(\/?)(\d+)>/g, (_, end, n) => tags[n - 1]?.[end ? 1 : 0] ?? "") + after;
  }
  const flush = () => {
    if (run.length) out.push(text(run));
    run = [];
  };

  for (const token of tokens) {
    const name = nameOf(token);
    const closing = token.startsWith("</");
    if (silent) {
      if (name === silent) depth += closing ? -1 : /\/>$/.test(token) ? 0 : 1;
      out.push(token);
      if (!depth) silent = "";
    } else if (!token.startsWith("<") || (inline.has(name) && !token.startsWith("<!"))) run.push(token);
    else {
      flush();
      out.push(token);
      const stays = ["script", "style", "svg", "pre"].includes(name) || /\stranslate="no"/.test(token);
      if (!closing && stays && !/\/>$/.test(token)) {
        silent = name;
        depth = 1;
      }
    }
  }
  flush();
  return out.join("").replace(/<(?!!)[^>]+>/g, (tag) => {
    if (metas.test(tag)) return tag.replace(/content="([^"]*)"/, (_, value) => `content="${use(value)}"`);
    if (/^<(?:meta|link)/.test(tag)) return tag;
    return tag.replace(spoken, (all, value) => (wordy(value) ? all.replace(`"${value}"`, `"${use(value)}"`) : all));
  });
}

// ---- What there is to translate.
const source = Object.fromEntries(pages.map((page) => [page, readFileSync(docs + page, "utf8")]));
const reveal = (html) => html.replace(/<!-- other-languages: ([\s\S]*?) -->/g, "$1");
const switcher = /<nav class="languages"[\s\S]*?<\/nav>/;
const pageTexts = new Set();
for (const page of pages) walk(reveal(source[page]).replace(switcher, ""), (text) => (pageTexts.add(text), text));
pageTexts.add("Language");
// The header, menu and footer of the guide pages; scripts/guides.mjs fills in the rest.
const template = readFileSync(new URL("../templates/guide.html", import.meta.url), "utf8");
walk(reveal(template), (text) => (pageTexts.add(text), text));

const scriptTexts = new Set();
const menuTexts = new Set(); // come from the guides of Core
for (const text of guideTexts) scriptTexts.add(text);
for (const name of readdirSync(`${docs}assets`).filter((file) => file.endsWith(".js"))) {
  for (const [, text] of readFileSync(`${docs}assets/${name}`, "utf8").matchAll(/\bt\(("(?:[^"\\]|\\.)*")/g)) scriptTexts.add(JSON.parse(text));
}
// The menu of the guide pages comes from docs/README.md: groups and guides.
let inGroup = false;
for (const line of readFileSync(`${docs}README.md`, "utf8").split("\n")) {
  const group = line.match(/^## (.+)$/)?.[1] || line.match(/^\*\*(.+)\*\*$/)?.[1];
  if (group) {
    inGroup = group;
  } else if (inGroup && /^\s*[-*] /.test(line)) {
    for (const [, title, target] of line.split(": ")[0].matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)) {
      if (/^https?:/.test(target) || target === "clients-ru.md") continue;
      for (const text of [`menu: ${inGroup}`, title]) if (!scriptTexts.has(text)) menuTexts.add(text);
      scriptTexts.add(`menu: ${inGroup}`).add(title);
    }
  }
}

// ---- Translations, with everything that is wrong with them.
const problems = [];
const warnings = new Set();
const strict = options.includes("--strict");
function dictionary(language) {
  const file = fileURLToPath(new URL(`../translations/${language}.json`, import.meta.url));
  const words = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const marks = (text) => [...text.matchAll(/<\/?\d+>|\{\w+\}/g)].map(String).sort().join();
  const codes = (text) => [...text.matchAll(/xraykeeper [a-z][\w -]*|--[a-z-]+|&lt;\w+&gt;/g)].map(String).sort().join();
  for (const text of new Set([...pageTexts, ...scriptTexts])) {
    if (!words[text] && menuTexts.has(text) && !pageTexts.has(text) && !strict) warnings.add(`${language}.json has no translation of the menu text ${JSON.stringify(text)}`);
    else if (!words[text]) problems.push(`${language}.json has no translation of: ${JSON.stringify(text)}`);
    else if (marks(text) !== marks(words[text])) problems.push(`${language}.json lost or added a tag or {name} in: ${JSON.stringify(text)}`);
    else if (codes(text) !== codes(words[text])) problems.push(`${language}.json changed a command in: ${JSON.stringify(text)}`);
  }
  for (const text of Object.keys(words)) {
    if (!pageTexts.has(text) && !scriptTexts.has(text)) (strict ? problems : warnings)[strict ? "push" : "add"](`${language}.json has a text that the site no longer uses: ${JSON.stringify(text)}`);
  }
  return words;
}

// ---- Pages.
const folder = (page) => posix.dirname(page).replace(/^\.$/, "");
function relative(fromPage, toPath) {
  const path = posix.relative(folder(fromPage) || ".", toPath || ".") || ".";
  return path + (/\/$|^$/.test(toPath) || path === "." ? "/" : "");
}
function languageLinks(language, page, words) {
  const names = { en: ["English", "EN"], ru: ["Русский", "Рус"], zh: ["简体中文", "中文"] };
  const target = page.replace(/index\.html$/, "");
  return `<nav class="languages" aria-label="${language === "en" ? "Language" : words.Language}">${Object.entries(languages).map(([code, { dir, tag }]) =>
    `<a href="${relative(languages[language].dir + page, dir + target).replace(/^\.\/\//, "./")}" lang="${tag}" hreflang="${tag}" aria-label="${names[code][1]} – ${names[code][0]}"${code === language ? ' aria-current="true"' : ""}>${names[code][1]}</a>`).join("")}</nav>`;
}
function build(language, page, words, html = source[page]) {
  const { dir, tag, locale, font } = languages[language];
  const here = dir + page;
  const mine = new Set(pages.flatMap((name) => [name, name.replace(/index\.html$/, "")]));
  const move = (url) => {
    if (!url || /^(?:[a-z]+:|#)/.test(url)) return url;
    const target = new URL(url, `http://site/${page}`);
    const path = target.pathname.slice(1);
    if (path === "demo/desk/") target.searchParams.set("lang", language);
    const query = target.search.replaceAll("&", "&amp;");
    // A guide page exists in every language, the Russian guide once.
    const ours = mine.has(path) || (path.startsWith("guides/") && path !== "guides/clients-ru/");
    return relative(here, ours ? dir + path : path) + query + target.hash;
  };
  // A dash does not begin a line, and a name does not break.
  const whole = (text) => {
    const joined = text.replace(/ – /g, "&nbsp;– ").replaceAll("XrayKeeper Tunnel", "XrayKeeper&nbsp;Tunnel");
    // Chinese headings break only between words; Safari does not count the comma as such a place.
    return language === "zh" && text.length < 40 ? joined.replace(/([，：])(?=[^\s&<])/g, "$1&#8203;") : joined;
  };
  html = walk(reveal(html), (text) => whole(words[text] || text))
    .replace(/\s(href|src|poster)="([^"]*)"/g, (_, name, url) => ` ${name}="${move(url.replaceAll("&amp;", "&"))}"`)
    .replace(/\ssrcset="([^"]*)"/g, (_, list) => ` srcset="${list.split(", ").map((item) => item.replace(/^\S+/, move)).join(", ")}"`)
    .replace(switcher, () => languageLinks(language, page, words))
    .replace('<html lang="en">', `<!-- Made by scripts/translate.mjs from site/${page}. Change that file or translations/${language}.json. -->\n<html lang="${tag}">`)
    .replace(/(<link rel="canonical" href="|<meta property="og:url" content=")https:\/\/agentram\.github\.io\/xraykeeper\//g, `$1${site}${dir}`)
    .replace('content="en_US"', `content="${locale}"`)
    .replace(/^( *)(<script src="[^"]*assets\/)/m, `$1$2lang/${language}.js" defer></script>\n$1$2`);
  if (font) html = html.replace(/^( *<link rel="preload" href="[^"]*)overpass-latin-wght-normal\.woff2(".*)$/m, `$&\n$1${font}$2`);
  return html;
}

const files = new Map();
const templates = { en: template.replace(/<!-- other-languages: [\s\S]*?-->\n\s*/, "") };
const dictionaries = { en: {} };
for (const language of ["ru", "zh"]) {
  const words = dictionary(language);
  dictionaries[language] = words;
  templates[language] = build(language, "guides/guide/index.html", words, template)
    .replace(/from site\/guides\/guide\/index\.html\. Change that file/, "from templates/guide.html. Change that file");
  for (const page of pages) files.set(languages[language].dir + page, build(language, page, words));
  const texts = Object.fromEntries([...scriptTexts].map((text) => [text, words[text] || text]));
  files.set(`assets/lang/${language}.js`, `// Made by scripts/translate.mjs. Change translations/${language}.json instead.\nwindow.XRAYKEEPER_TEXT = ${JSON.stringify(texts, null, 2)};\n`);
}
const guides = guidePages({ docs, templates, words: dictionaries, languages, languageLinks });
for (const [name, content] of guides.files) files.set(name, content);
const listed = pages.filter((page) => !source[page].includes('content="noindex"')).map((page) => page.replace(/index\.html$/, ""));
files.set("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${Object.values(languages).flatMap(({ dir }) => listed.map((page) => `  <url><loc>${site}${dir}${page}</loc>${Object.values(languages).map((other) => `<xhtml:link rel="alternate" hreflang="${other.tag}" href="${site}${other.dir}${page}"/>`).join("")}</url>`)).join("\n")}
${guides.sitemap.map(({ path, alternates }) => `  <url><loc>${site}${path}</loc>${alternates.map(([tag, other]) => `<xhtml:link rel="alternate" hreflang="${tag}" href="${site}${other}"/>`).join("")}</url>`).join("\n")}
</urlset>
`);
for (const page of pages) {
  if (!source[page].includes(languageLinks("en", page, {}))) problems.push(`site/${page} needs this language switch: ${languageLinks("en", page, {})}`);
}

const check = options.includes("--check");
if (options.includes("--missing")) {
  for (const language of ["ru", "zh"]) {
    const words = dictionary(language);
    console.log(JSON.stringify(Object.fromEntries([...new Set([...pageTexts, ...scriptTexts])].filter((text) => !words[text]).map((text) => [text, ""])), null, 1));
    break;
  }
  process.exit();
}
for (const [name, content] of files) {
  if (check) {
    if (!existsSync(docs + name) || readFileSync(docs + name, "utf8") !== content) problems.push(`${name} is out of date`);
  } else {
    mkdirSync(dirname(docs + name), { recursive: true });
    writeFileSync(docs + name, content);
  }
}
for (const warning of warnings) console.warn(`warning: ${warning}`);
if (problems.length) {
  console.error(`${problems.join("\n")}\n\nTo fix this: complete translations/ru.json and zh.json, then run: node scripts/build.mjs`);
  process.exit(1);
}
console.log(`${files.size} files ${check ? "are up to date" : "written"}`);
