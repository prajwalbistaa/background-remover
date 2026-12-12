# BG-Remover

A background-removal app with a React and Vite frontend and a Flask API powered by rembg.

## Run in development

You need Node.js and Python 3.12+. Install the Python dependencies from the project root with `python -m pip install -r requirements.txt` (`flask` and `rembg`).

1. In one terminal, start Flask from the project root:

   ```powershell
   python remove-bg.py
   ```

2. In another terminal, start the React development server:

   ```powershell
   cd background-remover
   npm.cmd install
   npm.cmd run dev
   ```

3. Open the Vite address shown in the terminal, usually `http://localhost:5173`.

The Vite development server forwards `/remove-bg` requests to Flask on port 5000.

## Run the built app with Flask

Build the frontend, then start Flask from the project root:

```powershell
cd background-remover
npm.cmd run build
cd ..
python remove-bg.py
```

Open `http://127.0.0.1:5000`. Flask serves the production React build from `background-remover/dist`.

## Deploy to Vercel

Set Vercel's **Root Directory** to the repository root (`.`). The root `vercel.json` builds the Vite app from `background-remover` and deploys the Python function from `api/`. The root directory is a Vercel project setting, so change it once in Project Settings if it currently points to `background-remover`.

The `/remove-bg` request is rewritten to the Python function. It uses the lightweight `u2netp` CPU model and caches model files in temporary storage between warm invocations. The first request on a fresh function can take longer while the model downloads. Large images are resized and compressed in the browser to fit Vercel's function upload limit; the processed PNG is kept below the function response limit.


