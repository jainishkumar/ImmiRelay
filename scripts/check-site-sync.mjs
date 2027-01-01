// Run with node scripts/check-site-sync.mjs from the repository root.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const revision='?site=20270101-3';
const pages=['index.html','how-it-works.html','install.html','household-tests.html','case-review.html','privacy.html'];
const nav=['./'+revision,'how-it-works.html'+revision,'install.html'+revision,'household-tests.html'+revision,'case-review.html'+revision,'privacy.html'+revision];
const links=html=>Array.from(html.matchAll(/<a\s+href="([^"]+)"/g),m=>m[1]);
for(const [i,page] of pages.entries()){
 const html=readFileSync('docs/'+page,'utf8');
 const desktop=html.match(/<nav class="ir-links" aria-label="Main">([\s\S]*?)<\/nav>/)?.[1];
 const mobile=html.match(/<nav aria-label="Mobile">([\s\S]*?)<\/nav>/)?.[1];
 const footer=html.match(/<footer class="ir-footer">([\s\S]*?)<\/footer>/)?.[1];
 assert.ok(desktop&&mobile&&footer,page+': site shell missing');
 assert.deepEqual(links(desktop),nav,page+': desktop navigation differs');
 assert.deepEqual(links(mobile).slice(0,nav.length),nav,page+': mobile navigation differs');
 assert.ok(desktop.includes('href="'+nav[i]+'" aria-current="page"'),page+': incorrect active tab');
 assert.ok(links(footer).includes(nav[1]),page+': missing walkthrough footer');
 assert.ok(html.includes('href="./'+revision+'#latest-preview" class="ir-get"'),page+': stale download button');
 for(const asset of ['Portal-Copilot-v0.15.3-dev.zip','ImmiRelay.html','intake.html']) assert.ok(links(footer).includes('preview/v0.15.3/'+asset),page+': missing current '+asset);
}
assert.ok(readFileSync('docs/how-it-works.html','utf8').includes('id="how-it-works"'));
assert.ok(readFileSync('docs/index.html','utf8').includes('id="latest-preview"'));
console.log('PASS: six pages, dedicated walkthrough, identical navigation, mobile links and matching release.');
