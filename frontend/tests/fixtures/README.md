# Photo fixtures

These tiny synthetic orange/blue images were generated for FishSniper tests.
GPS fixtures use synthetic coordinates. These images contain no personal photos
or third-party imagery.

Regenerate from the repository root with:

```sh
backend/.venv/bin/python frontend/tests/fixtures/generate_photo_fixtures.py
```

- `first.jpg`: capture `2026-10-20T07:30:15+08:00`, EXIF orientation 6.
- `second.heic`: actual HEIF encoded by pillow-heif, capture `2026-10-21T09:45:30+08:00`.
- `missing-offset.jpg`: has DateTimeOriginal but no OffsetTimeOriginal.
- `no-time.png`: no capture metadata.
- `gps-no-time.jpg`, `gps-no-time.png`, `gps-no-time.heic`: synthetic south/west GPS
  coordinates (-25.05, -121.5), with no capture time.
- `dst-fold.jpg`: second occurrence of 01:30 during Los Angeles DST rollback;
  the recorded offset is -08:00, so the instant must remain 09:30 UTC.

These do not replace acceptance testing with actual iPhone HEIC files and mobile Safari.
