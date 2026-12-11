const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const admin = fs.readFileSync(path.join(__dirname, "..", "public", "admin.html"), "utf8");

test("localidades: seccion propia en el menu y pagina", () => {
  assert.ok(admin.includes('data-p="ciudades"'));
  assert.ok(admin.includes('id="pg-ciudades"'));
  assert.ok(admin.includes('ciudades: loadCiudades'));
  assert.ok(admin.includes('function loadCiudades()'));
});

test("localidades: listado con filtro por provincia y buscador", () => {
  assert.ok(admin.includes('function aplicarFiltrosCiudades()'));
  assert.ok(admin.includes('id=\'ciudProv\'') || admin.includes('id="ciudProv"') || admin.includes('id=\'ciudProv\''));
  assert.ok(admin.includes("aplicarFiltrosCiudades()"));
  assert.ok(admin.includes("data-prov="));
});

test("localidades: alta y edicion en pagina (no modal) contra /ciudades", () => {
  assert.ok(admin.includes('type === "ciudades"'));
  assert.ok(admin.includes('openForm("ciudades"') || admin.includes("openForm('ciudades'") || admin.includes('openForm(\\"ciudades\\"'));
  assert.ok(admin.includes('nombre de la localidad'));
  assert.ok(admin.includes('Código Postal'));
  assert.ok(admin.includes('Elegí la Provincia'));
  assert.ok(admin.includes('delItem(\\"ciudades\\"') || admin.includes("delItem('ciudades'"));
});
