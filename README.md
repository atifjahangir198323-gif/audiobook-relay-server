
# Audiobook Relay Server (Hybrid OCR, up to 200MB / ~1,000 pages)

This Dockerized Node.js service accepts a PDF (`multipart/form-data` field name: `pdf`), extracts text, applies **hybrid OCR** (Urdu + English) to scanned pages, then returns text **split into 200-page chapters**.

## How it works
- Uses **Poppler** tools:
  - `pdfinfo` to read page count
  - `pdftotext` to extract per-page text (supports `-f`/`-l` to select a single page)
- Uses **pdftoppm** to rasterize pages that lack text, and **Tesseract** CLI for OCR with `-l eng+urd` (LSTM engine).

## Build & Run (Docker)
```bash
# Build
docker build -t audiobook-relay ./server
# Run
docker run --rm -p 8080:8080 audiobook-relay
```

## Deploy on Render (recommended free-tier)
1. Push this folder to a Git repository (GitHub).
2. Create a **New Web Service** on Render.
3. Choose **Docker**; Render will build from `server/Dockerfile`.  
4. Expose port **8080**.
5. Deploy.

Render fully supports **Docker-based deploys**. Vercel is serverless-only and doesn't run Docker images or long-running OCR jobs.  
**References:** Render Docker docs; Vercel KB on Docker support and serverless limits.  

## API
### `POST /process?mode=hybrid&chunk=200`
- **Body**: `multipart/form-data` with field `pdf` (the file)
- **Query**:
  - `mode`: `hybrid` (default), `fast` (no OCR), or `ocr` (full OCR)
  - `chunk`: pages per chapter (default 200)
- **Response**: JSON
```json
{
  "pages": 968,
  "chapterSize": 200,
  "chapters": [
    {"chapter":1, "fromPage":1, "toPage":200, "text":"..."},
    {"chapter":2, "fromPage":201, "toPage":400, "text":"..."}
  ]
}
```

## Notes
- 200MB uploads are supported (Multer stores file on disk and streams to avoid memory issues).
- Performance depends on your Render instance size. Full OCR of 1,000 scanned pages can take time.
- The service removes uploaded files after processing.
