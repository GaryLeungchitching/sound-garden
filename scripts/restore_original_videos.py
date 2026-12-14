from pathlib import Path
from shutil import copyfileobj


ROOT = Path(__file__).resolve().parent.parent / "视频原片"


def restore(directory, name):
    source = ROOT / directory
    parts = sorted(source.glob("*.part"))
    if not parts:
        raise FileNotFoundError(f"未找到视频分片：{source}")
    output = ROOT / name
    if output.exists():
        raise FileExistsError(f"文件已存在，请先移走或重命名：{output}")
    with output.open("xb") as destination:
        for part in parts:
            with part.open("rb") as chunk:
                copyfileobj(chunk, destination)
    print(f"已恢复：{output}")


if __name__ == "__main__":
    restore("30秒", "声生未来_30秒宣传片_原片.mp4")
    restore("40秒", "声生未来_40秒宣传片_原片.mp4")
