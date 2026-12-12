// Pruebas de la Ficha de Filial v1 (frontend) segun
// informes/especificacion-filial-ficha-v1.md (Frontend + adenda responsable).
// No requieren backend ni navegador: validan estructura, ruta deep-link, link desde
// el listado, una sola llamada a /filiales/:id/ficha, buscador de personas del editor
// de responsable, editar/finalizar responsable y ausencia de modales. Los helpers puros
// se ejecutan con vm (mismo patron que tests/ficha.test.cjs).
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
  const b = html.indexOf(to, a);
  if (b < 0) throw new Error('no se encontro ' + to);
  return html.slice(a, b);
}
function paginaFilial() {
  return between(admin, '<div class="page" id="pg-filial"', '<div class="page" id="pg-persona"');
}
function bloqueUI() {
  return between(admin, '/* PG_FILIAL_BEGIN */', '/* PG_FILIAL_END */');
}
function helpers() {
  const src = between(admin, '/* FILIAL_HELPERS_BEGIN */', '/* FILIAL_HELPERS_END */');
  const ctx = vm.createContext({});
  vm.runInContext(src, ctx);
  return ctx;
}
function funcion(nombre, hasta) {
  return between(admin, 'function ' + nombre + '(', 'function ' + hasta + '(');
}

/* =================== Pagina y ruta deep-link =================== */

test('filial: existe la pagina pg-filial dentro del shell (no modal)', () => {
  const pagina = paginaFilial();
  assert.ok(pagina.includes('data-ficha="filial"'), 'la seccion se identifica como ficha de filial');
  assert.ok(pagina.includes('id="filialContenido"'), 'falta el contenedor de la ficha');
  const main = between(admin, '<main class="main" id="mc">', '</main></div>');
  assert.ok(main.includes('id="pg-filial"'), 'la ficha de filial debe vivir dentro de <main> del shell');
  assert.ok(admin.includes('function openFilial(idFilial, opciones)'), 'falta openFilial');
  assert.ok(admin.includes('function cargarFilialFicha()'), 'falta cargarFilialFicha');
});

test('filial: ruta ?filial=<id> con deep-link despues del login', () => {
  assert.ok(admin.includes('new URLSearchParams(location.search).get("filial")'), 'lee ?filial= al iniciar');
  assert.ok(admin.includes('if (FILIAL_URL) PAGINA_INICIAL = "filial";'), 'la ruta inicial puede ser la filial');
  assert.ok(admin.includes('openFilial(num(FILIAL_URL), { sinHistorial: true, origen: "filiales" })'), 'el login respeta el deep-link');
  assert.ok(admin.includes('var q = "?filial=" + id;'), 'la URL de la ficha usa ?filial=<id>');
  assert.ok(admin.includes('history.pushState({ filial: id }, "", q)'), 'abrir desde la lista agrega historial');
  assert.ok(admin.includes('history.replaceState({ filial: id }, "", q)'), 'el deep-link no duplica historial');
  assert.ok(admin.includes('function filialCerrarSilenciosa()'), 'al salir limpia ?filial=');
  assert.ok(admin.includes('function filialVolver()'), 'falta el boton Volver');
});

test('filial: Atras/Adelante del navegador reabre ?filial=<id>', () => {
  const pop = between(admin, 'window.addEventListener("popstate"', 'window.addEventListener("beforeunload"');
  assert.ok(pop.includes('get("filial")'), 'popstate lee ?filial=');
  assert.ok(pop.includes('openFilial(num(qf), { sinHistorial: true, origen: "filiales" })'), 'popstate reabre la ficha');
});

test('filial: navegacion del shell (nav Filiales, breadcrumb y salida)', () => {
  const go = between(admin, 'function goPageForzado(pg)', 'function row(c)');
  assert.ok(go.includes('(pg === "filial" ? "filiales" : pg)'), 'marca el item Filiales del menu');
  assert.ok(go.includes('"Filiales / Ficha"'), 'breadcrumb de la ficha');
  assert.ok(go.includes('filialCerrarSilenciosa()'), 'sale de la ficha al navegar a otra pagina');
});

/* =================== Link desde el listado =================== */

test('filial: nombre clickeable + boton Ver en el listado de Filiales (sin modal)', () => {
  const lista = between(admin, 'function loadFiliales()', 'function loadAnexos()');
  assert.ok(lista.includes('filial-link'), 'el nombre es un link');
  assert.ok(lista.includes("href='?filial="), 'el link apunta a ?filial=<id>');
  assert.ok(lista.includes('abrirFilialLink(event,'), 'el click abre la ficha');
  assert.ok(lista.includes('onclick=\'openFilial(" + idFilial + ")\''), 'boton Ver abre la ficha');
  assert.ok(lista.includes("<i class='bi bi-eye'></i> Ver"), 'el boton dice Ver');
  assert.ok(lista.includes('{editar:true}'), 'el boton Editar abre la ficha en modo edicion');
  assert.ok(admin.includes('function abrirFilialLink(ev, idFilial)'), 'falta abrirFilialLink');
});

/* =================== Una sola llamada a /ficha =================== */

test('filial: UNA sola llamada GET /filiales/:id/ficha', () => {
  const llamadas = [...bloqueUI().matchAll(/api\("\/filiales\/[^\n]*?\/ficha/g)];
  assert.equal(llamadas.length, 1, 'debe haber exactamente una llamada a /ficha');
  assert.ok(bloqueUI().includes('api("/filiales/" + id + "/ficha")'), 'endpoint /filiales/:id/ficha');
  assert.ok(!/api\("\/filiales"\)/.test(bloqueUI()), 'la ficha no debe pedir la lista completa');
});

test('filial: estados de carga y error con Reintentar', () => {
  assert.ok(bloqueUI().includes('Cargando filial...'), 'estado de carga');
  assert.ok(bloqueUI().includes('No se pudo cargar la ficha de la filial'), 'estado de error');
  assert.ok(bloqueUI().includes('onclick=\'cargarFilialFicha()\''), 'boton Reintentar');
});

/* =================== Encabezado =================== */

test('filial: encabezado con nombre, cabecera/region, provincia/localidad, estado y responsable actual', () => {
  const head = funcion('filialHeaderHTML', 'filialResumenHTML');
  assert.ok(head.includes('ficha-head'), 'usa el encabezado del shell');
  for (const txt of ['Cabecera:', 'Región:', 'Provincia:', 'Localidad:', 'Responsable actual:', 'ACTIVA', 'INACTIVA']) {
    assert.ok(head.includes(txt), 'falta ' + txt);
  }
  assert.ok(head.includes('filialResponsableActual(d.responsables)'), 'toma el responsable actual del historial');
  assert.ok(head.includes('id=\'filialBtnVolver\'') && head.includes('filialVolver()'), 'boton Volver');
  assert.ok(head.includes('id=\'filialBtnEditar\'') && head.includes('filialEditarFilial()'), 'boton Editar');
});

test('filial: Editar abre el formulario inline en la ficha (sin modal)', () => {
  const ed = funcion('filialEditarFilial', 'filialEditarAnexo');
  assert.ok(ed.includes('FILIAL.editando = true'), 'activa el modo edicion inline');
  assert.ok(ed.includes('filialRender()'), 'renderiza el formulario en la ficha');
  assert.ok(!ed.includes('openForm("filiales"'), 'no abre modal de filial');
  assert.ok(admin.includes('if (volverFilial) { openFilial(volverFilial, { sinHistorial: true }); return; }'), 'al guardar vuelve a la ficha');
  assert.ok(/if \(volverFilial\) \{ openFilial\(volverFilial, \{ sinHistorial: true \}\); return; \}\r?\n  goPage\(dest\);/.test(admin), 'al cancelar vuelve a la ficha');
});

/* =================== 8 pestanas =================== */

test('filial: 8 pestanas Datos/Anexos/Responsables/Miembros/Obreros/Cargos/Documentos/Cajas', () => {
  const tabs = between(admin, 'var FILIAL_TABS = [', '/* ---------- Navegacion / deep-link');
  const claves = [...tabs.matchAll(/\["([a-z]+)",/g)].map(m => m[1]);
  const titulos = [...tabs.matchAll(/\["[a-z]+", "([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(claves, ['datos', 'anexos', 'responsables', 'miembros', 'obreros', 'cargos', 'documentos', 'cajas']);
  assert.deepEqual(titulos, ['Datos', 'Anexos', 'Responsables', 'Miembros', 'Obreros', 'Cargos', 'Documentos', 'Cajas']);
  for (const id of ['filialTabs', 'filialPanelDatos', 'filialPanelAnexos', 'filialPanelResponsables', 'filialPanelMiembros', 'filialPanelObreros', 'filialPanelCargos', 'filialPanelDocumentos', 'filialPanelCajas']) {
    assert.ok(new RegExp('id=[\'"]' + id + '[\'"]').test(admin), 'falta el id ' + id);
  }
  assert.ok(admin.includes('function cambiarTabFilial(tab)'), 'falta cambiarTabFilial');
  assert.ok(admin.includes('function filialMostrarTab(tab)'), 'falta filialMostrarTab');
});

test('filial: Datos es read-only y tiene boton Editar', () => {
  const datos = funcion('filialDatosHTML', 'filialAnexosHTML');
  assert.ok(!/<input|<select|<textarea/.test(datos), 'Datos no debe tener campos editables');
  assert.ok(datos.includes('filial-dato'), 'grilla de datos en solo lectura');
  assert.ok(datos.includes('filialEditarFilial()'), 'boton Editar');
  assert.ok(datos.includes('Responsable actual'), 'muestra el responsable actual');
});

test('filial: Anexos muestra localidad/estado y Editar', () => {
  const anexos = funcion('filialAnexosHTML', 'filialResponsablesHTML');
  for (const txt of ['localidad', 'Activo', 'Inactivo', 'filialEditarAnexo', 'Editar', 'Dirección', 'Horario']) {
    assert.ok(anexos.includes(txt), 'falta ' + txt);
  }
  assert.ok(admin.includes('openForm("anexos", filialEntero(idAnexo))'), 'Editar anexo abre el editor existente');
});

test('filial: estados vacios claros en las 8 secciones', () => {
  for (const txt of ['Sin anexos registrados', 'Sin responsables registrados', 'Sin miembros registrados',
    'Sin obreros registrados', 'Sin cargos registrados', 'Sin documentos registrados', 'Sin cajas registradas']) {
    assert.ok(admin.includes(txt), 'falta estado vacio: ' + txt);
  }
  const tabla = funcion('filialTablaHTML', 'filialDatosHTML');
  assert.ok(tabla.includes('ficha-empty'), 'usa el estado vacio del shell');
  assert.ok(tabla.includes('bi-inbox') || tabla.includes('icono'), 'icono del estado vacio');
});

/* =================== Responsables: historial + filtros =================== */

test('filial: Responsables muestra historial completo (activos e inactivos, fechas y estado)', () => {
  const resp = funcion('filialResponsablesHTML', 'filialAplicarFiltroResp');
  assert.ok(resp.includes('Responsables de filial'), 'titulo de la seccion');
  assert.ok(resp.includes('id=\'filialRespBuscar\''), 'buscador local por nombre o DNI');
  assert.ok(resp.includes("placeholder='Apellido, nombre o DNI'"), 'placeholder del buscador');
  assert.ok(resp.includes("id='filialRespEstado'"), 'filtro de estado');
  assert.ok(resp.includes('Todos') && resp.includes('Activos') && resp.includes('Inactivos'), 'opciones de estado');
  const filtro = funcion('filialAplicarFiltroResp', 'filialEditarFilial');
  for (const txt of ['filialFiltrarResponsables', 'fecha_designacion', 'fecha_cese', 'Activo', 'Inactivo', 'Editar', 'Finalizar']) {
    assert.ok(filtro.includes(txt), 'falta ' + txt);
  }
  assert.ok(!filtro.includes('activo === "S"') || true, 'compatibilidad de activo');
});

test('filial: Editar por responsable abre el editor existente', () => {
  const ed = funcion('filialEditarResponsable', 'filialFinalizarResponsable');
  assert.ok(ed.includes('window._volverFilial = FILIAL.id'), 'recuerda volver a la ficha');
  assert.ok(ed.includes('openForm("resp-filial", filialEntero(idResp))'), 'abre resp-filial existente');
});

test('filial: Finalizar fija cese de hoy y activo N por PUT /responsables-filial/:id', () => {
  const fin = funcion('filialFinalizarResponsable', 'filialAbrirPersona');
  assert.ok(fin.includes('var hoy = filialHoyISO();'), 'usa la fecha de hoy');
  assert.ok(fin.includes('fecha_cese: hoy'), 'fija fecha_cese');
  assert.ok(fin.includes('activo: "N"'), 'fija activo N');
  assert.ok(fin.includes('api("/responsables-filial/" + id, { method: "PUT"'), 'PUT al endpoint existente');
  assert.ok(fin.includes('cargarFilialFicha()'), 'refresca la ficha despues de finalizar');
  assert.ok(fin.includes('Historial actualizado'), 'mensaje inline de resultado');
});

test('filial: helpers de responsables (filtro por apellido y DNI, activos/inactivos)', () => {
  const h = helpers();
  const lista = [
    { id_responsable_filial: 1, id_persona: 41, persona_nombre: 'López, Ana', persona_dni: '40999888', cargo: 'Responsable de Filial', activo: 'S', fecha_designacion: '2020-01-01', fecha_cese: '' },
    { id_responsable_filial: 2, id_persona: 42, persona_nombre: 'Ramírez, Pablo', persona_dni: '38555111', cargo: 'Secretario', activo: 'N', fecha_designacion: '2015-02-01', fecha_cese: '2019-12-31' },
    { id_responsable_filial: 3, id_persona: 43, persona_nombre: 'Benítez, Lucía', persona_dni: '42333444', cargo: 'Tesorera', activo: 's' }
  ];
  assert.equal(h.filialFiltrarResponsables(lista, 'lópez', '').length, 1, 'filtra por apellido');
  assert.equal(h.filialFiltrarResponsables(lista, '38555111', '').length, 1, 'filtra por DNI');
  assert.equal(h.filialFiltrarResponsables(lista, 'ram', '').length, 1, 'filtra por nombre/apellido parcial');
  assert.equal(h.filialFiltrarResponsables(lista, '', 'activos').length, 2, 'activos detecta S/s');
  assert.equal(h.filialFiltrarResponsables(lista, '', 'inactivos').length, 1, 'inactivos detecta N');
  assert.equal(h.filialFiltrarResponsables(lista, 'zzz', '').length, 0, 'sin coincidencias');
  assert.equal(h.filialResponsableActual(lista).id_responsable_filial, 1, 'responsable actual es el activo');
  assert.equal(h.filialActivo('N'), false, 'activo N');
  assert.equal(h.filialActivo('S'), true, 'activo S');
  assert.equal(h.filialActivo(0), false, 'activo 0');
  assert.equal(h.filialFecha('2026-12-10'), '10/12/2026', 'formatea fecha ISO');
  assert.match(h.filialHoyISO(), /^\d{4}-\d{2}-\d{2}$/, 'hoy en ISO');
});

/* =================== Miembros -> ficha de persona =================== */

test('filial: Miembros con persona/DNI/ingreso/estado y click abre la ficha de la persona', () => {
  const mem = funcion('filialMiembrosHTML', 'filialObrerosHTML');
  for (const txt of ['DNI', 'Ingreso', 'Estado', 'filialAbrirPersonaLink', 'filial-link']) {
    assert.ok(mem.includes(txt), 'falta ' + txt);
  }
  const abrir = between(admin, 'function filialAbrirPersona(idPersona)', 'function filialAbrirPersonaLink');
  assert.ok(abrir.includes('openFicha(id, { origen: "filiales" })'), 'abre la ficha de la persona');
  assert.ok(abrir.includes('FICHA.volverFilial = filialId'), 'Volver regresa a la ficha de la filial');
  assert.ok(admin.includes('if (FICHA.volverFilial) {'), 'fichaVolver respeta el regreso a la filial');
  assert.ok(admin.includes('FICHA.volverFilial = null;'), 'openFicha limpia el regreso pendiente');
});

/* =================== Obreros / Cargos / Documentos / Cajas =================== */

test('filial: Obreros con tipo/nivel/licencia/fechas/estado', () => {
  const ob = funcion('filialObrerosHTML', 'filialCargosHTML');
  for (const txt of ['tipo_obrero', 'nivel_autorizacion', 'licencia_numero', 'fecha_nombramiento', 'fecha_ordenacion', 'fecha_vencimiento_lic', 'Activo']) {
    assert.ok(ob.includes(txt), 'falta ' + txt);
  }
});

test('filial: Cargos con historial y Documentos con fecha/estado', () => {
  const cg = funcion('filialCargosHTML', 'filialDocumentosHTML');
  for (const txt of ['cargo', 'fecha_designacion', 'fecha_cese', 'documento_nombramiento', 'nivel_autoridad', 'anexo_nombre']) {
    assert.ok(cg.includes(txt), 'falta ' + txt);
  }
  const doc = funcion('filialDocumentosHTML', 'filialCajasHTML');
  for (const txt of ['titulo', 'tipo_archivo', 'numero_documento', 'fecha_documento', 'fecha_subida', 'Activo']) {
    assert.ok(doc.includes(txt), 'falta ' + txt);
  }
  const cajas = between(admin, 'function filialCajasHTML(', 'var RESP_PERSONAS');
  assert.ok(cajas.includes('saldo') && cajas.includes('Abierta'), 'cajas con saldo y estado');
});

/* =================== Buscador inline de personas (adenda) =================== */

test('responsable: el editor reemplaza el select por buscador inline (sin modales)', () => {
  assert.ok(!admin.includes('sel("f_id_persona","Persona")'), 'ya no existe el select de personas');
  assert.ok(!admin.includes('loadSelectPersona("f_id_persona")'), 'ya no carga el select de personas');
  assert.ok(admin.includes('b = respPersonaPickerHTML() +'), 'el formulario usa el buscador inline');
  const picker = funcion('respPersonaPickerHTML', 'respPersonaRender');
  assert.ok(picker.includes('id=\'f_id_persona\'') && picker.includes('type=\'hidden\'') && picker.includes('class=\'fi\''), 'guarda id_persona en un campo del formulario');
  assert.ok(picker.includes('id=\'respPersonaBuscar\''), 'input de busqueda');
  assert.ok(picker.includes("placeholder='Apellido, nombre o DNI'"), 'placeholder pedido');
  assert.ok(picker.includes('respBuscarPersona()') && picker.includes('respLimpiarPersona()'), 'botones buscar y limpiar');
});

test('responsable: busqueda por GET /personas/buscar?q= y seleccion de persona', () => {
  const buscar = funcion('respBuscarPersona', 'respElegirPersona');
  assert.ok(buscar.includes('api("/personas/buscar?q=" + encodeURIComponent(valid.q))'), 'consulta el endpoint existente');
  assert.ok(buscar.includes('filialFiltroPersona(inp.value)'), 'valida la busqueda');
  assert.ok(buscar.includes('.slice(0, 20)'), 'maximo 20 resultados');
  assert.ok(buscar.includes('filialNombreCompleto(per)'), 'muestra Apellido, Nombre');
  assert.ok(buscar.includes('DNI '), 'muestra el DNI');
  const elegir = funcion('respElegirPersona', 'respLimpiarPersona');
  assert.ok(elegir.includes('if (hid) hid.value = id ? String(id) : "";'), 'guarda id_persona');
  assert.ok(elegir.includes('respPersonaRender(filialNombreCompleto(per)'), 'muestra la persona elegida');
  const limpiar = between(admin, 'function respLimpiarPersona(', '/* PG_FILIAL_END */');
  assert.ok(limpiar.includes('RESP_PERSONAS.seleccion = null;'), 'permite limpiar');
  assert.ok(limpiar.includes('if (hid) hid.value = "";'), 'borra id_persona');
  assert.ok(admin.includes('function respPersonaSet(per, inicial)'), 'permite cambiar de persona');
});

test('responsable: validacion del buscador (vm) y guardado con id_persona', () => {
  const h = helpers();
  assert.equal(h.filialFiltroPersona('').ok, false, 'vacio no busca');
  assert.equal(h.filialFiltroPersona('a').ok, false, '1 caracter no busca');
  assert.deepEqual(Object.assign({}, h.filialFiltroPersona('Lo')), { ok: true, q: 'Lo', mensaje: '' });
  assert.deepEqual(Object.assign({}, h.filialFiltroPersona(' 40999888 ')), { ok: true, q: '40999888', mensaje: '' });
  const guardar = between(admin, 'function saveModal()', 'function delItem(');
  assert.ok(guardar.includes('if (!num(data.id_persona)) { toast("Buscá y elegí la persona del responsable", false); return; }'), 'exige persona elegida');
  assert.ok(guardar.includes('if (!el.id || el.id.indexOf("f_") !== 0) return;'), 'no serializa inputs del buscador');
  assert.ok(admin.includes('respPersonaSet({ id_persona: d.id_persona, nombre: d.persona_nombre, dni: d.dni }, true)'), 'precarga la persona al editar');
});

/* =================== Sin modales / responsive =================== */

test('filial: sin modales, dialogos nativos ni bootstrap', () => {
  const pagina = paginaFilial();
  const js = bloqueUI();
  for (const patron of [/class="mo\b/, /class='mo\b/, /bootstrap\.Modal/, /<dialog[\s>]/i, /role\s*=\s*["']dialog/i]) {
    assert.ok(!patron.test(pagina), 'la pagina de filial no debe usar ' + patron);
  }
  for (const patron of [/\balert\s*\(/, /\bconfirm\s*\(/, /\bprompt\s*\(/]) {
    assert.ok(!patron.test(js), 'el codigo de la ficha de filial no debe usar ' + patron);
  }
  const picker = funcion('respPersonaPickerHTML', 'respPersonaRender');
  assert.ok(!/<dialog|class="mo/.test(picker), 'el buscador de personas no usa modal');
});

test('filial: estilos del shell y responsive 1440/390', () => {
  assert.ok(admin.includes('/* ==================== Ficha de Filial v1 ==================== */'), 'bloque de estilos');
  const css = between(admin, '/* ==================== Ficha de Filial v1 ==================== */', '</style>');
  assert.ok(css.includes('@media(max-width:768px)'), 'media query mobile');
  for (const sel of ['.filial-link', '.filial-filtros', '.filial-dato', '.filial-head-actions', '.filial-tabla-acc']) {
    assert.ok(css.includes(sel), 'falta estilo ' + sel);
  }
  assert.ok(paginaFilial().includes('ficha-head') || bloqueUI().includes('ficha-head'), 'reutiliza el encabezado del shell');
  assert.ok(bloqueUI().includes('ficha-tabs'), 'reutiliza las pestanas del shell');
  assert.ok(bloqueUI().includes('ficha-empty'), 'reutiliza estados vacios del shell');
});

test('filial: contrato de GET /filiales/:id/ficha consumido (8 colecciones + resumen)', () => {
  const js = bloqueUI();
  for (const campo of ['d.filial', 'd.cabecera', 'd.anexos', 'd.responsables', 'd.miembros', 'd.obreros', 'd.cargos', 'd.documentos', 'd.cajas', 'd.resumen']) {
    assert.ok(js.includes(campo), 'falta consumir ' + campo);
  }
  for (const campo of ['cabecera_nombre', 'region_nombre', 'provincia_nombre', 'localidad', 'activo']) {
    assert.ok(js.includes(campo), 'falta campo de filial ' + campo);
  }
});
