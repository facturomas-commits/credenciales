const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const admin = fs.readFileSync(path.join(__dirname, "..", "public", "admin.html"), "utf8");

test("listado de credenciales: seccion propia en el menu y pagina", () => {
  assert.ok(admin.includes('data-p="listado-cred"'));
  assert.ok(admin.includes('id="pg-listado-cred"'));
  assert.ok(admin.includes('"listado-cred": loadListadoCred'));
  assert.ok(admin.includes('function loadListadoCred()'));
});

test("listado: filtros por provincia, cabecera, filial, cargo, responsable, estado y obrero", () => {
  assert.ok(admin.includes('CRED_LISTADO'));
  assert.ok(admin.includes("data-filtro="));
  assert.ok(admin.includes('"cab", "Cabecera"'));
  assert.ok(admin.includes('"fil", "Filial"'));
  assert.ok(admin.includes('"cargo", "Cargo / Ministerio"'));
  assert.ok(admin.includes('"resp", "Responsable"'));
  assert.ok(admin.includes('"estado", "Estado credencial"'));
  assert.ok(admin.includes('"obrero", "Obrero"'));
  assert.ok(admin.includes('function credListadoAplicar()'));
});

test("listado: impresion/PDF y exportacion CSV", () => {
  assert.ok(admin.includes('function imprimirListadoCred()'));
  assert.ok(admin.includes('window.print()'));
  assert.ok(admin.includes('@media print'));
  assert.ok(admin.includes('.sidebar, .sb, .navbar, .bread, .navbar-actions, .no-print, #toast { display: none !important; }'));
  assert.ok(admin.includes('#listadoCredPrintHead'));
  assert.ok(admin.includes('function exportarListadoCredCSV()'));
  assert.ok(admin.includes('Imprimir / PDF'));
});

test("listado: modos credenciales / personas / obreros", () => {
  assert.ok(admin.includes('value="credenciales"'));
  assert.ok(admin.includes('value="personas"'));
  assert.ok(admin.includes('value="obreros"'));
  assert.ok(admin.includes('function cambiarModoListadoCred('));
  assert.ok(admin.includes('credenciales: credRows'));
  assert.ok(admin.includes('personas: perRows'));
  assert.ok(admin.includes('obreros: obRows'));
});
