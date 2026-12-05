import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHpcService } from './hpc_service.mjs';
import { createSidecarHtml } from './ui.mjs';

function installEpipeGuard(proc = process) {
  const isEpipe = err => err?.code === 'EPIPE';
  for (const stream of [proc.stdout, proc.stderr]) {
    stream?.on?.('error', err => {
      if (!isEpipe(err)) throw err;
    });
  }
}

function startSelfReloadWatcher(directory, onChanged) {
  const pluginDirectory = resolve(directory, '../..');
  const snapshot = () => {
    try {
      const files = readdirSync(directory).filter(n => /\.(mjs|js|json)$/.test(n)).sort();
      return JSON.stringify([
        ...files.map(n => join(directory, n)),
        join(pluginDirectory, 'plugin.json'),
      ].filter(f => existsSync(f)).map(f => {
        const st = statSync(f);
        return [f, st.mtimeMs, st.size];
      }));
    } catch {
      return null;
    }
  };
  let baseline = snapshot();
  let pendingSig = null;
  let pendingSince = 0;
  const timer = setInterval(() => {
    const current = snapshot();
    if (!current) return;
    if (!baseline) {
      baseline = current;
      return;
    }
    if (current !== baseline) {
      if (current !== pendingSig) {
        pendingSig = current;
        pendingSince = Date.now();
      } else if (Date.now() - pendingSince >= 1500) {
        clearInterval(timer);
        onChanged();
      }
    } else {
      pendingSig = null;
      pendingSince = 0;
    }
  }, 800);
  timer.unref?.();
  return () => clearInterval(timer);
}

export async function startServer({
  loadSdk = () => import('sidecar_sdk'),
  env = process.env,
  service = null,
} = {}) {
  // SidecarApp skips token validation when ANTIGRAVITY_SIDECAR_UI_TOKEN is absent.
  // Fail closed so the HPC control pane never listens unauthenticated.
  if (!env.ANTIGRAVITY_SIDECAR_UI_TOKEN?.trim()) {
    console.error('[agy-hpc-copilot] sidecar UI disabled: missing ANTIGRAVITY_SIDECAR_UI_TOKEN');
    return null;
  }

  const { SidecarApp, Response } = await loadSdk();
  const app = new SidecarApp();
  const activeService = service || createHpcService({ env });

  const registerPostOnly = (path, handler) => {
    app.api(path, () => new Response(JSON.stringify({ ok: false, error: 'method_not_allowed' }), {
      status: 405,
      contentType: 'application/json',
      headers: { Allow: 'POST' },
    }), 'GET');
    app.api(path, async data => {
      try {
        return await handler(data || {});
      } catch (err) {
        return { ok: false, error: err?.message || 'request_failed' };
      }
    }, 'POST');
  };

  app.page('/', () => createSidecarHtml());

  registerPostOnly('/api/health', () => activeService.health());
  registerPostOnly('/api/profiles', () => activeService.listProfiles());
  registerPostOnly('/api/profile/save', data => activeService.saveProfile(data));
  registerPostOnly('/api/profile/delete', data => activeService.deleteProfile(data));
  registerPostOnly('/api/cdp/status', data => activeService.cdpStatus(data));
  registerPostOnly('/api/cdp/launch', data => activeService.cdpLaunch(data));
  registerPostOnly('/api/ssh/status', data => activeService.sshStatus(data));
  registerPostOnly('/api/script/generate', data => activeService.generateScript(data));
  registerPostOnly('/api/clipboard/copy', data => activeService.clipboardCopy(data));

  await app.run();
  return app;
}

const isMain = Boolean(process.argv[1]) && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  installEpipeGuard();
  const app = await startServer();
  if (app) {
    const stopWatching = startSelfReloadWatcher(dirname(fileURLToPath(import.meta.url)), async () => {
      try { await app.close(); } catch {}
      process.exit(0);
    });
    const shutdown = async () => {
      stopWatching();
      try { await app.close(); } catch {}
      process.exit(0);
    };
    for (const sig of ['SIGTERM', 'SIGINT']) {
      process.once(sig, () => { void shutdown(); });
    }
  }
}
