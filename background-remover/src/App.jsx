import { useEffect, useState } from "react";
import { Analytics } from "@vercel/analytics/react";
import "./App.css";

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 1800;

function canvasToWebp(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("This image could not be prepared for upload."));
          return;
        }
        if (blob.type !== "image/webp") {
          reject(new Error("Your browser could not optimize this image. Try a JPG, PNG, or WEBP file."));
          return;
        }
        resolve(blob);
      },
      "image/webp",
      quality,
    );
  });
}

async function prepareUpload(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const longestSide = Math.max(bitmap.width, bitmap.height);
    if (file.size <= 3.7 * 1024 * 1024 && longestSide <= MAX_IMAGE_DIMENSION) {
      return file;
    }

    let scale = Math.min(1, MAX_IMAGE_DIMENSION / longestSide);
    let width = Math.max(1, Math.round(bitmap.width * scale));
    let height = Math.max(1, Math.round(bitmap.height * scale));
    let canvas = document.createElement("canvas");
    let context = canvas.getContext("2d");
    if (!context) throw new Error("This image could not be prepared for upload.");

    let quality = 0.9;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      canvas.width = width;
      canvas.height = height;
      context = canvas.getContext("2d");
      context.drawImage(bitmap, 0, 0, width, height);

      const blob = await canvasToWebp(canvas, quality);
      if (blob.size <= MAX_UPLOAD_BYTES) {
        const filename = file.name.replace(/\.[^.]+$/, "") || "image";
        return new File([blob], `${filename}.webp`, { type: "image/webp" });
      }

      if (quality > 0.65) {
        quality -= 0.1;
      } else {
        width = Math.max(1, Math.round(width * 0.8));
        height = Math.max(1, Math.round(height * 0.8));
        quality = 0.9;
      }
    }

    throw new Error("This image is too large to process. Try a smaller image.");
  } finally {
    bitmap.close();
  }
}

function UploadIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v5h14v-5" />
    </svg>
  );
}

function ImageIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <circle cx="9" cy="10" r="1.5" />
      <path d="m5 17 4.5-4 3.2 2.7 2.2-2 4.1 3.3" />
    </svg>
  );
}

function EraserIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m7.5 5.5 11 11a2 2 0 0 1 0 2.8l-.2.2H9.8L4 13.7a2 2 0 0 1 0-2.8l3.5-5.4Z" />
      <path d="m7.1 15.1 5.7-5.7M9.8 19.5h9" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 4v11m0 0 4-4m-4 4-4-4M5 18v2h14v-2" />
    </svg>
  );
}

function formatFileSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function App() {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [resultUrl, setResultUrl] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      if (resultUrl) URL.revokeObjectURL(resultUrl);
    };
  }, [resultUrl]);

  function selectFile(nextFile) {
    if (!nextFile) return;
    if (!nextFile.type.startsWith("image/")) {
      setError("Choose an image file to continue.");
      return;
    }

    setFile(nextFile);
    setPreviewUrl(URL.createObjectURL(nextFile));
    setResultUrl("");
    setError("");
  }

  function handleFileChange(event) {
    selectFile(event.target.files?.[0]);
    event.target.value = "";
  }

  function handleDrop(event) {
    event.preventDefault();
    selectFile(event.dataTransfer.files?.[0]);
  }

  async function removeBackground() {
    if (!file || isProcessing) return;

    setIsProcessing(true);
    setError("");

    try {
      const uploadFile = await prepareUpload(file);
      const formData = new FormData();
      formData.append("image", uploadFile);

      const response = await fetch("/remove-bg", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        const fallback = response.status === 413
          ? "This image is too large for the server to process. Try a smaller image."
          : "The image could not be processed. Try another image.";
        throw new Error(body?.error || fallback);
      }

      const imageBlob = await response.blob();
      setResultUrl(URL.createObjectURL(imageBlob));
    } catch (requestError) {
      setError(requestError.message || "Something went wrong. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="PixelOut home">
          <span className="brand-mark"><EraserIcon /></span>
          <span>PixelOut</span>
        </a>
        <span className="topbar-note">A simple image workspace</span>
      </header>

      <main className="main-content">
        <section className="intro">
          <p className="eyebrow">BACKGROUND REMOVER</p>
          <h1>Keep the subject.<br /><span>Lose the background.</span></h1>
          <p className="intro-copy">
            Add an image and get a clean cutout with a transparent background.
          </p>
        </section>

        <section className="workspace" aria-label="Background removal workspace">
          <label
            className="dropzone"
            htmlFor="image-upload"
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDrop}
          >
            <input
              className="visually-hidden"
              id="image-upload"
              type="file"
              accept="image/*"
              onChange={handleFileChange}
            />
            <span className="upload-icon"><UploadIcon /></span>
            <span className="dropzone-copy">
              <strong>{file ? "Drop a new image here" : "Drop an image here"}</strong>
              <span>or <span className="browse-link">browse files</span></span>
            </span>
            <span className="file-hint">JPG, PNG, or WEBP</span>
          </label>

          <div className="preview-grid">
            <section className="preview-card" aria-label="Original image preview">
              <div className="preview-title">
                <span>Original</span>
                {file && <span className="preview-badge">{formatFileSize(file.size)}</span>}
              </div>
              <div className="preview-canvas checkerboard">
                {previewUrl ? (
                  <img src={previewUrl} alt="Selected original" />
                ) : (
                  <div className="empty-state">
                    <ImageIcon />
                    <span>Your image preview</span>
                  </div>
                )}
              </div>
              {file && <p className="file-name" title={file.name}>{file.name}</p>}
            </section>

            <section className="preview-card" aria-label="Background removed result">
              <div className="preview-title">
                <span>Background removed</span>
                {resultUrl && <span className="preview-badge success-badge">PNG</span>}
              </div>
              <div className="preview-canvas checkerboard">
                {resultUrl ? (
                  <img src={resultUrl} alt="Image with its background removed" />
                ) : (
                  <div className={`empty-state${isProcessing ? " is-processing" : ""}`}>
                    {isProcessing ? <span className="spinner" /> : <ImageIcon />}
                    <span>{isProcessing ? "Removing background…" : "Your cutout will appear here"}</span>
                  </div>
                )}
              </div>
            </section>
          </div>

          {error && <p className="error-message" role="alert">{error}</p>}

          <div className="action-row">
            <button
              className="primary-button"
              type="button"
              onClick={removeBackground}
              disabled={!file || isProcessing}
            >
              {isProcessing ? "Working…" : "Remove background"}
            </button>
            {resultUrl && (
              <a className="download-button" href={resultUrl} download="background-removed.png">
                <DownloadIcon />
                Download PNG
              </a>
            )}
          </div>
        </section>

        <p className="service-note">Large images are optimized automatically before processing.</p>
      </main>
      <Analytics />
    </div>
  );
}

export default App;
