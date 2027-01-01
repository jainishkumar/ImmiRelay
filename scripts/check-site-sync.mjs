// Check shared site navigation, local paths, version and current download integrity.
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const config=JSON.parse(readFileSync('website/site-release.json','utf8'));
const {revision,preview_version:version,pages,navigation}=config;
const href=p=>p==='index'?'./'+revision:p+'.html'+revision;
const nav=navigation.map(href);
const links=html=>Array.from(html.matchAll(/<a\b[^>]*?\bhref="([^"]+)"/g),m=>m[1]);
for(const page of pages){
 const html=readFileSync('docs/'+page+'.html','utf8');
 const desktop=html.match(/<nav class="ir-links" aria-label="Main">([\s\S]*?)<\/nav>/)?.[1];
 const mobile=html.match(/<nav aria-label="Mobile">([\s\S]*?)<\/nav>/)?.[1];
 const footer=html.match(/<footer class="ir-footer">([\s\S]*?)<\/footer>/)?.[1];
 assert.ok(desktop&&mobile&&footer,page+': site shell missing');
 assert.deepEqual(links(desktop),nav,page+': desktop navigation differs');
 assert.deepEqual(links(mobile).slice(0,nav.length),nav,page+': mobile navigation differs');
 if(navigation.includes(page)) assert.ok(desktop.includes('href="'+href(page)+'" aria-current="page"'),page+': incorrect active tab');
 else assert.ok(!desktop.includes('aria-current="page"'),page+': active tab is misleading');
 assert.ok(links(footer).includes(href('how-it-works')),page+': missing walkthrough');
 assert.ok(links(footer).includes(href('download')),page+': missing download center');
 assert.ok(html.includes('href="'+href('download')+'" class="ir-get"'),page+': stale primary button');
 assert.ok(html.includes('v'+version),page+': stale release version');
 for(const v of html.matchAll(/(?:href|src|poster)="([^"]+)"/g)){
  if(v[1].match(/^(?:https?:|data:|#)/))continue;
  const p=v[1].split(/[?#]/)[0];
  if(p)assert.ok(existsSync('docs/'+p),page+': missing local target '+p);
 }
}
const release='docs/preview/v'+version+'/';
const download=readFileSync('docs/download.html','utf8');
const names=['Portal-Copilot-v'+version+'-dev.zip','ImmiRelay.html','intake.html'];
const sums=readFileSync(release+'SHA256SUMS.txt','utf8').trim().split('\n');
assert.equal(sums.length,names.length);
for(const name of names){
 assert.ok(links(download).includes('preview/v'+version+'/'+name),'Missing matching download '+name);
 assert.ok(sums.includes(createHash('sha256').update(readFileSync(release+name)).digest('hex')+'  '+name),'Integrity mismatch '+name);
}
assert.ok(readFileSync('docs/how-it-works.html','utf8').includes('id="how-it-works"'));
assert.ok(readFileSync('docs/index.html','utf8').includes('location.hash==="#how-it-works"'));
const home=readFileSync('docs/index.html','utf8');
const player=home.match(/<video\b[^>]*id="overview-video"[^>]*>[\s\S]*?<\/video>/)?.[0];
assert.ok(player&&player.includes('controls')&&player.includes('playsinline')&&player.includes('media/pr-portal-walkthrough-selective.mp4'),'Overview must include the actual inline video');
assert.ok(!/<video\b[^>]*\bautoplay\b/.test(home),'Overview must not autoplay');
assert.equal([...home.matchAll(/href="#overview-demo" data-play-demo/g)].length,3,'All overview watch actions must target the local player');
assert.ok(home.includes('demo.play()')&&home.includes('playDemo.addEventListener("click",startDemo)'),'Overview play buttons must start inline playback');
console.log('PASS: '+pages.length+' pages, consistent navigation, local links and matching preview checksums.');
