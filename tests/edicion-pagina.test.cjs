const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const admin = fs.readFileSync(path.join(__dirname, "..", "public", "admin.html"), "utf8");
const cred = fs.readFileSync(path.join(__dirname, "..", "public", "credenciales.html"), "utf8");

test("admin: la edicion es una pagina (pg-editor), no un modal", () => {
  assert.match(admin, /<div class="page" id="pg-editor">/);
  assert.doesNotMatch(admin, /<div class="mo" id="modal">/);
  assert.match(admin, /function mostrarEditor\(\)/);
  assert.match(admin, /function closeModal\(\)/);
});

test("admin: openForm y alta de miembro abren la pagina de edicion", () => {
  assert.match(admin, /\$\("mFooter"\)\.style\.display = "";\r?\n  mostrarEditor\(\);/);
  assert.doesNotMatch(admin, /\$\("modal"\)/);
});

test("admin: guardar/cancelar no deja el contenido en blanco (goPage con fallback)", () => {
  assert.match(admin, /window\._ultimaLista/);
  assert.match(admin, /if \(!pg\) pg = window\._ultimaLista \|\| "dashboard";/);
  assert.match(admin, /goPage\(dest\);/);
});

test("admin: filiales tiene filtros por provincia/cabecera/region/localidad/responsable", () => {
  for (const id of ["ffProv", "ffCab", "ffReg", "ffLoc", "ffResp"]) {
    assert.match(admin, new RegExp('filtroSelFil\\("' + id + '"'));
  }
  assert.match(admin, /function aplicarFiltrosFiliales\(\)/);
  assert.match(admin, /data-prov=/);
  assert.match(admin, /data-resp=/);
});

test("credenciales: Editar Datos y Nueva persona abren la ficha, no el modal", () => {
  assert.match(cred, /function irAFichaPersona\(id\)/);
  assert.match(cred, /if \(idP > 0\) \{ irAFichaPersona\(idP\); return; \}/);
  assert.match(cred, /function nuevaPersona\(\)\{\s*\r?\n  irAFichaPersona\(0\); return;/);
});

test("admin: titulos singulares correctos (Editar Filial, Nueva Cabecera)", () => {
  assert.match(admin, /filiales: \{ s: "Filial", f: true \}/);
  assert.match(admin, /cabeceras: \{ s: "Cabecera", f: true \}/);
  assert.doesNotMatch(admin, /"Editar " \+ \(type === "personas"/);
});

test("filiales: la edicion incluye Localidad/Ciudad con sugerencias de la provincia", () => {
  assert.match(admin, /id='f_localidad'/);
  assert.match(admin, /ciudadesFilial/);
  assert.match(admin, /api\("\/provincias\/" \+ pid \+ "\/ciudades"\)/);
});

test("editor: guard de cambios inline y volver a la lista/ficha", () => {
  assert.match(admin, /id="editorGuard"/);
  assert.match(admin, /function editorMostrarGuard\(/);
  assert.match(admin, /function editorGuardDescartar\(/);
  assert.match(admin, /if \(pg && paginaActiva\(\) === "editor" && editorDirty\)/);
  assert.match(admin, /window\._volverFilial/);
});

test("filial: Editar precarga cabecera/provincia/localidad y Agregar responsable", () => {
  assert.match(admin, /Promise\.all\(\[pCabFil, pProvFil, respApi\("filiales", id\)\]\)/);
  assert.match(admin, /function filialAgregarResponsable\(\)/);
  assert.match(admin, /openForm\("resp-filial", null, \{ id_filial: FILIAL\.id \}\)/);
  assert.match(admin, /Agregar responsable/);
});

test("sesion persistente: restaura al recargar, expira y limpia al salir", () => {
  assert.match(admin, /var SESSION_KEY = "teadem_sesion_v1"/);
  assert.match(admin, /function guardarSesion\(\)/);
  assert.match(admin, /function leerSesion\(\)/);
  assert.match(admin, /function restaurarSesion\(\)/);
  assert.match(admin, /function limpiarSesion\(\)/);
  assert.match(admin, /try \{ restaurarSesion\(\); \}/);
  assert.match(admin, /guardarSesion\(\);\r?\n      (entrarApp\(\)|\$\("lp"\))/);
  assert.match(admin, /function doLogout\(\) \{\r?\n  limpiarSesion\(\);/);
});

test("navegacion: cada pantalla abre arriba (sin cabecera escondida)", () => {
  assert.match(admin, /try \{ window\.scrollTo\(0, 0\); \} catch \(e\) \{\}/);
});
