"""Image validation, storage and crop generation."""

from __future__ import annotations

import io
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Sequence

from PIL import Image, ImageOps, UnidentifiedImageError

from .config import get_settings
from .errors import ApiError

JPEG = "JPEG"
PNG = "PNG"
FORMAT_EXT = {JPEG: ".jpg", PNG: ".png"}
FORMAT_MEDIA = {JPEG: "image/jpeg", PNG: "image/png"}
EXT_FORMAT = {".jpg": JPEG, ".jpeg": JPEG, ".png": PNG}
EXT_MEDIA = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png"}


@dataclass(frozen=True)
class ImageInfo:
    width: int
    height: int
    image_format: str
    ext: str
    media_type: str


def validate_image_bytes(data: bytes) -> ImageInfo:
    """Decode image bytes and validate that they are a supported format."""
    try:
        with Image.open(io.BytesIO(data)) as image:
            image_format = (image.format or "").upper()
            if image_format not in FORMAT_EXT:
                raise ApiError(
                    415,
                    "unsupported_media_type",
                    "Image must be JPEG or PNG",
                )
            width, height = image.size
            # Force a full decode so truncated files are rejected now.
            image.load()
    except ApiError:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise ApiError(400, "bad_request", "The uploaded image could not be read") from exc

    if width <= 0 or height <= 0:
        raise ApiError(400, "bad_request", "The uploaded image has invalid dimensions")

    return ImageInfo(
        width=width,
        height=height,
        image_format=image_format,
        ext=FORMAT_EXT[image_format],
        media_type=FORMAT_MEDIA[image_format],
    )


def save_upload(data: bytes, ext: str) -> Path:
    settings = get_settings()
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    path = settings.upload_dir / f"{uuid.uuid4().hex}{ext}"
    path.write_bytes(data)
    return path


def store_path(path: Path) -> str:
    """Store paths relative to the backend working directory when possible."""
    try:
        return str(path.resolve().relative_to(Path.cwd().resolve()))
    except ValueError:
        return str(path.resolve())


def resolve_path(value: str | Path) -> Path:
    path = Path(value)
    if path.is_absolute():
        return path
    return (Path.cwd() / path).resolve()


def media_type_for_path(value: str | Path) -> str:
    return EXT_MEDIA.get(Path(value).suffix.lower(), "application/octet-stream")


def open_image(value: str | Path) -> Image.Image:
    path = resolve_path(value)
    try:
        image = Image.open(path)
        image.load()
        return ImageOps.exif_transpose(image).convert("RGB")
    except (FileNotFoundError, OSError, UnidentifiedImageError) as exc:
        raise ApiError(404, "not_found", "Source image is missing or unreadable") from exc


def _clamped_region(
    image_size: tuple[int, int], box: Sequence[float], expand_ratio: float
) -> tuple[int, int, int, int]:
    width, height = image_size
    x1, y1, x2, y2 = (float(v) for v in box)
    box_w = max(x2 - x1, 0.0)
    box_h = max(y2 - y1, 0.0)

    left = int(round(x1 - box_w * expand_ratio))
    top = int(round(y1 - box_h * expand_ratio))
    right = int(round(x2 + box_w * expand_ratio))
    bottom = int(round(y2 + box_h * expand_ratio))

    left = max(0, min(left, width - 1))
    top = max(0, min(top, height - 1))
    right = max(left + 1, min(right, width))
    bottom = max(top + 1, min(bottom, height))
    return left, top, right, bottom


def make_verification_crop(image: Image.Image, box: Sequence[float]) -> bytes:
    """Expand by 10%, clamp, letterbox to 512x512 and encode JPEG q95."""
    region = _clamped_region(image.size, box, 0.10)
    crop = image.crop(region).convert("RGB")
    crop.thumbnail((512, 512), Image.Resampling.LANCZOS)

    canvas = Image.new("RGB", (512, 512), (114, 114, 114))
    offset = ((512 - crop.width) // 2, (512 - crop.height) // 2)
    canvas.paste(crop, offset)

    buffer = io.BytesIO()
    canvas.save(buffer, format="JPEG", quality=95)
    return buffer.getvalue()


def save_verification_crop(box_id: int, jpeg_bytes: bytes) -> str:
    settings = get_settings()
    settings.crop_dir.mkdir(parents=True, exist_ok=True)
    path = settings.crop_dir / f"{box_id}.jpg"
    path.write_bytes(jpeg_bytes)
    return store_path(path)


def make_on_demand_crop(image_path: str | Path, box: Sequence[float]) -> bytes:
    """Expand by 10%, clamp and encode JPEG q95 without persisting."""
    image = open_image(image_path)
    region = _clamped_region(image.size, box, 0.10)
    crop = image.crop(region).convert("RGB")

    buffer = io.BytesIO()
    crop.save(buffer, format="JPEG", quality=95)
    return buffer.getvalue()
