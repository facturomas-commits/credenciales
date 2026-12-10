const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const admin = fs.readFileSync(path.join(__dirname, "..", "public", "admin.html"), "utf8");

test("listas: filtros combinables por provincia, cabecera, filial, cargo y responsable", () => {
  assert.ok(admin.includes('var FILTROS_LISTAS = { personas: {}, miembros: {}, obreros: {} }'));
  assert.ok(admin.includes('function listaFiltroSel('));
  assert.ok(admin.includes('function listaFiltrosBarra('));
  assert.ok(admin.includes('function aplicarFiltrosLista('));
  assert.ok(admin.includes('function defsFiltrosFilial('));
  assert.ok(admin.includes('["prov", "cab", "fil", "cargo", "resp"]'));
});

test("personas/miembros/obreros: barra de filtros y aplicacion", () => {
  for (const tipo of ["personas", "miembros", "obreros"]) {
    assert.ok(admin.includes('listaFiltrosBarra("' + tipo + '"') || admin.includes("listaFiltrosBarra('" + tipo + "'") || admin.includes('listaFiltrosBarra(type'), "barra " + tipo);
    assert.ok(admin.includes('aplicarFiltrosLista("' + tipo + '"') || admin.includes("aplicarFiltrosLista('" + tipo + "'") || admin.includes('aplicarFiltrosLista(type'), "aplicar " + tipo);
  }
  assert.ok(admin.includes("data-fila='1'"));
  for (const attr of ["data-prov=", "data-cab=", "data-fil=", "data-cargo=", "data-resp="]) {
    assert.ok(admin.includes(attr), attr);
  }
});

test("el buscador de las listas filtra junto con los selects", () => {
  assert.ok(admin.includes('aplicarFiltrosLista('));
  assert.ok(admin.includes("st.q"));
});
