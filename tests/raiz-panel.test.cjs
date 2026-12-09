// Raiz del sitio: sin pantalla/menu intermedio; / lleva directo al panel.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {spawn}=require('node:child_process');

const ROOT=path.join(__dirname,'..');
const server=fs.readFileSync(path.join(ROOT,'server.js'),'utf8');
const index=fs.readFileSync(path.join(ROOT,'public','index.html'),'utf8');
const PORT=3399;

test('server.js: GET / y /index.html redirigen 302 a /admin antes del estatico',()=>{
  const ruta=server.indexOf("app.get(['/', '/index.html']");
  const estatico=server.indexOf('app.use(express.static(PUBLIC_DIR');
  const proxy=server.indexOf('app.use(createProxyMiddleware(');
  assert.ok(ruta>=0,'falta la ruta raiz');
  assert.ok(ruta<estatico,'la redireccion va antes del estatico');
  assert.ok(ruta<proxy,'la redireccion va antes del proxy');
  assert.ok(server.includes("res.redirect(302, '/admin')"),'redirige 302 a /admin');
  assert.ok(server.includes("app.get(['/admin', '/admin/']"),'se mantiene el login del panel');
});

test('public/index.html: redirect inmediato sin menu intermedio',()=>{
  assert.ok(/<meta\s+http-equiv=["']refresh["'][^>]*url=\/admin/i.test(index),'meta refresh a /admin');
  assert.ok(index.includes("location.replace('/admin')"),'redirect por JS a /admin');
  assert.ok(index.includes('href="/admin"'),'enlace de respaldo al panel');
  assert.ok(!/list-group/.test(index),'no debe quedar el menu viejo');
  assert.ok(!/credenciales\.html/.test(index),'no debe linkear a la pagina vieja de credenciales');
  assert.ok(!/bootstrap(\.min)?\.css/.test(index),'sin CSS del menu viejo');
});

test('servidor real: GET / responde 302 Location /admin y /admin sirve el panel', async (t)=>{
  const child=spawn(process.execPath,['server.js'],{cwd:ROOT,env:Object.assign({},process.env,{PORT:String(PORT),BACKEND_URL:'http://127.0.0.1:9'}),stdio:['ignore','pipe','pipe']});
  t.after(()=>{ try{ child.kill(); }catch(e){} });
  let salida='';
  child.stdout.on('data',d=>{ salida+=String(d); });
  child.stderr.on('data',d=>{ salida+=String(d); });
  const esperar=async()=>{ for(let i=0;i<80;i++){ if(salida.includes('escuchando'))return true; await new Promise(r=>setTimeout(r,100)); } return false; };
  assert.equal(await esperar(),true,'el servidor no arranco: '+salida);
  const base='http://127.0.0.1:'+PORT;
  const raiz=await fetch(base+'/',{redirect:'manual'});
  assert.equal(raiz.status,302,'/ redirige 302');
  assert.equal(raiz.headers.get('location'),'/admin');
  const idx=await fetch(base+'/index.html',{redirect:'manual'});
  assert.equal(idx.status,302,'/index.html redirige 302');
  assert.equal(idx.headers.get('location'),'/admin');
  const panel=await fetch(base+'/admin',{redirect:'manual'});
  assert.equal(panel.status,200,'/admin sirve el panel');
  const html=await panel.text();
  assert.ok(html.includes('id="lp"')||html.includes('doLogin()'),'el panel es el login/administracion');
  assert.ok(!html.includes('list-group-item-action'),'el panel no es el menu viejo');
});
