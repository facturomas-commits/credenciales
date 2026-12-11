// Pruebas de la Unificacion v1 del frontend (informes/especificacion-unificacion-v1.md).
// No requieren backend ni navegador: validan el shell unico (admin.html), el
// modo embed de credenciales.html/caja.html, el CSS oscuro de embed, la
// seccion Recibos y la pestana Recibos de Caja.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const ROOT=path.join(__dirname,'..');
const PUBLIC=path.join(ROOT,'public');
const admin=fs.readFileSync(path.join(PUBLIC,'admin.html'),'utf8');
const cred=fs.readFileSync(path.join(PUBLIC,'credenciales.html'),'utf8');
const caja=fs.readFileSync(path.join(PUBLIC,'caja.html'),'utf8');
const css=fs.readFileSync(path.join(PUBLIC,'assets','embed-dark.css'),'utf8');
const server=fs.readFileSync(path.join(ROOT,'server.js'),'utf8');

function inlineScripts(html){
  return [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
}
function between(html,from,to){
  const a=html.indexOf(from);
  if(a<0)throw new Error('no se encontro '+from);
  const b=html.indexOf(to,a);
  if(b<0)throw new Error('no se encontro '+to);
  return html.slice(a,b);
}

test('unificacion: todos los scripts inline de las 3 paginas parsean',()=>{
  for(const [name,html] of [['admin.html',admin],['credenciales.html',cred],['caja.html',caja]]){
    const scripts=inlineScripts(html);
    assert.ok(scripts.length>=1,name+': debe tener scripts inline');
    for(const source of scripts)new vm.Script(source,name);
  }
});

test('shell: iframes embed de Credenciales y Caja, sin borde y alto completo',()=>{
  assert.ok(admin.includes('id="ifCredenciales"'),'falta el iframe de Credenciales');
  assert.ok(admin.includes('id="ifCaja"'),'falta el iframe de Caja');
  assert.match(admin,/id="ifCredenciales"[\s\S]*?src="about:blank"/,'el iframe arranca sin cargar');
  assert.ok(admin.includes('/admin/credenciales?embed=1'),'Credenciales se carga con embed=1');
  assert.ok(admin.includes('/admin/caja?embed=1'),'Caja se carga con embed=1');
  assert.match(admin,/\.embed-frame\{width:100%;height:calc\(100vh - var\(--navbar-h\)\);border:0/,
    'iframe a ancho completo, alto de viewport y sin borde');
  assert.ok(admin.includes('class="embed-frame with-bar"'),'Caja tiene en cuenta la barra de contexto');
  assert.match(admin,/\.embed-frame\.with-bar\{height:calc\(100vh - var\(--navbar-h\) - 46px\)/);
});

test('shell: sin doble scroll (la pagina no scrollea cuando hay embed)',()=>{
  assert.ok(admin.includes('body.embed-mode{overflow:hidden}'),'el shell no debe scrollear con embed');
  assert.ok(admin.includes('body.embed-mode .main{padding:0;min-height:0;overflow:hidden}'),'main sin padding ni scroll propio');
  assert.match(admin,/\.page-embed\.active\{display:flex;flex-direction:column\}/,'la pagina embed ocupa el area');
});

test('shell: un solo login y token por postMessage con nivel',()=>{
  const login=between(admin,'function doLogin()','function doLogout()');
  assert.ok(login.includes('NIVEL = num(d.nivel_maximo)'),'el shell guarda el nivel del login');
  assert.ok(login.includes('entrarApp()') || login.includes('enviarSesionAIframes()'),'el login propaga la sesion a los iframes');
  assert.match(admin, /function entrarApp\(\)[\s\S]*?enviarSesionAIframes\(\)/,'entrarApp propaga la sesion');
  assert.match(admin,/postToFrame\("ifCredenciales", \{ type: "teadem:token", token: TOKEN, nivel: NIVEL \}\)/);
  assert.match(admin,/postToFrame\("ifCaja", \{ type: "teadem:token", token: TOKEN, nivel: NIVEL \}\)/);
  assert.match(admin,/postMessage\(msg, location\.origin\)/,'nunca targetOrigin "*"');
  assert.ok(!/postMessage\([^)]*,\s*"\*"\)/.test(admin),'no debe usar targetOrigin "*"');
});

test('shell: logout avisa a los modulos embebidos',()=>{
  const logout=between(admin,'function doLogout()','function toggleSB()');
  assert.match(logout,/postToFrame\("ifCredenciales", \{ type: "teadem:logout" \}\)/);
  assert.match(logout,/postToFrame\("ifCaja", \{ type: "teadem:logout" \}\)/);
  assert.match(logout,/NIVEL = 0/,'el logout limpia el nivel');
});

test('shell: escucha el handshake de los iframes y reenvia la sesion',()=>{
  assert.ok(admin.includes('d.type === "teadem:ready"'),'atiende el ready de los embebidos');
  assert.ok(admin.includes('ev.source === fC.contentWindow'),'valida el origen del mensaje');
  assert.ok(admin.includes('d.type === "teadem:expired"'),'un 401 en embed cierra la sesion del shell');
  assert.ok(admin.includes('d.type === "teadem:caja-state"'),'sincroniza el contexto de caja');
});

test('shell: la seccion Credenciales/Caja usa goPage y no abre pestanas nuevas',()=>{
  assert.ok(!admin.includes('data-href="/admin/credenciales"'),'Credenciales ya no usa data-href');
  assert.ok(!admin.includes('data-href="/admin/caja"'),'Caja ya no usa data-href');
  assert.ok(admin.includes('if (pg === "credenciales" || pg === "caja") { abrirEmbed(pg); return; }'));
  const nav=admin.indexOf('<div class="nav-sec">Central</div>');
  const sistema=admin.indexOf('<div class="nav-sec">Sistema</div>');
  for(const pg of ['credenciales','caja','recibos']){
    const pos=admin.indexOf('data-p="'+pg+'"');
    assert.ok(pos>nav&&pos<sistema,'item '+pg+' en Central');
  }
});

test('shell: seccion Recibos con filtros, totales, PDF y asignacion',()=>{
  for(const id of ['recCaja','recPeriodo','recDesde','recHasta','recEstado','recHist','recTotales','recLista','recAviso']){
    assert.ok(admin.includes('id="'+id+'"'),'falta el control '+id);
  }
  const rec=between(admin,'function loadRecibos()','function verPdfRecibo(');
  assert.ok(rec.includes('"/caja/recibos"'),'consulta el listado unificado');
  assert.ok(rec.includes('"periodo_id=" + per'),'filtra por periodo');
  assert.ok(rec.includes('"desde="')&&rec.includes('"hasta="'),'filtra por desde/hasta');
  assert.ok(rec.includes('"estado="'),'filtra por estado');
  assert.ok(rec.includes('"todos=1"'),'incluye historicos');
  assert.ok(rec.includes('"/credenciales/recibos"'),'fallback al listado legacy');
  for(const th of ['N&deg;','Fecha','Iglesia / Concepto','Cant.','Importe','Medio','Origen','HIST']){
    assert.ok(admin.includes(th),'falta columna '+th);
  }
  assert.ok(admin.includes('Importe total'),'muestra el total filtrado');
  assert.ok(admin.includes('function periodoAsignable()'),'calcula el periodo ABIERTO');
  assert.ok(admin.includes('function verPdfRecibo('),'Ver PDF por recibo');
  assert.match(admin,/api\("\/credenciales\/recibo\/" \+ encodeURIComponent\(numero\)\)/);
  assert.ok(admin.includes('"/asignar"'),'asigna el recibo al periodo');
  assert.ok(admin.includes('id_periodo: num(idPeriodo)')&&admin.includes('medio_pago: medio'),'body de asignacion');
  assert.ok(admin.includes('function fechaISO(v)'),'normaliza la fecha del backend (ISO o dd/mm/aaaa)');
  const isoFn = between(admin,'function fechaISO(v)','function normalizarRecibos(');
  const ctx = vm.createContext({});
  vm.runInContext(isoFn, ctx);
  assert.equal(ctx.fechaISO('2026-12-02'),'2026-12-02');
  assert.equal(ctx.fechaISO('09/12/2026'),'2026-12-09');
  assert.equal(ctx.fechaISO(''),'');
  assert.ok(admin.includes('window.open("", "_blank")'),'el PDF abre en pestana nueva (blob)');
});

test('shell: la seccion Recibos no usa modales ni dialogos nativos',()=>{
  const seccion=between(admin,'<div class="page" id="pg-recibos">','</main></div>');
  for(const patron of [/class="mo\b/,/class='mo\b/,/bootstrap\.Modal/,/<dialog[\s>]/i,/role\s*=\s*["']dialog/i,/\balert\s*\(/,/\bconfirm\s*\(/,/\bprompt\s*\(/]){
    assert.ok(!patron.test(seccion),'la seccion Recibos no debe usar '+patron);
  }
});

test('embed-dark.css: existe y estiliza fondos, cards, inputs, tablas, titulos y botones',()=>{
  assert.ok(css.length>1000,'la hoja de embed debe existir y tener contenido');
  assert.ok(css.includes('html.embed-dark body{background:#09090b!important'),'fondo oscuro');
  assert.ok(css.includes('html.embed-dark .card{background:#121215!important'),'cards oscuras');
  assert.ok(css.includes('html.embed-dark .form-control'),'inputs oscuros');
  assert.ok(css.includes('html.embed-dark .form-select'),'selects oscuros');
  assert.ok(css.includes('html.embed-dark .table'),'tablas oscuras');
  assert.ok(css.includes('html.embed-dark .card h6'),'titulos legibles');
  assert.ok(css.includes('html.embed-dark .btn-primary'),'botones integrados');
  assert.ok(css.includes('html.embed-dark .header{display:none!important}'),'sin header propio en embed');
  assert.ok(css.includes('html.embed-dark #loginBox{display:none!important}'),'sin login propio en embed');
  // No debe ocultar ni romper el layout de los modulos embebidos.
  assert.ok(!/html\.embed-dark[^{]*(#mainBox|\.card|table|#listaData)[^{]*\{[^}]*display\s*:\s*none/i.test(css),
    'el embed CSS no debe ocultar el contenido');
});

test('credenciales.html: modo embed (link CSS, deteccion, header/login ocultos)',()=>{
  assert.ok(cred.includes('<link rel="stylesheet" href="/assets/embed-dark.css">'),'carga la hoja de embed');
  assert.ok(cred.includes('classList.add("embed-dark")'),'marca el documento en embed');
  assert.ok(cred.includes('setAttribute("data-bs-theme","dark")'),'Bootstrap en tema oscuro');
  assert.ok(cred.includes('new URLSearchParams(location.search).get("embed")==="1"'),'detecta embed=1');
  assert.ok(cred.includes('function embedListo()'),'estado de espera de sesion');
  assert.ok(cred.includes('document.querySelector(".header")')&&cred.includes('hd.style.display="none"'),'oculta el header propio');
  assert.ok(cred.includes('q("loginBox").style.display="none"'),'oculta el login propio');
});

test('credenciales.html: embed recibe token, inicializa y responde al logout',()=>{
  assert.ok(cred.includes('function aplicarSesionEmbed(token,nivel)'),'aplica la sesion del shell');
  const fn=between(cred,'function aplicarSesionEmbed(','function embedListo(');
  assert.ok(fn.includes('cargarProvincias()'),'carga provincias al recibir token');
  assert.ok(fn.includes('cargarLista()'),'carga la lista al recibir token');
  assert.ok(fn.includes('modoConsulta=NIVEL>=10'),'respeta el nivel de consulta');
  assert.ok(cred.includes('d.type==="teadem:token"'),'escucha el token');
  assert.ok(cred.includes('d.type==="teadem:logout"'),'escucha el logout');
  assert.ok(cred.includes('window.parent.postMessage({type:"teadem:ready"},location.origin)'),'handshake al shell');
});

test('credenciales.html: sin embed mantiene el login y el flujo actual',()=>{
  const logout=between(cred,'function logout(){','function cargarProvincias(){');
  assert.ok(logout.includes('q("loginBox").style.display="block"'),'sin embed se vuelve al login propio');
  assert.ok(cred.includes('if(EMBED){'),'el header embebido se decide con EMBED');
  assert.ok(!/@media[^{]*\{[^}]*\.header\s*\{[^}]*display\s*:\s*none/i.test(between(cred,'<style>','</style>')),
    'el header normal no se oculta en modo standalone');
});

test('credenciales.html: recibo manual con medio de pago y aviso de caja',()=>{
  assert.ok(cred.includes('id="r_medio"'),'selector de medio de pago en el recibo');
  const fn=between(cred,'function generarRecibo(){','// ---------- Lista de credenciales');
  assert.ok(fn.includes('medio_pago:medio'),'envia medio_pago');
  assert.ok(fn.includes('d.aviso'),'muestra el aviso de caja');
  assert.ok(fn.includes('Asentado en caja'),'informa si quedo asentado en caja');
  assert.ok(fn.includes('id="r_resultado"')||fn.includes("q(\"r_resultado\")"),'resultado inline del recibo');
});

test('caja.html: modo embed oculta login y header propios y espera el token',()=>{
  assert.match(caja,/html\.embed \.login-page\{display:none!important\}/);
  assert.match(caja,/html\.embed \.topbar\{display:none!important\}/);
  assert.ok(caja.includes('window.__TEADEM_EMBED__'),'detecta embed=1');
  assert.ok(caja.includes('function aplicarSesionEmbed(token, nivel)'),'aplica la sesion del shell');
  assert.ok(caja.includes('iniciarCaja()'),'inicializa la caja con el token del shell');
  assert.ok(caja.includes('d.type === "teadem:token"'),'escucha el token');
  assert.ok(caja.includes('d.type === "teadem:logout"'),'escucha el logout');
  assert.ok(caja.includes('window.parent.postMessage({ type: "teadem:ready" }, location.origin)'),'handshake al shell');
  const logout=between(caja,'function doLogout(expirada)','/* ================= seleccion de caja');
  assert.ok(logout.includes('q("loginPage").style.display = "flex"'),'sin embed mantiene el login propio');
});

test('caja.html: pestana Recibos del periodo con total y PDF',()=>{
  assert.ok(caja.includes('data-tab="recibos"'),'boton de la pestana Recibos');
  assert.ok(caja.includes('id="tab-recibos"'),'seccion de la pestana Recibos');
  assert.ok(caja.includes('if (tab === "recibos") { cargarRecibos(); return; }'),'carga al abrir la pestana');
  assert.ok(caja.includes('id="recListaWrap"')&&caja.includes('id="recTotales"'),'lista y totales');
  assert.ok(caja.includes('api("/caja/recibos?periodo_id=" + PERIODO_ID)'),'consulta los recibos del periodo');
  const fn=between(caja,'function cargarRecibos()','/* ============ Embed mode');
  assert.ok(fn.includes('res.totales'),'usa los totales del backend');
  assert.ok(fn.includes('importe_letras'),'muestra el importe en letras');
  assert.ok(fn.includes('verPdfRecibo('),'link PDF por recibo');
  assert.ok(caja.includes('api("/credenciales/recibo/" + encodeURIComponent(numero))'),'PDF por numero de recibo');
  assert.ok(!/bootstrap\.Modal|\.modal\b/.test(between(caja,'function cargarRecibos()','/* ============ Embed mode')),'sin modales');
});

test('caja.html: abrir periodo propone el mes actual (YYYY-MM)',()=>{
  const render=between(caja,'function renderResumen()','function calcCierre()');
  assert.ok(render.includes('q("apPeriodo").value = mesActual();'),'default = mes actual');
  assert.ok(!render.includes('mesSiguiente(lst[0].periodo)'),'ya no propone el mes siguiente al ultimo periodo');
  assert.ok(caja.includes('function mesActual()'),'helper de mes actual');
});

test('server.js: /recibos sirve el shell unico antes del proxy',()=>{
  assert.ok(server.includes("app.get(['/recibos', '/recibos/', '/admin/recibos', '/admin/recibos/']"),'ruta /recibos');
  assert.ok(server.includes("res.sendFile(path.join(PUBLIC_DIR, 'admin.html'))"),'sirve el shell');
  const ruta=server.indexOf("app.get(['/recibos'");
  const proxy=server.indexOf('app.use(createProxyMiddleware(');
  assert.ok(ruta>=0&&proxy>ruta,'la ruta propia debe registrarse antes del proxy');
});
