#!/usr/bin/env python3
"""
Thin delegation bridge to `hpc-quantchem-workflow` for shared Gaussian/Multiwfn/Marcus parsing.

Prevents duplicate maintenance of Gaussian 16, .fchk, Multiwfn, and Marcus kinetics math
between `hpc-web-copilot` (Web-portal Slurm orchestration) and `hpc-quantchem-workflow`
(Quantum-chemistry & Marcus analysis core).
"""

from __future__ import annotations

import os
import runpy
import sys
from pathlib import Path


def locate_quantchem_scripts(explicit_dir: str | None = None) -> Path | None:
    """Locate `hpc-quantchem-workflow/scripts` via env, sibling repo, or installed skills."""
    candidates: list[Path] = []
    if explicit_dir:
        p = Path(explicit_dir)
        candidates.extend([p, p / "scripts"])

    env_dir = os.environ.get("HPC_QUANTCHEM_DIR", "")
    if env_dir:
        p = Path(env_dir)
        candidates.extend([p, p / "scripts"])

    here = Path(__file__).resolve()
    # Sibling checkout: ../hpc-quantchem-workflow/scripts
    candidates.append(here.parents[2] / "hpc-quantchem-workflow" / "scripts")

    home = Path.home()
    for root in (
        home / ".dsh" / "skills",
        home / ".agents" / "skills",
        home / ".claude" / "skills",
        home / ".codex" / "skills",
    ):
        candidates.append(root / "hpc-quantchem-workflow" / "scripts")

    for cand in candidates:
        if (cand / "calc_ct_marcus.py").is_file() and (cand / "parse_fch_props.py").is_file():
            return cand
    return None


def main() -> int:
    if len(sys.argv) < 2 or sys.argv[1] in ("-h", "--help"):
        print(
            "Usage: qc_workflow_bridge.py <calc|fchk|gen> [args...]\n"
            "Delegates directly to hpc-quantchem-workflow scripts without duplicating QC math.\n"
            "Set HPC_QUANTCHEM_DIR or install https://github.com/yangdw2024/hpc-quantchem-workflow."
        )
        return 0

    tool_map = {
        "calc": "calc_ct_marcus.py",
        "fchk": "parse_fch_props.py",
        "gen": "gen_g16_workflow.py",
    }
    tool = sys.argv[1]
    if tool not in tool_map:
        print(f"[ERROR] Unknown delegated tool '{tool}'. Expected one of: {', '.join(tool_map)}", file=sys.stderr)
        return 1

    scripts_dir = locate_quantchem_scripts()
    if scripts_dir is None:
        print(
            "[ERROR] hpc-quantchem-workflow not found locally.\n"
            "Install it via: npx -y @yangdw2024/hpc-quantchem-workflow\n"
            "Or clone: git clone https://github.com/yangdw2024/hpc-quantchem-workflow.git ../hpc-quantchem-workflow",
            file=sys.stderr,
        )
        return 1

    target_script = scripts_dir / tool_map[tool]
    sys.argv = [str(target_script), *sys.argv[2:]]
    runpy.run_path(str(target_script), run_name="__main__")
    return 0


if __name__ == "__main__":
    sys.exit(main())
