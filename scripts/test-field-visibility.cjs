const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const Module = require("node:module");
const directory = fs.mkdtempSync(path.resolve("data/visibility-test-"));
process.env.SQLITE_PATH = path.join(directory, "app.sqlite");
const previous = Module._load;
Module._load = function(name, ...args) { return name === "server-only" ? {} : previous.call(this, name.startsWith("@/") ? path.resolve("src", name.slice(2)) : name, ...args); };
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename);
try {
  const store = require("../src/lib/demo-store.ts");
  const { getFieldVisibilityRules } = require("../src/lib/field-visibility-store.ts");
  const { isFieldVisible, optionalDocumentFields } = require("../src/lib/field-visibility.ts");
  let dae = store.createDae("V26001116");
  const original = store.getOrder(dae.orderId);
  const rules = getFieldVisibilityRules();
  assert.equal(getFieldVisibilityRules().length, 6);
  const source = structuredClone(dae.source);
  source.document.EXPORT_COUNTRY_DESTINATION = { CountryDestination: "CN" };
  source.document.DELIVERY_PLACE_CUSTOMS_OFFICE = { ReferenceNumber: "FR004310" };
  source.document.DISPATCHIMPORTOFFICE = { ReferenceNumber: "FR004310" };
  source.document.COMPLEMENT_CONSIGNEE_TRADER = { MemberStateCode: "FR" };
  dae = store.saveDae(dae.id, source, dae.sourceVersion);
  const json = () => JSON.parse(store.exportDae(dae.id).payload);
  const body = () => json().SubmittedDraftOfEADESAD;
  for (const field of optionalDocumentFields) {
    assert.equal(isFieldVisible(field.target, dae.source.document, rules), false);
    assert.equal(Object.hasOwn(body(), field.target.split("/").at(-1)), false);
  }
  assert.equal(body().DeliveryPlaceTrader.Traderid, "DK34578141301");
  for (const code of [2, 6, 1]) {
    const next = structuredClone(dae.source);
    next.document.MOVEMENT_DESTINATION_TYPE_CODE = code;
    dae = store.saveDae(dae.id, next, dae.sourceVersion);
    assert.equal(dae.source.document.EXPORT_COUNTRY_DESTINATION.CountryDestination, "CN");
    if (code === 2) {
      assert.equal(Object.hasOwn(body().DeliveryPlaceTrader, "Traderid"), false);
      assert.equal(body().DeliveryPlaceTrader.City, "XXX");
    }
    if (code === 6) {
      assert.equal(body().ExportCountryDestination.CountryDestination, "CN");
      assert.equal(body().DeliveryPlaceCustomsOffice.ReferenceNumber, "FR004310");
      assert.equal(Object.hasOwn(body(), "DeliveryPlaceTrader"), false);
    }
    assert.deepStrictEqual(store.validateMapping(dae.rules, dae.id), json());
  }
  const imported = structuredClone(dae.source);
  imported.document.ORIGIN_TYPE_CODE = 2;
  dae = store.saveDae(dae.id, imported, dae.sourceVersion);
  assert.equal(body().Dispatchimportoffice.ReferenceNumber, "FR004310");
  const db = require("../src/lib/db.ts").getDatabase();
  db.prepare("UPDATE dae_field_visibility_rules SET origins = ? WHERE target = ?").run("[1]", "/SubmittedDraftOfEADESAD/Dispatchimportoffice");
  assert.equal(isFieldVisible("/SubmittedDraftOfEADESAD/Dispatchimportoffice", dae.source.document, getFieldVisibilityRules()), false);
  assert.equal(Object.hasOwn(body(), "Dispatchimportoffice"), false);
  assert.deepStrictEqual(store.getOrder(dae.orderId), original);
  console.log("Field visibility: persisted rules, EA/DE/export, origin dependency, hidden-value retention, JSON omissions and matching preview passed.");
} finally {
  require("../src/lib/db.ts").getDatabase().close();
  fs.rmSync(directory, { recursive: true, force: true });
}
