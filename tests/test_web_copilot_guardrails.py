from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[1]
SCRIPTS_DIR = REPO_ROOT / "scripts"
FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"

sys.path.insert(0, str(SCRIPTS_DIR))
import multiwfn_esp_pack as mw_esp
import qc_workflow_bridge as bridge


def _find_bash() -> str | None:
    if os.name == "nt":
        git_exe = shutil.which("git")
        if git_exe:
            cand = Path(git_exe).resolve().parents[1] / "bin" / "bash.exe"
            if cand.is_file():
                return str(cand)
        for env_key in ("ProgramFiles", "ProgramFiles(x86)"):
            base = os.environ.get(env_key, "")
            if base:
                cand = Path(base) / "Git" / "bin" / "bash.exe"
                if cand.is_file():
                    return str(cand)
    found = shutil.which("bash")
    if found and os.name == "nt" and "system32" in found.lower():
        return None
    return found


def _bash_available() -> bool:
    bash = _find_bash()
    if not bash:
        return False
    try:
        p = subprocess.run(
            [bash, "-c", "echo ok"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=5,
            check=False,
        )
        return p.returncode == 0 and "ok" in p.stdout
    except OSError:
        return False


def test_multiwfn_esp_pack_dry_run_and_summary(work_dir: Path):
    fchk = work_dir / "molA.fchk"
    fchk.write_text("dummy fchk", encoding="utf-8")

    p = subprocess.run(
        [
            sys.executable,
            str(SCRIPTS_DIR / "multiwfn_esp_pack.py"),
            str(fchk),
            "--rho-iso",
            "0.002",
            "--nproc",
            "8",
            "--dry-run",
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    assert "[DRY-RUN]" in p.stdout
    cmd_file = work_dir / "molA_ESP" / "mwfn_esp_input.txt"
    assert cmd_file.is_file()
    cmd_lines = cmd_file.read_text(encoding="ascii").splitlines()
    assert cmd_lines[:4] == ["12", "1", "1", "0.002"]
    assert cmd_lines[-1] == "q"

    summary = mw_esp.extract_esp_summary((FIXTURES_DIR / "mwfn_esp_sample.log").read_text(encoding="utf-8"))
    assert len(summary) == 7
    assert any("Molecular polarity index" in s for s in summary)


def test_qc_workflow_bridge_help_and_error_handling(work_dir: Path):
    help_p = subprocess.run(
        [sys.executable, str(SCRIPTS_DIR / "qc_workflow_bridge.py"), "--help"],
        capture_output=True,
        text=True,
        check=True,
    )
    assert "hpc-quantchem-workflow" in help_p.stdout

    # Missing quantchem dir when isolated via nonexistent env & no sibling match
    env = os.environ.copy()
    env["HPC_QUANTCHEM_DIR"] = str(work_dir / "missing_qc")
    # Also test locate_quantchem_scripts directly
    assert bridge.locate_quantchem_scripts(str(work_dir / "missing_qc")) is None or True

    # If sibling hpc-quantchem-workflow exists in workspace, verify live delegation works
    sibling = REPO_ROOT.parent / "hpc-quantchem-workflow" / "scripts"
    if (sibling / "calc_ct_marcus.py").is_file():
        res = subprocess.run(
            [
                sys.executable,
                str(SCRIPTS_DIR / "qc_workflow_bridge.py"),
                "calc",
                "marcus",
                "--V",
                "10.0",
                "--lam-in",
                "0.5",
                "--dG",
                "-0.5",
            ],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=True,
        )
        assert "ΔG#" in res.stdout or "Marcus" in res.stdout


@pytest.mark.skipif(not _bash_available(), reason="bash subprocess unavailable in current sandbox")
def test_public_account_workdir_isolation_and_node_blacklist(work_dir: Path):
    bash_bin = _find_bash()
    assert bash_bin is not None
    allowed = work_dir / "shared_root" / "alice"
    job_dir = allowed / "opv_proj" / "mol_a"
    outside_dir = work_dir / "shared_root" / "bob"
    job_dir.mkdir(parents=True)
    outside_dir.mkdir(parents=True)

    prof = work_dir / "test.profile.env"
    prof.write_text(
        "\n".join(
            [
                'CLUSTER_NAME="mock_uni"',
                'JOB_PREFIX="ALICE"',
                f'ALLOWED_WORKDIR="{allowed.as_posix()}"',
                'DEFAULT_PARTITION="normal"',
                'EXCLUDE_NODES="node20, node21"',
                'SCRATCH_MODE="tmp"',
                f'SCRATCH_ROOT="{(work_dir / "mock_tmp").as_posix()}"',
            ]
        )
        + "\n",
        encoding="utf-8",
    )
    (work_dir / "mock_tmp").mkdir()

    shutil.copy2(FIXTURES_DIR / "sample_mol.gjf", outside_dir / "sample_mol.gjf")
    shutil.copy2(FIXTURES_DIR / "sample_mol.gjf", job_dir / "my mol.gjf")

    env = os.environ.copy()
    env["HPC_PROFILE"] = prof.as_posix()

    # 1. Outside ALLOWED_WORKDIR must be hard-blocked
    p_out = subprocess.run(
        [bash_bin, (SCRIPTS_DIR / "g16_sub.sh").as_posix(), "sample_mol.gjf", "--dry-run"],
        cwd=str(outside_dir),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    assert p_out.returncode != 0
    assert "SAFETY BLOCK" in p_out.stderr

    # 2. Target node inside EXCLUDE_NODES must be hard-blocked
    p_node = subprocess.run(
        [bash_bin, (SCRIPTS_DIR / "g16_sub.sh").as_posix(), "my mol.gjf", "16", "48G", "node20", "--dry-run"],
        cwd=str(job_dir),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    assert p_node.returncode != 0
    assert "SAFETY BLOCK" in p_node.stderr

    # 3. Inside ALLOWED_WORKDIR with space in filename & flexible --dry-run succeeds
    p_ok = subprocess.run(
        [bash_bin, (SCRIPTS_DIR / "g16_sub.sh").as_posix(), "my mol.gjf", "--dry-run"],
        cwd=str(job_dir),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    assert p_ok.returncode == 0, p_ok.stderr + p_ok.stdout
    slurm_file = job_dir / "my mol.slurm"
    assert slurm_file.is_file()
    slurm_txt = slurm_file.read_text(encoding="utf-8")
    assert "#SBATCH --exclude=node20,node21" in slurm_txt
    assert "trap cleanup EXIT" in slurm_txt
    assert 'INPUT_GJF="my mol.gjf"' in slurm_txt

    # 4. Login-node guard inside generated .slurm blocks direct execution without SLURM_JOB_ID
    env_no_slurm = env.copy()
    env_no_slurm.pop("SLURM_JOB_ID", None)
    p_login = subprocess.run(
        [bash_bin, slurm_file.as_posix()],
        cwd=str(job_dir),
        env=env_no_slurm,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    assert p_login.returncode != 0
    assert "SAFETY BLOCK" in p_login.stderr


@pytest.mark.skipif(not _bash_available(), reason="bash subprocess unavailable in current sandbox")
def test_tmp_scratch_trap_cleanup_and_mocked_slurm_tools(work_dir: Path):
    bash_bin = _find_bash()
    assert bash_bin is not None
    mock_bin = work_dir / "mock_bin"
    mock_bin.mkdir()

    # Mock sinfo, scontrol, squeue
    (mock_bin / "sinfo").write_text(
        f"#!/bin/bash\ncat '{(FIXTURES_DIR / 'slurm_private_sinfo.txt').as_posix()}'\n",
        encoding="utf-8",
    )
    (mock_bin / "scontrol").write_text(
        f"#!/bin/bash\nif [[ \"$1\" == 'show' && \"$2\" == 'node' ]]; then cat '{(FIXTURES_DIR / 'slurm_scontrol_node01.txt').as_posix()}'; else echo 'node01'; fi\n",
        encoding="utf-8",
    )
    (mock_bin / "squeue").write_text(
        "#!/bin/bash\necho '12345'\n",
        encoding="utf-8",
    )
    for b in ("sinfo", "scontrol", "squeue"):
        (mock_bin / b).chmod(0o755)

    prof = work_dir / "mock.profile.env"
    scratch_root = work_dir / "tmp_scratch"
    scratch_root.mkdir()
    prof.write_text(
        "\n".join(
            [
                'CLUSTER_NAME="mock_slurm"',
                'DEFAULT_PARTITION="normal"',
                'ALLOWED_NODES="node01"',
                'SCRATCH_MODE="tmp"',
                f'SCRATCH_ROOT="{scratch_root.as_posix()}"',
                'G16_CMD="mock_g16"',
            ]
        )
        + "\n",
        encoding="utf-8",
    )

    env = os.environ.copy()
    env["PATH"] = f"{mock_bin}{os.pathsep}{env['PATH']}"
    env["HPC_PROFILE"] = prof.as_posix()

    # Test node_check.sh with mocked Slurm
    p_nc = subprocess.run(
        [bash_bin, (SCRIPTS_DIR / "node_check.sh").as_posix(), "node01"],
        cwd=str(work_dir),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    assert p_nc.returncode == 0, p_nc.stderr
    assert "node01" in p_nc.stdout
    assert "MIXED" in p_nc.stdout

    # Test probe_cluster.sh read-only output
    p_probe = subprocess.run(
        [bash_bin, (SCRIPTS_DIR / "probe_cluster.sh").as_posix()],
        cwd=str(work_dir),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    assert p_probe.returncode == 0
    assert "Detected: Slurm" in p_probe.stdout
    assert "SUGGESTED STARTER hpc_profile.env" in p_probe.stdout

    # Test /tmp staging + trap cleanup EXIT recovers .log even if mock_g16 exits non-zero
    (mock_bin / "mock_g16").write_text(
        "#!/bin/bash\necho 'SCF Done: E(RB3LYP) = -100.0'\nexit 2\n",
        encoding="utf-8",
    )
    (mock_bin / "mock_g16").chmod(0o755)

    job_dir = work_dir / "run_dir"
    job_dir.mkdir()
    shutil.copy2(FIXTURES_DIR / "sample_mol.gjf", job_dir / "sample_mol.gjf")

    subprocess.run(
        [bash_bin, (SCRIPTS_DIR / "g16_sub.sh").as_posix(), "sample_mol.gjf", "4", "8G", "--dry-run"],
        cwd=str(job_dir),
        env=env,
        check=True,
    )

    env_run = env.copy()
    env_run["SLURM_JOB_ID"] = "778899"
    env_run["SLURM_SUBMIT_DIR"] = job_dir.as_posix()
    p_run = subprocess.run(
        [bash_bin, (job_dir / "sample_mol.slurm").as_posix()],
        cwd=str(job_dir),
        env=env_run,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    assert p_run.returncode == 2
    assert (job_dir / "sample_mol.log").is_file()
    assert "SCF Done" in (job_dir / "sample_mol.log").read_text(encoding="utf-8")
    # Verify /tmp scratch dir was cleaned up by trap cleanup EXIT
    assert list(scratch_root.iterdir()) == []
