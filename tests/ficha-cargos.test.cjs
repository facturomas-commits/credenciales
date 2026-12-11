// Pruebas de la edicion inline de CARGOS, RESPONSABLES filial/anexo, OBRERO y
// "Sin cargo" en la ficha (informes/especificacion-cargos-v1.md, secciones
// Frontend + Adenda), mas el agregado de Filial/Pastor en la pestana Datos.
// No requieren backend ni navegador: validan estructura, endpoints y helpers puros.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const ROOT=path.join(__dirname,'..');
const admin=fs.readFileSync(path.join(ROOT,'public','admin.html'),'utf8');
const cred=fs.readFileSync(path.join(ROOT,'public','credenciales.html'),'utf8');

function between(html,from,to){
  const a=html.indexOf(from);
  if(a<0)throw new Error('no se encontro '+from);
  const b=html.indexOf(to,a);
  if(b<0)throw new Error('no se encontro '+to);
  return html.slice(a,b);
}
function bloqueCargos(){ return between(admin,'/* =====================================================================','var FICHA_MEM_CACHE = {};'); }
function bloqueGenerar(){ return between(admin,'/* ---------- Task-22: Generar credencial','/* ---------- Task-22: marcar/desmarcar'); }
function bloqueSinCargo(){ return between(admin,'/* ---------- Task-22: marcar/desmarcar','/* ---------- Membresia, obrero, cargos y bajas'); }
function bloqueDatos(){ return between(admin,'function fichaDatosHTML(p)','/* ---------- Catalogos del formulario'); }
function bloquePastorFilial(){ return between(admin,'function fichaPastorHTML(p, campo)','/* ---------- Catalogos del formulario'); }
function bloqueMembresiaHTML(){ return between(admin,'function fichaMembresiaHTML(d)','var FICHA_MEM_CACHE = {};'); }
function bloqueFormBody(){ return between(admin,'function fichaFormBody()','function guardarFichaDatos()'); }
function bloqueHeader(){ return between(admin,'function fichaHeaderHTML(p, d)','var FICHA_TABS = ['); }
function bloqueCredencialHTML(){ return between(admin,'function fichaCredencialHTML(d)','function fichaAccion(tipo)'); }
function bloqueOnFilial(){ return between(admin,'function onFichaFilial(v)','/* ---------- Guard de cambios'); }
function helpers(codigoExtra){
  const src=between(admin,'/* FICHA_HELPERS_BEGIN */','/* FICHA_HELPERS_END */');
  const ctx=vm.createContext(Object.assign({num:v=>{const n=parseInt(v,10);return isNaN(n)?0:n;}},codigoExtra||{}));
  vm.runInContext(src,ctx);
  return ctx;
}
function inlineScripts(html){
  return [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
}

/* =================== Secciones y formularios inline =================== */

test('cargos: tres secciones inline en Membresia y cargos',()=>{
  const mem=bloqueMembresiaHTML();
  assert.ok(mem.includes('Cargos y nombramientos'),'seccion de HISTORIAL_CARGOS');
  assert.ok(mem.includes('Responsables de Filial/Anexo'),'seccion de responsables');
  assert.ok(mem.includes('<h3>Obrero</h3>'),'seccion de obrero');
  const sec=between(admin,'function fichaResponsablesSeccionHTML()','function fichaCargarResponsables()');
  assert.ok(sec.includes('id=\'fichaSecResponsables\''),'contenedor de responsables');
  assert.ok(sec.includes('id=\'fichaBtnRespAgregar\''),'boton Agregar responsable');
  assert.ok(mem.includes('id=\'fichaBtnCargoAgregar\''),'boton Agregar cargo');
  const cont=between(admin,'function fichaCargosTabla(cargos)','function fichaCargoFormHTML(c)');
  assert.ok(cont.includes('fichaCargoEdit_'),'boton Editar por fila');
  assert.ok(cont.includes('fichaCargoFin_'),'boton Finalizar por fila');
  assert.ok(cont.includes('fichaCargoDel_'),'boton Eliminar por fila');
  const obr=between(admin,'function fichaObrerosTabla(obreros)','function fichaObreroFormHTML(o)');
  assert.ok(obr.includes('fichaObreroEdit_'),'boton Editar obrero');
  assert.ok(obr.includes('fichaObreroBaja_'),'boton Dar de baja obrero');
});

test('cargos: formulario inline con datalist, ambito filial/anexo y campos pedidos',()=>{
  const form=between(admin,'function fichaCargoFormHTML(c)','function fichaRenderCargoForm()');
  assert.ok(form.includes("class='ficha-form-inline'"),'formulario INLINE (no modal)');
  assert.ok(form.includes('fichaCargoSugerencias')&&form.includes('list='),'cargo con datalist de sugerencias');
  assert.ok(form.includes('fichaCargo_id_filial')&&form.includes('fichaCargo_id_anexo'),'seleccion de filial o anexo');
  assert.ok(form.includes('fichaCargo_ambito'),'selector de ambito');
  for(const campo of ['fichaCargo_cargo','fichaCargo_fecha_designacion','fichaCargo_fecha_cese','fichaCargo_documento','fichaCargo_nivel','fichaCargo_firma','fichaCargo_activo','fichaCargo_observaciones']){
    assert.ok(form.includes(campo),'falta el campo '+campo);
  }
  assert.ok(form.includes('Firma requerida'),'firma requerida S/N');
  assert.ok(!/class="mo\b/.test(form)&&!/bootstrap\.Modal/.test(form),'el formulario no es un modal');
  const h=helpers();
  assert.deepEqual(Array.from(h.fichaCargosSugeridos()),['Pastor','Presbítero','Anciano','Diácono','Diaconisa','Evangelista','Misionero/a','Responsable de Filial','Responsable de Anexo','Secretario','Tesorero','Otro']);
});

test('responsables y obrero: formularios inline sin modales ni dialogos nativos',()=>{
  const resp=between(admin,'function fichaResponsableFormHTML(r, tipo)','function fichaRenderResponsableForm()');
  for(const campo of ['fichaResp_tipo','fichaResp_id_filial','fichaResp_id_anexo','fichaResp_cargo','fichaResp_fecha_designacion','fichaResp_fecha_cese','fichaResp_documento_acta','fichaResp_telefono_contacto','fichaResp_email_contacto','fichaResp_observaciones','fichaResp_activo']){
    assert.ok(resp.includes(campo),'falta el campo de responsable '+campo);
  }
  const obr=between(admin,'function fichaObreroFormHTML(o)','function fichaObreroMsg');
  for(const campo of ['fichaObreroEd_tipo','fichaObreroEd_nivel','fichaObreroEd_fecha_nombramiento','fichaObreroEd_fecha_ordenacion','fichaObreroEd_licencia','fichaObreroEd_fecha_vencimiento_lic','fichaObreroEd_areas','fichaObreroEd_supervisor','fichaObreroEd_capacitaciones','fichaObreroEd_activo','fichaObreroEd_observaciones']){
    assert.ok(obr.includes(campo),'falta el campo de obrero '+campo);
  }
  const nuevo=bloqueCargos()+bloqueGenerar()+bloqueSinCargo();
  for(const patron of [/\balert\s*\(/,/\bconfirm\s*\(/,/\bprompt\s*\(/,/class="mo\b/,/bootstrap\.Modal/,/<dialog[\s>]/i]){
    assert.ok(!patron.test(nuevo),'la edicion de cargos no debe usar '+patron);
  }
});

/* =================== Endpoints =================== */

test('cargos: POST /personas/:id/cargos, PUT y DELETE /cargos/:id',()=>{
  const js=bloqueCargos();
  assert.ok(js.includes('"/personas/" + num(FICHA.id) + "/cargos"'),'POST de alta de cargo');
  assert.ok(js.includes('var url = id ? "/cargos/" + id : "/personas/"'),'PUT por id vs POST');
  assert.ok(js.includes('method: id ? "PUT" : "POST"'),'metodo PUT al editar');
  assert.ok(js.includes('api("/cargos/" + id, { method: "DELETE" })'),'DELETE con baja logica');
  assert.ok(js.includes('v.fecha_cese = fichaHoyISO();')&&js.includes('v.activo = "N";'),'Finalizar fija cese hoy y activo N');
  assert.ok(js.includes('fichaEliminarCargo()')&&js.includes('Sí, eliminar'),'confirmacion inline de eliminacion');
});

test('responsables: GET con id_persona y POST/PUT existentes; obrero PUT /obreros/:id',()=>{
  const js=bloqueCargos();
  assert.ok(js.includes('"/responsables-filial?id_persona="'),'GET responsables filial por persona');
  assert.ok(js.includes('"/responsables-anexo?id_persona="'),'GET responsables anexo por persona');
  assert.ok(js.includes('"/responsables-filial"')&&js.includes('"/responsables-anexo"'),'endpoints existentes');
  assert.ok(/base \+ \(id \? "\/" \+ id : ""\)/.test(js),'POST vs PUT de responsables');
  assert.ok(js.includes('api("/obreros/" + id, { method: "PUT"'),'PUT /obreros/:id');
  assert.ok(js.includes('v.activo = "N";')&&js.includes('fichaBajaObrero'),'dar de baja con activo N');
  assert.ok(!js.includes('/obreros"')||js.includes('/obreros/'),'no se crea un endpoint nuevo de obreros');
});

test('guardar cargos refresca la ficha sin recargar la pagina',()=>{
  const js=bloqueCargos();
  assert.ok(js.includes('recargarFicha()'),'recarga la ficha por API');
  assert.ok(!js.includes('location.reload'),'no recarga la pagina');
  assert.ok(js.includes('fichaMostrarTab("membresia")'),'vuelve a la pestana Membresia');
});

/* =================== Helpers puros =================== */

test('helpers cargos: body, validacion de fechas y ambito',()=>{
  const h=helpers();
  const b=h.fichaCargoBody({cargo:' Pastor ',id_filial:'3',fecha_designacion:'2026-01-02',documento_nombramiento:'12',nivel_autoridad:'2',firma_requerida:'S',activo:'S',observaciones:' ok '});
  assert.equal(b.cargo,'Pastor');
  assert.equal(b.id_filial,3);
  assert.equal(b.id_anexo,null);
  assert.equal(b.documento_nombramiento,12);
  assert.equal(b.nivel_autoridad,2);
  assert.equal(b.firma_requerida,'S');
  assert.equal(b.activo,'S');
  assert.equal(b.observaciones,'ok');
  assert.equal(h.fichaValidarCargo({cargo:'',fecha_designacion:'2026-01-02'}),'El cargo es obligatorio.');
  assert.equal(h.fichaValidarCargo({cargo:'Pastor'}),'La fecha de designación es obligatoria (AAAA-MM-DD).');
  assert.match(h.fichaValidarCargo({cargo:'Pastor',fecha_designacion:'2026-01-02',fecha_cese:'2025-01-02'}),/anterior/);
  assert.equal(h.fichaValidarCargo({cargo:'Pastor',fecha_designacion:'2026-01-02',fecha_cese:'2026-02-02'}),'');
  assert.match(h.fichaValidarCargo({cargo:'Pastor',fecha_designacion:'2026-01-02',id_filial:'1',id_anexo:'2'}),/no ambos/);
  assert.match(h.fichaValidarCargo({cargo:'Pastor',fecha_designacion:'2026-01-02',documento_nombramiento:'abc'}),/documento/);
  assert.match(h.fichaValidarCargo({cargo:'Pastor',fecha_designacion:'2026-01-02',nivel_autoridad:'x'}),/nivel/);
  assert.equal(h.fichaCargoId({id_historial_cargo:9}),9);
  assert.equal(h.fichaCargoId({id_cargo:8}),8);
  assert.equal(h.fichaCargoAmbito({id_anexo:2,anexo_nombre:'Anexo Norte'}),'Anexo: Anexo Norte');
  assert.equal(h.fichaCargoAmbito({id_filial:3,filial_nombre:'Filial Centro'}),'Filial: Filial Centro');
  assert.equal(h.fichaCargoAmbito({}),'—');
  const d=h.fichaCargoDesdeFicha({cargo:'Diácono',fecha_desde:'2020-01-01',fecha_hasta:'2021-01-01',activo:'N'});
  assert.equal(d.fecha_designacion,'2020-01-01');
  assert.equal(d.fecha_cese,'2021-01-01');
  assert.equal(d.activo,'N');
});

test('helpers responsables: body por tipo, validacion y email',()=>{
  const h=helpers();
  const bf=h.fichaResponsableBody({id_persona:'41',cargo:' Responsable de Filial ',id_filial:'3',fecha_designacion:'2026-01-01',email_contacto:'a@b.com',activo:'S'},'filial');
  assert.equal(bf.cargo,'Responsable de Filial');
  assert.equal(bf.id_filial,3);
  assert.equal(bf.id_persona,41);
  assert.equal(Object.prototype.hasOwnProperty.call(bf,'id_anexo'),false);
  const ba=h.fichaResponsableBody({id_anexo:'7',cargo:'Resp',fecha_designacion:'2026-01-01'},'anexo');
  assert.equal(ba.id_anexo,7);
  assert.equal(Object.prototype.hasOwnProperty.call(ba,'id_filial'),false);
  assert.equal(h.fichaValidarResponsable({cargo:'',id_filial:'1',fecha_designacion:'2026-01-01'},'filial'),'El cargo es obligatorio.');
  assert.match(h.fichaValidarResponsable({cargo:'Resp',fecha_designacion:'2026-01-01'},'filial'),/filial/);
  assert.match(h.fichaValidarResponsable({cargo:'Resp',fecha_designacion:'2026-01-01'},'anexo'),/anexo/);
  assert.equal(h.fichaValidarResponsable({cargo:'Resp',id_filial:'1',fecha_designacion:'2026-01-01',email_contacto:'mal'},'filial'),'El email de contacto no es válido.');
  assert.equal(h.fichaValidarResponsable({cargo:'Resp',id_filial:'1',fecha_designacion:'2026-01-01',email_contacto:'ok@mail.com'},'filial'),'');
  assert.match(h.fichaValidarResponsable({cargo:'Resp',id_filial:'1',fecha_designacion:'2026-02-01',fecha_cese:'2026-01-01'},'filial'),/anterior/);
});

test('helpers obrero: body con supervisor/areas y validacion',()=>{
  const h=helpers();
  const b=h.fichaObreroBody({tipo_obrero:' Pastor ',nivel_autorizacion:'2',fecha_nombramiento:'2026-01-01',fecha_ordenacion:'2026-02-01',licencia_numero:'L1',fecha_vencimiento_lic:'2027-02-01',areas_servicio:'Predicación',id_supervisor:'5',capacitaciones:'Seminario',activo:'S',observaciones:'ok'});
  assert.equal(b.tipo_obrero,'Pastor');
  assert.equal(b.nivel_autorizacion,2);
  assert.equal(b.fecha_ordenacion,'2026-02-01');
  assert.equal(b.areas_servicio,'Predicación');
  assert.equal(b.id_supervisor,5);
  assert.equal(b.capacitaciones,'Seminario');
  assert.equal(b.activo,'S');
  assert.equal(h.fichaObreroBody({tipo_obrero:'Pastor',id_supervisor:''}).id_supervisor,null,'supervisor vacio = null');
  assert.equal(h.fichaValidarObrero({tipo_obrero:'',fecha_nombramiento:'2026-01-01'}),'El tipo de obrero es obligatorio.');
  assert.match(h.fichaValidarObrero({tipo_obrero:'Pastor',nivel_autorizacion:0,fecha_nombramiento:'2026-01-01'}),/nivel/);
  assert.match(h.fichaValidarObrero({tipo_obrero:'Pastor'}),/nombramiento/);
  assert.match(h.fichaValidarObrero({tipo_obrero:'Pastor',fecha_nombramiento:'2026-01-01',fecha_ordenacion:'hoy'}),/ordenación/);
  assert.equal(h.fichaValidarObrero({tipo_obrero:'Pastor',fecha_nombramiento:'2026-01-01'}),'');
});

test('helpers sin cargo: motivo obligatorio solo al marcar S',()=>{
  const h=helpers();
  assert.deepEqual(JSON.parse(JSON.stringify(h.fichaSinCargoBody({sin_cargo:true,motivo:' Obrero '}))),{sin_cargo:'S',motivo:'Obrero'});
  assert.deepEqual(JSON.parse(JSON.stringify(h.fichaSinCargoBody({sin_cargo:false,motivo:'Obrero'}))),{sin_cargo:'N',motivo:''});
  assert.equal(h.fichaValidarSinCargo({sin_cargo:true,motivo:''}),'Ingresá el motivo del Sin cargo.');
  assert.equal(h.fichaValidarSinCargo({sin_cargo:false,motivo:''}),'');
  assert.match(h.fichaValidarSinCargo({sin_cargo:true,motivo:'x'.repeat(201)}),/200/);
});

/* =================== Sin cargo en la ficha =================== */

test('sin cargo: toggle + motivo + Guardar inline en Credencial y badge/deuda',()=>{
  const js=bloqueSinCargo();
  assert.ok(js.includes("id='fichaSinCargoChk'"),'toggle Sin cargo');
  assert.ok(js.includes("id='fichaSinCargoMotivo'"),'campo Motivo');
  assert.ok(js.includes("id='fichaBtnSinCargoGuardar'"),'boton Guardar inline');
  assert.ok(js.includes('"/credenciales/sin-cargo/"'),'PUT /credenciales/sin-cargo/:dni');
  assert.ok(js.includes('method: "PUT"'),'usa PUT');
  assert.ok(js.includes('body: JSON.stringify(body)'),'envia {sin_cargo, motivo}');
  assert.ok(js.includes('recargarFicha()'),'refresca ficha y deuda');
  const credHtml=bloqueCredencialHTML();
  assert.ok(credHtml.includes("id='fichaSincargoBadge'"),'badge Sin cargo');
  assert.ok(credHtml.includes("id='fichaDeudaValor'"),'deuda recalculada visible');
  assert.ok(!/class="mo\b/.test(js),'sin modal para sin cargo');
});

test('sin cargo: Generar credencial con opcion Sin cargo (motivo) en la ficha',()=>{
  const js=bloqueGenerar();
  assert.ok(js.includes("id='fichaGenSinCargo'"),'checkbox Sin cargo (motivo)');
  assert.ok(js.includes("id='fichaGenMotivoSinCargo'"),'campo motivo al generar');
  assert.ok(js.includes('body.sin_cargo = true')&&js.includes('body.motivo_sin_cargo'),'body con sin_cargo/motivo_sin_cargo');
  assert.ok(js.includes('api("/credenciales/generar"'),'POST /credenciales/generar');
  assert.ok(js.includes('fichaValidarSinCargo'),'valida motivo antes de enviar');
  assert.ok(!/\balert\s*\(|\bconfirm\s*\(/.test(js),'sin alert/confirm al generar');
});

test('listado de credenciales: el checkbox Sin Cargo sigue funcionando y edita el motivo',()=>{
  assert.ok(cred.includes('chk(c.id,"sin_cargo",c.sin_cargo)'),'checkbox existente intacto');
  assert.ok(cred.includes('setRegistro('),'setRegistro sigue persistiendo flags');
  assert.ok(cred.includes('motivo_sin_cargo'),'motivo sin cargo en el listado');
  assert.ok(cred.includes('function setMotivoSinCargo'),'edicion de motivo inline');
  assert.ok(cred.includes('function confirmarGenerar')&&cred.includes('motivo_sin_cargo'),'Generar con opcion sin cargo');
});

/* =================== Agregado: Filial y Pastor en Datos =================== */

test('datos: al elegir Filial muestra el responsable (solo lectura) y NO autocompleta residencia',()=>{
  assert.ok(admin.includes('function onFichaFilial(v)'),'handler de cambio de filial');
  const js=bloqueOnFilial();
  assert.ok(js.includes('fichaFilialResponsable')||js.includes('fichaMostrarResponsableFilial'),'usa el catalogo extendido de filiales');
  assert.ok(js.includes('fichaMostrarResponsableFilial'),'muestra responsable de la filial');
  assert.ok(!js.includes('loc.value ='),'NO autocompleta Localidad (es residencia de la persona)');
  assert.ok(!js.includes('selProv.value = String(')&&!js.includes('fichaCargarCiudades'),'NO autocompleta Provincia');
  assert.ok(admin.includes("id='fichaFilialInfo'"),'contenedor visible debajo del select Filial');
  assert.ok(admin.includes("t.id === \"f_id_filial\"")||admin.includes("t.id === 'f_id_filial'"),'engancha el change de Filial');
  const mostrar=between(admin,'function fichaMostrarResponsableFilial(idFilial)','/* Fija el responsable de la filial como Pastor');
  assert.ok(mostrar.includes('Responsable: <b>'),'texto Responsable: Nombre — DNI');
  assert.ok(mostrar.includes('fichaBtnUsarRespPastor'),'accion Usar como Pastor');
  const h=helpers();
  const cat=[{id_filial:3,nombre:'Filial Centro',localidad:'Resistencia',id_provincia:6,provincia_nombre:'Chaco',responsable:{id_persona:7,nombre_completo:'Ana López',dni:'40999888',cargo:'Encargado'}}];
  const a=h.fichaFilialResponsable(cat,3);
  assert.equal(a.encontrada,true);
  assert.equal(a.responsable.nombre,'Ana López');
  assert.equal(a.responsable.dni,'40999888');
  assert.equal(a.responsable.id_persona,7);
  assert.equal(h.fichaFilialResponsable(cat,99).encontrada,false);
  assert.equal(h.fichaFilialResponsable(cat,99).responsable,null);
});

test('datos: Pastor es un buscador inline por DNI/apellido que envia id_pastor_persona',()=>{
  const pastor=bloquePastorFilial();
  assert.ok(pastor.includes("id='f_pastorBuscar'"),'input de busqueda');
  assert.ok(pastor.includes("id='f_pastor_persona'"),'hidden id_pastor_persona');
  assert.ok(pastor.includes("data-f='id_pastor_persona'"),'participa del snapshot de cambios');
  assert.ok(pastor.includes("id='fichaBtnPastorQuitar'"),'boton quitar/cambiar');
  assert.ok(pastor.includes('Sin pastor asignado'),'estado vacio claro');
  const buscar=between(admin,'function fichaPastorBuscar()','function fichaPastorElegir(i)');
  assert.ok(buscar.includes('"/personas/buscar?q="'),'consulta GET /personas/buscar?q=');
  assert.ok(buscar.includes('fichaBusquedaPersona'),'valida DNI o apellido');
  const fb=bloqueFormBody();
  assert.ok(fb.includes('"id_pastor_persona"'),'el body envia id_pastor_persona');
  const h=helpers();
  assert.equal(h.fichaBusquedaPersona('40').ok,true,'busca por DNI');
  assert.equal(h.fichaBusquedaPersona('López').ok,true,'busca por apellido');
  assert.equal(h.fichaBusquedaPersona('x').ok,false,'minimo 2 caracteres');
  assert.equal(h.fichaBusquedaPersona(' ').ok,false,'vacio no busca');
  const p=h.fichaPastorDesdeFicha({pastor:'López, Ana',id_pastor_persona:'41',pastor_dni:'40999888'});
  assert.equal(p.id,41);
  assert.equal(p.nombre,'López, Ana');
  assert.equal(p.dni,'40999888');
  const pd=h.fichaPastorDesdeFicha({pastor_persona:{id_persona:7,apellido:'Ramírez',nombre:'Pablo',dni:'38555111'}});
  assert.equal(pd.id,7);
  assert.equal(pd.nombre,'Ramírez, Pablo');
  assert.equal(pd.dni,'38555111');
});

test('ficha: header y Credencial muestran Filial/Anexo y Localidad por separado, y Pastor con DNI',()=>{
  const header=bloqueHeader();
  assert.ok(header.includes('fichaFilialDatos'),'header usa los datos de filial');
  assert.ok(header.includes('"Filial: "'),'header rotula Filial');
  assert.ok(header.includes('"Anexo: "'),'header rotula Anexo');
  assert.ok(header.includes('"Localidad: "'),'header rotula Localidad por separado');
  assert.ok(header.includes('fichaPastorDesdeFicha'),'header usa pastor + DNI');
  assert.ok(header.includes('"Pastor: "'),'header rotula Pastor');
  assert.ok(header.includes('" — DNI "'),'header incluye DNI del pastor');
  const ch=bloqueCredencialHTML();
  assert.ok(ch.includes('fichaDato("Filial"'),'Credencial muestra Filial');
  assert.ok(ch.includes('fichaDato("Anexo"'),'Credencial muestra Anexo');
  assert.ok(ch.includes('fichaDato("Localidad"'),'Credencial muestra Localidad por separado');
  assert.ok(ch.includes('fichaDato("Pastor"'),'Credencial muestra Pastor');
  assert.ok(!ch.includes('pf.localidad ? " · "'),'la Filial no mezcla la localidad');
  assert.ok(admin.includes('function fichaAnexoDatos'),'helper de anexo de la membresia');
  const h=helpers();
  const an=h.fichaAnexoDatos({membresias:[{id_miembro:2,id_anexo:3,anexo_nombre:'Anexo San Jose',activo:'S'}]},{});
  assert.equal(an.id,3);
  assert.equal(an.nombre,'Anexo San Jose');
  assert.equal(h.fichaAnexoDatos({membresias:[]},{}).nombre,'');
});


test('datos: Usar como Pastor del responsable filial fija id_pastor_persona editable',()=>{
  const js=between(admin,'function fichaPastorDesdeResponsableFilial()','/* ---------- Pastor: buscador inline');
  assert.ok(js.includes("$('f_pastor_persona').value = String(resp.id_persona)")||js.includes('$("f_pastor_persona").value = String(resp.id_persona)'),'fija id_pastor_persona');
  assert.ok(js.includes('fichaPastorRender'),'actualiza la vista del pastor');
  assert.ok(js.includes('fichaActualizarDirty'),'marca cambios sin guardar');
  assert.ok(js.includes("id='fichaBtnUsarRespPastor'")||admin.includes("id='fichaBtnUsarRespPastor'"),'boton Usar como Pastor');
});

/* =================== Regresion =================== */

test('cargos: scripts inline parsean y la ficha conserva las 7 pestanas y el guard',()=>{
  for(const source of inlineScripts(admin))new vm.Script(source,'admin.html');
  for(const source of inlineScripts(cred))new vm.Script(source,'credenciales.html');
  assert.ok(admin.includes('id="pg-persona"'));
  assert.ok(admin.includes('fichaGuardBar'));
  for(const t of ['Datos','Credencial','Historial','Pagos y recibos','Membresía y cargos','Suspensiones','Fotos y auditoría']){
    assert.ok(admin.includes('"'+t+'"'),'falta la pestana '+t);
  }
});

test("responsables: el formulario lista todas las filiales (incluye inactivas) agrupadas por cabecera", () => {
  assert.ok(admin.includes("FICHA_RESP_CAT"));
  assert.ok(admin.includes("/filiales?incluir_inactivos=1"));
  assert.ok(admin.includes("/anexos?incluir_inactivos=1"));
  const opciones = admin.slice(admin.indexOf("function fichaOpcionesFiliales(sel)"), admin.indexOf("function fichaOpcionesAnexos(sel)"));
  assert.ok(opciones.includes("optgroup"));
  assert.ok(opciones.includes("cabecera_nombre"));
  const anexos = admin.slice(admin.indexOf("function fichaOpcionesAnexos(sel)"), admin.indexOf("function fichaCargoDe("));
  assert.ok(anexos.includes("optgroup"));
  assert.ok(anexos.includes("filial_nombre"));
});

test("ficha filial: miembros con filtro por anexo y opcion Ver inactivos", () => {
  assert.ok(admin.includes("filialMiembroAplicarFiltros"));
  assert.ok(admin.includes("filialMiembrosFiltrados"));
  assert.ok(admin.includes("filtroAnexo"));
  assert.ok(admin.includes("verInactivos"));
  assert.ok(admin.includes("Ver inactivos"));
  assert.ok(admin.includes("filialMiembroVerInactivos"));
  assert.ok(admin.includes("Sin anexo"));
});

test("ficha filial: el filtro Anexo solo muestra anexos activos de esa filial", () => {
  assert.ok(admin.includes("Solo anexos ACTIVOS de esta filial"));
  assert.ok(admin.includes("if (!filialActivo(a.activo)) return;"));
  assert.ok(admin.includes("st.filtroAnexo !== \"0\" && !vistosAnexo"));
});
