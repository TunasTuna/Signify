type MediaPipeGlobals = { Module?: unknown; ModuleFactory?: unknown };

// Legacy Hands leaves its initialized Emscripten Module on window. Tasks
// treats any existing Module as fresh options and mutates it during startup.
// Only lend Tasks these globals while its loaders run, including on retry.
let pending = Promise.resolve();

export function startIsolated<T>(initialize: () => Promise<T>) {
  const next = pending.then(async () => {
    const scope = globalThis as MediaPipeGlobals;
    const previousModule = scope.Module;
    const previousFactory = scope.ModuleFactory;
    try {
      scope.Module = undefined;
      scope.ModuleFactory = undefined;
      return await initialize();
    } finally {
      // Practice may have restarted while the user cancelled a slow startup.
      if (scope.Module == null) scope.Module = previousModule;
      scope.ModuleFactory = previousFactory;
    }
  });
  pending = next.then(() => {}, () => {});
  return next;
}

export class UnsupportedRuntime extends Error {}

export function trackingMessage(error: unknown, handsOnly = false) {
  if (error instanceof UnsupportedRuntime) return error.message;
  if (handsOnly) return 'Hand tracking could not start. Retry, or open Words in a fresh tab.';
  return 'Tracking could not start. Retry, or open the recorder in a new tab. Download any kept takes before reloading.';
}
