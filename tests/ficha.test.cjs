// Pruebas de la Ficha de persona v1 frontend (informes/especificacion-ficha-persona-v1.md,
// seccion Frontend + adenda "Alta de obrero desde el miembro").
// No requieren backend ni navegador: validan estructura de la pagina, pestanas,
// guard de cambios, campos del formulario, una sola llamada a /ficha y helpers puros.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const ROOT=path.join(__dirname,'..');
const admin=fs.readFileSync(path.join(ROOT,'public','admin.html'),'utf8');

function between(html,from,to){
  const a=html.indexOf(from);
  if(a<0)throw new Error('no se encontro '+from);
  const b=html.indexOf(to,a);
  if(b<0)throw new Error('no se encontro '+to);
  return html.slice(a,b);
}
function bloqueFicha(){ return admin.slice(admin.indexOf('/* FICHA_HELPERS_BEGIN */')); }
function paginaPersona(){
  return between(admin,'<div class="page" id="pg-persona"','<!-- Credenciales embebidas');
}
function helpers(codigoExtra){
  const src=between(admin,'/* FICHA_HELPERS_BEGIN */','/* FICHA_HELPERS_END */');
  const ctx=vm.createContext(Object.assign({num:v=>{const n=parseInt(v,10);return isNaN(n)?0:n;}},codigoExtra||{}));
  vm.runInContext(src,ctx);
  return ctx;
}
function inlineScripts(html){
  return [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
}

/* =================== Pagina completa dentro del shell =================== */

test('ficha: existe la pagina pg-persona dentro del shell (no modal)',()=>{
  assert.ok(admin.includes('id="pg-persona"'),'falta la seccion pg-persona');
  const pagina=paginaPersona();
  assert.ok(pagina.includes('data-ficha="1"'),'la seccion se identifica como ficha');
  assert.ok(pagina.includes('id="fichaContenido"'),'falta el contenedor de la ficha');
  assert.ok(pagina.includes('id="fichaGuardBar"'),'falta la barra inline de cambios sin guardar');
  const main=between(admin,'<main class="main" id="mc">','</main></div>');
  assert.ok(main.includes('id="pg-persona"'),'la ficha debe vivir dentro de <main> del shell');
});

test('ficha: sin modales, dialogos nativos ni bootstrap en la ficha',()=>{
  const pagina=paginaPersona();
  const js=bloqueFicha();
  for(const patron of [/class="mo\b/,/class='mo\b/,/bootstrap\.Modal/,/<dialog[\s>]/i,/role\s*=\s*["']dialog/i]){
    assert.ok(!patron.test(pagina),'la ficha no debe usar '+patron);
  }
  for(const patron of [/\balert\s*\(/,/\bconfirm\s*\(/,/\bprompt\s*\(/]){
    assert.ok(!patron.test(js),'el codigo de la ficha no debe usar '+patron);
  }
});

test('ficha: ruta ?persona=<id> y ?persona=nuevo con deep-link',()=>{
  assert.ok(admin.includes('new URLSearchParams(location.search).get("persona")'),'lee ?persona= al iniciar');
  assert.ok(admin.includes('PAGINA_INICIAL = PERSONA_URL ? "persona"'),'la ruta inicial puede ser la ficha');
  assert.ok(admin.includes('"?persona=" + (id ? id : "nuevo")'),'la URL de la ficha usa ?persona=<id> o nuevo');
  assert.ok(admin.includes('openFicha(PERSONA_URL === "nuevo" ? 0 : num(PERSONA_URL), { sinHistorial: true, origen: "personas" })'),'el login respeta el deep-link y vuelve a Personas');
  assert.ok(admin.includes('function openFicha(idPersona, opciones)'),'falta openFicha');
  assert.ok(admin.includes('function fichaVolver()'),'falta el boton volver al listado');
});

/* =================== Pestanas =================== */

test('ficha: 7 pestanas Datos/Credencial/Historial/Pagos/Membresia/Suspensiones/Fotos',()=>{
  const tabs=between(admin,'var FICHA_TABS = [','function fichaTabsHTML');
  const claves=[...tabs.matchAll(/\["([a-z]+)",/g)].map(m=>m[1]);
  assert.deepEqual(claves,['datos','credencial','historial','pagos','membresia','suspensiones','fotos']);
  for(const id of ['fichaTabs','fichaPanelDatos','fichaPanelCredencial','fichaPanelHistorial','fichaPanelPagos','fichaPanelMembresia','fichaPanelSuspensiones','fichaPanelFotos']){
    assert.ok(new RegExp('id=[\'"]'+id+'[\'"]').test(admin),'falta el id '+id);
  }
  assert.ok(admin.includes('function cambiarTabFicha(tab)'),'falta cambiarTabFicha');
  assert.ok(admin.includes('function fichaMostrarTab(tab)'),'falta fichaMostrarTab');
});

/* =================== Una sola llamada a /ficha =================== */

test('ficha: se carga con una sola llamada GET /personas/:id/ficha',()=>{
  const cargar=between(admin,'function cargarFicha(opciones)','function fichaRenderNueva()');
  const llamadas=(cargar.match(/"\/ficha"/g)||[]).length;
  assert.equal(llamadas,1,'cargarFicha debe hacer UNA llamada a /ficha');
  assert.ok(cargar.includes('api("/personas/" + id + "/ficha")'),'endpoint correcto');
  assert.ok(!cargar.includes('/credenciales/estado/'),'no debe pedir estado por separado');
  assert.ok(!cargar.includes('/miembros?id_persona='),'la membresia viene en /ficha');
});

/* =================== Formulario de Datos =================== */

test('ficha Datos: formulario inline completo con Filial y Ministerio de catalogo',()=>{
  const datos=between(admin,'function fichaDatosHTML(p)','/* ---------- Catalogos del formulario');
  for(const campo of ['nombre','apellido','dni','fecha_nacimiento','lugar_nacimiento','email','telefono','celular','direccion','barrio','codigo_postal','id_provincia','id_ciudad','localidad','id_filial','ministerio','titulo_teologico','pastor','fecha_bautismo','observaciones']){
    assert.ok(datos.includes('"' + campo + '"'),'falta el campo '+campo);
  }
  assert.ok(datos.includes("data-f='activo'"),'falta el campo activo');
  assert.ok(datos.includes('fichaCampoSel("id_filial"'),'Filial como select');
  assert.ok(datos.includes('fichaCampoSel("ministerio"'),'Ministerio como select');
  assert.ok(datos.includes('fichaCampoSel("id_estado_civil"'),'Estado civil como select');
  assert.ok(datos.includes('fichaCampoArea("observaciones"'),'Observaciones inline');
  assert.ok(datos.includes('fichaConyugeHTML(p)'),'Cónyuge con buscador de persona registrada');
  const cony = between(admin, 'function fichaConyugeHTML(p)', 'function fichaFilialDatos(p)');
  assert.ok(cony.includes('id_conyuge'), 'usa ID_CONYUGE');
  assert.ok(admin.includes('/personas/buscar?q='), 'busca cónyuge por DNI/apellido');
  assert.ok(datos.includes('data-f=\'activo\''),'checkbox Activo');
  const cat=between(admin,'function fichaCargarCatalogos(p)','function fichaFillProvincias(p)');
  assert.ok(cat.includes('api("/filiales")'),'Filial se carga de /filiales');
  assert.ok(cat.includes('api("/ministerios?incluir_inactivos=1")'),'Ministerio del catalogo completo');
  assert.ok(cat.includes('api("/estados-civiles")'),'Estado civil del catalogo');
  assert.ok(cat.includes('ESTADOS_CIVILES_FALLBACK'),'fallback de estados civiles');
  assert.ok(admin.includes('function fichaFillFiliales(p)'),'preselecciona la filial actual');
  assert.ok(admin.includes('function fichaFillMinisterios(p)'),'preselecciona el ministerio actual');
  assert.ok(admin.includes('function fichaFormBody()'),'arma el body del PUT/POST');
});

test('ficha: guardar usa PUT /personas/:id y POST /personas para alta',()=>{
  const guardar=between(admin,'function guardarFichaDatos()','function fichaActualizarHeader()');
  assert.ok(guardar.includes('FICHA.nuevo ? "/personas" : "/personas/" + num(FICHA.id)'),'URL de alta vs edicion');
  assert.ok(guardar.includes('FICHA.nuevo ? "POST" : "PUT"'),'metodo correcto');
  assert.ok(guardar.includes('id_persona')||guardar.includes('persona && r.persona.id_persona'),'toma el id de la persona creada');
  assert.ok(guardar.includes('history.replaceState'),'el alta actualiza la URL a ?persona=<id>');
  assert.ok(guardar.includes('FICHA.errorGuardado'),'guarda el error inline');
});

/* =================== Guard de cambios (critico) =================== */

test('ficha guard: dirty en Datos con snapshot y beforeunload',()=>{
  assert.ok(admin.includes('function fichaDirty()'),'falta fichaDirty');
  assert.ok(admin.includes('function fichaDirtyDe(a, b)'),'falta comparador puro');
  assert.ok(admin.includes('function fichaSnapshotActual()'),'falta snapshot del formulario');
  assert.ok(admin.includes('addEventListener("beforeunload"'),'falta beforeunload');
  assert.ok(admin.includes('addEventListener("popstate"'),'falta el manejo del Atras del navegador');
  assert.ok(admin.includes('function fichaActiva()'),'falta fichaActiva');
  const go=between(admin,'function goPage(pg)','function goPageForzado(pg)');
  assert.ok(go.includes('fichaDirty()')&&go.includes('fichaPedirGuardado'),'el menu pasa por el guard');
  const cambiar=between(admin,'function cambiarTabFicha(tab)','function fichaMostrarTab(tab)');
  assert.ok(cambiar.includes('fichaDirty()')&&cambiar.includes('fichaPedirGuardado'),'cambiar de pestana pasa por el guard');
  assert.ok(admin.includes('function fichaVolver()')&&admin.includes('fichaPedirGuardado(function () { goPageForzado(destino); })'),'volver al listado pasa por el guard');
});

test('ficha guard: barra INLINE con Guardar/Descartar/Cancelar (no modal)',()=>{
  const pagina=paginaPersona();
  assert.ok(pagina.includes('id="fichaGuardGuardar"'),'falta boton Guardar inline');
  assert.ok(pagina.includes('id="fichaGuardDescartar"'),'falta boton Descartar inline');
  assert.ok(pagina.includes('id="fichaGuardCancelar"'),'falta boton Cancelar inline');
  assert.ok(pagina.includes('Cambios sin guardar'),'falta el texto de la barra');
  assert.ok(pagina.includes('id="fichaGuardError"'),'falta el error inline de la barra');
  assert.ok(!/class="mo\b/.test(pagina),'la barra no es un modal');
  const guardar=between(admin,'function fichaGuardGuardar()','function fichaGuardDescartar()');
  assert.ok(guardar.includes('guardarFichaDatos()'),'Guardar guarda de verdad');
  assert.ok(guardar.includes('fichaResolverSalida(true)'),'al guardar OK continua la navegacion');
  assert.ok(guardar.includes('fichaGuardError'),'si falla muestra error inline');
  const desc=between(admin,'function fichaGuardDescartar()','function fichaGuardCancelar()');
  assert.ok(desc.includes('fichaRestaurarSnapshot()'),'Descartar restaura el snapshot');
  assert.ok(desc.includes('fichaResolverSalida(true)'),'Descartar continua la navegacion');
  const cancel=between(admin,'function fichaGuardCancelar()','function fichaRestaurarSnapshot()');
  assert.ok(cancel.includes('fichaResolverSalida(false)'),'Cancelar cancela la navegacion');
});

test('ficha guard: helpers puros de dirty comparan snapshots',()=>{
  const h=helpers();
  assert.equal(h.fichaDirtyDe({a:'1',b:'2'},{a:'1',b:'2'}),false);
  assert.equal(h.fichaDirtyDe({a:'1'},{a:'2'}),true);
  assert.equal(h.fichaDirtyDe({},{a:''}),true);
  assert.equal(h.fichaDirtyDe(null,null),false);
});

/* =================== Credencial / historial / pagos =================== */

test('ficha Credencial: estado, fechas, importe, deuda y acciones existentes',()=>{
  const cred=between(admin,'function fichaCredencialHTML(d)','function fichaAccion(tipo)');
  for(const t of ['Generada','Impresión','Entrega','Pago','Vencimiento','Baja','Importe pagado','Medio de pago','Arancel vigente','Deuda']){
    assert.ok(cred.includes('"'+t+'"'),'falta el dato '+t);
  }
  for(const t of ['Generar','Imprimir','Entregar','Pago','Dar de baja']){
    assert.ok(cred.includes(t),'falta la accion '+t);
  }
  assert.ok(admin.includes('api("/credenciales/generar"'),'Generar reusa el endpoint existente');
  assert.ok(admin.includes('"/credenciales/impresion/"'),'Imprimir reusa /impresion');
  assert.ok(admin.includes('"/credenciales/entrega/"'),'Entregar reusa /entrega');
  assert.ok(admin.includes('"/credenciales/baja/"'),'Baja reusa /baja');
  assert.ok(admin.includes('"/credenciales/pago/"'),'Pago legacy');
  assert.ok(admin.includes('api("/caja/resumen")'),'consulta caja abierta');
  assert.ok(admin.includes('"/caja/periodo/" + FICHA.cajaPeriodo + "/cobro"'),'Pago con caja abierta');
  assert.ok(new RegExp('id=[\'"]fichaPagoPanel[\'"]').test(admin),'panel de pago inline');
  assert.ok(!/class="mo\b/.test(cred),'sin modal para el pago');
});

test('ficha: historial de credenciales, pagos/recibos, suspensiones y fotos/auditoria',()=>{
  const hist=between(admin,'function fichaHistorialHTML(d)','/* ---------- Pagos y recibos');
  assert.ok(hist.includes('Historial de credenciales'),'titulo del historial');
  assert.ok(hist.includes('d.credenciales'),'lista todas las REG_CREDENCIAL');
  assert.ok(hist.includes('Sin credenciales registradas'),'estado vacio claro');
  const pagos=between(admin,'function fichaPagosHTML(d)','/* ---------- Membresia');
  assert.ok(pagos.includes('Movimientos de caja'),'movimientos de caja');
  assert.ok(pagos.includes('Recibos'),'recibos vinculados');
  assert.ok(pagos.includes('recibos_sin_vinculo'),'contador de recibos sin vinculo');
  assert.ok(pagos.includes('Cobrado')&&pagos.includes('Devuelto')&&pagos.includes('Deuda'),'totales');
  const susp=between(admin,'function fichaSuspensionesHTML(d)','/* ---------- Fotos y auditoria');
  assert.ok(susp.includes('Sin suspensiones registradas'),'estado vacio de suspensiones');
  const fotos=between(admin,'function fichaFotosHTML(d)','/* ---------- Navegacion del navegador');
  assert.ok(fotos.includes('Fotos'),'historial de fotos');
  assert.ok(fotos.includes('Auditoría'),'log de auditoria');
  assert.ok(fotos.includes('Sin historial de fotos')&&fotos.includes('Sin registros de auditoría'),'vacios claros');
});

/* =================== Adenda: alta como obrero =================== */

test('adenda obrero: helper puro decide persona activa + miembro activo + ministerio',()=>{
  const h=helpers();
  const base={persona:{activo:'S',ministerio:'Pastor'},membresias:[{id_miembro:7,activo:'S',filial_nombre:'Filial X'}],obreros:[]};
  let r=h.fichaAltaObreroEstado(base);
  assert.equal(r.puede,true,'puede darse de alta');
  assert.equal(r.id_miembro,7);
  assert.equal(r.ministerio,'Pastor','el tipo de obrero es el ministerio');
  r=h.fichaAltaObreroEstado(Object.assign({},base,{es_obrero:true,id_obrero_activo:3}));
  assert.equal(r.puede,false); assert.equal(r.obrero,true); assert.match(r.motivo,/Ya es obrero activo/);
  r=h.fichaAltaObreroEstado(Object.assign({},base,{obreros:[{id_obrero:1,activo:'S'}]}));
  assert.equal(r.obrero,true,'un registro OBRERO activo deshabilita el alta');
  r=h.fichaAltaObreroEstado({persona:{activo:'N',ministerio:'Pastor'},membresias:[{id_miembro:7,activo:'S'}],obreros:[]});
  assert.equal(r.puede,false); assert.match(r.motivo,/inactiva/);
  r=h.fichaAltaObreroEstado({persona:{activo:'S',ministerio:'Pastor'},membresias:[],obreros:[]});
  assert.equal(r.puede,false); assert.match(r.motivo,/miembro activo/);
  r=h.fichaAltaObreroEstado({persona:{activo:'S',ministerio:''},membresias:[{id_miembro:7,activo:'S'}],obreros:[]});
  assert.equal(r.puede,false); assert.equal(r.requiereMinisterio,true); assert.match(r.motivo,/Sin ministerio/);
});

test('adenda obrero: body y validacion del alta',()=>{
  const h=helpers();
  const hoy=h.fichaHoyISO();
  const b=h.fichaAltaObreroBody({tipo_obrero:'Pastor'});
  assert.equal(b.tipo_obrero,'Pastor');
  assert.equal(b.nivel_autorizacion,1,'nivel de autorizacion por defecto 1');
  assert.equal(b.fecha_nombramiento,hoy,'fecha de nombramiento por defecto hoy');
  assert.equal(b.licencia_numero,'','licencia vacia');
  assert.equal(h.fichaValidarAltaObrero({tipo_obrero:'Pastor'}),'');
  assert.match(h.fichaValidarAltaObrero({tipo_obrero:''}),/ministerio/i);
  assert.match(h.fichaValidarAltaObrero({tipo_obrero:'Pastor',nivel_autorizacion:0}),/nivel/i);
  assert.match(h.fichaValidarAltaObrero({tipo_obrero:'Pastor',fecha_nombramiento:'hoy'}),/fecha/i);
});

test('adenda obrero: panel inline en la ficha y en la lista de Miembros, sin modal',()=>{
  const panel=between(admin,'function fichaAltaObreroPanelHTML(est, prefix)','function fichaAbrirAltaObrero()');
  assert.ok(panel.includes('Ministerio / tipo de obrero'),'muestra el ministerio como tipo de obrero');
  assert.ok(panel.includes('Nivel de autorización'),'nivel de autorizacion');
  assert.ok(panel.includes('Fecha de nombramiento'),'fecha de nombramiento');
  assert.ok(panel.includes('id=\'' + '\" + prefix + \"_lic'),'licencia'); // id dinamico
  assert.ok(panel.includes('Confirmar alta'),'boton Confirmar alta');
  assert.ok(panel.includes('ficha-acciones'),'acciones inline');
  assert.ok(admin.includes('function fichaAbrirAltaObrero()'),'abre el panel inline en la ficha');
  assert.ok(admin.includes('function toggleAltaObreroLista(idMiembro, idPersona)'),'abre el panel inline en la fila de Miembros');
  assert.ok(admin.includes('fila-alta-obrero'),'fila inline del listado');
  assert.ok(admin.includes('"/miembros/" + id + "/alta-obrero"'),'POST /miembros/:id/alta-obrero');
  assert.ok(admin.includes('body: JSON.stringify(fichaAltaObreroBody(v))'),'body del alta');
  assert.ok(admin.includes('Ya es obrero activo'),'reintento/duplicado informado inline');
  const members=between(admin,'function loadListM(type','var mType');
  assert.ok(members.includes("badge bg-g'>Obrero"),'badge Obrero en la fila cuando ya es obrero');
  assert.ok(members.includes('Alta como obrero'),'accion en la lista de Miembros');
  assert.ok(members.includes('es_obrero'),'usa es_obrero del backend');
});

/* =================== Helpers puros =================== */

test('ficha helpers: formato de dinero y fechas',()=>{
  const h=helpers();
  assert.equal(h.fichaMoney(4000),'$ 4.000,00');
  assert.equal(h.fichaMoney(0),'$ 0,00');
  assert.equal(h.fichaMoney('1234.5'),'$ 1.234,50');
  assert.equal(h.fichaFecha('2026-12-02'),'02/12/2026');
  assert.equal(h.fichaFecha('09/12/2026'),'09/12/2026');
  assert.equal(h.fichaFecha(''),'-');
  assert.equal(h.fichaFechaISO('09/12/2026'),'2026-12-09');
  assert.equal(h.fichaFechaISO('2026-12-09'),'2026-12-09');
});

test('ficha helpers: estado de credencial y badges',()=>{
  const h=helpers();
  assert.equal(h.fichaEstadoCred(null),'SIN_CREDENCIAL');
  assert.match(h.fichaBadgeEstado(null),/SIN CREDENCIAL/);
  assert.equal(h.fichaEstadoCred({estado:'vigente'}),'VIGENTE');
  assert.match(h.fichaBadgeEstado({estado:'VIGENTE'}),/bg-g'>VIGENTE/);
  assert.equal(h.fichaEstadoCred({estado:'VENCIDA'}),'VENCIDA');
  assert.match(h.fichaBadgeEstado({estado:'VENCIDA'}),/bg-a'>VENCIDA/);
  assert.equal(h.fichaEstadoCred({baja:'S'}),'BAJA');
  assert.match(h.fichaBadgeEstado({baja:'S'}),/bg-r'>BAJA/);
  assert.equal(h.fichaEstadoCred({fecha_vencimiento:'2020-01-01'}),'VENCIDA','vencimiento pasado = vencida');
  assert.equal(h.fichaEstadoCred({fecha_vencimiento:'2999-01-01'}),'VIGENTE');
  assert.equal(h.fichaCredFlag({pagado:'S'},'pagado'),true);
  assert.equal(h.fichaCredFlag({pagado:'N'},'pagado'),false);
  assert.equal(h.fichaCredFlag({pagado:true},'pagado'),true);
});

test('ficha: scripts inline siguen parseando y la ficha no rompe el shell',()=>{
  for(const source of inlineScripts(admin))new vm.Script(source,'admin.html');
  assert.ok(admin.includes('id="pg-persona"'));
  assert.ok(admin.includes('ficha-guard'),'la barra inline tiene estilos');
  assert.ok(admin.includes('beforeunload'));
});
