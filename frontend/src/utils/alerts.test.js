import assert from 'node:assert/strict';
import { test } from 'node:test';
import Swal from 'sweetalert2';
import { confirmAction } from './alerts.js';

test('la confirmación entrega el nombre a SweetAlert2 como texto literal', async (t) => {
  const originalFire = Swal.fire;
  t.after(() => { Swal.fire = originalFire; });
  const title = '¿Retirar a Ana <3 & Martín?';
  const text = 'Verifica el nombre antes de continuar.';
  Swal.fire = async (options) => {
    assert.equal(options.titleText, title);
    assert.equal(options.text, text);
    assert.equal(Object.hasOwn(options, 'title'), false);
    assert.equal(Object.hasOwn(options, 'html'), false);
    return { isConfirmed: true };
  };

  assert.deepEqual(await confirmAction({ title, text }), { confirmed: true, value: '' });
});

test('una confirmación se monta dentro de su diálogo nativo y captura el teclado', async (t) => {
  const originalFire = Swal.fire;
  t.after(() => { Swal.fire = originalFire; });
  const dialog = { showPopover() {} };
  Swal.fire = async (options) => {
    assert.equal(options.target, dialog);
    assert.equal(options.keydownListenerCapture, true);
    assert.equal(options.topLayer, true);
    return { isConfirmed: false };
  };

  assert.deepEqual(await confirmAction({ title: 'Cancelar cita', target: dialog }), { confirmed: false, value: '' });
});
