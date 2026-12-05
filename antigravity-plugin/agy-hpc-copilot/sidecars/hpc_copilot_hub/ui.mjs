export function createSidecarHtml() {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>HPC Web &amp; SSH Copilot</title>
<style>
  :root {
    --hpc-bg: var(--background, #0d1117);
    --hpc-fg: var(--foreground, #e6edf3);
    --hpc-muted: color-mix(in srgb, var(--foreground, #e6edf3) 76%, transparent);
    --hpc-card: color-mix(in srgb, var(--foreground, #e6edf3) 5%, var(--background, #0d1117));
    --hpc-border: color-mix(in srgb, var(--foreground, #e6edf3) 16%, transparent);
    --hpc-input-bg: color-mix(in srgb, var(--foreground, #e6edf3) 8%, var(--background, #0d1117));
    --hpc-accent: #38bdf8;
    --hpc-accent-bg: rgba(56, 189, 248, 0.16);
    --hpc-ok: #34d399;
    --hpc-ok-bg: rgba(52, 211, 153, 0.16);
    --hpc-warn: #fbbf24;
    --hpc-warn-bg: rgba(251, 191, 36, 0.16);
    --hpc-err: #f87171;
    --hpc-err-bg: rgba(248, 113, 113, 0.16);
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 0;
    background: var(--hpc-bg);
    color: var(--hpc-fg);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
    font-size: 13px;
    line-height: 1.45;
  }
  .app {
    padding: 12px;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }
  .title-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .title {
    font-size: 14px;
    font-weight: 700;
    letter-spacing: 0.2px;
    white-space: nowrap;
  }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    background: var(--hpc-accent-bg);
    color: var(--hpc-accent);
    white-space: nowrap;
  }
  .pill.ok { background: var(--hpc-ok-bg); color: var(--hpc-ok); }
  .pill.warn { background: var(--hpc-warn-bg); color: var(--hpc-warn); }
  .pill.err { background: var(--hpc-err-bg); color: var(--hpc-err); }
  .header-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  button {
    appearance: none;
    border: 1px solid var(--hpc-border);
    background: var(--hpc-input-bg);
    color: var(--hpc-fg);
    border-radius: 6px;
    padding: 5px 10px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    transition: border-color 0.15s, background 0.15s, opacity 0.15s;
  }
  button:hover { border-color: var(--hpc-accent); }
  button:disabled { opacity: 0.5; cursor: not-allowed; }
  button.primary {
    background: #0284c7;
    border-color: #38bdf8;
    color: #ffffff;
    font-weight: 600;
  }
  button.primary:hover { background: #0369a1; }
  button.danger {
    background: var(--hpc-err-bg);
    border-color: var(--hpc-err);
    color: var(--hpc-err);
  }
  .tabs {
    display: flex;
    gap: 4px;
    border-bottom: 1px solid var(--hpc-border);
    margin-bottom: 10px;
    overflow-x: auto;
  }
  .tab {
    background: transparent;
    border: none;
    border-bottom: 2px solid transparent;
    border-radius: 0;
    padding: 6px 10px;
    color: var(--hpc-muted);
    font-weight: 600;
    white-space: nowrap;
  }
  .tab:hover {
    color: var(--hpc-fg);
  }
  .tab.active {
    color: var(--hpc-accent);
    border-bottom-color: var(--hpc-accent);
  }
  .panel { display: none; }
  .panel.active { display: block; }
  .card {
    background: var(--hpc-card);
    border: 1px solid var(--hpc-border);
    border-radius: 8px;
    padding: 10px;
    margin-bottom: 10px;
  }
  .card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
    font-weight: 600;
    font-size: 12.5px;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .field.full { grid-column: 1 / -1; }
  label {
    font-size: 11px;
    color: var(--hpc-muted);
    font-weight: 600;
  }
  input, select, textarea {
    width: 100%;
    background: var(--hpc-input-bg);
    color: var(--hpc-fg);
    border: 1px solid var(--hpc-border);
    border-radius: 6px;
    padding: 5px 8px;
    font-size: 12px;
    font-family: inherit;
  }
  option {
    background: var(--hpc-bg);
    color: var(--hpc-fg);
  }
  input:focus, select:focus, textarea:focus {
    outline: none;
    border-color: var(--hpc-accent);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .muted { color: var(--hpc-muted); font-size: 11.5px; }
  .toast {
    display: none;
    padding: 7px 10px;
    border-radius: 6px;
    margin-bottom: 8px;
    font-size: 12px;
    border: 1px solid var(--hpc-border);
    background: var(--hpc-card);
  }
  .toast.show { display: block; }
  .toast.ok { border-color: var(--hpc-ok); color: var(--hpc-ok); background: var(--hpc-ok-bg); }
  .toast.err { border-color: var(--hpc-err); color: var(--hpc-err); background: var(--hpc-err-bg); }
  .toast.warn { border-color: var(--hpc-warn); color: var(--hpc-warn); background: var(--hpc-warn-bg); }
  pre {
    margin: 0;
    padding: 9px;
    border-radius: 6px;
    background: rgba(0, 0, 0, 0.28);
    border: 1px solid var(--hpc-border);
    color: var(--hpc-fg);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11.5px;
    overflow-x: auto;
    white-space: pre;
    max-height: 290px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 11.5px;
  }
  th, td {
    text-align: left;
    padding: 5px 6px;
    border-bottom: 1px solid var(--hpc-border);
    white-space: nowrap;
  }
  th { color: var(--hpc-muted); font-weight: 600; }
  .table-wrap { overflow-x: auto; max-height: 220px; }
  .check-item {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    padding: 4px 7px;
    border-radius: 5px;
    margin-bottom: 4px;
    font-size: 11.5px;
  }
  .check-item.ok { background: var(--hpc-ok-bg); color: var(--hpc-ok); }
  .check-item.warn { background: var(--hpc-warn-bg); color: var(--hpc-warn); }
  .check-item.block { background: var(--hpc-err-bg); color: var(--hpc-err); }
  .wf-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 8px;
  }
  .wf-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 9px 10px;
    border-radius: 8px;
    background: var(--hpc-card);
    border: 1px solid var(--hpc-border);
  }
  .wf-title { font-weight: 600; font-size: 12.5px; margin-bottom: 2px; }
  .profile-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 10px;
  }
  .profile-bar select { flex: 1; }
  .tab-list-item {
    padding: 6px 8px;
    border-radius: 6px;
    border: 1px solid var(--hpc-border);
    margin-bottom: 5px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  .tab-meta { min-width: 0; overflow: hidden; }
  .tab-title { font-weight: 600; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tab-url { font-size: 11px; color: var(--hpc-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
</head>
<body>
<div class="app">
  <div class="header">
    <div class="title-wrap">
      <span class="title">HPC Copilot</span>
      <span id="healthBadge" class="pill">Loading...</span>
    </div>
    <div class="header-actions">
      <button id="langBtn" type="button">EN / 中文</button>
      <button id="refreshBtn" type="button" data-i18n="refresh">刷新</button>
    </div>
  </div>

  <div id="toast" class="toast"></div>

  <div class="profile-bar">
    <select id="profileSelect"></select>
    <button id="newProfileBtn" type="button" data-i18n="newProfile">+ 新建</button>
  </div>

  <div class="tabs">
    <button class="tab active" data-tab="live" data-i18n="tabLive">连接与节点</button>
    <button class="tab" data-tab="builder" data-i18n="tabBuilder">作业生成</button>
    <button class="tab" data-tab="profiles" data-i18n="tabProfiles">集群配置</button>
    <button class="tab" data-tab="workflows" data-i18n="tabWorkflows">科研工作流</button>
  </div>

  <!-- TAB 1: Live Console -->
  <section id="panel-live" class="panel active">
    <div class="card" id="webCdpCard">
      <div class="card-head">
        <span data-i18n="cdpTitle">Web 超算门户（CDP 持久化浏览器）</span>
        <span id="cdpBadge" class="pill warn">未探测</span>
      </div>
      <div class="row" style="margin-bottom:8px;">
        <button id="probeCdpBtn" type="button" data-i18n="probeCdp">探测端口</button>
        <button id="launchCdpBtn" class="primary" type="button" data-i18n="launchCdp">启动超算浏览器</button>
        <button id="askProbeClusterBtn" type="button" data-i18n="askProbe">Agent 只读探针</button>
      </div>
      <div id="cdpSummary" class="muted" style="margin-bottom:6px;"></div>
      <div id="cdpTabs"></div>
    </div>

    <div class="card" id="sshCard">
      <div class="card-head">
        <span data-i18n="sshTitle">SSH 集群只读透视（Slurm / SGE / PBS）</span>
        <span id="sshBadge" class="pill">SSH Key Only</span>
      </div>
      <div class="row" style="margin-bottom:8px;">
        <button id="probeSshBtn" class="primary" type="button" data-i18n="probeSsh">只读刷新节点与队列</button>
        <button id="askNodeCheckBtn" type="button" data-i18n="askNodeCheck">让 Agent 查空余节点</button>
      </div>
      <div id="sshNodesWrap" class="table-wrap" style="margin-bottom:8px;"></div>
      <div id="sshJobsWrap" class="table-wrap"></div>
    </div>
  </section>

  <!-- TAB 2: Job Builder -->
  <section id="panel-builder" class="panel">
    <div class="card">
      <div class="card-head">
        <span data-i18n="builderTitle">参数化作业脚本与安全护栏</span>
        <span id="guardrailBadge" class="pill ok">READY</span>
      </div>
      <div class="grid">
        <div class="field">
          <label data-i18n="software">计算软件</label>
          <select id="jbSoftware">
            <option value="gaussian">Gaussian 16</option>
            <option value="orca">ORCA</option>
            <option value="gromacs">GROMACS</option>
            <option value="vasp">VASP</option>
            <option value="cp2k">CP2K</option>
            <option value="lammps">LAMMPS</option>
          </select>
        </div>
        <div class="field">
          <label data-i18n="scheduler">调度器</label>
          <select id="jbScheduler">
            <option value="slurm">Slurm</option>
            <option value="sge">SGE</option>
            <option value="pbs">PBS</option>
          </select>
        </div>
        <div class="field">
          <label data-i18n="jobName">作业名</label>
          <input id="jbName" value="mol_opt">
        </div>
        <div class="field">
          <label data-i18n="inputFile">输入文件 / deffnm</label>
          <input id="jbInput" value="mol_opt.gjf">
        </div>
        <div class="field">
          <label data-i18n="cores">申请核数 (CPUs)</label>
          <input id="jbCores" type="number" min="1" max="2048" value="32">
        </div>
        <div class="field">
          <label data-i18n="memGb">申请内存 (GB)</label>
          <input id="jbMem" type="number" min="1" max="16384" value="120">
        </div>
        <div class="field">
          <label data-i18n="walltime">最大时长 (Walltime)</label>
          <input id="jbWalltime" value="72:00:00">
        </div>
        <div class="field">
          <label data-i18n="targetNode">目标节点 (auto 或节点名)</label>
          <input id="jbNode" value="auto">
        </div>
        <div class="field full">
          <label data-i18n="workdir">远程独立任务子目录 (可选)</label>
          <input id="jbWorkdir" placeholder="/public/home/shared/alice/project_01/mol_opt">
        </div>
      </div>
      <div class="row" style="margin-top:8px;">
        <button id="genScriptBtn" class="primary" type="button" data-i18n="genScript">生成脚本并核验护栏</button>
        <button id="copyScriptBtn" type="button" data-i18n="copyScript">复制脚本</button>
        <button id="sendScriptBtn" type="button" data-i18n="sendScript">发给 Agent 审核提交</button>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><span data-i18n="guardrailChecks">安全护栏检查</span></div>
      <div id="guardrailList" class="muted"></div>
    </div>

    <div class="card">
      <div class="card-head"><span data-i18n="scriptPreview">作业脚本预览</span></div>
      <pre id="scriptPreview"># Click "生成脚本并核验护栏" to generate</pre>
    </div>
  </section>

  <!-- TAB 3: Cluster Profiles -->
  <section id="panel-profiles" class="panel">
    <div class="card">
      <div class="card-head">
        <span data-i18n="profileEditor">集群 Profile 编辑器（零硬编码，存本地 ~/.hpc-web-copilot/profiles/）</span>
      </div>
      <div class="grid">
        <div class="field">
          <label>Profile ID (A-Z, 0-9, _-)</label>
          <input id="pfId" placeholder="my_university_hpc">
        </div>
        <div class="field">
          <label data-i18n="clusterName">集群名称</label>
          <input id="pfClusterName" placeholder="my_university_hpc">
        </div>
        <div class="field">
          <label data-i18n="transport">接入方式</label>
          <select id="pfTransport">
            <option value="web-cdp">Web 超算门户 (CDP + xterm.js)</option>
            <option value="ssh">直连 SSH (免密 Key 认证)</option>
          </select>
        </div>
        <div class="field">
          <label data-i18n="scheduler">调度器</label>
          <select id="pfScheduler">
            <option value="slurm">Slurm</option>
            <option value="sge">SGE</option>
            <option value="pbs">PBS</option>
          </select>
        </div>
        <div class="field full">
          <label>PORTAL_URL (Web 门户网址)</label>
          <input id="pfPortalUrl" placeholder="https://hpc.example.edu.cn/console">
        </div>
        <div class="field">
          <label>CDP_PORT</label>
          <input id="pfCdpPort" type="number" value="9222">
        </div>
        <div class="field">
          <label>CDP_CHANNEL</label>
          <select id="pfCdpChannel">
            <option value="auto">auto</option>
            <option value="edge">edge</option>
            <option value="chrome">chrome</option>
            <option value="chromium">chromium</option>
            <option value="brave">brave</option>
          </select>
        </div>
        <div class="field">
          <label>SSH_HOST (别名或 user@host，禁存密码)</label>
          <input id="pfSshHost" placeholder="my-hpc-alias">
        </div>
        <div class="field">
          <label>SSH_PORT</label>
          <input id="pfSshPort" type="number" value="22">
        </div>
        <div class="field">
          <label>DEFAULT_PARTITION</label>
          <input id="pfPartition" value="normal">
        </div>
        <div class="field">
          <label>JOB_PREFIX</label>
          <input id="pfJobPrefix" value="USER">
        </div>
        <div class="field full">
          <label>ALLOWED_WORKDIR (公用账号隔离根目录)</label>
          <input id="pfAllowedWorkdir" placeholder="/public/home/shared/alice">
        </div>
        <div class="field">
          <label>ALLOWED_NODES (空格分隔)</label>
          <input id="pfAllowedNodes" placeholder="node01 node02">
        </div>
        <div class="field">
          <label>EXCLUDE_NODES (逗号分隔硬排除)</label>
          <input id="pfExcludeNodes" placeholder="node20">
        </div>
        <div class="field">
          <label>MAX_CPUS_SAFE</label>
          <input id="pfMaxCpus" type="number" value="64">
        </div>
        <div class="field">
          <label>MAX_MEM_GB_SAFE</label>
          <input id="pfMaxMem" type="number" value="240">
        </div>
        <div class="field">
          <label>SCRATCH_MODE</label>
          <select id="pfScratchMode">
            <option value="tmp">tmp (节点本地 /tmp 暂存 + trap 回收)</option>
            <option value="direct">direct (Lustre/GPFS 直写)</option>
          </select>
        </div>
        <div class="field">
          <label>SCRATCH_ROOT</label>
          <input id="pfScratchRoot" value="/tmp">
        </div>
      </div>
      <div class="row" style="margin-top:10px;">
        <button id="saveProfileBtn" class="primary" type="button" data-i18n="saveProfile">保存 Profile</button>
        <button id="deleteProfileBtn" class="danger" type="button" data-i18n="deleteProfile">删除 Profile</button>
      </div>
      <div id="profilesDirHint" class="muted" style="margin-top:6px;"></div>
    </div>
  </section>

  <!-- TAB 4: Workflows -->
  <section id="panel-workflows" class="panel">
    <div class="wf-grid" id="wfList"></div>
  </section>
</div>

<script src="/preload.js"></script>
<script>
(() => {
  const I18N = {
    zh: {
      refresh: '刷新',
      newProfile: '+ 新建',
      tabLive: '连接与节点',
      tabBuilder: '作业生成',
      tabProfiles: '集群配置',
      tabWorkflows: '科研工作流',
      cdpTitle: 'Web 超算门户（CDP 持久化浏览器）',
      probeCdp: '探测端口',
      launchCdp: '启动超算浏览器',
      askProbe: 'Agent 只读探针',
      sshTitle: 'SSH 集群只读透视（Slurm / SGE / PBS）',
      probeSsh: '只读刷新节点与队列',
      askNodeCheck: '让 Agent 查空余节点',
      builderTitle: '参数化作业脚本与安全护栏',
      software: '计算软件',
      scheduler: '调度器',
      jobName: '作业名',
      inputFile: '输入文件 / deffnm',
      cores: '申请核数 (CPUs)',
      memGb: '申请内存 (GB)',
      walltime: '最大时长 (Walltime)',
      targetNode: '目标节点 (auto 或节点名)',
      workdir: '远程独立任务子目录 (可选)',
      genScript: '生成脚本并核验护栏',
      copyScript: '复制脚本',
      sendScript: '发给 Agent 审核提交',
      guardrailChecks: '安全护栏检查',
      scriptPreview: '作业脚本预览',
      profileEditor: '集群 Profile 编辑器（零硬编码，存本地 ~/.hpc-web-copilot/profiles/）',
      clusterName: '集群名称',
      transport: '接入方式',
      saveProfile: '保存 Profile',
      deleteProfile: '删除 Profile',
      runWorkflow: '发送到对话',
      online: '在线',
      offline: '未启动',
    },
    en: {
      refresh: 'Refresh',
      newProfile: '+ New',
      tabLive: 'Live Console',
      tabBuilder: 'Job Builder',
      tabProfiles: 'Clusters',
      tabWorkflows: 'Workflows',
      cdpTitle: 'Web HPC Portal (Persistent CDP Browser)',
      probeCdp: 'Probe Port',
      launchCdp: 'Launch Portal Browser',
      askProbe: 'Agent Read-Only Probe',
      sshTitle: 'SSH Read-Only Monitor (Slurm / SGE / PBS)',
      probeSsh: 'Refresh Nodes & Jobs',
      askNodeCheck: 'Ask Agent to Check Nodes',
      builderTitle: 'Parameterized Job Script & Guardrails',
      software: 'Software',
      scheduler: 'Scheduler',
      jobName: 'Job Name',
      inputFile: 'Input File / deffnm',
      cores: 'CPUs',
      memGb: 'Memory (GB)',
      walltime: 'Walltime',
      targetNode: 'Node (auto or name)',
      workdir: 'Dedicated Remote Workdir (optional)',
      genScript: 'Generate & Audit',
      copyScript: 'Copy Script',
      sendScript: 'Send to Agent',
      guardrailChecks: 'Guardrail Checks',
      scriptPreview: 'Generated Script',
      profileEditor: 'Cluster Profile Editor (saved in ~/.hpc-web-copilot/profiles/)',
      clusterName: 'Cluster Name',
      transport: 'Transport',
      saveProfile: 'Save Profile',
      deleteProfile: 'Delete Profile',
      runWorkflow: 'Send to Chat',
      online: 'ONLINE',
      offline: 'OFFLINE',
    }
  };

  const WORKFLOWS = [
    {
      zhTitle: '1. 首次只读探测未知集群 (probe_cluster.sh)',
      enTitle: '1. Read-Only Cluster Discovery (probe_cluster.sh)',
      zhDesc: '零写入识别调度器、分区、节点规格、PrivateData 与已装软件，自动生成 profile.env',
      enDesc: 'Zero-write discovery of scheduler, partitions, nodes, PrivateData, and installed software.',
      prompt: '请使用 hpc-web-copilot 技能，对我当前选择的集群执行 100% 只读探针 probe_cluster.sh（禁止任何写操作），总结硬件拓扑、PrivateData 状态和可用软件，并生成标准 profile.env 草案。'
    },
    {
      zhTitle: '2. 绕过 PrivateData 探查节点真实空位',
      enTitle: '2. Check Real Free Node Capacity (node_check.sh)',
      zhDesc: '通过 scontrol / sinfo 透视真实 CPUAlloc、AllocMem 与负载，避开 EXCLUDE_NODES',
      enDesc: 'Inspect real CPUAlloc, AllocMem, and load while respecting EXCLUDE_NODES.',
      prompt: '请按我当前集群 Profile（遵守 EXCLUDE_NODES 和 ALLOWED_NODES），查询当前各节点真实空闲核数与可用内存，并推荐最适合提交新作业的节点。'
    },
    {
      zhTitle: '3. Gaussian 16 批量提交与 /tmp 暂存监控',
      enTitle: '3. Gaussian 16 Batch Submit & /tmp Monitor',
      zhDesc: '自动分目录提交 .gjf，遵循 %mem 留白与 trap 回收护栏，并检查虚频与收敛',
      enDesc: 'Per-task folder isolation, %mem headroom, local /tmp scratch with trap cleanup.',
      prompt: '请基于 hpc-web-copilot 技能，帮我检查当前工作区的 Gaussian 16 .gjf 文件，核对 %nprocshared 与 %mem 护栏，并规划使用 g16_sub.sh / g16_batch.sh 提交与实时 watch_job.sh 监控。'
    },
    {
      zhTitle: '4. ORCA 6 /tmp 加速与 Molden 波函数导出',
      enTitle: '4. ORCA /tmp Staging & Molden Export',
      zhDesc: '核验 nprocs × maxcore × 1.3 ≤ Slurm --mem，完成后自动导出 .molden.input',
      enDesc: 'Verify ORCA maxcore safety and auto-export .molden.input for Multiwfn/VMD.',
      prompt: '请帮我核验 ORCA .inp 的 %maxcore 和核数配比（确保 nprocs*maxcore*1.3 <= Slurm 内存），并用 orca_sub.sh 走 /tmp 暂存模式生成提交方案。'
    },
    {
      zhTitle: '5. GROMACS 自动断点续算 (.cpt)',
      enTitle: '5. GROMACS Auto-Resume from .cpt',
      zhDesc: '检测已有 checkpoint 自动走 -cpi -append，避免覆盖已有轨迹',
      enDesc: 'Auto-detect .cpt checkpoints and safely append trajectories without overwriting.',
      prompt: '请基于当前集群 Profile，使用 gmx_sub.sh 逻辑检查远程 GROMACS 任务目录是否存在 .cpt 断点文件，并给出安全的断点续算或新提交命令。'
    },
    {
      zhTitle: '6. 本地 Multiwfn + VMD ESP 批量出图打包',
      enTitle: '6. Local Multiwfn + VMD ESP Cube Pack',
      zhDesc: '将回传的 .fchk 通过 multiwfn_esp_pack.py 一键生成 density/totesp cube 与表面指标',
      enDesc: 'Run cross-platform multiwfn_esp_pack.py on downloaded .fchk files for VMD ESP surfaces.',
      prompt: '请帮我使用 hpc-web-copilot 中的 scripts/multiwfn_esp_pack.py（先 --dry-run 检查路径）处理我刚从超算下载回来的 .fchk 文件，生成 VMD 静电势映射所需的 cube 与定量摘要。'
    }
  ];

  let lang = 'zh';
  let defaults = {};
  let profiles = [];
  let selectedId = '';
  let lastScript = '';

  const $ = id => document.getElementById(id);

  function showToast(msg, kind = 'ok') {
    const el = $('toast');
    el.textContent = msg;
    el.className = 'toast show ' + kind;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => { el.className = 'toast'; }, 4200);
  }

  async function api(path, body = {}) {
    const resp = await window.sidecar.fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const text = await resp.text();
    let data;
    try { data = JSON.parse(text); } catch { data = { ok: false, error: text || ('HTTP ' + resp.status) }; }
    if (!resp.ok || data.ok === false) {
      throw new Error(data.error || ('HTTP ' + resp.status));
    }
    return data;
  }

  function sendToAgent(prompt) {
    const text = String(prompt || '').trim();
    if (!text) return;
    if (window.sidecar && window.sidecar.agent) {
      if (typeof window.sidecar.agent.sendMessage === 'function') {
        window.sidecar.agent.sendMessage(text);
        showToast(lang === 'zh' ? '已发送到当前 Antigravity 对话' : 'Sent to Antigravity chat', 'ok');
        return;
      }
      if (typeof window.sidecar.agent.startConversation === 'function') {
        window.sidecar.agent.startConversation(text);
        showToast(lang === 'zh' ? '已发起新对话' : 'Started conversation', 'ok');
        return;
      }
    }
    showToast(lang === 'zh' ? '当前环境不支持直接发送对话，请复制脚本' : 'Agent bridge unavailable', 'warn');
  }

  function applyLang() {
    const dict = I18N[lang];
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const k = el.getAttribute('data-i18n');
      if (dict[k]) el.textContent = dict[k];
    });
    renderWorkflows();
  }

  function currentProfileData() {
    const found = profiles.find(p => p.id === selectedId);
    return found ? found.data : { ...defaults };
  }

  function populateProfileForm(id, data) {
    const d = { ...defaults, ...(data || {}) };
    $('pfId').value = id || '';
    $('pfClusterName').value = d.CLUSTER_NAME || id || '';
    $('pfTransport').value = d.TRANSPORT || 'web-cdp';
    $('pfScheduler').value = d.SCHEDULER || 'slurm';
    $('pfPortalUrl').value = d.PORTAL_URL || '';
    $('pfCdpPort').value = d.CDP_PORT || '9222';
    $('pfCdpChannel').value = d.CDP_CHANNEL || 'auto';
    $('pfSshHost').value = d.SSH_HOST || '';
    $('pfSshPort').value = d.SSH_PORT || '22';
    $('pfPartition').value = d.DEFAULT_PARTITION || 'normal';
    $('pfJobPrefix').value = d.JOB_PREFIX || 'USER';
    $('pfAllowedWorkdir').value = d.ALLOWED_WORKDIR || '';
    $('pfAllowedNodes').value = d.ALLOWED_NODES || '';
    $('pfExcludeNodes').value = d.EXCLUDE_NODES || '';
    $('pfMaxCpus').value = d.MAX_CPUS_SAFE || '64';
    $('pfMaxMem').value = d.MAX_MEM_GB_SAFE || '240';
    $('pfScratchMode').value = d.SCRATCH_MODE || 'tmp';
    $('pfScratchRoot').value = d.SCRATCH_ROOT || '/tmp';

    $('jbScheduler').value = d.SCHEDULER || 'slurm';
    $('jbCores').value = d.G16_DEFAULT_CORES || '32';
    $('jbMem').value = d.G16_DEFAULT_MEM_GB || '120';
    $('jbWalltime').value = d.DEFAULT_WALLTIME || '72:00:00';
    if (d.ALLOWED_WORKDIR && !$('jbWorkdir').value) {
      $('jbWorkdir').value = d.ALLOWED_WORKDIR.split('/').filter(Boolean).length ? (d.ALLOWED_WORKDIR + '/task_01') : '';
    }
  }

  function renderProfileSelect() {
    const sel = $('profileSelect');
    sel.innerHTML = '';
    if (profiles.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = lang === 'zh' ? '(使用内置示例模板 — 点击右侧新建保存)' : '(Built-in template — click + New to save)';
      sel.appendChild(opt);
      selectedId = '';
      populateProfileForm('my_university_hpc', defaults);
      return;
    }
    if (!profiles.some(p => p.id === selectedId)) {
      selectedId = profiles[0].id;
    }
    for (const p of profiles) {
      const opt = document.createElement('option');
      opt.value = p.id;
      const mode = p.data.TRANSPORT === 'ssh' ? ('SSH:' + (p.data.SSH_HOST || '?')) : ('Web:' + (p.data.CDP_PORT || '9222'));
      opt.textContent = p.id + ' [' + mode + ' | ' + (p.data.SCHEDULER || 'slurm').toUpperCase() + ']';
      sel.appendChild(opt);
    }
    sel.value = selectedId;
    const active = profiles.find(p => p.id === selectedId);
    if (active) populateProfileForm(active.id, active.data);
  }

  async function refreshAll() {
    try {
      const [h, p] = await Promise.all([api('/api/health'), api('/api/profiles')]);
      $('healthBadge').textContent = 'v' + h.version + ' · ' + h.profileCount + ' profiles';
      $('healthBadge').className = 'pill ok';
      defaults = p.defaults || {};
      profiles = p.profiles || [];
      $('profilesDirHint').textContent = (lang === 'zh' ? '配置目录：' : 'Profiles dir: ') + (p.profilesDir || '');
      renderProfileSelect();
      await probeCdpStatus();
    } catch (err) {
      $('healthBadge').textContent = 'ERROR';
      $('healthBadge').className = 'pill err';
      showToast(err.message, 'err');
    }
  }

  async function probeCdpStatus() {
    const d = currentProfileData();
    const port = Number.parseInt(d.CDP_PORT || '9222', 10) || 9222;
    try {
      const res = await api('/api/cdp/status', { port });
      const badge = $('cdpBadge');
      const sum = $('cdpSummary');
      const tabsWrap = $('cdpTabs');
      tabsWrap.innerHTML = '';
      if (!res.online) {
        badge.textContent = I18N[lang].offline + ' :' + res.port;
        badge.className = 'pill warn';
        sum.textContent = lang === 'zh'
          ? ('127.0.0.1:' + res.port + ' 未检测到 CDP 浏览器，可点击“启动超算浏览器”拉起独立持久化窗口。')
          : ('No CDP browser on 127.0.0.1:' + res.port + '. Click Launch Portal Browser.');
        return;
      }
      badge.textContent = I18N[lang].online + ' :' + res.port;
      badge.className = 'pill ok';
      sum.textContent = res.browser + ' · ' + res.tabs.length + (lang === 'zh' ? ' 个页面标签' : ' page tabs');
      for (const tab of res.tabs.slice(0, 8)) {
        const div = document.createElement('div');
        div.className = 'tab-list-item';
        const meta = document.createElement('div');
        meta.className = 'tab-meta';
        const t1 = document.createElement('div');
        t1.className = 'tab-title';
        t1.textContent = tab.title || '(untitled)';
        const t2 = document.createElement('div');
        t2.className = 'tab-url';
        t2.textContent = tab.url;
        meta.appendChild(t1);
        meta.appendChild(t2);
        div.appendChild(meta);
        if (tab.looksLikeHpc) {
          const tag = document.createElement('span');
          tag.className = 'pill ok';
          tag.textContent = 'HPC';
          div.appendChild(tag);
        }
        tabsWrap.appendChild(div);
      }
    } catch (err) {
      showToast(err.message, 'err');
    }
  }

  async function handleLaunchCdp() {
    const d = currentProfileData();
    const btn = $('launchCdpBtn');
    btn.disabled = true;
    try {
      const res = await api('/api/cdp/launch', {
        port: Number.parseInt(d.CDP_PORT || '9222', 10) || 9222,
        channel: d.CDP_CHANNEL || 'auto',
        url: d.PORTAL_URL || 'about:blank',
      });
      showToast(res.alreadyRunning ? ('CDP already online: ' + res.browser) : ('Launched ' + (res.browser || res.channel)), 'ok');
      await probeCdpStatus();
    } catch (err) {
      showToast(err.message, 'err');
    } finally {
      btn.disabled = false;
    }
  }

  async function handleProbeSsh() {
    const d = currentProfileData();
    if (!d.SSH_HOST) {
      showToast(lang === 'zh' ? '当前 Profile 未填写 SSH_HOST，请先在“集群配置”中设置 SSH 别名。' : 'Set SSH_HOST in Clusters tab first.', 'warn');
      return;
    }
    const btn = $('probeSshBtn');
    btn.disabled = true;
    try {
      const res = await api('/api/ssh/status', { profile: d });
      $('sshBadge').textContent = res.host + ' (' + res.scheduler.toUpperCase() + ')';
      $('sshBadge').className = 'pill ok';
      renderSshTables(res);
      showToast(lang === 'zh' ? ('已刷新 ' + res.host + ' 节点与作业状态') : ('Refreshed ' + res.host), 'ok');
    } catch (err) {
      $('sshBadge').textContent = 'SSH ERR';
      $('sshBadge').className = 'pill err';
      showToast(err.message, 'err');
    } finally {
      btn.disabled = false;
    }
  }

  function renderSshTables(res) {
    const nWrap = $('sshNodesWrap');
    const jWrap = $('sshJobsWrap');
    nWrap.innerHTML = '';
    jWrap.innerHTML = '';

    if (res.nodes && res.nodes.length > 0) {
      const tbl = document.createElement('table');
      tbl.innerHTML = '<thead><tr><th>Node</th><th>Part</th><th>State</th><th>Idle/Tot CPU</th><th>Free/Tot GB</th><th>Load</th></tr></thead>';
      const tb = document.createElement('tbody');
      for (const n of res.nodes) {
        const tr = document.createElement('tr');
        const freeGb = n.freeMemMb > 0 ? Math.round(n.freeMemMb / 1024) : '-';
        const totGb = n.memMb > 0 ? Math.round(n.memMb / 1024) : '-';
        tr.innerHTML = '<td></td><td></td><td></td><td></td><td></td><td></td>';
        tr.cells[0].textContent = n.name;
        tr.cells[1].textContent = n.partition;
        tr.cells[2].textContent = n.state;
        tr.cells[3].textContent = n.cpusIdle + ' / ' + n.cpusTotal;
        tr.cells[4].textContent = freeGb + ' / ' + totGb;
        tr.cells[5].textContent = n.load || '-';
        tb.appendChild(tr);
      }
      tbl.appendChild(tb);
      nWrap.appendChild(tbl);
    } else if (res.rawNodes) {
      const pre = document.createElement('pre');
      pre.textContent = res.rawNodes;
      nWrap.appendChild(pre);
    }

    if (res.jobs && res.jobs.length > 0) {
      const tbl = document.createElement('table');
      tbl.innerHTML = '<thead><tr><th>JobID</th><th>Name</th><th>State</th><th>Time</th><th>Reason/Node</th><th></th></tr></thead>';
      const tb = document.createElement('tbody');
      for (const j of res.jobs) {
        const tr = document.createElement('tr');
        tr.innerHTML = '<td></td><td></td><td></td><td></td><td></td><td></td>';
        tr.cells[0].textContent = j.id;
        tr.cells[1].textContent = j.name;
        tr.cells[2].textContent = j.state;
        tr.cells[3].textContent = j.elapsed;
        tr.cells[4].textContent = j.reason || j.nodes;
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = lang === 'zh' ? '诊断' : 'Inspect';
        b.addEventListener('click', () => {
          sendToAgent('请帮我查看并诊断集群 ' + res.host + ' 上的作业 ' + j.id + ' (' + j.name + ', 状态 ' + j.state + ') 的运行进度或排队原因。');
        });
        tr.cells[5].appendChild(b);
        tb.appendChild(tr);
      }
      tbl.appendChild(tb);
      jWrap.appendChild(tbl);
    } else if (res.rawJobs) {
      const pre = document.createElement('pre');
      pre.textContent = res.rawJobs;
      jWrap.appendChild(pre);
    } else {
      const empty = document.createElement('div');
      empty.className = 'muted';
      empty.textContent = lang === 'zh' ? '当前账号无运行中或排队作业。' : 'No active jobs for current user.';
      jWrap.appendChild(empty);
    }
  }

  async function handleGenerateScript() {
    try {
      const d = currentProfileData();
      const res = await api('/api/script/generate', {
        profile: d,
        params: {
          software: $('jbSoftware').value,
          scheduler: $('jbScheduler').value,
          jobName: $('jbName').value,
          inputFile: $('jbInput').value,
          cores: Number.parseInt($('jbCores').value, 10),
          memGb: Number.parseInt($('jbMem').value, 10),
          walltime: $('jbWalltime').value,
          node: $('jbNode').value,
          workdir: $('jbWorkdir').value,
        },
      });
      lastScript = res.script;
      $('scriptPreview').textContent = res.script;
      const g = res.guardrails || { level: 'ok', checks: [] };
      const badge = $('guardrailBadge');
      badge.textContent = g.level.toUpperCase();
      badge.className = 'pill ' + (g.level === 'block' ? 'err' : g.level === 'warn' ? 'warn' : 'ok');
      const list = $('guardrailList');
      list.innerHTML = '';
      for (const c of g.checks) {
        const div = document.createElement('div');
        div.className = 'check-item ' + c.severity;
        div.textContent = '[' + c.severity.toUpperCase() + '] ' + c.message;
        list.appendChild(div);
      }
    } catch (err) {
      showToast(err.message, 'err');
    }
  }

  async function handleSaveProfile() {
    try {
      const id = $('pfId').value.trim();
      const profile = {
        CLUSTER_NAME: $('pfClusterName').value.trim() || id,
        TRANSPORT: $('pfTransport').value,
        SCHEDULER: $('pfScheduler').value,
        PORTAL_URL: $('pfPortalUrl').value.trim(),
        CDP_PORT: $('pfCdpPort').value.trim() || '9222',
        CDP_CHANNEL: $('pfCdpChannel').value,
        SSH_HOST: $('pfSshHost').value.trim(),
        SSH_PORT: $('pfSshPort').value.trim() || '22',
        DEFAULT_PARTITION: $('pfPartition').value.trim() || 'normal',
        JOB_PREFIX: $('pfJobPrefix').value.trim() || 'USER',
        ALLOWED_WORKDIR: $('pfAllowedWorkdir').value.trim(),
        ALLOWED_NODES: $('pfAllowedNodes').value.trim(),
        EXCLUDE_NODES: $('pfExcludeNodes').value.trim(),
        MAX_CPUS_SAFE: $('pfMaxCpus').value.trim() || '64',
        MAX_MEM_GB_SAFE: $('pfMaxMem').value.trim() || '240',
        SCRATCH_MODE: $('pfScratchMode').value,
        SCRATCH_ROOT: $('pfScratchRoot').value.trim() || '/tmp',
      };
      const res = await api('/api/profile/save', { id, profile });
      selectedId = res.profile.id;
      showToast((lang === 'zh' ? '已保存 Profile: ' : 'Saved profile: ') + selectedId, 'ok');
      await refreshAll();
    } catch (err) {
      showToast(err.message, 'err');
    }
  }

  async function handleDeleteProfile() {
    const id = $('pfId').value.trim();
    if (!id) return;
    try {
      await api('/api/profile/delete', { id });
      showToast((lang === 'zh' ? '已删除 Profile: ' : 'Deleted profile: ') + id, 'warn');
      selectedId = '';
      await refreshAll();
    } catch (err) {
      showToast(err.message, 'err');
    }
  }

  function renderWorkflows() {
    const wrap = $('wfList');
    wrap.innerHTML = '';
    for (const wf of WORKFLOWS) {
      const card = document.createElement('div');
      card.className = 'wf-card';
      const left = document.createElement('div');
      const t = document.createElement('div');
      t.className = 'wf-title';
      t.textContent = lang === 'zh' ? wf.zhTitle : wf.enTitle;
      const d = document.createElement('div');
      d.className = 'muted';
      d.textContent = lang === 'zh' ? wf.zhDesc : wf.enDesc;
      left.appendChild(t);
      left.appendChild(d);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'primary';
      btn.textContent = I18N[lang].runWorkflow;
      btn.addEventListener('click', () => {
        const prefix = selectedId ? ('[Cluster Profile: ' + selectedId + '] ') : '';
        sendToAgent(prefix + wf.prompt);
      });
      card.appendChild(left);
      card.appendChild(btn);
      wrap.appendChild(card);
    }
  }

  document.querySelectorAll('.tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      const panel = $('panel-' + btn.dataset.tab);
      if (panel) panel.classList.add('active');
    });
  });

  $('langBtn').addEventListener('click', () => {
    lang = lang === 'zh' ? 'en' : 'zh';
    applyLang();
  });
  $('refreshBtn').addEventListener('click', () => { void refreshAll(); });
  $('profileSelect').addEventListener('change', e => {
    selectedId = e.target.value;
    const found = profiles.find(p => p.id === selectedId);
    populateProfileForm(selectedId, found ? found.data : defaults);
    void probeCdpStatus();
  });
  $('newProfileBtn').addEventListener('click', () => {
    document.querySelector('.tab[data-tab="profiles"]').click();
    populateProfileForm('cluster_' + (profiles.length + 1), defaults);
    $('pfId').focus();
  });
  $('probeCdpBtn').addEventListener('click', () => { void probeCdpStatus(); });
  $('launchCdpBtn').addEventListener('click', () => { void handleLaunchCdp(); });
  $('askProbeClusterBtn').addEventListener('click', () => {
    const d = currentProfileData();
    sendToAgent('请使用 hpc-web-copilot 技能，连接集群 ' + (selectedId || d.CLUSTER_NAME) + '（门户 ' + (d.PORTAL_URL || '待定') + '），以 100% 只读方式运行 probe_cluster.sh 并生成集群画像。');
  });
  $('probeSshBtn').addEventListener('click', () => { void handleProbeSsh(); });
  $('askNodeCheckBtn').addEventListener('click', () => {
    const d = currentProfileData();
    sendToAgent('请按照 Profile ' + (selectedId || d.CLUSTER_NAME) + '（分区 ' + (d.DEFAULT_PARTITION || 'normal') + '，排除节点 ' + (d.EXCLUDE_NODES || '无') + '），帮我查当前各节点的真实空余核数与内存。');
  });
  $('jbSoftware').addEventListener('change', e => {
    const sw = e.target.value;
    const map = {
      gaussian: { input: 'mol_opt.gjf', cores: '32', mem: '120' },
      orca: { input: 'mol_sp.inp', cores: '24', mem: '96' },
      gromacs: { input: 'md_prod', cores: '32', mem: '64' },
      vasp: { input: 'POSCAR', cores: '48', mem: '180' },
      cp2k: { input: 'system.inp', cores: '48', mem: '180' },
      lammps: { input: 'in.lammps', cores: '32', mem: '64' },
    };
    const m = map[sw];
    if (m) {
      $('jbInput').value = m.input;
      $('jbCores').value = m.cores;
      $('jbMem').value = m.mem;
    }
  });
  $('genScriptBtn').addEventListener('click', () => { void handleGenerateScript(); });
  $('copyScriptBtn').addEventListener('click', async () => {
    if (!lastScript) await handleGenerateScript();
    if (!lastScript) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(lastScript);
        showToast(lang === 'zh' ? '脚本已复制到剪贴板' : 'Script copied to clipboard', 'ok');
        return;
      }
    } catch {}
    try {
      const ta = document.createElement('textarea');
      ta.value = lastScript;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok) {
        showToast(lang === 'zh' ? '脚本已复制到剪贴板' : 'Script copied to clipboard', 'ok');
        return;
      }
    } catch {}
    try {
      await api('/api/clipboard/copy', { text: lastScript });
      showToast(lang === 'zh' ? '脚本已复制到系统剪贴板' : 'Script copied to OS clipboard', 'ok');
    } catch (err) {
      showToast((lang === 'zh' ? '复制失败: ' : 'Copy failed: ') + err.message, 'err');
    }
  });
  $('sendScriptBtn').addEventListener('click', async () => {
    if (!lastScript) await handleGenerateScript();
    if (!lastScript) return;
    sendToAgent('请帮我审核以下由 HPC Copilot 生成的作业脚本，确认护栏无误后再指导或执行提交：\\n\\n\`\`\`bash\\n' + lastScript + '\`\`\`');
  });
  $('saveProfileBtn').addEventListener('click', () => { void handleSaveProfile(); });
  $('deleteProfileBtn').addEventListener('click', () => { void handleDeleteProfile(); });

  applyLang();
  void refreshAll();
})();
</script>
</body>
</html>`;
}
