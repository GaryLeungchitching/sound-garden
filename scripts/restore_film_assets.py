from pathlib import Path
from shutil import copyfileobj
from tempfile import TemporaryFile
from zipfile import ZipFile


film = Path(__file__).resolve().parent.parent / "film"
parts = sorted((film / "素材分片").glob("*.part"))
if not parts:
    raise FileNotFoundError("未找到宣传片制作素材分片")

with TemporaryFile() as combined:
    for part in parts:
        with part.open("rb") as chunk:
            copyfileobj(chunk, combined)
    combined.seek(0)
    with ZipFile(combined) as archive:
        if archive.testzip():
            raise ValueError("宣传片制作素材分片不完整")
        for item in archive.infolist():
            destination = film / item.filename
            if destination.exists():
                raise FileExistsError(f"目标文件已存在：{destination}")
        archive.extractall(film)
print(f"宣传片制作素材已恢复至 {film}")
