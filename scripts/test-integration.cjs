const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const base='http://127.0.0.1:3000';const headers={'Content-Type':'application/json'};
 for(const path of ['/orders','/orders/A26000161','/daes','/mappings','/exports'])assert.equal((await fetch(base+path)).status,200,path);
 const demo=await(await fetch(base+'/api/demo')).json();assert.equal(demo.source.articles.length,13);assert.equal(demo.rules.length,74);assert.equal(demo.source.document.LANGUAGE,'fr');
 const preview=await fetch(base+'/api/preview',{method:'POST',headers,body:JSON.stringify({rules:demo.rules})});assert.equal(preview.status,200);assert.deepStrictEqual(await preview.json(),JSON.parse(fs.readFileSync('fixtures/DAE-A26000161.json','utf8')));
 const save=await fetch(base+'/api/mappings',{method:'PUT',headers,body:JSON.stringify({rules:demo.rules,version:demo.version})});assert.equal(save.status,200);assert.equal((await save.json()).version,demo.version+1);
 const stale=await fetch(base+'/api/mappings',{method:'PUT',headers,body:JSON.stringify({rules:demo.rules,version:demo.version})});assert.equal(stale.status,400);
 const bad=await fetch(base+'/api/preview',{method:'POST',headers,body:JSON.stringify({rules:[]})});assert.equal(bad.status,400);
 console.log('OK: order/DAE pages, immutable source, mapping preview, profile persistence and stale version rejection.');
})().catch(e=>{console.error(e);process.exitCode=1});
