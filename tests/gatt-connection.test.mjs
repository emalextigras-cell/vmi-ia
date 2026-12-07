import test from 'node:test';
import assert from 'node:assert/strict';
import { runGattConnectionWithTimeout } from '../js/modules/gatt-connection.mjs';

test('le watchdog identifie l’étape GATT bloquée', async () => {
  let fireTimeout;
  const device = { gatt: { connected: true, disconnect() { this.connected = false; } } };
  const pending = runGattConnectionWithTimeout({
    device,
    timeoutMs: 30000,
    setTimeoutFn: callback => { fireTimeout = callback; return 1; },
    clearTimeoutFn: () => {},
    run: async setStage => {
      setStage('service.command');
      return new Promise(() => {});
    }
  });
  await Promise.resolve();
  fireTimeout();
  await assert.rejects(pending, error =>
    error.name === 'TimeoutError' && error.stage === 'service.command' && error.timeoutMs === 30000
  );
});

test('une connexion GATT résolue après expiration est refermée', async () => {
  let fireTimeout;
  let resolveConnection;
  let disconnects = 0;
  const device = { gatt: { connected: false, disconnect() { disconnects++; this.connected = false; } } };
  const pending = runGattConnectionWithTimeout({
    device,
    timeoutMs: 15000,
    setTimeoutFn: callback => { fireTimeout = callback; return 1; },
    clearTimeoutFn: () => {},
    run: async setStage => {
      setStage('gatt.connect');
      await new Promise(resolve => { resolveConnection = resolve; });
      device.gatt.connected = true;
      return true;
    }
  });
  await Promise.resolve();
  fireTimeout();
  await assert.rejects(pending, error => error.name === 'TimeoutError');
  resolveConnection();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(device.gatt.connected, false);
  assert.equal(disconnects, 1);
});
test('l’application utilise le watchdog après le sélecteur Web Bluetooth', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.ok(source.includes("import { runGattConnectionWithTimeout } from './modules/gatt-connection.mjs'"));
  assert.ok(source.includes('runGattConnectionWithTimeout({'));
  assert.ok(source.includes("navigator.bluetooth.requestDevice("));
  assert.ok(source.includes("setStage('service.command')"));
});
