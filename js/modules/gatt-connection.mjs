/** Encadre la séquence GATT après le sélecteur natif, sans bloquer indéfiniment. */
export async function runGattConnectionWithTimeout({
  device,
  run,
  timeoutMs = 30000,
  setTimeoutFn = setTimeout,
  clearTimeoutFn = clearTimeout
}) {
  let stage = 'gatt.connect';
  let timedOut = false;
  let timerId = null;
  const operation = Promise.resolve().then(() => run(nextStage => {
    if (typeof nextStage === 'string' && nextStage) stage = nextStage;
  }));
  const timeout = new Promise((resolve, reject) => {
    timerId = setTimeoutFn(() => {
      timedOut = true;
      const error = new Error('Délai maximal de connexion GATT dépassé à l’étape ' + stage + ' (' + timeoutMs + ' ms).');
      error.name = 'TimeoutError';
      error.stage = stage;
      error.timeoutMs = timeoutMs;
      reject(error);
    }, timeoutMs);
  });
  const closeLateConnection = () => {
    if (!timedOut || !device?.gatt?.connected) return;
    try { device.gatt.disconnect(); } catch {}
  };
  operation.then(closeLateConnection, () => {});
  try {
    return await Promise.race([operation, timeout]);
  } finally {
    if (timerId !== null) clearTimeoutFn(timerId);
  }
}
