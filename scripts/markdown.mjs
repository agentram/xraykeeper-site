// The Markdown of the guides and articles, as the HTML of their pages.

export const escapeHtml = (value) => String(value)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#39;")
  .replaceAll("`", "&#96;");

export const plain = (text) => text
  .replace(/`([^`]+)`/g, "$1")
  .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
  .replace(/[*_~#]/g, "")
  .replace(/<[^>]+>/g, "")
  .trim();

// The same anchors as on GitHub, so one link works in both places.
const slugify = (text) => plain(text)
  .toLowerCase()
  .replace(/[^\p{Letter}\p{Mark}\p{Number}\s_-]/gu, "")
  .replace(/\s/g, "-") || "section";

const emphasis = (html) => html
  .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
  .replace(/\*([^*]+)\*/g, "<em>$1</em>");

const cells = (line) => line.trim().replaceAll("\\|", "\u0001").replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim().replaceAll("\u0001", "|"));
const delimiter = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/;
const indent = (line) => line.match(/^ */)[0].length;
const item = (line) => line.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);

// link(target) and image(target) give the address to write; table is the word for "Table".
export function render(markdown, { link, image, table = "Table" }) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const used = new Map();
  const headings = [];
  let anchor = "";

  function id(base) {
    const count = used.get(base) || 0;
    used.set(base, count + 1);
    return count ? `${base}-${count}` : base;
  }

  // Code spans are set aside first, so that they also work inside link text.
  function inline(text) {
    const codes = [];
    const marked = text.replace(/`([^`]+)`/g, (_, code) => `\u0000${codes.push(code) - 1}\u0000`);
    let result = "";
    let last = 0;
    for (const match of marked.matchAll(/(!?)\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|<(https:\/\/[^\s>]+)>/g)) {
      const [, picture, label = match[4], target = match[4]] = match;
      const text = emphasis(escapeHtml(label));
      result += emphasis(escapeHtml(marked.slice(last, match.index)));
      // Pictures only from docs/.
      if (picture) result += /^[\w-]+(\/[\w.-]+)+$/.test(target) ? `<img src="${escapeHtml(image(target))}" alt="${escapeHtml(label)}" loading="lazy">` : text;
      else result += `<a href="${escapeHtml(link(target))}">${text}</a>`;
      last = match.index + match[0].length;
    }
    result += emphasis(escapeHtml(marked.slice(last)));
    return result.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${escapeHtml(codes[i])}</code>`);
  }

  // One block of lines; list items call it again for what is indented under them.
  function blocks(rows) {
    const html = [];
    let tables = 0;
    let text = [];
    const flush = () => {
      if (text.length) html.push(`<p>${inline(text.join(" "))}</p>`);
      text = [];
    };
    for (let i = 0; i < rows.length; i += 1) {
      const line = rows[i];
      const bare = line.trim();
      const fence = bare.match(/^```([\w-]*)/);
      if (fence) {
        flush();
        const depth = indent(line);
        const code = [];
        for (i += 1; i < rows.length && !rows[i].trim().startsWith("```"); i += 1) {
          code.push(rows[i].slice(Math.min(depth, indent(rows[i]))));
        }
        // The first line break of a <pre> is not part of its text.
        html.push(`<pre tabindex="0"><code>${escapeHtml(code.join("\n"))}</code></pre>`);
        continue;
      }
      const named = bare.match(/^<a\s+id=["']([^"']+)["']\s*><\/a>$/i);
      if (named) {
        flush();
        anchor = named[1];
        continue;
      }
      if (!bare) {
        flush();
        continue;
      }
      if (/^---+$/.test(bare)) {
        flush();
        html.push("<hr>");
        continue;
      }
      if (line.includes("|") && delimiter.test(rows[i + 1] || "")) {
        flush();
        const head = cells(line);
        const body = [];
        for (i += 2; i < rows.length && rows[i].includes("|"); i += 1) body.push(cells(rows[i]));
        i -= 1;
        tables += 1;
        const label = `${table} ${tables}: ${head.map(plain).filter(Boolean).join(", ")}`;
        html.push(`<div class="table" tabindex="0" role="region" aria-label="${escapeHtml(label)}"><table><thead><tr>${head.map((cell) => `<th>${inline(cell)}</th>`).join("")}</tr></thead><tbody>${body.map((row) => `<tr>${row.map((cell, i) => `<td data-label="${escapeHtml(plain(head[i] || ""))}">${inline(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
        continue;
      }
      const heading = line.match(/^(#{1,6})\s+(.+)$/);
      if (heading) {
        flush();
        const level = heading[1].length;
        const name = id(anchor || slugify(heading[2]));
        anchor = "";
        headings.push({ level, name, title: plain(heading[2]) });
        html.push(`<h${level} id="${escapeHtml(name)}">${inline(heading[2])}</h${level}>`);
        continue;
      }
      if (/^>/.test(bare)) {
        flush();
        const quote = [];
        for (; i < rows.length && /^\s*>/.test(rows[i]); i += 1) quote.push(rows[i].replace(/^\s*>\s?/, ""));
        i -= 1;
        const kind = quote[0]?.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]$/);
        if (kind) quote[0] = `**${kind[1][0]}${kind[1].slice(1).toLowerCase()}**`;
        html.push(`<blockquote>${blocks(quote)}</blockquote>`);
        continue;
      }
      const first = item(line);
      if (first) {
        flush();
        const depth = first[1].length;
        const ordered = /\d/.test(first[2]);
        const items = [];
        for (; i < rows.length; i += 1) {
          const next = item(rows[i]);
          if (next && next[1].length <= depth) {
            if (/\d/.test(next[2]) !== ordered) break;
            items.push([next[3]]);
          } else if (rows[i].trim() === "") {
            const after = rows.slice(i + 1).find((row) => row.trim());
            const more = after && item(after);
            const same = more && more[1].length === depth && /\d/.test(more[2]) === ordered;
            if (!after || !(indent(after) > depth || same)) break;
            items[items.length - 1].push("");
          } else if (indent(rows[i]) > depth || !/^(#|```|>|<a )/.test(rows[i])) {
            items[items.length - 1].push(rows[i]);
          } else break;
        }
        i -= 1;
        const start = ordered && first[2] !== "1." ? ` start="${parseInt(first[2], 10)}"` : "";
        const tag = ordered ? "ol" : "ul";
        html.push(`<${tag}${start}>${items.map((rowsOfItem) => {
          const inner = blocks(rowsOfItem);
          return `<li>${inner.replace(/^<p>([\s\S]*?)<\/p>/, "$1")}</li>`;
        }).join("")}</${tag}>`);
        continue;
      }
      text.push(bare);
    }
    flush();
    return html.join("\n");
  }

  return { html: blocks(lines), headings };
}

// Reads the index of the guides: headings and bold lines name the groups, the links of a row
// before its colon are guides.
export function readIndex(markdown) {
  const found = [];
  let group = null;
  for (const line of markdown.split("\n")) {
    const name = line.match(/^## (.+)$/)?.[1] || line.match(/^\*\*(.+)\*\*$/)?.[1];
    if (name) found.push(group = [plain(name), []]);
    else if (group && /^\s*[-*] /.test(line)) {
      for (const [, title, target] of line.split(": ")[0].matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)) {
        if (!/^https?:/.test(target)) group[1].push([target, title]);
      }
    }
  }
  return found.filter(([, guides]) => guides.length);
}
