import assert from 'node:assert/strict';
import test from 'node:test';
import { formatCsvCell } from './formatters.js';

test('exporta texto literal en el CSV y conserva los valores numéricos', () => {
  for (const text of ['=nombre', ' +nombre', '-nombre', '\t@nombre']) {
    assert.equal(formatCsvCell(text), `"'${text}"`);
  }
  assert.equal(formatCsvCell('Nombre "de prueba", sede'), '"Nombre ""de prueba"", sede"');
  assert.equal(formatCsvCell(-25), '"-25"');
  assert.equal(formatCsvCell(null), '""');
});
