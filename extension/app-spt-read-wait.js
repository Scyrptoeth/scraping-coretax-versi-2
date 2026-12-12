export const sptReadWaitMs = 120000;

// Chrome may keep an injected read pending when the source isn't responsive.
export async function waitForSptRead(pending, {deadline, checkpoint, timeout, onLoading}) {
  const completed = pending.then(value => ({value}), error => ({error}));
  const showLoadingAt = Date.now() + 2000;
  for (;;) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw timeout();
    let timer;
    let result;
    try {
      const tick = new Promise(resolve => {timer = setTimeout(resolve, Math.min(250, remaining));});
      result = await Promise.race([completed, tick]);
    } finally {
      clearTimeout(timer);
    }
    await checkpoint();
    if (Date.now() >= deadline) throw timeout();
    if (result) {
      if ('error' in result) throw result.error;
      return result.value;
    }
    if (Date.now() >= showLoadingAt) onLoading?.(deadline - Date.now());
  }
}
