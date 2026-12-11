'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const admin = fs.readFileSync(path.join(__dirname, '..', 'public', 'admin.html'), 'utf8');

test('Accesos: página y funciones principales', () => {
  assert.ok(admin.includes('data-p="accesos"'));
  assert.ok(admin.includes('id="pg-accesos"'));
  assert.ok(admin.includes('function loadAccesos'));
  assert.ok(admin.includes('function accSeleccionar'));
  assert.ok(admin.includes('function accGuardar'));
  assert.ok(admin.includes('function accRenderAlcances'));
});

test('Accesos: módulos y permisos separados', () => {
  for (const m of ['CABECERAS','FILIALES','ANEXOS','PERSONAS','MIEMBROS','OBREROS','MINISTERIOS','RESPONSABLES_FILIAL','RESPONSABLES_ANEXO','CAJA','RECIBOS','CREDENCIALES']) {
    assert.ok(admin.includes('"' + m + '"'), 'falta módulo ' + m);
  }
  assert.ok(admin.includes('"ver","crear","editar","eliminar"'));
});

test('Accesos: alcances jerárquicos', () => {
  assert.ok(admin.includes('GLOBAL'));
  assert.ok(admin.includes('CABECERA'));
  assert.ok(admin.includes('FILIAL'));
  assert.ok(admin.includes('ANEXO'));
});

test('Accesos: selects usan el ID correcto de cada nivel', () => {
  assert.ok(admin.includes("accOpciones(ACC.cabeceras, a.id_cabecera, 'id_cabecera')"));
  assert.ok(admin.includes("accOpciones(filiales, a.id_filial, 'id_filial')"));
  assert.ok(admin.includes("accOpciones(anexos, a.id_anexo, 'id_anexo')"));
});
