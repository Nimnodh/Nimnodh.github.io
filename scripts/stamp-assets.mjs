// Adds ?v=<content hash> to every local asset path in data/site.json (and the
// CSS/JS links in index.html) at deploy time, so a replaced photo shows up
// straight away instead of the browser's cached copy.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";

const hash = (path) => createHash("md5").update(readFileSync(path)).digest("hex").slice(0, 8);
const stamp = (text, re) =>
  text.replace(re, (m, path, q) => (existsSync(path) ? `${path}?v=${hash(path)}${q}` : m));

const sitePath = "data/site.json";
writeFileSync(sitePath, stamp(readFileSync(sitePath, "utf8"), /(assets\/[^"?]+)(")/g));

const htmlPath = "index.html";
writeFileSync(htmlPath, stamp(readFileSync(htmlPath, "utf8"), /((?:style\.css|app\.js|favicon\.ico|assets\/[^"?]+))(")/g));
console.log("Stamped asset URLs with content hashes");
