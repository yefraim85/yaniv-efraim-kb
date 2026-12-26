// Injects static Open Graph / Twitter Card meta tags into every page's <head>,
// mirroring the page's own <title> and <meta name="description">.
// These must be static (not JS-injected) because link-preview crawlers
// (WhatsApp, Slack, iMessage, Facebook) generally don't execute JavaScript.
// Also keeps each page's address tags current: og:url, the canonical link, and
// the script that sends visitors of the old github.io address to the new one.
// Safe to re-run: title and description tags already in a page are left alone.
// Run manually with: node tools/gen-og-tags.js
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const { BASE_URL, OLD_HOST, OLD_PATH } = require("./site-url");
const SITE_NAME = "יניב אפרים — מאגר ידע אישי";

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "templates" || entry.name === "node_modules" || entry.name === ".git" || entry.name === "tools") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, files);
    } else if (entry.name.endsWith(".html") && entry.name !== "404.html") {
      files.push(full);
    }
  }
  return files;
}

function escapeAttr(str) {
  return str.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

// Runs only on the old host. Under yanivefraim.com/kb/ the same files are served,
// but the browser's hostname differs, so this can't loop.
const MOVED_SCRIPT =
  `  <script data-kb-moved>if(location.hostname==="${OLD_HOST}"){location.replace("${BASE_URL.slice(0, -1)}"` +
  `+location.pathname.slice(${OLD_PATH.length})+location.search+location.hash);}</script>\n`;

function setAddressTags(content, url) {
  return content
    .replace(/^ *<script data-kb-moved>.*<\/script>\r?\n/m, "")
    .replace(/^ *<link rel="canonical"[^>]*>\r?\n/m, "")
    .replace(/<head>\r?\n/, (head) => head + MOVED_SCRIPT)
    .replace(
      /^( *)<meta property="og:url"[^>]*>/m,
      (_, indent) => `${indent}<link rel="canonical" href="${url}" />\n${indent}<meta property="og:url" content="${url}" />`
    );
}

const pages = walk(ROOT).sort();
let changed = 0;
let unchanged = 0;

for (const filePath of pages) {
  const relPath = path.relative(ROOT, filePath).split(path.sep).join("/");
  let content = fs.readFileSync(filePath, "utf8");

  const url = relPath === "index.html" ? BASE_URL : BASE_URL + relPath;

  if (content.includes('property="og:title"')) {
    const updated = setAddressTags(content, url);
    if (updated === content) {
      unchanged++;
    } else {
      fs.writeFileSync(filePath, updated, "utf8");
      changed++;
    }
    continue;
  }

  const titleMatch = content.match(/<title>([^<]*)<\/title>/);
  const descMatch = content.match(/<meta name="description" content="([^"]*)"\s*\/?>/);
  if (!titleMatch || !descMatch) {
    console.error(`Skipping ${relPath}: missing <title> or meta description`);
    continue;
  }

  const title = titleMatch[1];
  const description = descMatch[1];
  const ogType = path.basename(relPath) === "index.html" ? "website" : "article";

  const ogBlock = [
    `  <meta property="og:type" content="${ogType}" />`,
    `  <meta property="og:site_name" content="${escapeAttr(SITE_NAME)}" />`,
    `  <meta property="og:locale" content="he_IL" />`,
    `  <meta property="og:url" content="${url}" />`,
    `  <meta property="og:title" content="${escapeAttr(title)}" />`,
    `  <meta property="og:description" content="${escapeAttr(description)}" />`,
    `  <meta name="twitter:card" content="summary" />`,
    `  <meta name="twitter:title" content="${escapeAttr(title)}" />`,
    `  <meta name="twitter:description" content="${escapeAttr(description)}" />`,
  ].join("\n");

  const descLine = descMatch[0];
  content = setAddressTags(content.replace(descLine, `${descLine}\n${ogBlock}`), url);

  fs.writeFileSync(filePath, content, "utf8");
  changed++;
}

console.log(`Updated ${changed} pages, ${unchanged} already up to date.`);
