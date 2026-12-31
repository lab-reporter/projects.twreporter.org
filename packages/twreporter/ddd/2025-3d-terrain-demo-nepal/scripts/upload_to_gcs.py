"""把地形圖磚、衛星圖磚或向量檔上傳到 GCS。

先執行 gcloud auth login，再執行：
    python3 upload_to_gcs.py {terrain,tiles,vectors} --data-dir <資料工作區> [--dry-run]
"""

import argparse
import shlex
import subprocess
from pathlib import Path

DESTINATION = "gs://data-reporter-infographics/dev/2025-3d-terrain-demo-nepal"
NO_CACHE = "--cache-control=no-cache, max-age=0"


def terrain_commands(data_dir: Path) -> list[list[str]]:
    source = data_dir / "terrain"
    levels = sorted(
        (path for path in source.iterdir() if path.name.isdigit()),
        key=lambda path: int(path.name),
    )
    return [
        # .terrain 已是 gzip，只設定標頭，不重新壓縮
        ["-r", *map(str, levels), f"{DESTINATION}/terrain/", "--content-encoding=gzip"],
        # layer.json 是純文字，不能標示為 gzip；放在最後，圖磚到齊後才生效
        [str(source / "layer.json"), f"{DESTINATION}/terrain/layer.json", "--content-type=application/json"],
    ]  # fmt: skip


def tiles_commands(data_dir: Path) -> list[list[str]]:
    source = data_dir / "planet-tiles/planet-2026-08"
    folders = sorted(str(path) for path in source.iterdir() if path.is_dir())
    return [["-r", *folders, f"{DESTINATION}/tiles/planet-2026-08/"]]


def vectors_commands(data_dir: Path) -> list[list[str]]:
    source = data_dir / "out"
    options = ["--content-type=application/json", NO_CACHE]
    flood = [str(source / name) for name in ("flood_extent.geojson", "flood_flow.json")]
    return [
        [str(source / "border_international.geojson"), f"{DESTINATION}/vectors/", *options],
        [*flood, f"{DESTINATION}/vectors/flood2026/", *options],
    ]  # fmt: skip


COMMANDS = {
    "terrain": terrain_commands,
    "tiles": tiles_commands,
    "vectors": vectors_commands,
}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("target", choices=COMMANDS)
    parser.add_argument("--data-dir", type=Path, required=True)
    parser.add_argument("--dry-run", action="store_true", help="只印出指令，不上傳")
    args = parser.parse_args()

    for arguments in COMMANDS[args.target](args.data_dir):
        command = ["gcloud", "storage", "cp", *arguments]
        print(shlex.join(command))
        if not args.dry_run:
            subprocess.run(command, check=True)


if __name__ == "__main__":
    main()
