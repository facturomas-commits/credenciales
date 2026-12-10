const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const html = fs.readFileSync(path.join(__dirname, "..", "public", "admin.html"), "utf8");

test("cabeceras: la region es un select (no un ID numerico a mano)", () => {
  assert.match(html, /sel\("f_id_region","Región"\)/);
  assert.doesNotMatch(html, /inp\("f_id_region","ID Region"\)/);
});

test("cabeceras: carga el catalogo /regiones", () => {
  assert.match(html, /loadSelect\("f_id_region", "\/regiones", "id_region", "nombre"/);
});

test("cabeceras: autoselecciona la region segun la provincia", () => {
  assert.match(html, /REGION_POR_PROVINCIA/);
  assert.match(html, /"chaco": 3/);
  assert.match(html, /"misiones": 3/);
});

test("cabeceras: valida nombre y region antes de guardar", () => {
  assert.match(html, /Elegí la Región/);
  assert.match(html, /Ingresá el nombre de la cabecera/);
});

test("saveModal envia los campos id_* como numeros", () => {
  assert.match(html, /\/\^id_\//);
  assert.match(html, /isFinite\(numV\)/);
});
