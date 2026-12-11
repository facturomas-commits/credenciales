// Pruebas de la normalizacion v1 del frontend
// (informes/especificacion-normalizacion-v1.md, seccion Frontend).
// No requieren backend ni navegador: validan el markup nuevo, los helpers
// puros de catalogos y la generacion de body/URL de los listados.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const PUBLIC=path.join(__dirname,'..','public');
const admin=fs.readFileSync(path.join(PUBLIC,'admin.html'),'utf8');
const cred=fs.readFileSync(path.join(PUBLIC,'credenciales.html'),'utf8');

function between(html,from,to){
  const a=html.indexOf(from);
  if(a<0)throw new Error('no se encontro '+from);
  const b=html.indexOf(to,a);
  if(b<0)throw new Error('no se encontro '+to);
  return html.slice(a,b);
}
function inlineScripts(html){
  return [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

/* ============ Credenciales: select Filial / Ministerio ============ */

test('credenciales.html: el formulario de persona tiene select Filial y Ministerio de catalogo',()=>{
  assert.match(cred,/id="e_id_filial"/,'falta el select Filial');
  assert.ok(between(cred,'id="e_id_filial"','id="e_ministerio"').length>0,'Filial antes de Ministerio');
  assert.match(cred,/id="e_ministerio"><option value="">--<\/option><\/select>/,'Ministerio sigue siendo select');
  assert.ok(cred.includes('function cargarCatalogosPersona()'),'falta el cargador de catalogos');
  assert.ok(cred.includes('api("/ministerios?incluir_inactivos=1")'),'Ministerio se carga de /ministerios (todas)');
  assert.ok(cred.includes('api("/filiales")'),'Filial se carga de /filiales (activas)');
  assert.ok(!/var MIN=\[/.test(cred),'no debe quedar la lista fija de ministerios');
  assert.ok(!/cargarCatalogosPersona[\s\S]{0,80}e_ministerio\.innerHTML=h/.test(cred),'el combo no se llena con lista fija');
});

test('credenciales.html: la ficha sigue mostrando la filial de la persona',()=>{
  assert.ok(cred.includes('esc(p.filial_nombre)'),'la ficha debe mostrar filial_nombre escapado');
  assert.ok(cred.includes('if(p.filial_nombre)'),'solo si viene el dato');
});

test('credenciales.html: editar/alta preseleccionan filial y ministerio y enganchan el catalogo',()=>{
  const editar=between(cred,'function abrirEditar(){','function nuevaPersona(){');
  assert.ok(editar.includes('valorFilialId=p.id_filial'),'toma id_filial actual');
  assert.ok(editar.includes('valorFilialNombre=p.filial_nombre'),'toma filial_nombre de respaldo');
  assert.ok(editar.includes('renderComboFilial('),'preselecciona la filial');
  assert.ok(editar.includes('renderComboMinisterio('),'preselecciona el ministerio');
  assert.ok(editar.includes('cargarCatalogosPersona()'),'asegura el catalogo al abrir');
  const alta=between(cred,'function nuevaPersona(){','function nombreSeleccionado(');
  assert.ok(alta.includes('renderComboFilial("","")'),'alta limpia la filial');
  assert.ok(alta.includes('renderComboMinisterio("")'),'alta limpia el ministerio');
  assert.ok(alta.includes('cargarCatalogosPersona()'),'alta asegura el catalogo');
});

test('credenciales.html: el PUT de persona envia id_filial',()=>{
  assert.ok(cred.includes('var idFilial=parseInt(selFilial&&selFilial.value,10)||0'),'lee el id_filial elegido');
  assert.ok(cred.includes('data.id_filial=idFilial'),'lo agrega al body del PUT');
  assert.ok(cred.includes('if(idFilial>0||teniaFilial)data.id_filial=idFilial'),'lo omite solo si no habia filial');
  assert.ok(cred.includes('filialFueraCatalogo'),'no reenvia una filial fuera del catalogo activo sin cambios');
  assert.match(cred,/api\("\/credenciales\/persona\/"\+dni,\{method:"PUT"/);
});

test('credenciales.html: helpers de catalogo agregan la opcion "Actual: <valor>"',()=>{
  const block=between(cred,'/* CATALOGOS_PERSONA_BEGIN */','/* CATALOGOS_PERSONA_END */');
  const ctx=vm.createContext({esc});
  vm.runInContext(block,ctx);
  assert.equal(typeof ctx.opcionesCatalogo,'function');
  assert.equal(typeof ctx.opcionesFiliales,'function');

  const cat=[{nombre:'Pastor'},{nombre:'Diácono'},{nombre:'Presbítero'}];
  let h=ctx.opcionesCatalogo(cat,'nombre','DIACONO');
  assert.match(h,/<option value='Diácono' selected>Diácono<\/option>/,'coincide sin acentos/mayusculas y preselecciona el canonico');
  assert.doesNotMatch(h,/Actual:/);
  h=ctx.opcionesCatalogo(cat,'nombre','Obispo');
  assert.match(h,/data-fuera-catalogo='1' selected>Actual: Obispo<\/option>/,'valor fuera del catalogo se conserva');
  h=ctx.opcionesCatalogo(cat,'nombre','');
  assert.doesNotMatch(h,/Actual:/);
  h=ctx.opcionesCatalogo([{nombre:'<img src=x onerror="bad">'}],'nombre','x');
  assert.doesNotMatch(h,/<img/);
});

test('credenciales.html: el select de Filial preselecciona por id o nombre y conserva inactivas',()=>{
  const block=between(cred,'/* CATALOGOS_PERSONA_BEGIN */','/* CATALOGOS_PERSONA_END */');
  const ctx=vm.createContext({esc});
  vm.runInContext(block,ctx);
  const filiales=[{id_filial:3,nombre:'Filial Resistencia'},{id_filial:4,nombre:'Filial Corrientes'}];
  let h=ctx.opcionesFiliales(filiales,4,'');
  assert.match(h,/<option value='4' data-name='Filial Corrientes' selected>/);
  assert.doesNotMatch(h,/Actual:/,'una filial activa no necesita opcion Actual');
  h=ctx.opcionesFiliales(filiales,'', 'Filial Resistencia');
  assert.match(h,/<option value='3' data-name='Filial Resistencia' selected>/, 'sin id, matchea por nombre');
  h=ctx.opcionesFiliales(filiales,9,'Filial Histórica');
  assert.match(h,/data-fuera-catalogo='1' selected>Actual: Filial Histórica \(inactiva\)<\/option>/,'filial inactiva se conserva');
  h=ctx.opcionesFiliales(filiales,0,'');
  assert.doesNotMatch(h,/Actual:/,'id_filial=0 significa sin filial, no inventa opcion');
  assert.match(h,/<option value='' selected>|^<option value=''>--<\/option>/,'sin filial queda en la opcion vacia');
  h=ctx.opcionesFiliales([{id_filial:1,nombre:'<b>X</b>'}],1,'');
  assert.doesNotMatch(h,/<b>/);
});

test('credenciales.html: cargarCatalogosPersona pide ministerios (todas) y filiales activas y llena los combos',async()=>{
  const block=between(cred,'/* CATALOGOS_PERSONA_BEGIN */','/* CATALOGOS_PERSONA_END */');
  const els=new Map();
  const q=id=>{if(!els.has(id))els.set(id,{id,innerHTML:'',value:'',options:[]});return els.get(id);};
  const calls=[];
  const ctx=vm.createContext({
    q,esc,
    api:p=>{calls.push(p);
      if(p.indexOf('/ministerios')===0)return Promise.resolve([{id:1,nombre:'Pastor'},{id:2,nombre:'Diácono'}]);
      if(p==='/filiales')return Promise.resolve([{id_filial:3,nombre:'Filial Resistencia'}]);
      return Promise.resolve([]);}
  });
  vm.runInContext(block,ctx);
  ctx.valorMinisterioActual='DIACONO';
  ctx.valorFilialId=3;ctx.valorFilialNombre='Filial Resistencia';
  await ctx.cargarCatalogosPersona();
  assert.deepEqual(calls,['/ministerios?incluir_inactivos=1','/filiales']);
  assert.match(q('e_ministerio').innerHTML,/Diácono/);
  assert.match(q('e_id_filial').innerHTML,/Filial Resistencia/);
});

/* ============ Admin: listados con inactivos ============ */

test('admin.html: listados permiten incluir inactivos (entidades, personas, usuarios, catalogos y roles)',()=>{
  for(const t of ['cabeceras','filiales','anexos','miembros','obreros','personas','usuarios','ministerios','ciudades','roles']){
    assert.match(admin,new RegExp(t + ': false'),'estado por listado: '+t);
  }
  const head=between(admin,'function tblHead(','function tblFoot(');
  assert.ok(head.includes('Incluir inactivos'),'checkbox en la cabecera de la tabla');
  assert.ok(head.includes('toggleInactivos('),'el checkbox recarga el listado');
  assert.ok(head.includes('inactivosState[type] ? " checked" : ""'),'conserva el estado al re-renderizar');
  assert.ok(admin.includes('api(urlLista("filiales"))'),'Filiales usa la URL con parametro');
  const list=between(admin,'function loadList(','function loadListM(');
  assert.ok(list.includes('api(urlLista(type))'),'loadList usa la URL con parametro');
  const listM=between(admin,'function loadListM(','var mType');
  assert.ok(listM.includes('api(urlLista(type))'),'Miembros usa la URL con parametro');
  const toggle=between(admin,'function toggleInactivos(','/* LISTAS_INACTIVOS_END */');
  for(const t of ['cabeceras','filiales','anexos','miembros','obreros','personas','usuarios','ministerios','ciudades','roles']){
    assert.ok(new RegExp('load'+t.charAt(0).toUpperCase()+t.slice(1)+'\\(\\)').test(toggle),'toggle recarga '+t);
  }
});

test('admin.html: el parametro es incluir_inactivos=1 y el formulario sigue pidiendo solo activos',()=>{
  const block=between(admin,'/* LISTAS_INACTIVOS_BEGIN */','/* LISTAS_INACTIVOS_END */');
  assert.ok(block.includes('?incluir_inactivos=1'),'parametro correcto');
  assert.ok(block.includes('"/" + type'),'la URL se arma desde el tipo de listado');
  // Ficha v1: el select de Filial se llena con /filiales activas desde la ficha.
  assert.ok(admin.includes('api("/filiales")'),'ficha: Filial se carga de /filiales');
  assert.ok(admin.includes('api("/ministerios?incluir_inactivos=1")'),'ficha: Ministerio de /ministerios (todas)');
  assert.ok(!/loadSelect\([^)]*incluir_inactivos/.test(admin),'ningun select de formulario pide inactivos');
});

test('admin.html: helpers de inactivos (URL y badge) funcionan aislados',()=>{
  const block=between(admin,'/* LISTAS_INACTIVOS_BEGIN */','/* LISTAS_INACTIVOS_END */');
  const ctx=vm.createContext({});
  vm.runInContext(block,ctx);
  assert.equal(ctx.urlLista('filiales'),'/filiales','sin checkbox no manda parametro');
  ctx.inactivosState.filiales=true;
  assert.equal(ctx.urlLista('filiales'),'/filiales?incluir_inactivos=1','con checkbox manda parametro');
  assert.equal(ctx.tipoConInactivos('filiales'),true);
  assert.equal(ctx.tipoConInactivos('personas'),true,'personas tiene checkbox');
  assert.equal(ctx.tipoConInactivos('usuarios'),true,'usuarios tiene checkbox');
  assert.equal(ctx.tipoConInactivos('ministerios'),true,'ministerios tiene checkbox');
  assert.equal(ctx.tipoConInactivos('ciudades'),true,'ciudades tiene checkbox');
  assert.match(ctx.estadoBadge({activo:'S'}),/bg-g'>Activo</);
  assert.match(ctx.estadoBadge({activo:'N'}),/bg-r'>Inactivo</);
  assert.match(ctx.estadoBadge({}),/Activo/,'backend viejo sin campo activo se muestra Activo');
});

test('admin.html: cada fila de los listados muestra badge Activo/Inactivo',()=>{
  const pares=[
    ['function loadFiliales() {','function loadPersonas()'],
    ['function loadList(type','function loadListM(type'],
    ['function loadListM(type','var mType'],
    ['function loadResp(kind','function loadRespFilial()']
  ];
  for(const [from,end] of pares){
    const src=between(admin,from,end);
    assert.ok(src.includes('estadoBadge(d)'),from+' debe usar estadoBadge');
    assert.doesNotMatch(src,/dot g|dot r/,'sin el badge viejo en '+from);
  }
  const obrerosSrc=between(admin,'function loadObreros() {','function loadList(type');
  assert.ok(obrerosSrc.includes('estadoBadge(o)')||obrerosSrc.includes('estadoBadge(d)'),'obreros muestra estado');
  assert.ok(obrerosSrc.includes('aplicarFiltrosLista("obreros")'),'obreros con filtros');
});

test('admin.html: Personas muestra Filial y Ministerio si el endpoint los trae',()=>{
  const src=between(admin,'function loadPersonas()','function loadMiembros()');
  assert.ok(src.includes('listaFiltrosBarra("personas"'),'Personas: barra de filtros');
  assert.ok(src.includes('data-prov='),'Personas: atributo provincia para filtrar');
  assert.ok(src.includes('esc(d.filial_nombre || "-")'),'columna Filial escapada');
  assert.ok(src.includes('esc(d.ministerio || "-")'),'columna Ministerio escapada');
  assert.match(src,/<th>Filial<\/th>/);
  assert.match(src,/<th>Ministerio<\/th>/);
});

test('admin.html: Personas y Miembros abren la ficha de persona (pagina completa)',()=>{
  const personas=between(admin,'function loadPersonas()','function loadMiembros()');
  assert.ok(personas.includes('openFicha('),'Personas: Editar abre la ficha');
  assert.ok(!personas.includes('openForm('),'Personas: Editar ya no usa el modal');
  assert.ok(personas.includes('bi-pencil')&&personas.includes('btnE'),'Personas: boton Editar con icono');
  assert.ok(personas.includes('btnE + " " + btnM'),'Personas: Editar junto a Miembro/Foto/Eliminar');
  const listM=between(admin,'function loadListM(type','var mType');
  assert.ok(listM.includes('openFicha('),'Miembros: Editar abre la ficha de la persona');
  assert.ok(!listM.includes('openMiembroForm('),'Miembros: Editar ya no abre el modal de miembro');
  assert.ok(listM.includes('Alta como obrero'),'Miembros: accion Alta como obrero (adenda)');
  assert.ok(listM.includes('delItem('),'Miembros: Quitar usa delItem');
  assert.ok(listM.includes('miembros'),'Miembros: Quitar apunta a miembros');
  assert.ok(listM.includes('bi-pencil')&&listM.includes('bi-person-dash'),'Miembros: iconos de editar/quitar');
  assert.match(listM,/<th><\/th><\/tr><\/thead>/, 'Miembros: columna de acciones');
  const del=between(admin,'function delItem(','function openFoto(');
  assert.ok(del.includes('confirm('),'Quitar pide confirmacion');
  assert.ok(del.includes('method: "DELETE"'),'Quitar usa DELETE');
});

test('normalizacion: todos los scripts inline siguen parseando',()=>{
  for(const [name,html] of [['admin.html',admin],['credenciales.html',cred]]){
    for(const source of inlineScripts(html))new vm.Script(source,name);
  }
});
