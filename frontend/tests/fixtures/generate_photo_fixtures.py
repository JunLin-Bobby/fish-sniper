"""以 backend 的 Pillow/pillow-heif 產生無私人資料的照片測試檔。"""

from pathlib import Path

from PIL import Image
from pillow_heif import register_heif_opener

register_heif_opener()


def write_fixture(name: str, image_format: str, time: str | None, offset: str | None) -> None:
    """產生有色塊、拍攝時間及方向資訊的小圖，不含 GPS 或真實使用者照片。"""

    image = Image.new("RGB", (80, 40), "orange")
    image.paste("blue", (0, 0, 40, 20))
    exif = Image.Exif()
    if time:
        exif[274] = 6
        exif[34665] = {36867: time}
        if offset:
            exif[34665] = {36867: time, 36881: offset}
    image.save(Path(__file__).parent / name, format=image_format, exif=exif)


# 固定測試內容，使前端可以驗證真實格式與 EXIF，而不是只測副檔名。
write_fixture("first.jpg", "JPEG", "2026:10:20 07:30:15", "+08:00")
write_fixture("second.heic", "HEIF", "2026:10:21 09:45:30", "+08:00")
write_fixture("missing-offset.jpg", "JPEG", "2026:10:20 07:30:15", None)
write_fixture("no-time.png", "PNG", None, None)
write_fixture("dst-fold.jpg", "JPEG", "2026:11:01 01:30:00", "-08:00")
