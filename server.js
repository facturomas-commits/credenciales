'use strict';

const express = require('express');
const fs = require('fs');
const path = require('path');
const { createProxyMiddleware } = require('http-proxy-middleware');

const PORT = process.env.PORT || 3301;
const BACKEND_URL = process.env.BACKEND_URL || 'http://172.168.20.183:3251';
const PUBLIC_DIR = path.join(__dirname, 'public');
const LOG_DIR = path.join(__dirname, 'logs');
const ERROR_LOG = path.join(LOG_DIR, 'proxy-errors.log');
// Limite de cuerpo SOLO para las rutas propias de la web (paginas/estaticos).
// El proxy mantiene streaming puro hacia Horse y NO se limita aca: hay uploads
// de fotos en base64 que pueden superar holgadamente 1 MB.
const PAGE_BODY_LIMIT = '1mb';

const app = express();
app.disable('x-powered-by');

// (a) Cabeceras de seguridad en TODAS las respuestas (paginas, estaticos y proxy).
// No se agrega CSP estricta a proposito: las paginas usan JS/CSS inline.
function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
}

app.use(function securityHeaders(req, res, next) {
  setSecurityHeaders(res);
  next();
});

// favicon: el navegador lo pide en todas las paginas; se responde 204 para no
// generar un 404 (ni ruido en logs) en el shell ni en el proxy al backend.
app.get('/favicon.ico', (req, res) => res.status(204).end());

// Limite de tamano para el body de las rutas propias (no afecta al proxy).
app.use(['/admin', '/admin/credenciales'], express.json({ limit: PAGE_BODY_LIMIT }));

// 1) Web estatica (admin.html, credenciales.html, membrete.jpg)
app.get(['/', '/index.html'], (req, res) => res.redirect(302, '/admin'));

// 1) Web estatica (admin.html, credenciales.html, membrete.jpg)
app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));

// 1b) Rutas estilo backend -> sirven la web NUEVA (evita que el proxy traiga la vieja)
app.get(['/admin', '/admin/'], (req, res) =>
  res.sendFile(path.join(PUBLIC_DIR, 'admin.html')));
app.get(['/admin/credenciales', '/admin/credenciales/'], (req, res) =>
  res.sendFile(path.join(PUBLIC_DIR, 'credenciales.html')));
// Caja v1: pagina propia sin modales (se sirve antes del proxy).
app.get(['/admin/caja', '/admin/caja/'], (req, res) =>
  res.sendFile(path.join(PUBLIC_DIR, 'caja.html')));
// Unificacion v1: /recibos (y /admin/recibos) abren el shell unico en la
// seccion Recibos; admin.html detecta la ruta y navega ahi tras el login.
app.get(['/recibos', '/recibos/', '/admin/recibos', '/admin/recibos/'], (req, res) =>
  res.sendFile(path.join(PUBLIC_DIR, 'admin.html')));

// (b) Errores del proxy: 502/504 con mensaje generico (sin IP/puerto interno)
// y registro en consola + logs/proxy-errors.log (fecha, metodo, path, error).
function proxyErrorStatus(err) {
  const code = (err && err.code) || '';
  if (code === 'ETIMEDOUT' || code === 'ESOCKETTIMEDOUT' || code === 'ECONNRESET') return 504;
  return 502;
}

function logProxyError(err, req, status) {
  const line = '[' + new Date().toISOString() + '] ' + req.method + ' ' + req.originalUrl +
    ' -> ' + status + ' :: ' + ((err && err.code) || '') + ' ' + ((err && err.message) || String(err));
  console.error(line);
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    fs.appendFileSync(ERROR_LOG, line + '\n');
  } catch (logErr) {
    // el registro es best-effort: nunca debe tumbar el servidor
    console.error('No se pudo escribir el log de proxy: ' + logErr.message);
  }
}

function handleProxyError(err, req, res) {
  const status = proxyErrorStatus(err);
  logProxyError(err, req, status);
  if (res.headersSent || res.writableEnded) {
    try { res.end(); } catch (e) { /* respuesta ya cerrada */ }
    return;
  }
  res.status(status).json({
    error: status === 504
      ? 'El servidor de datos no respondio a tiempo. Intente nuevamente.'
      : 'Servicio de datos no disponible. Intente nuevamente.',
  });
}

// 2) Todo lo demas (personas, credenciales, usuarios, filiales, ...) -> backend Horse

// ---- Configuracion OCR/IA (solo usuarios 1 y 2: Chagas / Barboza) ----
const OCR_CONFIG_FILE = 'D:\\Coequip\\ocr_local\\parser_config.json';
const APP_CONFIG_FILE = path.join(__dirname, '..', 'Teadem_sis', 'ServidorTEADEM', 'Win32', 'Debug', 'config.ini');
const APP_CONFIG_FILE_ALT = 'D:\\Teadem_sis\\ServidorTEADEM\\Win32\\Debug\\config.ini';

function leerIni(texto, seccion, clave, defecto) {
  const lineas = String(texto || '').split(/\r?\n/);
  let actual = '';
  for (const linea of lineas) {
    const sec = linea.match(/^\s*\[([^\]]+)\]\s*$/);
    if (sec) { actual = sec[1].trim().toLowerCase(); continue; }
    if (actual !== seccion.toLowerCase()) continue;
    const i = linea.indexOf('=');
    if (i < 0) continue;
    if (linea.slice(0, i).trim().toLowerCase() === clave.toLowerCase()) return linea.slice(i + 1).trim();
  }
  return defecto;
}

function setIni(texto, seccion, clave, valor) {
  const lineas = String(texto || '').replace(/\r\n/g, '\n').split('\n');
  let inicio = -1;
  let fin = lineas.length;
  let encontrado = -1;
  for (let i = 0; i < lineas.length; i++) {
    const sec = lineas[i].match(/^\s*\[([^\]]+)\]\s*$/);
    if (sec) {
      if (inicio >= 0) { fin = i; break; }
      if (sec[1].trim().toLowerCase() === seccion.toLowerCase()) inicio = i;
    }
  }
  if (inicio >= 0) {
    for (let i = inicio + 1; i < fin; i++) {
      const j = lineas[i].indexOf('=');
      if (j >= 0 && lineas[i].slice(0, j).trim().toLowerCase() === clave.toLowerCase()) { encontrado = i; break; }
    }
    if (encontrado >= 0) lineas[encontrado] = clave + '=' + valor;
    else lineas.splice(fin, 0, clave + '=' + valor);
  } else {
    lineas.push('', '[' + seccion + ']', clave + '=' + valor);
  }
  return lineas.join('\r\n');
}

function rutaConfigApp() {
  return fs.existsSync(APP_CONFIG_FILE_ALT) ? APP_CONFIG_FILE_ALT : APP_CONFIG_FILE;
}

function enviarJson(res, code, obj) {
  res.status(code).type('application/json').send(JSON.stringify(obj));
}

async function usuarioOcrPermitido(req) {
  const auth = String(req.headers.authorization || '');
  if (!auth.startsWith('Bearer ')) return 0;
  let uid = 0;
  try {
    const p = auth.slice(7).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    uid = Number(JSON.parse(Buffer.from(p, 'base64').toString('utf8')).usuario_id) || 0;
  } catch (e) { return 0; }
  if (uid !== 1 && uid !== 2) return 0;
  try {
    const r = await fetch(BACKEND_URL + '/usuarios/' + uid + '/accesos', { headers: { Authorization: auth } });
    if (!r.ok) return 0;
    const d = await r.json();
    if (!d || !d.es_superadmin) return 0;
    return uid;
  } catch (e) { return 0; }
}

app.use('/admin-api', express.json({ limit: '2mb' }));

app.get('/admin-api/ocr-config', async (req, res) => {
  const uid = await usuarioOcrPermitido(req);
  if (!uid) return enviarJson(res, 403, { error: 'Solo Chagas o Barboza pueden ver esta configuración' });
  try {
    let parser = {};
    if (fs.existsSync(OCR_CONFIG_FILE)) {
      try { parser = JSON.parse(fs.readFileSync(OCR_CONFIG_FILE, 'utf8')); } catch (e) { parser = {}; }
    }
    const ini = fs.existsSync(rutaConfigApp()) ? fs.readFileSync(rutaConfigApp(), 'utf8') : '';
    const key = leerIni(ini, 'DeepSeek', 'ApiKey', '');
    enviarJson(res, 200, {
      ia_habilitada: leerIni(ini, 'IA', 'Habilitada', 'S').toUpperCase() === 'S',
      api_key_configurada: !!key,
      api_key_final: key.length > 4 ? key.slice(-4) : '',
      ocr_url: leerIni(ini, 'OCRLocal', 'Url', 'http://127.0.0.1:3400'),
      parser_config: parser
    });
  } catch (e) { enviarJson(res, 500, { error: e.message }); }
});

app.put('/admin-api/ocr-config', async (req, res) => {
  const uid = await usuarioOcrPermitido(req);
  if (!uid) return enviarJson(res, 403, { error: 'Solo Chagas o Barboza pueden modificar esta configuración' });
  try {
    const data = req.body || {};
    if (data.parser_config && typeof data.parser_config === 'object') {
      fs.writeFileSync(OCR_CONFIG_FILE, JSON.stringify(data.parser_config, null, 2), 'utf8');
    }
    const ruta = rutaConfigApp();
    let ini = fs.existsSync(ruta) ? fs.readFileSync(ruta, 'utf8') : '';
    ini = setIni(ini, 'IA', 'Habilitada', data.ia_habilitada === false ? 'N' : 'S');
    if (data.eliminar_api_key === true) ini = setIni(ini, 'DeepSeek', 'ApiKey', '');
    else if (String(data.api_key || '').trim() !== '') ini = setIni(ini, 'DeepSeek', 'ApiKey', String(data.api_key).trim());
    fs.writeFileSync(ruta, ini, 'utf8');
    enviarJson(res, 200, { ok: true });
  } catch (e) { enviarJson(res, 500, { error: e.message }); }
});

app.use(createProxyMiddleware({
  target: BACKEND_URL,
  changeOrigin: true,
  xfwd: true,
  proxyTimeout: 120000,
  timeout: 120000,
  on: {
    proxyRes: function (proxyRes, req, res) {
      // asegura las cabeceras tambien en respuestas proxificadas
      if (!res.headersSent) setSecurityHeaders(res);
    },
    error: handleProxyError,
  },
}));

app.listen(PORT, '0.0.0.0', () => {
  console.log('Web TEADEM escuchando en http://0.0.0.0:' + PORT);
  console.log('API proxy -> ' + BACKEND_URL);
});
