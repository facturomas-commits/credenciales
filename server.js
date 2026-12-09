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
