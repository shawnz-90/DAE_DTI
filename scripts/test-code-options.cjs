const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const Module = require("node:module");
const directory = fs.mkdtempSync(path.resolve("data/code-options-test-"));
process.env.SQLITE_PATH = path.join(directory, "app.sqlite");
const previous = Module._load;
Module._load = function(name, ...args) { return name === "server-only" ? {} : previous.call(this, name.startsWith("@/") ? path.resolve("src", name.slice(2)) : name, ...args); };
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename);
try {
  const store = require("../src/lib/demo-store.ts");
  const codes = require("../src/lib/customs-code-options.ts");
  let dae = store.createDae("A26000161", "VENTE");
  let source = structuredClone(dae.source);
  source.document.MODE_TRANSPORT_MODE_CODE = codes.selectedCodeValue(4, "string");
  source.document.GUARANTEE_GUARANTOR_TYPE_CODE = codes.selectedCodeValue(2, "number");
  source.document.SUBMISSION_DEFERRED_SUBMISSION_FLAG = codes.selectedCodeValue(1, "number");
  source.document.MOVEMENT_CHANGED_TRANSPORT_ARRANGEMENT = null;
  source.articles[0].FISCAL_MARK_USED_FLAG = codes.selectedCodeValue(1, "number");
  source.articles[0].WINE_PRODUCT_CATEGORY = codes.selectedCodeValue(2, "string");
  dae = store.saveDae(dae.id, source, dae.sourceVersion);
  const body = JSON.parse(store.exportDae(dae.id).payload).SubmittedDraftOfEADESAD;
  assert.equal(body.TransportMode.TransportModeCode, "4");
  assert.equal(body.MovementGuarantee.GuarantorTypeCode, 2);
  assert.equal(body.Attributes.DeferredSubmissionFlag, 1);
  assert.equal(body.BodyEadEsad[0].FiscalMarkUsedFlag, 1);
  assert.equal(body.BodyEadEsad[0].WineProduct.WineProductCategory, "2");
  assert.equal(Object.hasOwn(body.HeaderEadEsad, "ChangedTransportArrangement"), false);
  assert.deepStrictEqual(codes.customsCodeFields.GuarantorTypeCode.options.map(option => option.value), [1,2,3,4,5]);
  assert.deepStrictEqual(codes.customsCodeFields.OriginTypeCode.options.map(option => option.value), [1]);
  for (const [key, value] of [["GUARANTEE_GUARANTOR_TYPE_CODE",12], ["MODE_TRANSPORT_MODE_CODE","6"], ["SUBMISSION_SUBMISSION_MESSAGE_TYPE",3], ["ORIGIN_TYPE_CODE",2], ["ORIGIN_TYPE_CODE",3]]) {
    const invalid = structuredClone(dae.source); invalid.document[key] = value;
    assert.throws(() => store.saveDae(dae.id, invalid, dae.sourceVersion));
  }
  source = structuredClone(dae.source);
  source.document.MOVEMENT_CHANGED_TRANSPORT_ARRANGEMENT = 4;
  source.articles[0].FISCAL_MARK_USED_FLAG = 0;
  dae = store.saveDae(dae.id, source, dae.sourceVersion);
  assert.equal(JSON.parse(store.exportDae(dae.id).payload).SubmittedDraftOfEADESAD.BodyEadEsad[0].FiscalMarkUsedFlag, 0);
  console.log("Code selectors: numeric/string serialization, zero values, optional clearing and invalid/joint-code rejection passed.");
} finally {
  require("../src/lib/db.ts").getDatabase().close();
  fs.rmSync(directory, { recursive: true, force: true });
}
