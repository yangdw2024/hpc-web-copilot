import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  DEFAULT_PROFILE,
  createHpcService,
  deleteProfile,
  evaluateGuardrails,
  generateJobScript,
  listProfiles,
  parseProfileEnv,
  parseSlurmSinfo,
  parseSlurmSqueue,
  probeCdp,
  probeSshCluster,
  saveProfile,
  validatePortalUrl,
  validateProfileId,
  validateSshHost,
} from '../agy-hpc-copilot/sidecars/hpc_copilot_hub/hpc_service.mjs';
import { startServer } from '../agy-hpc-copilot/sidecars/hpc_copilot_hub/server.mjs';
import { createSidecarHtml } from '../agy-hpc-copilot/sidecars/hpc_copilot_hub/ui.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../..');
const PLUGIN_ROOT = resolve(__dirname, '../agy-hpc-copilot');

const ALLOWED_PLUGIN_KEYS = new Set([
  'name',
  'displayName',
  'version',
  'description',
  'logo',
  'suggestedPrompts',
  'author',
  'homepage',
  'repository',
  'disabled',
]);

async function findFreePort() {
  return await new Promise((resolvePort, reject) => {
    const srv = createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(err => (err ? reject(err) : resolvePort(port)));
    });
  });
}

test('manifest schema, asset paths, and version sync match package.json', () => {
  const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'));
  const plugin = JSON.parse(readFileSync(join(PLUGIN_ROOT, 'plugin.json'), 'utf8'));
  const sidecar = JSON.parse(readFileSync(join(PLUGIN_ROOT, 'sidecars/hpc_copilot_hub/sidecar.json'), 'utf8'));
  const rootSkill = readFileSync(join(REPO_ROOT, 'SKILL.md'), 'utf8');
  const pluginSkill = readFileSync(join(PLUGIN_ROOT, 'skills/hpc-web-copilot/SKILL.md'), 'utf8');

  for (const key of Object.keys(plugin)) {
    assert.ok(ALLOWED_PLUGIN_KEYS.has(key), `Unexpected plugin.json field: ${key}`);
  }
  assert.equal(plugin.name, 'agy-hpc-copilot');
  assert.equal(plugin.version, pkg.version);
  assert.ok(existsSync(join(PLUGIN_ROOT, plugin.logo)));
  assert.equal(sidecar.command, 'node');
  assert.deepEqual(sidecar.args, ['server.mjs']);
  assert.equal(sidecar.ui_config.views[0].entrypoint, 'SIDECAR_UI_ENTRYPOINT_AUX_PANE');
  assert.match(rootSkill, new RegExp(`^version:\\s*${pkg.version.replace(/\./g, '\\.')}$`, 'm'));
  assert.match(pluginSkill, new RegExp(`^version:\\s*${pkg.version.replace(/\./g, '\\.')}$`, 'm'));
});

test('profile CRUD, parser round-trip, and strict input validation', t => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-hpc-profiles-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const saved = saveProfile(dir, 'demo_uni', {
    CLUSTER_NAME: 'demo_uni',
    TRANSPORT: 'ssh',
    SCHEDULER: 'slurm',
    PORTAL_URL: 'https://hpc.example.edu/portal',
    SSH_HOST: 'demo-cluster',
    SSH_PORT: '2222',
    ALLOWED_WORKDIR: '/public/home/shared/alice',
    EXCLUDE_NODES: 'node20,node21',
    MAX_CPUS_SAFE: '48',
    MAX_MEM_GB_SAFE: '192',
  });
  assert.equal(saved.id, 'demo_uni');
  assert.equal(saved.data.SSH_HOST, 'demo-cluster');
  assert.equal(saved.data.TRANSPORT, 'ssh');

  const listed = listProfiles(dir);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].data.EXCLUDE_NODES, 'node20,node21');

  const parsed = parseProfileEnv('CLUSTER_NAME="lab" # comment\nMAX_CPUS_SAFE=32\n');
  assert.equal(parsed.CLUSTER_NAME, 'lab');
  assert.equal(parsed.MAX_CPUS_SAFE, '32');

  assert.throws(() => validateProfileId('../evil'));
  assert.throws(() => validateProfileId('bad/name'));
  assert.throws(() => validatePortalUrl('javascript:alert(1)'));
  assert.throws(() => validatePortalUrl('file:///etc/passwd'));
  assert.throws(() => validateSshHost('-oProxyCommand=evil'));
  assert.throws(() => validateSshHost('host;rm -rf /'));

  const del = deleteProfile(dir, 'demo_uni');
  assert.equal(del.deleted, true);
  assert.equal(listProfiles(dir).length, 0);
});

test('guardrails block excluded nodes / workdir escape and generate Slurm, SGE, PBS scripts', () => {
  const profile = {
    ...DEFAULT_PROFILE,
    JOB_PREFIX: 'LAB',
    ALLOWED_WORKDIR: '/public/home/shared/alice',
    EXCLUDE_NODES: 'node20',
    MAX_CPUS_SAFE: '32',
    MAX_MEM_GB_SAFE: '128',
    SCRATCH_MODE: 'tmp',
  };

  const blocked = evaluateGuardrails(profile, {
    software: 'gaussian',
    cores: 64,
    memGb: 256,
    node: 'node20',
    workdir: '/public/home/other/escape',
  });
  assert.equal(blocked.level, 'block');
  assert.ok(blocked.checks.some(c => c.code === 'WORKDIR_OUTSIDE_ALLOWED' && c.severity === 'block'));
  assert.ok(blocked.checks.some(c => c.code === 'NODE_EXCLUDED' && c.severity === 'block'));
  assert.ok(blocked.checks.some(c => c.code === 'CORES_EXCEED_SAFE' && c.severity === 'warn'));

  const g16 = generateJobScript(profile, {
    software: 'gaussian',
    scheduler: 'slurm',
    jobName: 'mol_opt',
    inputFile: 'mol_opt.gjf',
    cores: 32,
    memGb: 120,
    workdir: '/public/home/shared/alice/proj1/mol_opt',
  });
  assert.equal(g16.guardrails.level, 'ok');
  assert.match(g16.script, /#SBATCH --job-name=LAB_mol_opt/);
  assert.match(g16.script, /#SBATCH --exclude=node20/);
  assert.match(g16.script, /trap cleanup EXIT/);
  assert.match(g16.script, /formchk -MS/);

  const orcaSge = generateJobScript(profile, {
    software: 'orca',
    scheduler: 'sge',
    jobName: 'sp_calc',
    inputFile: 'mol.inp',
    cores: 16,
    memGb: 64,
    workdir: '/public/home/shared/alice/proj1/orca_sp',
  });
  assert.match(orcaSge.script, /#\$ -pe smp 16/);
  assert.match(orcaSge.script, /orca_2mkl "mol" -molden/);

  const gmxPbs = generateJobScript(profile, {
    software: 'gromacs',
    scheduler: 'pbs',
    jobName: 'md_run',
    inputFile: 'md_prod',
    cores: 24,
    memGb: 64,
    workdir: '/public/home/shared/alice/proj1/gmx',
  });
  assert.match(gmxPbs.script, /#PBS -l select=1:ncpus=24:mem=64gb/);
  assert.match(gmxPbs.script, /-cpi "md_prod\.cpt" -append/);

  assert.throws(() => generateJobScript(profile, { software: 'gaussian', jobName: 'ok;whoami' }));
});

test('CDP probe, Slurm parsers, and read-only SSH probe use safe arguments', async () => {
  const cdp = await probeCdp(9222, async url => {
    if (url.endsWith('/json/version')) return { Browser: 'Edg/136.0' };
    if (url.endsWith('/json/list')) {
      return [
        { id: '1', type: 'page', title: 'KKVIEW HPC Console', url: 'https://hpc.example.edu/console' },
        { id: '2', type: 'service_worker', title: 'sw', url: 'https://hpc.example.edu/sw.js' },
      ];
    }
    return null;
  });
  assert.equal(cdp.online, true);
  assert.equal(cdp.tabs.length, 1);
  assert.equal(cdp.tabs[0].looksLikeHpc, true);

  const nodes = parseSlurmSinfo('node01|normal|mix|32/32/0/64|256000|128000|31.4\n');
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].cpusIdle, 32);
  assert.equal(nodes[0].cpusTotal, 64);

  const jobs = parseSlurmSqueue('1024|LAB_opt|normal|R|01:22:10|1|node01\n');
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].id, '1024');

  let capturedCall = null;
  const sshRes = await probeSshCluster(
    { ...DEFAULT_PROFILE, SSH_HOST: 'lab-hpc', SSH_PORT: '22', SCHEDULER: 'slurm' },
    async (cmd, args, opts) => {
      capturedCall = { cmd, args, opts };
      return {
        stdout: '__NODES__\nnode01|normal|idle|0/64/0/64|256000|240000|0.1\n__JOBS__\n2048|LAB_sp|normal|PD|0:00|1|(Resources)\n',
      };
    },
  );
  assert.equal(capturedCall.cmd, 'ssh');
  assert.equal(capturedCall.opts.shell, false);
  assert.ok(capturedCall.args.includes('BatchMode=yes'));
  assert.ok(capturedCall.args.includes('--'));
  assert.equal(sshRes.nodes[0].cpusIdle, 64);
  assert.equal(sshRes.jobs[0].state, 'PD');
});

test('sidecar inline UI script compiles cleanly with zero syntax errors', () => {
  const html = createSidecarHtml();
  assert.ok(html.includes('<script src="/preload.js"></script>'));
  const marker = '<script src="/preload.js"></script>\n<script>';
  const start = html.indexOf(marker);
  assert.ok(start >= 0, 'inline script block should exist');
  const scriptStart = start + marker.length;
  const scriptEnd = html.lastIndexOf('</script>');
  assert.ok(scriptEnd > scriptStart);
  const inlineJs = html.slice(scriptStart, scriptEnd);
  assert.doesNotThrow(() => new Function(inlineJs));
});

test('startServer fails closed when ANTIGRAVITY_SIDECAR_UI_TOKEN is missing', async () => {
  let sdkLoaded = false;
  const app = await startServer({
    env: {},
    loadSdk: async () => {
      sdkLoaded = true;
      throw new Error('should not load sdk without token');
    },
  });
  assert.equal(app, null);
  assert.equal(sdkLoaded, false);
});

test('startServer enforces POST-only 405 and token auth with mock or real sidecar_sdk', async t => {
  const tempProfilesDir = mkdtempSync(join(tmpdir(), 'agy-hpc-srv-'));
  t.after(() => rmSync(tempProfilesDir, { recursive: true, force: true }));

  const localSdkPath = join(homedir(), '.gemini', 'antigravity', 'lib', 'node_modules', 'sidecar_sdk', 'index.mjs');
  if (!existsSync(localSdkPath)) {
    // CI / headless fallback: verify route registration against a faithful mock SidecarApp
    const routes = new Map();
    class MockResponse {
      constructor(body, init) {
        this.body = body;
        this.status = init.status;
        this.headers = init.headers;
      }
    }
    class MockSidecarApp {
      page(path, fn) { routes.set(`PAGE:${path}`, fn); }
      api(path, fn, method) { routes.set(`${method}:${path}`, fn); }
      async run() {}
      async close() {}
    }
    const app = await startServer({
      env: { ANTIGRAVITY_SIDECAR_UI_TOKEN: 'test-token', HPC_COPILOT_PROFILES_DIR: tempProfilesDir },
      loadSdk: async () => ({ SidecarApp: MockSidecarApp, Response: MockResponse }),
    });
    assert.ok(app);
    const getResp = routes.get('GET:/api/health')();
    assert.equal(getResp.status, 405);
    const postHealth = await routes.get('POST:/api/health')({});
    assert.equal(postHealth.ok, true);
    assert.equal(postHealth.plugin, 'agy-hpc-copilot');
    return;
  }

  // Real sidecar_sdk end-to-end loopback HTTP auth verification
  const port = await findFreePort();
  const token = 'test-hpc-token-12345';
  const prevEnv = {
    ANTIGRAVITY_SIDECAR_UI_TOKEN: process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN,
    ANTIGRAVITY_SIDECAR_WEB_PORT: process.env.ANTIGRAVITY_SIDECAR_WEB_PORT,
    ANTIGRAVITY_LS_ADDRESS: process.env.ANTIGRAVITY_LS_ADDRESS,
    ANTIGRAVITY_CSRF_TOKEN: process.env.ANTIGRAVITY_CSRF_TOKEN,
    HPC_COPILOT_PROFILES_DIR: process.env.HPC_COPILOT_PROFILES_DIR,
  };
  process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN = token;
  process.env.ANTIGRAVITY_SIDECAR_WEB_PORT = String(port);
  process.env.ANTIGRAVITY_LS_ADDRESS = '127.0.0.1:1';
  process.env.ANTIGRAVITY_CSRF_TOKEN = 'test-csrf-token';
  process.env.HPC_COPILOT_PROFILES_DIR = tempProfilesDir;

  const app = await startServer({
    env: process.env,
    loadSdk: () => import(pathToFileURL(localSdkPath).href),
    service: createHpcService({ env: process.env }),
  });

  t.after(async () => {
    try { await app?.close(); } catch {}
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  const baseUrl = `http://127.0.0.1:${port}`;
  const getRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(getRes.status, 405);

  const unauthRes = await fetch(`${baseUrl}/api/health`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(unauthRes.status, 401);

  const authRes = await fetch(`${baseUrl}/api/health`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Sidecar-Token': token },
    body: '{}',
  });
  assert.equal(authRes.status, 200);
  const health = await authRes.json();
  assert.equal(health.ok, true);
  assert.equal(health.plugin, 'agy-hpc-copilot');

  const genRes = await fetch(`${baseUrl}/api/script/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Sidecar-Token': token },
    body: JSON.stringify({ software: 'gaussian', cores: 16, memGb: 64, jobName: 'smoke' }),
  });
  assert.equal(genRes.status, 200);
  const gen = await genRes.json();
  assert.equal(gen.ok, true);
  assert.match(gen.script, /#SBATCH --ntasks-per-node=16/);
});

test('v1.2.1 regressions: CITATION.cff version sync, ALLOWED_WORKDIR .. traversal block, and quote breakout guard', () => {
  const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'));
  const cff = readFileSync(join(REPO_ROOT, 'CITATION.cff'), 'utf8');
  assert.match(cff, new RegExp(`version:\\s*"${pkg.version.replace(/\./g, '\\.')}"`));
  const prof = { ...DEFAULT_PROFILE, ALLOWED_WORKDIR: '/public/home/shared/alice' };
  const trav = generateJobScript(prof, { software: 'gaussian', workdir: '/public/home/shared/alice/../bob/secret' });
  assert.equal(trav.guardrails.level, 'block');
  assert.throws(() => generateJobScript(prof, { software: 'gaussian', inputFile: 'mol" -rf / ".gjf' }), /unsafe shell characters/);
});
