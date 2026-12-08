import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const CLI_PATH = join(REPO_ROOT, 'bin', 'cli.js')
const FORCE_INSTALLED = (process.env.CLI_ANYTHING_FORCE_INSTALLED || '').trim() === '1'

function runCli(args, env = {}) {
  if (FORCE_INSTALLED) {
    const bin = process.platform === 'win32' ? 'hpc-web-copilot.cmd' : 'hpc-web-copilot'
    return spawnSync(bin, args, {
      encoding: 'utf8',
      shell: process.platform === 'win32',
      env: { ...process.env, ...env },
    })
  }
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
  })
}

test('hpc-web-copilot pure CLI status, profiles, probe --dry-run, and gen-job guardrails', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'hpc-cli-test-'))
  const profilesDir = join(tmp, 'profiles')
  mkdirSync(profilesDir, { recursive: true })
  writeFileSync(
    join(profilesDir, 'cluster_a.profile.env'),
    [
      'CLUSTER_NAME="cluster_a"',
      'TRANSPORT="ssh"',
      'SCHEDULER="slurm"',
      'SSH_HOST="login.cluster-a.example"',
      'ALLOWED_WORKDIR="/home/user/projects"',
      'EXCLUDE_NODES="node09"',
      'DEFAULT_PARTITION="cpu"',
      'MAX_CPUS_SAFE="32"',
      'MAX_MEM_GB_SAFE="128"',
      'SCRATCH_MODE="tmp"',
      'SCRATCH_ROOT="/tmp"',
    ].join('\n') + '\n',
    'utf8',
  )

  try {
    const env = { HPC_COPILOT_PROFILES_DIR: profilesDir }

    // 1. status --json
    const st = runCli(['status', '--json'], env)
    assert.equal(st.status, 0, st.stderr)
    const stJson = JSON.parse(st.stdout)
    assert.equal(stJson.ok, true)
    assert.equal(stJson.data.profileCount, 1)

    // 2. profiles --json
    const prof = runCli(['profiles', '--json'], env)
    assert.equal(prof.status, 0, prof.stderr)
    const profJson = JSON.parse(prof.stdout)
    assert.equal(profJson.ok, true)
    assert.equal(profJson.data.profiles[0].id, 'cluster_a')

    // 3. probe --dry-run --json
    const pr = runCli(['probe', '--id', 'cluster_a', '--dry-run', '--json'], env)
    assert.equal(pr.status, 0, pr.stderr)
    const prJson = JSON.parse(pr.stdout)
    assert.equal(prJson.ok, true)
    assert.equal(prJson.data.dryRun, true)
    assert.equal(prJson.data.readOnly, true)
    assert.equal(prJson.data.transport, 'ssh')

    // 4. gen-job preview (no disk write without --write)
    const outScript = join(tmp, 'sub_opt.sh')
    const genDry = runCli(
      [
        'gen-job',
        '--id',
        'cluster_a',
        '--software',
        'gaussian',
        '--cores',
        '16',
        '--mem-gb',
        '64',
        '--workdir',
        '/home/user/projects/mol_01',
        '--out',
        outScript,
        '--json',
      ],
      env,
    )
    assert.equal(genDry.status, 0, genDry.stderr)
    const genDryJson = JSON.parse(genDry.stdout)
    assert.equal(genDryJson.ok, true)
    assert.equal(genDryJson.data.dryRun, true)
    assert.equal(existsSync(outScript), false)
    assert.match(genDryJson.data.script, /#SBATCH --ntasks-per-node=16/)
    assert.match(genDryJson.data.script, /trap cleanup EXIT/)

    // 5. gen-job --write writes script
    const genWrite = runCli(
      [
        'gen-job',
        '--id',
        'cluster_a',
        '--software',
        'gaussian',
        '--cores',
        '16',
        '--mem-gb',
        '64',
        '--workdir',
        '/home/user/projects/mol_01',
        '--out',
        outScript,
        '--write',
        '--json',
      ],
      env,
    )
    assert.equal(genWrite.status, 0, genWrite.stderr)
    const genWriteJson = JSON.parse(genWrite.stdout)
    assert.equal(genWriteJson.data.dryRun, false)
    assert.ok(existsSync(outScript))
    assert.match(readFileSync(outScript, 'utf8'), /g16/)

    // 6. Guardrail blocking: excluded node or outside ALLOWED_WORKDIR must fail closed
    const badNode = runCli(
      [
        'gen-job',
        '--id',
        'cluster_a',
        '--software',
        'gaussian',
        '--workdir',
        '/home/user/projects/mol_01',
        '--node',
        'node09',
        '--json',
      ],
      env,
    )
    assert.equal(badNode.status, 1)
    const badNodeJson = JSON.parse(badNode.stdout)
    assert.equal(badNodeJson.ok, false)
    assert.equal(badNodeJson.error.code, 'guardrail_blocked')

    const badWorkdir = runCli(
      [
        'gen-job',
        '--id',
        'cluster_a',
        '--software',
        'gaussian',
        '--workdir',
        '/tmp/unauthorized_root',
        '--json',
      ],
      env,
    )
    assert.equal(badWorkdir.status, 1)
    const badWorkdirJson = JSON.parse(badWorkdir.stdout)
    assert.equal(badWorkdirJson.error.code, 'guardrail_blocked')

    // 7. qr-handoff --dry-run --json aligns with local-browser-mcp two-stage QR
    const qrDry = runCli(['qr-handoff', '--begin', '--port', '9222', '--ttl-sec', '120', '--url', 'https://vpn.example.edu', '--dry-run', '--json'], env)
    assert.equal(qrDry.status, 0, qrDry.stderr)
    const qrJson = JSON.parse(qrDry.stdout)
    assert.equal(qrJson.ok, true)
    assert.equal(qrJson.data.stage, 'begin')
    assert.equal(qrJson.data.portalUrl, 'https://vpn.example.edu')
    assert.ok(qrJson.data.delegatedCmd.some(cmd => cmd.includes('wait-for-human')))
    assert.ok(qrJson.data.delegatedCmd.some(cmd => cmd.includes('open')))

    // 8. Flags before subcommand & --flag=value syntax
    const preFlag = runCli(['--json', 'status'], env)
    assert.equal(preFlag.status, 0, preFlag.stderr)
    assert.equal(JSON.parse(preFlag.stdout).ok, true)

    const eqFlag = runCli(['probe', '--id=cluster_a', '--port=9222', '--dry-run', '--json'], env)
    assert.equal(eqFlag.status, 0, eqFlag.stderr)
    const eqJson = JSON.parse(eqFlag.stdout)
    assert.equal(eqJson.ok, true)
    assert.equal(eqJson.data.profileId, 'cluster_a')
    assert.equal(eqJson.data.cdpPort, 9222)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})
