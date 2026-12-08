// Checks the built site for common SEO mistakes, and serves it with: node check.mjs --serve
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.xml': 'application/xml', '.txt': 'text/plain' };
const resolve = (url) => path.join(dist, url.endsWith('/') ? url + 'index.html' : url);

if (process.argv.includes('--serve')) {
  http.createServer((req, res) => {
    let url = '/404.html';
    try { url = path.posix.normalize(decodeURIComponent(req.url.split('?')[0])); } catch { /* badly formed */ }
    let file = resolve(url);
    const found = fs.existsSync(file) && fs.statSync(file).isFile();
    if (!found) file = path.join(dist, '404.html');
    res.writeHead(found ? 200 : 404, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    // A rebuild empties dist for a moment; that must not stop the server.
    fs.createReadStream(file).on('error', () => res.end('The site is rebuilding. Refresh in a few seconds.')).pipe(res);
  }).listen(8080, '127.0.0.1', () => console.log('http://127.0.0.1:8080'));
} else {
  const pages = fs.readdirSync(dist, { recursive: true }).filter((f) => f.endsWith('.html'));
  const problems = [];
  const titles = new Set();
  for (const rel of pages) {
    const html = fs.readFileSync(path.join(dist, rel), 'utf8');
    const bad = (m) => problems.push(`${rel}: ${m}`);
    const title = html.match(/<title>(.*?)<\/title>/)?.[1] ?? '';
    const desc = html.match(/name="description" content="(.*?)"/)?.[1] ?? '';
    const plain = (s) => s.replace(/&amp;/g, '&').replace(/&#39;|&quot;/g, "'");
    if (!title || titles.has(title)) bad('missing or duplicate title');
    titles.add(title);
    if (plain(title).length > 65) bad(`title is ${plain(title).length} characters`);
    if (!desc || plain(desc).length > 160) bad(`description is ${plain(desc).length} characters`);
    if ((html.match(/<h1[ >]/g) || []).length !== 1) bad('needs exactly one h1');
    if (rel !== '404.html' && !rel.startsWith('admin') && !rel.startsWith('track') && !rel.startsWith('account') && !rel.startsWith('request') && !html.includes('rel="canonical"')) bad('no canonical');
    if (/\[(PACKAGE|YOUR|FOUNDER|COUNTRY|DAYS)|Design preview|Sample results|href="#"/.test(html)) bad('placeholder or preview text');
    for (const [tag] of html.matchAll(/<img [^>]*>/g)) {
      for (const a of ['alt=', 'width=', 'height=']) if (!tag.includes(a)) bad(`image without ${a.slice(0, -1)}`);
    }
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)) {
      try { JSON.parse(json); } catch { bad('invalid structured data'); }
    }
    for (const [, url] of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
      const [address, hash] = url.split('#');
      const file = address.split('?')[0]; // "?name" is read by the page, not part of the file
      if (!fs.existsSync(resolve(file))) bad(`broken link ${url}`);
      else if (hash && !fs.readFileSync(resolve(file), 'utf8').includes(`id="${hash}"`)) bad(`missing anchor ${url}`);
    }
  }
  console.log(`${pages.length} HTML files checked`);
  console.log(problems.length ? problems.join('\n') : 'No problems found');
  process.exitCode = problems.length ? 1 : 0;
}
