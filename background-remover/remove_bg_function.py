import json
import logging
import os
import tempfile
from email.parser import BytesParser
from email.policy import default
from http.server import BaseHTTPRequestHandler
from io import BytesIO
from pathlib import Path
from threading import Lock

from PIL import Image, ImageOps, UnidentifiedImageError


MAX_UPLOAD_BYTES = 4 * 1024 * 1024
MAX_REQUEST_BYTES = MAX_UPLOAD_BYTES + 64 * 1024
MAX_RESULT_BYTES = 4 * 1024 * 1024
MAX_IMAGE_PIXELS = 40_000_000
MAX_IMAGE_DIMENSION = 1800
MODEL_HOME = Path(os.environ.get("REMBG_HOME", str(Path(tempfile.gettempdir()) / "rembg")))

os.environ.setdefault("REMBG_HOME", str(MODEL_HOME))
MODEL_HOME.mkdir(parents=True, exist_ok=True)

_session = None
_session_lock = Lock()


def _encode_png(image):
    output = BytesIO()
    image.save(output, format="PNG", optimize=True, compress_level=9)
    return output.getvalue()


def _prepare_image(image_data):
    with Image.open(BytesIO(image_data)) as image:
        image = ImageOps.exif_transpose(image)
        width, height = image.size
        if width * height > MAX_IMAGE_PIXELS:
            raise ValueError("This image has too many pixels. Try a smaller image.")

        scale = min(1, MAX_IMAGE_DIMENSION / max(width, height))
        if scale < 1:
            size = (max(1, round(width * scale)), max(1, round(height * scale)))
            image = image.resize(size, Image.Resampling.LANCZOS)

        has_alpha = "A" in image.getbands() or "transparency" in image.info
        image = image.convert("RGBA" if has_alpha else "RGB")
        return _encode_png(image)


def _remove_background(image_data):
    global _session
    from rembg import new_session, remove

    if _session is None:
        with _session_lock:
            if _session is None:
                _session = new_session("u2netp", providers=["CPUExecutionProvider"])

    result = remove(image_data, session=_session, force_return_bytes=True)
    if len(result) <= MAX_RESULT_BYTES:
        return result

    with Image.open(BytesIO(result)) as image:
        image = image.convert("RGBA")
        for _ in range(8):
            scale = min(0.9, (MAX_RESULT_BYTES / len(result)) ** 0.5 * 0.95)
            size = (max(1, round(image.width * scale)), max(1, round(image.height * scale)))
            image = image.resize(size, Image.Resampling.LANCZOS)
            result = _encode_png(image)
            if len(result) <= MAX_RESULT_BYTES:
                return result

    raise ValueError("The result is too large to return. Try a smaller image.")


def process_image(image_data):
    return _remove_background(_prepare_image(image_data))


class BackgroundRemovalHandler(BaseHTTPRequestHandler):
    def _send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self._send_json(200, {"ok": True, "service": "background-removal"})

    def do_POST(self):
        content_length = self.headers.get("Content-Length")
        if content_length is None:
            self._send_json(411, {"error": "A request body is required."})
            return

        try:
            content_length = int(content_length)
        except ValueError:
            self._send_json(400, {"error": "The request body is invalid."})
            return

        if content_length <= 0:
            self._send_json(400, {"error": "Choose an image first."})
            return
        if content_length > MAX_REQUEST_BYTES:
            self._send_json(413, {"error": "This image is too large to process. Try a smaller image."})
            return

        content_type = self.headers.get("Content-Type", "")
        if not content_type.lower().startswith("multipart/form-data"):
            self._send_json(400, {"error": "Upload the image as a form file."})
            return

        body = self.rfile.read(content_length)
        if len(body) != content_length:
            self._send_json(400, {"error": "The image upload was incomplete. Please try again."})
            return

        try:
            envelope = (
                f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n".encode("ascii")
                + body
            )
            multipart = BytesParser(policy=default).parsebytes(envelope)
            image_data = None
            for part in multipart.iter_parts():
                if part.get_param("name", header="content-disposition") == "image":
                    image_data = part.get_payload(decode=True)
                    break
        except Exception:
            self._send_json(400, {"error": "The image upload was invalid. Please try again."})
            return

        if not image_data:
            self._send_json(400, {"error": "Choose an image first."})
            return
        if len(image_data) > MAX_UPLOAD_BYTES:
            self._send_json(413, {"error": "This image is too large to process. Try a smaller image."})
            return

        try:
            prepared_image = _prepare_image(image_data)
        except ValueError as error:
            self._send_json(400, {"error": str(error)})
            return
        except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
            self._send_json(400, {"error": "Choose a valid JPG, PNG, or WEBP image."})
            return

        try:
            result = _remove_background(prepared_image)
        except ValueError as error:
            self._send_json(422, {"error": str(error)})
            return
        except Exception:
            logging.exception("Background removal failed")
            self._send_json(500, {"error": "Background removal failed. Please try again shortly."})
            return

        self.send_response(200)
        self.send_header("Content-Type", "image/png")
        self.send_header("Content-Length", str(len(result)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Disposition", 'attachment; filename="background-removed.png"')
        self.end_headers()
        self.wfile.write(result)
