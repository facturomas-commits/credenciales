const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const admin = fs.readFileSync(path.join(__dirname, "..", "public", "admin.html"), "utf8");

test("anexos: editor con Region -> Cabecera -> Filial en cascada y precarga", () => {
  assert.ok(admin.includes('sel("f_id_region","Región")'));
  assert.ok(admin.includes('sel("f_id_cabecera","Cabecera")'));
  assert.ok(admin.includes('sel("f_id_filial","Filial")'));
  const bloque = admin.slice(admin.indexOf('if (type === "anexos") {'), admin.indexOf('if (type === "miembros") {'));
  assert.ok(bloque.includes('api("/regiones")'));
  assert.ok(bloque.includes('api("/cabeceras")'));
  assert.ok(bloque.includes('api("/filiales")'));
  assert.ok(bloque.includes('filialesDe(cabId)'));
  assert.ok(bloque.includes('llenarCabeceras'));
  assert.ok(bloque.includes('llenarFiliales'));
  assert.ok(bloque.includes('formEl("f_id_filial").value') || bloque.includes('selFil.value'));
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
