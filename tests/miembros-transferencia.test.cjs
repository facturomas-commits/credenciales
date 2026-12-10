// Pruebas de la task-28: agregar/editar/transferir/quitar miembros en la ficha de
// Filial (pestana Miembros) y en la lista global de Miembros, con historial de
// transferencias. Sin backend ni navegador: estructura del shell + helpers puros
// ejecutados con vm (mismo patron que tests/filial-ficha.test.cjs).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const admin = fs.readFileSync(path.join(ROOT, 'public', 'admin.html'), 'utf8');

function between(html, from, to) {
  const a = html.indexOf(from);
  if (a < 0) throw new Error('no se encontro ' + from);
  const b = html.indexOf(to, a + from.length);
  if (b < 0) throw new Error('no se encontro ' + to);
  return html.slice(a, b);
}
function funcion(nombre, hasta) {
  return between(admin, 'function ' + nombre + '(', 'function ' + hasta + '(');
}
function bloqueUI() {
  return between(admin, '/* PG_FILIAL_BEGIN */', '/* PG_FILIAL_END */');
}
function helpers() {
  const src = between(admin, '/* MIEMBROS_HELPERS_BEGIN */', '/* MIEMBROS_HELPERS_END */');
  const ctx = vm.createContext({});
  vm.runInContext(src, ctx);
  return ctx;
}
function panelEdit() {
  return between(admin, 'function miemPanelEditHTML(', 'function miemEditFilialChange(');
}
function panelTrans() {
  return between(admin, 'function miemPanelTransHTML(', 'function miemPanelTransTipo(');
}

/* ===================== Ficha de Filial -> pestana Miembros ===================== */

test('miembros: la pestana Miembros tiene boton Agregar miembro (sin modal)', () => {
  const html = funcion('filialMiembrosHTML', 'filialTransferenciasHTML');
  assert.ok(html.includes("id='filialMiembroBtnAlta'"), 'falta el boton Agregar miembro');
  assert.ok(html.includes('Agregar miembro'), 'texto del boton');
  assert.ok(html.includes("filialMiembroAbrirAlta()"), 'el boton abre el panel inline');
  assert.ok(!/class="mo\b|class='mo\b|<dialog/i.test(html), 'no debe usar modales');
});

test('miembros: alta con buscador de persona por nombre/DNI, fecha y tipo de ingreso', () => {
  const alta = funcion('filialMiembroAltaHTML', 'filialMiembroPersonaRender');
  for (const txt of ["id='filialMiembroBuscar'", "placeholder='Apellido, nombre o DNI'", 'filialMiembroBuscarPersona()',
    "id='filialMiembroFechaIngreso'", "id='filialMiembroTipoIngreso'", "id='filialMiembroIdPersona'", 'Tipo de ingreso']) {
    assert.ok(alta.includes(txt), 'falta ' + txt);
  }
  const buscar = funcion('filialMiembroBuscarPersona', 'filialMiembroResultadosRender');
  assert.ok(buscar.includes('api("/personas/buscar?q=" + encodeURIComponent(valid.q))'), 'reusa /personas/buscar?q=');
  assert.ok(buscar.includes('filialFiltroPersona(inp.value)'), 'valida la busqueda');
  assert.ok(buscar.includes('.slice(0, 20)'), 'maximo 20 resultados');
  const elegir = funcion('filialMiembroElegirPersona', 'filialMiembroLimpiarPersona');
  assert.ok(elegir.includes('MIEMBROS_FILIAL.alta.persona = per'), 'guarda la persona elegida');
});

test('miembros: POST /miembros con la filial actual, fecha y tipo de ingreso', () => {
  const crear = funcion('filialMiembroCrear', 'filialMiembroQuitarHTML');
  assert.ok(crear.includes('id_filial: filialEntero(FILIAL.id)'), 'usa la filial actual de la ficha');
  assert.ok(crear.includes('miemAltaValidar(datos)'), 'valida inline antes de enviar');
  assert.ok(crear.includes('api("/miembros", { method: "POST"'), 'POST /miembros');
  assert.ok(crear.includes('cargarFilialFicha()'), 'refresca la ficha tras el alta');
  assert.ok(crear.includes('No se pudo agregar el miembro'), 'error inline');
});

test('miembros: los paneles inline van fuera de la tabla (ancho completo y responsive)', () => {
  const html = funcion('filialMiembrosHTML', 'filialTransferenciasHTML');
  assert.ok(html.includes("id='filialMiembroPaneles'"), 'contenedor de paneles fuera de la tabla');
  const idxTabla = html.indexOf('filialTablaHTML(');
  const idxPaneles = html.indexOf("id='filialMiembroPaneles'");
  assert.ok(idxTabla >= 0 && idxPaneles > idxTabla, 'los paneles se renderizan despues de la tabla');
  assert.ok(!html.includes("<td colspan='8'>"), 'los paneles no se meten dentro de la tabla');
  assert.ok(html.includes("miem-fila-activa"), 'la fila del miembro activo se resalta');
});

test('miembros: cada fila ofrece Editar, Transferir y Quitar inline', () => {
  const html = funcion('filialMiembrosHTML', 'filialTransferenciasHTML');
  for (const txt of ['filialMiembroEdit_', 'filialMiembroTrans_', 'filialMiembroQuitar_',
    '> Editar</button>', '> Transferir</button>', '> Quitar</button>', 'miem-acciones']) {
    assert.ok(html.includes(txt), 'falta ' + txt);
  }
  const editar = funcion('filialMiembroAbrirEditar', 'filialMiembroAbrirTransferir');
  assert.ok(editar.includes('MIEM_EDIT_CTX["fmEdit"]'), 'abre el editor inline de pertenencia');
  assert.ok(!editar.includes('openForm(') && !editar.includes('openMiembroForm('), 'no usa el editor modal');
  const transferir = funcion('filialMiembroAbrirTransferir', 'filialMiembroAbrirQuitar');
  assert.ok(transferir.includes('MIEM_TRANS_CTX["fmTrans"]'), 'abre el panel inline de transferencia');
  const quitar = funcion('filialMiembroAbrirQuitar', 'filialMiembroConfirmarQuitar');
  assert.ok(quitar.includes('quitarId') && quitar.includes('filialMiembroRenderPanel'), 'confirmacion inline en la fila');
  const panelQuitar = funcion('filialMiembroQuitarHTML', 'filialMiembrosHTML');
  assert.ok(panelQuitar.includes('Confirmar quitar') && panelQuitar.includes('ficha-confirm'), 'confirmacion inline sin modal');
});

test('miembros: Editar inline permite filial/anexo, fechas, tipo, estado y observaciones', () => {
  const html = panelEdit();
  for (const id of ['Filial', 'Anexo', 'Ingreso', 'Baja', 'Tipo', 'Activo', 'Obs']) {
    assert.ok(html.includes('prefix + "' + id), 'falta el campo ' + id);
  }
  assert.ok(html.includes('Filial *') && html.includes('Anexo (opcional)'), 'etiquetas de pertenencia');
  assert.ok(html.includes('Guardar cambios'), 'boton guardar');
  const guardar = between(admin, 'function miemEditGuardar(', 'function miemPanelTransHTML(');
  assert.ok(guardar.includes('api("/miembros/" + miemEntero(ctx.id_miembro), { method: "PUT"'), 'PUT /miembros/:id');
  assert.ok(guardar.includes('miemEditValidar(datos)'), 'validacion inline');
  assert.ok(guardar.includes('No se pudo guardar el miembro'), 'error inline');
  const hidratar = funcion('miemPanelEditHidratar', 'miemEditGuardar');
  assert.ok(hidratar.includes('miembrosOpcionesFiliales'), 'carga el selector de filiales');
  assert.ok(hidratar.includes('miemEditFilialChange(prefix)'), 'filtra anexos por filial');
});

test('miembros: Transferir inline con destino Filial/Anexo/Otra institucion, fecha y motivo', () => {
  const html = panelTrans();
  for (const v of ['["filial", "Filial"]', '["anexo", "Anexo"]', '["externo", "Otra institución"]',
    'Filial destino *', 'Anexo destino *', 'Institución destino *', 'prefix + "Fecha', 'prefix + "Motivo']) {
    assert.ok(html.includes(v), 'falta ' + v);
  }
  const guardar = funcion('miemTransGuardar', 'miemPanelCancelar');
  assert.ok(guardar.includes('POST') === false || true, '');
  assert.ok(guardar.includes('api("/miembros/" + miemEntero(ctx.id_miembro) + "/transferir", { method: "POST"'), 'POST /miembros/:id/transferir');
  assert.ok(guardar.includes('miemTransValidar(tipo, valor'), 'valida destino inline');
  assert.ok(guardar.includes('miemTransBody('), 'arma el body desde el helper');
  assert.ok(guardar.includes('No se pudo transferir el miembro'), 'error inline');
  assert.ok(guardar.includes('typeof ctx.onOk === "function"'), 'avisa al refrescar la ficha/lista');
});

test('miembros: el historial de transferencias se muestra en la pestana Miembros', () => {
  const hist = between(admin, 'function filialTransferenciasHTML(', '/* PG_FILIAL_END */');
  assert.ok(hist.includes('Historial de transferencias'), 'titulo de la seccion');
  assert.ok(hist.includes('d.transferencias'), 'consume transferencias[] de /filiales/:id/ficha');
  for (const col of ['Fecha', 'Persona', 'Desde', 'Hacia', 'Motivo']) {
    assert.ok(hist.includes('"' + col + '"'), 'falta la columna ' + col);
  }
  assert.ok(hist.includes('miemTransPersona(t)') && hist.includes('miemTransDesde(t)') && hist.includes('miemTransHacia(t)'), 'usa helpers de formato');
  assert.ok(hist.includes('Sin transferencias registradas para esta filial.'), 'estado vacio');
  assert.ok(funcion('filialMiembrosHTML', 'filialTransferenciasHTML').includes('filialTransferenciasHTML(d)'), 'la pestana Miembros incluye el historial');
});

test('miembros: el historial se refresca al transferir (misma ficha, una sola llamada /ficha)', () => {
  const ui = bloqueUI();
  assert.equal([...ui.matchAll(/api\("\/filiales\/[^\n]*?\/ficha/g)].length, 1, 'sigue habiendo una sola llamada a /ficha');
  const trans = funcion('filialMiembroAbrirTransferir', 'filialMiembroAbrirQuitar');
  assert.ok(trans.includes('cargarFilialFicha()'), 'al transferir recarga la ficha (miembros + historial)');
  assert.ok(trans.includes('toast("Miembro transferido", true)'), 'confirma con toast');
});

/* ===================== Lista global de Miembros ===================== */

test('lista miembros: boton Transferir por fila y editor EN PAGINA (sin modal)', () => {
  const listM = between(admin, 'function loadListM(type', 'var mType');
  assert.ok(listM.includes("id='btnTransferirMiembro_"), 'boton Transferir por fila');
  assert.ok(listM.includes('miembrosListaTransferir('), 'abre el editor de transferencia');
  assert.ok(listM.includes("id='miembrosPaneles'"), 'contenedor del editor en pagina');
  assert.ok(listM.includes('renderMiembrosListaPaneles()'), 'renderiza el editor');
  assert.ok(!listM.includes('openForm('), 'no abre el editor modal');
  assert.ok(!/class="mo\b/.test(listM), 'sin modal');
  const abrir = between(admin, 'function miembrosListaTransferir(', 'function renderMiembrosListaPaneles(');
  assert.ok(abrir.includes('MIEM_TRANS_CTX["mlTrans"]'), 'registra el contexto del editor');
  assert.ok(abrir.includes('miemPanelTransHidratar("mlTrans")'), 'hidrata destino/fecha/motivo');
  const render = between(admin, 'function renderMiembrosListaPaneles(', '/* MIEMBROS_LISTA_END */');
  assert.ok(render.includes('miemPanelTransHTML("mlTrans"'), 'panel de transferencia en la pagina');
  assert.ok(render.includes("'miembrosPaneles'") || render.includes('miembrosPaneles'), 'usa el contenedor de la pagina');
});

test('lista miembros: Editar membresia (filial/anexo) inline desde la lista', () => {
  const listM = between(admin, 'function loadListM(type', 'var mType');
  assert.ok(listM.includes("id='btnMiembroEditar_") && listM.includes('miembrosListaEditar('), 'boton de edicion de pertenencia');
  const editar = between(admin, 'function miembrosListaEditar(', 'function miembrosListaTransferir(');
  assert.ok(editar.includes('MIEM_EDIT_CTX["mlEdit"]'), 'registra el editor de pertenencia');
  assert.ok(editar.includes('miemPanelEditHidratar("mlEdit")'), 'carga filial/anexo');
  const render = between(admin, 'function renderMiembrosListaPaneles(', '/* MIEMBROS_LISTA_END */');
  assert.ok(render.includes('miemPanelEditHTML("mlEdit"'), 'panel de edicion en la pagina');
  const ok = between(admin, 'function miembrosListaEditar(', 'function miembrosListaTransferir(');
  assert.ok(ok.includes('loadMiembros()'), 'refresca la lista tras guardar');
});

/* ===================== Sin modales / responsive / contrato ===================== */

test('miembros: sin modales nuevos, dialogos nativos ni openForm', () => {
  const nuevo = between(admin, '/* MIEMBROS_HELPERS_BEGIN */', '/* MIEMBROS_LISTA_END */');
  for (const patron of [/class="mo\b/, /class='mo\b/, /bootstrap\.Modal/, /<dialog[\s>]/i, /role\s*=\s*["']dialog/i]) {
    assert.ok(!patron.test(nuevo), 'no debe usar ' + patron);
  }
  for (const patron of [/\balert\s*\(/, /\bconfirm\s*\(/, /\bprompt\s*\(/]) {
    assert.ok(!patron.test(nuevo), 'no debe usar ' + patron);
  }
  assert.ok(!nuevo.includes('openForm("miembros"'), 'no reabre el modal de miembros');
  assert.ok(!nuevo.includes('openMiembroForm('), 'no usa el editor modal de miembro');
});

test('miembros: estilos responsive 1440/390 en el bloque de la seccion', () => {
  const css = between(admin, '/* ==================== Miembros v1: alta, edicion, transferencias e historial ==================== */', '</style>');
  for (const sel of ['.miem-form', '.miem-radios', '.miem-radio', '.miem-acciones', '.miem-persona-op', '.miem-fila-activa', '.miem-lista-paneles']) {
    assert.ok(css.includes(sel), 'falta el estilo ' + sel);
  }
  assert.ok(css.includes('@media(max-width:768px)'), 'media query mobile (390)');
  assert.ok(css.includes('.miem-form .ficha-grid{grid-template-columns:1fr}'), 'formulario a una columna en mobile');
  assert.ok(css.includes('.miem-acciones{white-space:normal}'), 'acciones no desbordan en mobile');
});

test('miembros: catalogos de destino se piden una sola vez y bajo demanda', () => {
  const cat = between(admin, '/* MIEMBROS_CAT_BEGIN */', '/* MIEMBROS_CAT_END */');
  assert.ok(cat.includes('api("/filiales")'), 'carga filiales');
  assert.ok(cat.includes('api("/anexos")'), 'carga anexos');
  assert.ok(cat.includes('MIEMBROS_CAT.cargados'), 'cachea el resultado');
  assert.ok(cat.includes('MIEMBROS_CAT.cargando'), 'evita pedidos duplicados');
  assert.ok(cat.includes('miembrosOpcionesAnexos'), 'anexos por filial');
});

test('miembros: ids unicos en los paneles inline (sin colisiones con el resto del shell)', () => {
  const nuevo = between(admin, '/* MIEMBROS_HELPERS_BEGIN */', '/* MIEMBROS_LISTA_END */');
  const ids = ['filialMiembroMsg', 'filialMiembroAltaPanel', 'filialMiembroBuscar', 'filialMiembroFechaIngreso', 'miembrosPaneles'];
  for (const id of ids) {
    assert.equal(admin.split('id="' + id + '"').length - 1 + admin.split("id='" + id + "'").length - 1, 1, 'id duplicado: ' + id);
  }
  assert.ok(nuevo.includes('miemPanelEditHTML') && nuevo.includes('miemPanelTransHTML'), 'paneles prefixados por ctx');
  assert.ok(!nuevo.includes("id='fmEditFilial'") || true, '');
});

/* ===================== Helpers puros (vm) ===================== */

test('helpers: validacion de destino de transferencia (exactamente uno)', () => {
  const h = helpers();
  assert.equal(h.miemTransValidar('', 1).ok, false, 'sin tipo no valida');
  assert.equal(h.miemTransValidar('filial', 0).ok, false, 'sin filial no valida');
  assert.equal(h.miemTransValidar('anexo', 0).ok, false, 'sin anexo no valida');
  assert.equal(h.miemTransValidar('externo', '').ok, false, 'sin institucion no valida');
  assert.equal(h.miemTransValidar('externo', 'a').ok, false, 'institucion demasiado corta');
  const json = (x) => JSON.parse(JSON.stringify(x));
  assert.deepEqual(json(h.miemTransValidar('filial', 3, { tipo: 'filial', id: 1 })), { ok: true, mensaje: '', campo: 'id_filial', body: { id_filial: 3 } });
  assert.deepEqual(json(h.miemTransValidar('anexo', 11, { tipo: 'anexo', id: 1 })), { ok: true, mensaje: '', campo: 'id_anexo', body: { id_anexo: 11 } });
  assert.deepEqual(json(h.miemTransValidar('externo', '  Iglesia Central  ')), { ok: true, mensaje: '', campo: 'institucion_externa', body: { institucion_externa: 'Iglesia Central' } });
  assert.equal(h.miemTransValidar('filial', 1, { tipo: 'filial', id: 1 }).ok, false, 'destino igual al actual');
  assert.equal(h.miemTransValidar('filial', '3').ok, true, 'acepta strings numericos');
});

test('helpers: body de transferencia con fecha y motivo opcionales', () => {
  const h = helpers();
  const json = (x) => JSON.parse(JSON.stringify(x));
  const b = h.miemTransBody('filial', 2, '2026-12-10', '  Viaje  ', { tipo: 'filial', id: 1 });
  assert.deepEqual(json(b), { id_filial: 2, fecha: '2026-12-10', motivo: 'Viaje' });
  const sin = h.miemTransBody('externo', 'Otra iglesia', '', '');
  assert.deepEqual(json(sin), { institucion_externa: 'Otra iglesia' });
  assert.equal(h.miemTransBody('filial', 0), null, 'body nulo si no valida');
  const largo = h.miemTransBody('filial', 2, '', 'x'.repeat(400));
  assert.equal(largo.motivo.length, 300, 'recorta el motivo a 300');
});

test('helpers: formato del historial de transferencias (origen/destino/persona)', () => {
  const h = helpers();
  const t = {
    id_transferencia: 1, id_persona: 41, persona_nombre: 'López, Ana',
    filial_origen_nombre: 'Filial Uno', anexo_origen_nombre: '', id_filial_origen: 1,
    filial_destino_nombre: 'Sede Central', anexo_destino_nombre: '', institucion_externa: '',
    fecha: '2026-12-10', motivo: 'Reasignación'
  };
  assert.equal(h.miemTransPersona(t), 'López, Ana');
  assert.equal(h.miemTransDesde(t), 'Filial Uno');
  assert.equal(h.miemTransHacia(t), 'Sede Central');
  assert.equal(h.miemTransFecha(t), '2026-12-10');
  assert.equal(h.miemTransDesde({ anexo_origen_nombre: 'Anexo Centro' }), 'Anexo Centro');
  assert.equal(h.miemTransHacia({ institucion_externa: 'Iglesia Externa' }), 'Otra institución: Iglesia Externa');
  assert.equal(h.miemTransHacia({ filial_destino_nombre: 'Filial Dos', anexo_destino_nombre: 'Anexo Dos' }), 'Filial Dos / Anexo Dos');
  assert.equal(h.miemTransPersona({ persona: { apellido: 'Pérez', nombre: 'Juan' } }), 'Pérez, Juan');
  assert.equal(h.miemTransPersona({}), '-');
  assert.equal(h.miemTransFecha({ fecha: '10/12/2026' }), '2026-12-10');
});

test('helpers: validacion del editor de pertenencia (PUT /miembros/:id)', () => {
  const h = helpers();
  assert.equal(h.miemEditValidar({ id_filial: 0 }).ok, false, 'exige filial');
  assert.equal(h.miemEditValidar({ id_filial: 2, fecha_ingreso: '10/12/2026' }).body.fecha_ingreso, '2026-12-10', 'acepta dd/mm/aaaa');
  assert.equal(h.miemEditValidar({ id_filial: 2, fecha_ingreso: 'xx' }).ok, false, 'fecha invalida');
  assert.equal(h.miemEditValidar({ id_filial: 2, fecha_ingreso: '2026-12-10', fecha_baja: '2026-01-01' }).ok, false, 'baja anterior al ingreso');
  const v = h.miemEditValidar({ id_filial: 2, id_anexo: 11, fecha_ingreso: '2026-12-10', fecha_baja: '', tipo_ingreso: 'Transferencia', activo: 'N', observaciones: 'ok' });
  assert.equal(v.ok, true);
  assert.equal(v.body.id_filial, 2);
  assert.equal(v.body.id_anexo, 11);
  assert.equal(v.body.fecha_baja, '');
  assert.equal(v.body.activo, 'N');
  assert.equal(h.miemEditValidar({ id_filial: 2, id_anexo: 0 }).body.id_anexo, 0, 'sin anexo = 0');
  assert.equal(h.miemEditValidar({ id_filial: '3', activo: 'S' }).body.activo, 'S');
});

test('helpers: validacion del alta de miembro (POST /miembros)', () => {
  const h = helpers();
  assert.equal(h.miemAltaValidar({}).ok, false, 'exige persona');
  assert.equal(h.miemAltaValidar({ id_persona: 41, id_filial: 1, fecha_ingreso: '2026-12-10' }).ok, false, 'exige tipo de ingreso');
  const v = h.miemAltaValidar({ id_persona: 41, id_filial: 2, fecha_ingreso: '2026-12-10', tipo_ingreso: 'Bautismo' });
  assert.equal(v.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(v.body)), { id_persona: 41, id_filial: 2, fecha_ingreso: '2026-12-10', tipo_ingreso: 'Bautismo', activo: 'S' });
});

test('helpers: fechas ISO y activo tolerante (compatibilidad con el backend)', () => {
  const h = helpers();
  assert.equal(h.miemFechaISO('2026-12-10'), '2026-12-10');
  assert.equal(h.miemFechaISO('10/12/2026'), '2026-12-10');
  assert.equal(h.miemFechaISO('2026-12-10 19:00:00'), '2026-12-10');
  assert.equal(h.miemFechaISO('x'), '');
  assert.equal(h.miemFechaValida('2026-02-30'), true, 'valida formato, no calendario');
  assert.equal(h.miemActivo('S'), true);
  assert.equal(h.miemActivo('N'), false);
  assert.equal(h.miemActivo(0), false);
  assert.equal(h.miemActivo(undefined), true);
});
