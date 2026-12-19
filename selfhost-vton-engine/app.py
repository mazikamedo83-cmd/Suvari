"""
SUVARI Self-Hosted Virtual Try-On Engine (FASHN VTON v1.5)
---------------------------------------------------------
Standalone FastAPI service designed to run on a dedicated GPU machine
(Windows/WSL2 or Linux with NVIDIA GPU, 8-12 GB+ VRAM recommended).

DO NOT run this service on the CPU-only 4 GB RAM web storefront container.

Security & Privacy Design:
- Requires VTON_SELFHOST_TOKEN via Authorization: Bearer <token> (fail-closed).
- Processes images strictly in memory / ephemeral temp dir cleaned immediately in finally.
- Validates JPEG/PNG/WebP magic bytes, payload size, and pixel dimensions.
- Strips EXIF metadata from output images before returning base64.
- Never logs customer photos, base64 payloads, tokens, or personal details.
- Bounded concurrency (single GPU inference lock) to prevent OOM crashes.

Licensing Notice:
- fashn-vton-1.5 core weights/code: Apache-2.0
- DWPose / YOLOX: Apache-2.0
- fashn-human-parser (SegFormer-B4): inherits NVIDIA Source Code License (non-commercial).
  Review legal obligations before commercial production use.
"""

from __future__ import annotations

import base64
import binascii
import hmac
import io
import os
import re
import threading
import time
from typing import Literal, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from PIL import Image, ImageOps
from pydantic import BaseModel, Field

# Optional GPU/model imports so /health works even during setup verification.
try:
    import torch  # type: ignore
except ImportError:
    torch = None

APP_NAME = "SUVARI Self-Hosted VTON Engine"
ENGINE_ID = "fashn-vton-1.5"
MAX_IMAGE_BYTES = int(float(os.getenv("VTON_MAX_IMAGE_MB", "5")) * 1024 * 1024)
MIN_DIMENSION = 128
MAX_DIMENSION = 4096
WEIGHTS_DIR = os.getenv("VTON_WEIGHTS_DIR", "./weights")
ALLOW_CPU_FALLBACK = os.getenv("VTON_ALLOW_CPU", "false").lower() == "true"
OUTPUT_FORMAT = os.getenv("VTON_OUTPUT_FORMAT", "WEBP").upper()
if OUTPUT_FORMAT not in {"WEBP", "JPEG", "PNG"}:
    OUTPUT_FORMAT = "WEBP"

API_TOKEN = os.getenv("VTON_SELFHOST_TOKEN", "").strip()

app = FastAPI(title=APP_NAME, docs_url=None, redoc_url=None, openapi_url=None)

_pipeline = None
_pipeline_load_error: Optional[str] = None
_pipeline_loaded_at: Optional[float] = None
_load_lock = threading.Lock()
_inference_lock = threading.Lock()
_active_jobs = 0
_total_completed = 0
_total_failed = 0

DATA_URL_RE = re.compile(r"^data:(image/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$")


def detect_gpu() -> dict:
    if torch is None:
        return {
            "gpuAvailable": False,
            "gpuName": None,
            "vramTotalMb": 0,
            "vramFreeMb": 0,
            "torchInstalled": False,
        }
    try:
        available = bool(torch.cuda.is_available())
        if not available:
            return {
                "gpuAvailable": False,
                "gpuName": None,
                "vramTotalMb": 0,
                "vramFreeMb": 0,
                "torchInstalled": True,
            }
        name = torch.cuda.get_device_name(0)
        free_b, total_b = torch.cuda.mem_get_info(0)
        return {
            "gpuAvailable": True,
            "gpuName": str(name),
            "vramTotalMb": round(total_b / (1024 * 1024)),
            "vramFreeMb": round(free_b / (1024 * 1024)),
            "torchInstalled": True,
        }
    except Exception:
        return {
            "gpuAvailable": False,
            "gpuName": None,
            "vramTotalMb": 0,
            "vramFreeMb": 0,
            "torchInstalled": True,
        }


def verify_bearer_token(authorization: Optional[str] = Header(default=None)) -> None:
    if not API_TOKEN or len(API_TOKEN) < 16:
        raise HTTPException(
            status_code=503,
            detail="Engine token is not configured on the self-hosted server (set VTON_SELFHOST_TOKEN >= 16 chars).",
        )
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing Bearer token.")
    provided = authorization[7:].strip()
    if not hmac.compare_digest(provided.encode("utf-8"), API_TOKEN.encode("utf-8")):
        raise HTTPException(status_code=401, detail="Invalid Bearer token.")


def verify_image_magic(raw: bytes) -> Optional[str]:
    if len(raw) < 12:
        return None
    if raw[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if raw[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return "image/webp"
    return None


def decode_validated_image(data_url: str, field_name: str) -> Image.Image:
    match = DATA_URL_RE.match(data_url.strip())
    if not match:
        raise HTTPException(status_code=400, detail=f"{field_name} must be a valid JPEG, PNG, or WebP base64 image.")
    declared_mime = match.group(1)
    b64_data = re.sub(r"\s+", "", match.group(2))
    try:
        raw = base64.b64decode(b64_data, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(status_code=400, detail=f"{field_name} contains invalid base64 data.")

    if len(raw) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"{field_name} exceeds the {round(MAX_IMAGE_BYTES / (1024 * 1024), 1)} MB limit.",
        )

    detected_mime = verify_image_magic(raw)
    if not detected_mime or detected_mime != declared_mime:
        raise HTTPException(status_code=400, detail=f"{field_name} file signature does not match declared image type.")

    try:
        img = Image.open(io.BytesIO(raw))
        img = ImageOps.exif_transpose(img)
        w, h = img.size
        if w < MIN_DIMENSION or h < MIN_DIMENSION or w > MAX_DIMENSION or h > MAX_DIMENSION:
            raise HTTPException(
                status_code=400,
                detail=f"{field_name} dimensions must be between {MIN_DIMENSION}px and {MAX_DIMENSION}px.",
            )
        return img.convert("RGB")
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=400, detail=f"{field_name} could not be decoded as a valid image.")


def ensure_pipeline_loaded():
    global _pipeline, _pipeline_load_error, _pipeline_loaded_at
    if _pipeline is not None:
        return _pipeline

    gpu = detect_gpu()
    if not gpu["gpuAvailable"] and not ALLOW_CPU_FALLBACK:
        _pipeline_load_error = "No CUDA GPU detected (set VTON_ALLOW_CPU=true only for slow local testing)."
        raise HTTPException(status_code=503, detail=_pipeline_load_error)

    with _load_lock:
        if _pipeline is not None:
            return _pipeline
        try:
            from fashn_vton import TryOnPipeline  # type: ignore
        except ImportError:
            _pipeline_load_error = "fashn_vton package is not installed on this machine."
            raise HTTPException(status_code=503, detail=_pipeline_load_error)

        if not os.path.isdir(WEIGHTS_DIR):
            _pipeline_load_error = f"Model weights directory not found ({WEIGHTS_DIR}). Run scripts/download_weights.py first."
            raise HTTPException(status_code=503, detail=_pipeline_load_error)

        try:
            _pipeline = TryOnPipeline(weights_dir=WEIGHTS_DIR)
            _pipeline_load_error = None
            _pipeline_loaded_at = time.time()
            return _pipeline
        except Exception:
            _pipeline_load_error = "Failed to initialize FASHN VTON v1.5 pipeline."
            raise HTTPException(status_code=503, detail=_pipeline_load_error)


def encode_clean_image(img: Image.Image) -> tuple[str, str]:
    """Re-encode output without EXIF metadata and return (data_url, mime_type)."""
    buf = io.BytesIO()
    clean = img.convert("RGB")
    if OUTPUT_FORMAT == "PNG":
        clean.save(buf, format="PNG", optimize=True)
        mime = "image/png"
    elif OUTPUT_FORMAT == "JPEG":
        clean.save(buf, format="JPEG", quality=92, optimize=True)
        mime = "image/jpeg"
    else:
        clean.save(buf, format="WEBP", quality=90, method=4)
        mime = "image/webp"
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    buf.close()
    return f"data:{mime};base64,{encoded}", mime


class TryOnRequest(BaseModel):
    personImage: str = Field(..., min_length=64)
    garmentImage: str = Field(..., min_length=64)
    category: Literal["tops", "bottoms", "one-pieces"] = "tops"
    garmentPhotoType: Literal["model", "flat-lay"] = "model"
    numTimesteps: int = Field(default=30, ge=15, le=50)
    guidanceScale: float = Field(default=1.5, ge=1.0, le=3.5)
    seed: Optional[int] = Field(default=None, ge=0, le=2147483647)


@app.get("/health")
def health(_auth: None = Depends(verify_bearer_token)):
    gpu = detect_gpu()
    return {
        "ok": True,
        "engine": ENGINE_ID,
        "modelLoaded": _pipeline is not None,
        "loadError": _pipeline_load_error,
        "loadedAt": _pipeline_loaded_at,
        "gpuAvailable": gpu["gpuAvailable"],
        "gpuName": gpu["gpuName"],
        "vramTotalMb": gpu["vramTotalMb"],
        "vramFreeMb": gpu["vramFreeMb"],
        "torchInstalled": gpu["torchInstalled"],
        "allowCpuFallback": ALLOW_CPU_FALLBACK,
        "activeJobs": _active_jobs,
        "totalCompleted": _total_completed,
        "totalFailed": _total_failed,
        "licenseNotice": "core/DWPose/YOLOX=Apache-2.0; fashn-human-parser(SegFormer)=NVIDIA Source Code License (non-commercial research only)",
    }


@app.post("/v1/tryon")
def run_tryon(payload: TryOnRequest, _auth: None = Depends(verify_bearer_token)):
    global _active_jobs, _total_completed, _total_failed

    if not _inference_lock.acquire(blocking=False):
        raise HTTPException(status_code=429, detail="Engine is busy processing another request. Please retry in a few seconds.")

    person_img: Optional[Image.Image] = None
    garment_img: Optional[Image.Image] = None
    output_img: Optional[Image.Image] = None
    _active_jobs += 1
    started = time.time()

    try:
        person_img = decode_validated_image(payload.personImage, "personImage")
        garment_img = decode_validated_image(payload.garmentImage, "garmentImage")
        pipe = ensure_pipeline_loaded()

        kwargs = {
            "person_image": person_img,
            "garment_image": garment_img,
            "category": payload.category,
            "garment_photo_type": payload.garmentPhotoType,
            "num_timesteps": payload.numTimesteps,
            "guidance_scale": payload.guidanceScale,
        }
        if payload.seed is not None:
            kwargs["seed"] = payload.seed

        result = pipe(**kwargs)
        output_img = result.images[0] if hasattr(result, "images") and result.images else result
        data_url, mime = encode_clean_image(output_img)
        _total_completed += 1
        return {
            "ok": True,
            "engine": ENGINE_ID,
            "mimeType": mime,
            "outputImage": data_url,
            "durationMs": round((time.time() - started) * 1000),
            "previewOnly": True,
        }
    except HTTPException:
        _total_failed += 1
        raise
    except Exception:
        _total_failed += 1
        raise HTTPException(status_code=500, detail="Virtual try-on inference failed on the local engine.")
    finally:
        # Release image references promptly so customer photos do not linger in memory.
        if person_img is not None:
            person_img.close()
        if garment_img is not None:
            garment_img.close()
        if output_img is not None:
            output_img.close()
        del person_img, garment_img, output_img
        _active_jobs = max(0, _active_jobs - 1)
        if torch is not None and torch.cuda.is_available():
            try:
                torch.cuda.empty_cache()
            except Exception:
                pass
        _inference_lock.release()


@app.exception_handler(Exception)
async def safe_error_handler(_req: Request, _exc: Exception):
    return JSONResponse(status_code=500, content={"detail": "Internal engine error."})
