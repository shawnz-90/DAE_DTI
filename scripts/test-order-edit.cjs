const assert = require('node:assert/strict');
const fs = require('node:fs');
const Database = require('better-sqlite3');
(async()=>{
 const base='http://127.0.0.1:3000';
 const created=[];
 const headers={'Content-Type':'application/json'};
 const request=async(path,method='GET',body)=>fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
 try {
  const initial=await (await request('/api/demo')).json();
  const original=structuredClone(initial.source);
  const legacyDb=new Database('data/app.sqlite');
  const legacy=legacyDb.prepare("SELECT name FROM sqlite_master WHERE name='demo_documents'").get();
  if(legacy){assert.ok(legacyDb.prepare("SELECT name FROM app_migrations WHERE name = ?").get("split-order-dae-v1")); assert.ok(legacyDb.prepare("SELECT id FROM dae_drafts ORDER BY id LIMIT 1").get());}
  legacyDb.close();
  assert.equal((await request('/api/documents','PUT',{source:original,sourceVersion:1})).status,405);
  assert.equal((await request('/api/exports','POST',{})).status,400);
  assert.equal((await request('/api/daes','POST',{orderId:'missing'})).status,400);
  for(let i=0;i<2;i++){const r=await request('/api/daes','POST',{orderId:initial.id});assert.equal(r.status,201,await r.clone().text());created.push(await r.json());}
  const [first,second]=created;
  assert.deepStrictEqual(first.source,original); assert.deepStrictEqual(second.source,original);assert.notEqual(first.id,second.id);
  for(const p of ['/orders','/orders/A26000161','/daes',`/daes/${first.id}`,`/mappings?dae=${first.id}`,'/exports'])assert.equal((await request(p)).status,200,p);
  const edited=structuredClone(first.source);
  edited.document.RECIPIENT_NAME='DESTINATAIRE DAE TEST'; edited.articles[12].QUANTITY='19.50';
  edited.document.DELIVERY_PLACE_CUSTOMS_OFFICE={ReferenceNumber:'FRTEST'};
  const save=await request(`/api/daes/${first.id}`,'PUT',{source:edited,sourceVersion:first.sourceVersion});assert.equal(save.status,200,await save.clone().text());
  const saved=await save.json(); assert.equal(saved.sourceVersion,first.sourceVersion+1);
  assert.deepStrictEqual((await (await request(`/api/daes/${first.id}`)).json()).source,edited);
  assert.deepStrictEqual((await (await request(`/api/daes/${second.id}`)).json()).source,original);
  assert.deepStrictEqual((await (await request('/api/demo')).json()).source,original);
  assert.deepStrictEqual((await (await request('/api/orders')).json())[0].source,original);
  assert.equal((await request(`/api/daes/${first.id}`,'PUT',{source:original,sourceVersion:first.sourceVersion})).status,400);
  const wrong=structuredClone(edited);wrong.articles[0].QUANTITY=19;
  assert.equal((await request(`/api/daes/${first.id}`,'PUT',{source:wrong,sourceVersion:saved.sourceVersion})).status,400);
  assert.equal((await request('/api/exports','POST',{daeId:first.id,sourceVersion:first.sourceVersion})).status,400);
  const out=await request('/api/exports','POST',{daeId:first.id,sourceVersion:saved.sourceVersion}); assert.equal(out.status,200);
  const json=await out.json();assert.equal(json.SubmittedDraftOfEADESAD.ConsigneeTrader.TraderName,'DESTINATAIRE DAE TEST');assert.equal(json.SubmittedDraftOfEADESAD.BodyEadEsad[12].Quantity,'19.50');
  const baseline=await request('/api/exports','POST',{daeId:second.id,sourceVersion:second.sourceVersion}); assert.equal(baseline.status,200); assert.deepStrictEqual(await baseline.json(),JSON.parse(fs.readFileSync('fixtures/DAE-A26000161.json','utf8')));
  const preview=await request('/api/preview','POST',{rules:initial.rules,daeId:first.id});assert.deepStrictEqual(await preview.json(),json);
  console.log('OK: read-only orders, independent DAE copies, isolated header/article edits, persisted draft revision, version conflicts, DAE-specific preview/export, exact fixture for unmodified copy, legacy draft preserved.');
 }finally{
  if(created.length){const db=new Database('data/app.sqlite');db.pragma('foreign_keys = ON');db.transaction(()=>{for(const {id}of created){db.prepare('DELETE FROM json_exports WHERE dae_id=?').run(id);db.prepare('DELETE FROM dae_articles WHERE dae_id=?').run(id);db.prepare('DELETE FROM dae_drafts WHERE id=?').run(id);}})();db.close();console.log('Temporary test DAE copies removed.');}
 }
})().catch(error=>{console.error(error);process.exitCode=1});

