# Bilingual Reader App MVP

Simple MVP-first implementation aligned to the product mockup and technical direction:
- Angular standalone frontend (`frontend/`)
- ASP.NET Core Minimal API backend (`backend/BilingualReader.Api`)
- PostgreSQL + EF Core data model
- Background processing pipeline (extract -> segment -> translate -> pronounce)

## Run infrastructure

```bash
docker compose up -d
```

## Run backend

```bash
cd backend/BilingualReader.Api
dotnet run
```

API base URL: `http://localhost:5098`

## Run frontend

```bash
cd frontend
npm install
npm start
```

Frontend URL: `http://localhost:4200`

## Tests

```bash
dotnet test bilingual-reader-app.sln
cd frontend
npx ng test --watch=false --browsers=ChromeHeadless
```

## OCR support (scanned PDFs)

The app automatically detects scanned (image-only) PDFs and falls back to Tesseract OCR.

### Install Tesseract (Windows)

```powershell
winget install UB-Mannheim.TesseractOCR
```

The installer places Tesseract at `C:\Program Files\Tesseract-OCR\` and adds it to PATH.
English language data (`eng.traineddata`) is included by default.

After installing, confirm the path in `backend/BilingualReader.Api/appsettings.json`:

```json
"Tesseract": {
  "DataPath": "C:\\Program Files\\Tesseract-OCR\\tessdata"
}
```

> OCR is CPU-intensive. A 162-page scanned PDF takes approximately 3–8 minutes to process.
> Progress is logged every 20 pages in the backend terminal.

## EF migrations

The domain model is ready for migrations. Create the first migration with:

```bash
dotnet ef migrations add InitialCreate --project backend/BilingualReader.Api --startup-project backend/BilingualReader.Api
dotnet ef database update --project backend/BilingualReader.Api --startup-project backend/BilingualReader.Api
```

