#!/usr/bin/env python3
"""
Cross-platform (Windows / macOS / Linux) Multiwfn 3.8 -> VMD ESP Surface Packager.
Zero third-party dependencies. Replaces Windows-only PowerShell dependency.
"""

from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")


def find_multiwfn(explicit: str = "") -> str | None:
    if explicit and Path(explicit).is_file():
        return explicit
    for env_key in ("MULTIWFN_BIN", "MULTIWFN_EXE"):
        val = os.environ.get(env_key, "")
        if val and Path(val).is_file():
            return val
    mwfn_dir = os.environ.get("Multiwfnpath", "")
    if mwfn_dir:
        for name in ("Multiwfn_noGUI", "Multiwfn", "Multiwfn.exe"):
            cand = Path(mwfn_dir) / name
            if cand.is_file():
                return str(cand)
    for name in ("Multiwfn_noGUI", "Multiwfn", "Multiwfn.exe"):
        found = shutil.which(name)
        if found:
            return found
    common_candidates = [
        Path(r"D:\Multiwfn\Multiwfn_3.8_bin_Win64\Multiwfn.exe"),
        Path(r"C:\Multiwfn\Multiwfn_3.8_bin_Win64\Multiwfn.exe"),
        Path.home() / "Multiwfn" / "Multiwfn.exe",
        Path("/opt/Multiwfn/Multiwfn_noGUI"),
        Path("/usr/local/Multiwfn/Multiwfn_noGUI"),
    ]
    for cand in common_candidates:
        if cand.is_file():
            return str(cand)
    return None


def build_esp_commands(rho_iso: float = 0.001) -> list[str]:
    cmds = ["12"]
    if abs(rho_iso - 0.001) > 1e-6:
        cmds.extend(["1", "1", f"{rho_iso}"])
    cmds.extend(["0", "1", "2", "5", "mol.pdb", "-2", "13", "-1", "q"])
    return cmds


def extract_esp_summary(log_text: str) -> list[str]:
    pat = re.compile(
        r"Volume:|Overall surface area:|Minimal value:|Maximal value:|"
        r"Overall average value:|Molecular polarity index|Internal charge separation|Balance of charges"
    )
    return [ln.strip() for ln in log_text.splitlines() if pat.search(ln)]


def main() -> int:
    ap = argparse.ArgumentParser(description="Cross-platform Multiwfn -> VMD ESP surface artifact packager")
    ap.add_argument("input_file", help="Wavefunction file (.fchk/.fch/.molden/.molden.input)")
    ap.add_argument("--prefix", default="", help="Output prefix (default: stem of input file)")
    ap.add_argument("--outdir", default="", help="Output directory (default: <parent>/<prefix>_ESP)")
    ap.add_argument("--rho-iso", type=float, default=0.001, help="Isosurface electron density (default: 0.001)")
    ap.add_argument("--nproc", type=int, default=4, help="Threads passed via -nt (default: 4)")
    ap.add_argument("--multiwfn", default="", help="Explicit Multiwfn executable path")
    ap.add_argument("--dry-run", action="store_true", help="Generate cmd file without executing Multiwfn")
    args = ap.parse_args()

    in_path = Path(args.input_file)
    if not in_path.is_file():
        print(f"[ERROR] Input wavefunction file not found: {in_path}", file=sys.stderr)
        return 1

    abs_input = in_path.resolve()
    prefix = args.prefix.strip() or abs_input.stem
    out_dir = Path(args.outdir) if args.outdir.strip() else abs_input.parent / f"{prefix}_ESP"
    out_dir.mkdir(parents=True, exist_ok=True)

    cmd_file = out_dir / "mwfn_esp_input.txt"
    log_file = out_dir / "multiwfn_esp.log"
    cmds = build_esp_commands(args.rho_iso)
    cmd_file.write_text("\n".join(cmds) + "\n", encoding="ascii", newline="\n")

    mwfn_exe = find_multiwfn(args.multiwfn)
    if args.dry_run:
        print(f"[DRY-RUN] Generated {cmd_file} (rho={args.rho_iso}, nproc={args.nproc}, exe={mwfn_exe or 'NOT_FOUND'})")
        return 0

    if not mwfn_exe:
        print(
            "[ERROR] Multiwfn executable not found. Set MULTIWFN_BIN / Multiwfnpath or pass --multiwfn.",
            file=sys.stderr,
        )
        return 1

    print(f"[1/3] Running Multiwfn ({mwfn_exe}) for ESP (rho={args.rho_iso}, -nt {args.nproc})...")
    proc = subprocess.run(
        [mwfn_exe, str(abs_input), "-nt", str(args.nproc)],
        cwd=str(out_dir),
        input=cmd_file.read_text(encoding="ascii"),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    log_text = (proc.stdout or "") + "\n" + (proc.stderr or "")
    log_file.write_text(log_text, encoding="utf-8")

    print("[2/3] Renaming VMD surface artifacts...")
    rename_map = {
        "surf.cub": f"{prefix}__density.cub",
        "mapfunc.cub": f"{prefix}__totesp.cub",
        "surfanalysis.pdb": f"{prefix}__surfanalysis.pdb",
        "surfanalysis.txt": f"{prefix}__surfanalysis.txt",
    }
    for src_name, dst_name in rename_map.items():
        src = out_dir / src_name
        dst = out_dir / dst_name
        if src.is_file():
            shutil.move(str(src), str(dst))
            print(f"  [OK] {dst_name}")
        else:
            print(f"  [WARN] Missing {src_name}; inspect {log_file}")

    print("[3/3] Quantitative ESP summary:")
    for line in extract_esp_summary(log_text):
        print(f"  {line}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
