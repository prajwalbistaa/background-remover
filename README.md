# BG-Remover

A background-removal app with a React and Vite frontend and a Flask API powered by rembg.

## Run in development

You need Node.js plus the Python dependencies used by `remove-bg.py` (`flask` and `rembg`).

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


