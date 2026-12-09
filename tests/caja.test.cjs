// Pruebas de la Caja v1 frontend (contrato informes/especificacion-caja-v1.md §4/§5).
// No requieren backend ni navegador: validan marcado, scripts inline y la tabla
// obligatoria de importe en letras.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const PUBLIC=path.join(__dirname,'..','public');
const caja=fs.readFileSync(path.join(PUBLIC,'caja.html'),'utf8');
const cred=fs.readFileSync(path.join(PUBLIC,'credenciales.html'),'utf8');
const admin=fs.readFileSync(path.join(PUBLIC,'admin.html'),'utf8');
const server=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');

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
function letrasBlock(html,file){
  const b=html.indexOf('/* CAJA_LETRAS_BEGIN');
  const e=html.indexOf('/* CAJA_LETRAS_END */');
  if(b<0||e<0)throw new Error(file+': faltan los marcadores CAJA_LETRAS_BEGIN/END');
  return html.slice(b,e+'/* CAJA_LETRAS_END */'.length);
}
function letrasCtx(html,file){
  const ctx=vm.createContext({});
  vm.runInContext(letrasBlock(html,file),ctx);
  assert.equal(typeof ctx.numeroALetras,'function',file+': numeroALetras no esta definida');
  return ctx;
}

// Tabla obligatoria de 21 casos (spec Caja v1 §4).
const CASOS=[
  [0,'CERO PESOS'],
  [1,'UN PESO'],
  [2,'DOS PESOS'],
  [15,'QUINCE PESOS'],
  [21,'VEINTI\u00daN PESOS'],
  [30,'TREINTA PESOS'],
  [100,'CIEN PESOS'],
  [101,'CIENTO UN PESOS'],
  [110,'CIENTO DIEZ PESOS'],
  [200,'DOSCIENTOS PESOS'],
  [500,'QUINIENTOS PESOS'],
  [1000,'MIL PESOS'],
  [1001,'MIL UN PESOS'],
  [2000,'DOS MIL PESOS'],
  [10000,'DIEZ MIL PESOS'],
  [15000,'QUINCE MIL PESOS'],
  [100000,'CIEN MIL PESOS'],
  [1000000,'UN MILL\u00d3N DE PESOS'],
  [2000000,'DOS MILLONES DE PESOS'],
  [10000.50,'DIEZ MIL PESOS CON 50/100'],
  [0.50,'CERO PESOS CON 50/100'],
];

test('caja.html: todos los scripts inline parsean',()=>{
  const scripts=inlineScripts(caja);
  assert.ok(scripts.length>=2,'debe haber scripts inline (letras + app)');
  for(const source of scripts)new vm.Script(source);
});

test('caja.html: numeroALetras cumple los 21 casos obligatorios',()=>{
  const ctx=letrasCtx(caja,'caja.html');
  assert.equal(CASOS.length,21);
  for(const [n,esperado] of CASOS){
    assert.equal(ctx.numeroALetras(n),esperado,'numeroALetras('+n+')');
  }
});

test('credenciales.html: numeroALetras coincide con la tabla y con caja.html',()=>{
  const ctx=letrasCtx(cred,'credenciales.html');
  for(const [n,esperado] of CASOS){
    assert.equal(ctx.numeroALetras(n),esperado,'credenciales numeroALetras('+n+')');
  }
  const normalizar=s=>s.replace(/\r\n/g,'\n');
  assert.equal(normalizar(letrasBlock(cred,'credenciales.html')),normalizar(letrasBlock(caja,'caja.html')),
    'el bloque de letras debe ser identico en ambas paginas');
});

test('caja.html: las 10 pestanas del contrato existen dentro de la pagina',()=>{
  // Unificacion v1 (escpecificacion-unificacion-v1.md §4): se agrega la pestana Recibos.
  const esperadas=['resumen','cobrar','movimientos','recibos','extracciones','rendiciones','devoluciones','arqueos','historial','aranceles'];
  const encontradas=[...caja.matchAll(/data-tab="([a-z]+)"\s+onclick="irTab\('([a-z]+)'\)"/g)].map(m=>m[1]);
  assert.deepEqual([...new Set(encontradas)].sort(),esperadas.slice().sort(),'pestanas declaradas');
  for(const t of esperadas){
    assert.ok(caja.includes('id="tab-'+t+'"'),'falta la seccion tab-'+t);
  }
  assert.equal((caja.match(/class="tabpage active"/g)||[]).length,1,'una sola pestana activa al inicio');
});

test('caja.html: sin modales ni dialogos nativos',()=>{
  assert.ok(!/\.modal\b/i.test(caja),'no debe usar clases .modal');
  assert.ok(!/bootstrap\.Modal/.test(caja),'no debe usar bootstrap.Modal');
  assert.ok(!/data-bs-toggle\s*=\s*["']modal/i.test(caja),'no debe usar data-bs-toggle="modal"');
  assert.ok(!/<dialog[\s>]/i.test(caja),'no debe usar <dialog>');
  assert.ok(!/role\s*=\s*["']dialog/i.test(caja),'no debe usar role="dialog"');
  assert.ok(!/\balert\s*\(/.test(caja),'no debe usar alert()');
  assert.ok(!/\bconfirm\s*\(/.test(caja),'no debe usar confirm()');
  assert.ok(!/\bprompt\s*\(/.test(caja),'no debe usar prompt()');
});

test('caja.html: login inline y token solo en memoria, 401 vuelve al login',()=>{
  assert.ok(caja.includes('id="loginPage"'));
  assert.ok(caja.includes('id="loginEmail"'));
  assert.ok(caja.includes('id="loginPass"'));
  assert.match(caja,/var TOKEN = "", NIVEL = 0;/);
  assert.ok(!/localStorage|sessionStorage/.test(caja),'el token no debe persistirse en el navegador');
  assert.ok(caja.includes('if (r.status === 401) { doLogout(true)'),'un 401 debe volver al login inline');
  assert.ok(caja.includes('function doLogout(expirada)'));
});

test('caja.html: endpoints del contrato Caja v1',()=>{
  for(const ep of [
    '"/caja/cajas"',
    '"/caja/periodos?caja_id="',
    '"/caja/periodo/"',
    '"/cobrables?buscar="',
    '"/cobro"',
    '"/movimientos',
    '"/movimiento"',
    '"/anular"',
    '"/caja/rendiciones?periodo_id="',
    '"/caja/rendicion/" + id + "/confirmar"',
    '"/caja/rendicion/" + id + "/rechazar"',
    '"/arqueos"',
    '"/arqueo"',
    '"/cerrar"',
    '"/reabrir"',
    '"/reporte?tipo=cierre"',
    '"/caja/arancel"',
  ]){
    assert.ok(caja.includes(ep),'falta endpoint '+ep);
    assert.ok(!/\/caja\/[a-z]+\/(listar|detalle|nuevo)\b/.test(caja),'no debe inventar endpoints fuera del contrato');
  }
});

test('caja.html: cobrar deja resultado inline con recibo, letras y PDF en pestana nueva',()=>{
  assert.ok(caja.includes('id="cobResultado"'),'resultado inline del cobro');
  assert.ok(caja.includes('id="cobPanel"'),'panel de cobro inline');
  assert.ok(caja.includes('function pdfLinkHtml('),'helper de link PDF');
  const link=between(caja,'function pdfLinkHtml(','function abrirPdfNuevaPestana(');
  assert.match(link,/target='_blank'/,'el link al PDF debe abrir en pestana nueva');
  assert.match(caja,/rec\.importe_letras \|\| numeroALetras/,'el resultado debe mostrar letras');
  assert.match(caja,/recibo N\\u00b0/i,'el resultado debe mostrar el numero de recibo');
  assert.ok(caja.includes('buscarCobrables()'),'debe refrescar los saldos tras el cobro');
});

test('caja.html: anulacion con panel inline solo para nivel <= 2',()=>{
  const detalle=between(caja,'function detalleMovHtml(','function toggleMovDetalle(');
  assert.match(detalle,/nivel2\(\)/,'el panel de anulacion depende del nivel');
  assert.match(detalle,/Anular movimiento/);
  assert.match(detalle,/movAnularMotivo_/,'motivo inline en la fila');
  assert.match(detalle,/esc\(m\.motivo_anulacion\)/,'el motivo se escapa');
  const fn=between(caja,'function nivel2()','function perData()');
  assert.match(fn,/NIVEL <= 2/,'nivel2 debe exigir NIVEL <= 2');
});

test('caja.html: importe en letras visible bajo cada campo de importe',()=>{
  const campos=[...caja.matchAll(/oninput="actLetras\('([a-zA-Z]+)','([a-zA-Z]+)'\)"/g)];
  assert.ok(campos.length>=6,'debe haber letras en vivo bajo los campos de importe (encontrados '+campos.length+')');
  assert.match(caja,/actLetras\("ciEfectivo", "ciEfectivoLetras"\)/,'letras en vivo en el cierre');
  assert.match(caja,/actLetras\("arqEfectivo", "arqEfectivoLetras"\)/,'letras en vivo en el arqueo');
  for(const m of campos){
    assert.ok(caja.includes('id="'+m[1]+'"'),'falta input '+m[1]);
    assert.ok(caja.includes('id="'+m[2]+'"'),'falta letras '+m[2]);
  }
  assert.ok(caja.includes('"SON " + numeroALetras(num(inp.value))'),'las letras se recalculan en vivo');
});

test('caja.html: formato de moneda con separador de miles',()=>{
  const src=between(caja,'function formatearImporte(','function fecha(');
  const ctx=vm.createContext({});
  vm.runInContext(src,ctx);
  assert.equal(ctx.formatearImporte(10000),'$ 10.000,00');
  assert.equal(ctx.formatearImporte(1234567.89),'$ 1.234.567,89');
  assert.equal(ctx.formatearImporte(0),'$ 0,00');
  assert.equal(ctx.formatearImporte(-1500.5),'-$ 1.500,50');
});

test('caja.html: historial abre ?periodo=<id> en la misma pagina',()=>{
  assert.match(caja,/history\.pushState\(null, "", "\?periodo=" \+ num\(id\)\)/);
  assert.ok(caja.includes('new URLSearchParams(location.search)'),'debe leer ?periodo al iniciar');
  assert.ok(caja.includes('function verPeriodo('),'click en historial carga el periodo');
  assert.ok(caja.includes('function cargarPeriodos(paramId)'),'soporta periodo por parametro');
});

test('caja.html: header con caja, periodo, estado y tarjetas',()=>{
  for(const id of ['cajaSel','periodoSel','estadoBadge','statInicial','statIngresos','statEgresos','statDisponible','statEsperado','statDiferencia']){
    assert.ok(caja.includes('id="'+id+'"'),'falta '+id);
  }
  assert.ok(caja.includes('Caja / &Aacute;mbito'),'selector de caja/ambito');
  assert.ok(caja.includes('id="cierreCard"'),'panel de cierre');
  assert.ok(caja.includes('id="aperturaCard"'),'panel de apertura');
});

test('caja.html: responsive 1440/390 sin Bootstrap JS',()=>{
  assert.match(caja,/@media\(max-width:640px\)/);
  assert.match(caja,/@media\(max-width:900px\)/);
  assert.ok(caja.includes('bootstrap-icons'),'iconos por CDN');
  assert.ok(!/<script[^>]+bootstrap[^>]*\.js/i.test(caja),'sin Bootstrap JS');
  assert.ok(!/<script[^>]+src=/i.test(caja),'caja.html solo usa scripts inline');
});

test('caja.html: escapa datos del backend (XSS)',()=>{
  const src=between(caja,'function esc(','function formatearImporte(');
  const ctx=vm.createContext({});
  vm.runInContext(src,ctx);
  const payload='<img src=x onerror="window.__xss=1"><script>window.__xss=1<\/script>';
  const out=ctx.esc(payload);
  assert.ok(!/<img|<script/i.test(out));
  assert.ok(out.includes('&lt;img'));
  assert.ok(caja.includes('esc(m.concepto'),'concepto escapado en movimientos');
  assert.ok(caja.includes('esc((c.apellido'),'apellido escapado en cobrables');
  assert.ok(caja.includes('esc(r.caja_destino'),'caja destino escapada en rendiciones');
});

test('server.js: sirve /admin/caja con caja.html antes del proxy',()=>{
  assert.ok(server.includes("app.get(['/admin/caja', '/admin/caja/']"));
  assert.ok(server.includes("res.sendFile(path.join(PUBLIC_DIR, 'caja.html'))"));
  const ruta=server.indexOf("app.get(['/admin/caja', '/admin/caja/']");
  const proxy=server.indexOf("app.use(createProxyMiddleware(");
  assert.ok(ruta>=0&&proxy>ruta,'la ruta propia debe registrarse antes del proxy');
  assert.ok(server.includes("app.get(['/admin/credenciales', '/admin/credenciales/']"),'se mantienen las rutas previas');
});

test('admin.html: menu Central con Credenciales/Caja embebidos y Recibos',()=>{
  // Unificacion v1 (especificacion-unificacion-v1.md §1): Credenciales y Caja
  // dejan de abrir pestana nueva y pasan a goPage() con iframes embed=1.
  const central=admin.indexOf('<div class="nav-sec">Central</div>');
  const sistema=admin.indexOf('<div class="nav-sec">Sistema</div>');
  for(const pg of ['credenciales','caja','recibos']){
    const item=admin.indexOf('data-p="'+pg+'"');
    assert.ok(item>=0,'falta el item de menu '+pg);
    assert.ok(item>central&&item<sistema,'el item '+pg+' debe estar en la seccion Central');
  }
  assert.ok(admin.includes('<i class="bi bi-cash-stack"></i>Caja'),'el item Caja conserva icono y etiqueta');
  assert.ok(!admin.includes('data-href="/admin/credenciales"'),'Credenciales ya no abre pestana nueva');
  assert.ok(!admin.includes('data-href="/admin/caja"'),'Caja ya no abre pestana nueva');
});

test('credenciales.html: panel de Pago inline sin modales ni alert/confirm',()=>{
  assert.ok(cred.includes('id="pagoPanel"'),'contenedor inline del panel de pago');
  assert.ok(cred.includes('onclick=\\"abrirPanelPago()\\"'),'el boton Pago abre el panel inline');
  assert.ok(!cred.includes('onclick=\\"confirmarPago()\\"'),'el boton ya no usa el flujo con alert');
  for(const fn of ['function abrirPanelPago(','function confirmarPagoInline(','function actualizarLetrasPago(','function cajaObtenerArancel(','function cerrarPanelPago(']){
    assert.ok(cred.includes(fn),'falta '+fn);
  }
  const bloque=between(cred,'/* ==== Caja v1: panel de Pago inline','function toggleBaja(');
  assert.ok(!/\balert\s*\(/.test(bloque),'el panel de pago no debe usar alert()');
  assert.ok(!/\bconfirm\s*\(/.test(bloque),'el panel de pago no debe usar confirm()');
  assert.ok(!/\bprompt\s*\(/.test(bloque),'el panel de pago no debe usar prompt()');
  assert.ok(!/bootstrap\.Modal|\.modal\b/.test(bloque),'el panel de pago no debe usar modales');
  assert.ok(bloque.includes('id=\'pagoMedio\'')||bloque.includes("id='pagoMedio'"),'medio de pago inline');
  assert.ok(bloque.includes("id='pagoImporte'"),'importe inline');
  assert.ok(bloque.includes("id='pagoLetras'"),'letras en vivo');
  assert.ok(bloque.includes('target=\'_blank\''),'PDF del recibo en pestana nueva');
  assert.ok(bloque.includes('/caja/resumen'),'consulta arancel/resumen');
  assert.ok(bloque.includes('/caja/periodo/'),'cobra contra el periodo abierto');
  assert.ok(bloque.includes('/caja/arancel'),'fallback de arancel');
  assert.ok(bloque.includes('numeroALetras'),'vista previa de letras');
  assert.ok(bloque.includes('/credenciales/pago/'),'fallback legacy sin caja abierta');
  assert.ok(bloque.includes('aviso'),'muestra aviso inline en el fallback');
  assert.ok(bloque.includes('cajaPagoMsg('),'mensajes inline');
});
