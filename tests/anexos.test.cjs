const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const admin = fs.readFileSync(path.join(__dirname, "..", "public", "admin.html"), "utf8");

test("anexos: editor con Region -> Cabecera -> Filial en cascada y precarga", () => {
  assert.ok(admin.includes('sel("f_id_region","Región")'));
  assert.ok(admin.includes('sel("f_id_cabecera","Cabecera")'));
  assert.ok(admin.includes('sel("f_id_filial","Filial")'));
  assert.ok(admin.includes('api("/regiones")'));
  assert.ok(admin.includes('api("/cabeceras")'));
  assert.ok(admin.includes('api("/filiales")'));
  assert.ok(admin.includes('filialesDe(cabId)'));
  assert.ok(admin.includes('llenarCabeceras'));
  assert.ok(admin.includes('llenarFiliales'));
  assert.ok(admin.includes('selReg.onchange') && admin.includes('selCab.onchange'));
});

test("anexos: lista con filtros por region, cabecera, filial y provincia", () => {
  assert.ok(admin.includes("FILTROS_ANEXOS"));
  assert.ok(admin.includes("function aplicarFiltrosAnexos()"));
  assert.ok(admin.includes("id='anxReg'"));
  assert.ok(admin.includes("id='anxCab'"));
  assert.ok(admin.includes("id='anxFil'"));
  assert.ok(admin.includes("id='anxProv'"));
  assert.ok(admin.includes("data-reg="));
  assert.ok(admin.includes("data-cab="));
});
