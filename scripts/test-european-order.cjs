const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const Module = require("node:module");
const directory = fs.mkdtempSync(path.resolve("data/european-test-"));
process.env.SQLITE_PATH = path.join(directory, "app.sqlite");
const previous = Module._load;
Module._load = function(name, ...args) { return name === "server-only" ? {} : previous.call(this, name.startsWith("@/") ? path.resolve("src", name.slice(2)) : name, ...args); };
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename);
try {
  const store = require("../src/lib/demo-store.ts");
  const sample = require("../fixtures/DAE_SELL_26001116_20261105_110915.json");
  const order = store.getOrder("V26001116");
  assert.equal(order.source.articles.length, 6);
  assert.equal(store.getOrders().filter(row => row.id === order.id).length, 1);
  let dae = store.createDae(order.id);
  const expected = structuredClone(sample);
  const defaultSender = { TraderExciseNumber: "FR001117E0337", TraderName: "DIRECT DOMAINES DISTRIBUTION", StreetName: "CHATEAU DE LABORDE", Postcode: "21200", City: "MEURSANGES", Country: "FR" };
  const defaultLocation = { TraderName: "DIRECT DOMAINES DISTRIBUTION", ReferenceOfTaxWarehouse: "FR001117E0337", StreetName: "CHATEAU DE LABORDE", Postcode: "21200", City: "MEURSANGES" };
  expected.SubmittedDraftOfEADESAD.ConsignorTrader = defaultSender;
  expected.SubmittedDraftOfEADESAD.PlaceOfDispatchTrader = defaultLocation;
  for (const key of ["ExportCountryDestination", "Dispatchimportoffice", "ComplementConsigneeTrader", "DeliveryPlaceCustomsOffice"]) delete expected.SubmittedDraftOfEADESAD[key];
  assert.deepStrictEqual(JSON.parse(store.exportDae(dae.id).payload), expected);
  assert.equal(dae.source.document.DELIVERY_TRADERID, "DK34578141301");
  for (const code of [2, 6, 1]) {
    const source = structuredClone(dae.source);
    source.document.MOVEMENT_DESTINATION_TYPE_CODE = code;
    dae = store.saveDae(dae.id, source, dae.sourceVersion);
    assert.equal(JSON.parse(store.exportDae(dae.id).payload).SubmittedDraftOfEADESAD.HeaderEadEsad.DestinationTypeCode, code);
  }
  const rules = structuredClone(dae.rules);
  rules.find(rule => rule.target.endsWith("/ConsigneeTrader/City")).source = "document.DELIVERY_CITY";
  store.saveMapping(rules, dae.version, dae.id);
  assert.equal(store.getDae(dae.id).rules.find(rule => rule.target.endsWith("/ConsigneeTrader/City")).source, "document.DELIVERY_CITY");
  const original = store.createDae("A26000161");
  const originalExpected = structuredClone(require("../fixtures/DAE-A26000161.json"));
  originalExpected.SubmittedDraftOfEADESAD.ConsignorTrader = defaultSender;
  originalExpected.SubmittedDraftOfEADESAD.PlaceOfDispatchTrader = defaultLocation;
  delete originalExpected.SubmittedDraftOfEADESAD.DeliveryPlaceCustomsOffice;
  assert.deepStrictEqual(JSON.parse(store.exportDae(original.id).payload), originalExpected);
  assert.deepStrictEqual(store.getOrder(order.id), order);
  console.log("European order: template preserved outside configured parties, destination edits, separate mappings and original isolation passed.");
} finally {
  require("../src/lib/db.ts").getDatabase().close();
  fs.rmSync(directory, { recursive: true, force: true });
}

