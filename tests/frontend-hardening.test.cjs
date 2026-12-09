// Pruebas de regresion del endurecimiento P0 del frontend (admin.html,
// credenciales.html y server.js). No requieren backend ni navegador.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const PUBLIC=path.join(__dirname,'..','public');
const admin=fs.readFileSync(path.join(PUBLIC,'admin.html'),'utf8');
const cred=fs.readFileSync(path.join(PUBLIC,'credenciales.html'),'utf8');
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
function decodeEntities(s){
  return s.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
}
function helpers(html,from,to){
  const ctx=vm.createContext({});
  vm.runInContext(between(html,from,to),ctx);
  return ctx;
}

const PAYLOAD='<img src=x onerror="window.__xss=1"><script>window.__xss=1<\/script>';

for(const [name,html] of [['admin.html',admin],['credenciales.html',cred]]){
  test(name+': todos los scripts inline parsean',()=>{
    for(const source of inlineScripts(html))new vm.Script(source);
  });
  test(name+': esc neutraliza payloads HTML/JS y escJs sobrevive al parseo',()=>{
    const end=name==='admin.html'?'function num(':'function htmlEsc(';
    const ctx=helpers(html,'function esc(',end);
    const esc=ctx.esc;
    assert.equal(typeof esc,'function');
    const out=esc(PAYLOAD);
    assert.doesNotMatch(out,/<img|<script/i);
    assert.match(out,/&lt;img/);
    assert.match(out,/&quot;/);
    const escJs=ctx.escJs;
    assert.equal(typeof escJs,'function');
    const literal=escJs(PAYLOAD);
    assert.doesNotMatch(literal,/<|>|"|'/);
    const decoded=decodeEntities(literal);
    assert.equal(vm.runInNewContext('('+decoded+')'),PAYLOAD);
  });
}

test('credenciales.html: escapa datos en mostrarPersona, busquedas, archivos y recibos',()=>{
  const persona=between(cred,'function mostrarPersona(p){','function mostrarEstado(');
  for(const field of ['esc(p.dni)','esc(p.nombre)','esc(p.apellido)','esc(p.localidad','esc(p.provincia_nombre','esc(p.ministerio)','esc(p.estado_civil)','esc(p.titulo_teologico)','esc(p.pastor)','esc(p.filial_nombre)']){
    assert.ok(persona.includes(field),'falta '+field);
  }
  assert.ok(cred.includes('escJs(p.dni)'),'elegirPersona debe recibir un literal escapado');
  assert.ok(cred.includes('safeImg(f.miniatura)'),'la miniatura de archivos debe validarse');
  assert.ok(cred.includes('esc(f.archivo)'),'el nombre de archivo debe escaparse');
  assert.ok(cred.includes('esc(r.iglesia)'),'la iglesia del recibo debe escaparse');
  assert.ok(cred.includes("esc(safeDate(c.fecha_vencimiento))"),'la fecha de vencimiento de la lista debe validarse/escaparse');
  assert.ok(cred.includes('safeImg(c.foto_base64)'),'la foto de la lista debe validarse');
});

test('credenciales.html: fecha_vencimiento solo se envia si el usuario la modifico',()=>{
  assert.ok(cred.includes('vencimientoOriginal=safeDate(p.fecha_vencimiento)'),'debe precargar el vencimiento del estado');
  assert.ok(cred.includes('vencimientoOriginal=venc;'),'debe sincronizar el valor original con /credenciales/estado');
  assert.ok(cred.includes('if(vencNuevo!==vencimientoOriginal)data.fecha_vencimiento=vencNuevo;'),'omitir el campo si no cambio');
  assert.ok(!/baja:q\("e_baja"\)\.checked\?"S":"N",fecha_vencimiento:/.test(cred),'no debe enviarse siempre');
});

test('admin.html: tablas con un solo <thead> por tabla',()=>{
  assert.ok(!/<table><thead>\s*<thead/.test(admin),'no debe haber thead duplicado');
  const head=between(admin,'function tblHead(','function tblFoot(');
  assert.ok(!head.includes('<thead>'),'tblHead no debe abrir thead');
  assert.ok(head.includes('<table>'),'tblHead debe abrir la tabla');
  assert.ok(admin.includes('return "</tbody></table></div></div>";'),'tblFoot debe cerrar tbody/tabla/divs');
});

test('admin.html: api() tolera respuestas no-JSON y usa el mensaje real',()=>{
  const api=between(admin,'function api(path, opt) {','function $(id)');
  assert.ok(api.includes('r.text()'),'debe leer text()');
  assert.ok(!/return r\.json\(\)/.test(api),'no debe usar r.json() directo');
  assert.ok(api.includes('JSON.parse(txt)'),'debe intentar parsear JSON');
  assert.ok(api.includes('throw new Error(msg)'),'debe lanzar el mensaje del backend');
});

test('admin.html: /miembros se filtra por id_persona en cliente',()=>{
  assert.ok(admin.includes('Number(lista[i] && lista[i].id_persona) === pid'),'debe comparar id_persona numerico');
  assert.ok(admin.includes('var pid = num(idPersona);'),'debe normalizar el id pedido');
});

test('admin.html: Usuarios/Roles usan endpoints y contratos reales',()=>{
  assert.ok(admin.includes('api("/usuarios/registro"'),'alta de usuario via /usuarios/registro');
  assert.ok(!admin.includes('api("/usuarios", {'),'no debe hacer POST /usuarios (404)');
  assert.ok(admin.includes('api("/roles" + (mId ? "/" + num(mId) : "")'),'roles via POST/PUT /roles');
  assert.ok(admin.includes('nombre_rol:'),'body de rol con nombre_rol');
  assert.ok(admin.includes('nivel_jerarquico: num('),'body de rol con nivel_jerarquico numerico');
  assert.ok(admin.includes('id_rol: v'),'edicion de usuario envia roles [{id_rol}]');
});

test('server.js: cabeceras, error generico y limite solo de paginas',()=>{
  for(const h of ['X-Content-Type-Options','X-Frame-Options','Referrer-Policy','Permissions-Policy']){
    assert.ok(server.includes(h),'falta '+h);
  }
  assert.ok(server.includes("nosniff")&&server.includes("SAMEORIGIN")&&server.includes("no-referrer"));
  assert.ok(server.includes('on: {')&&server.includes('error: handleProxyError'),'debe manejar on.error del proxy');
  assert.ok(server.includes('res.status(status).json('),'debe responder JSON generico');
  assert.ok(!/res\.status\(status\)\.json\([^)]*BACKEND_URL/.test(server),'no debe exponer BACKEND_URL en el body');
  assert.ok(server.includes("app.use(['/admin', '/admin/credenciales'], express.json({ limit: PAGE_BODY_LIMIT }))"),'limite solo en rutas propias');
  assert.ok(server.includes('app.get([\'/admin\', \'/admin/\']'),'se mantienen rutas /admin');
  assert.ok(server.includes("app.get(['/admin/credenciales', '/admin/credenciales/']"),'se mantiene /admin/credenciales');
  assert.ok(!server.includes("src "),'sin CSP estricta que rompa inline scripts');
});
