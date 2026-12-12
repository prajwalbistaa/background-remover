import sys
from io import BytesIO
from pathlib import Path

from flask import Flask, jsonify, request, send_file, send_from_directory


PROJECT_DIR = Path(__file__).resolve().parent
FRONTEND_SOURCE = PROJECT_DIR / "background-remover"
sys.path.insert(0, str(FRONTEND_SOURCE))
from remove_bg_function import process_image  # noqa: E402

FRONTEND_DIST = (PROJECT_DIR / "background-remover" / "dist").resolve()

app = Flask(__name__, static_folder=None)


def send_react_app():
    if not (FRONTEND_DIST / "index.html").is_file():
        return (
            "React frontend is not built yet. Run `npm run build` inside "
            "the background-remover folder.",
            503,
        )
    return send_from_directory(str(FRONTEND_DIST), "index.html")


@app.get("/")
def home():
    return send_react_app()


@app.post("/remove-bg")
def remove_bg():
    image = request.files.get("image")
    if image is None or not image.filename:
        return jsonify(error="Choose an image first."), 400

    input_data = image.read()
    if not input_data:
        return jsonify(error="The selected image is empty."), 400

    try:
        output_data = process_image(input_data)
    except Exception:
        app.logger.exception("Background removal failed")
        return jsonify(error="The image could not be processed. Try another image."), 422

    return send_file(
        BytesIO(output_data),
        mimetype="image/png",
        download_name="background-removed.png",
    )


@app.get("/<path:path>")
def frontend_assets(path):
    requested_path = (FRONTEND_DIST / path).resolve()
    if requested_path.is_relative_to(FRONTEND_DIST) and requested_path.is_file():
        return send_from_directory(str(FRONTEND_DIST), path)
    return send_react_app()


if __name__ == "__main__":
    app.run(debug=True)
