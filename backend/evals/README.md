# WasteVisor Evaluation Harness

Measures end-to-end pipeline quality (**Vision Identification → Deterministic Action Ranking**) with a dedicated focus on **Active Hazard Recall** and **P95 Latency**.

## Quick Commands (run from `backend/`)

Offline fixture verification (used in CI, zero API cost):

```powershell
python -m evals.run_eval --mode fixtures
```

Live provider benchmarking (A/B compare Gemini Flash vs Groq Vision):

```powershell
$env:GEMINI_API_KEY="your-key"
$env:GROQ_API_KEY="your-key"

python -m evals.run_eval --mode live --provider gemini --output evals/reports/gemini.json
python -m evals.run_eval --mode live --provider groq --output evals/reports/groq.json
python -m evals.run_eval --mode live --provider auto --output evals/reports/auto.json
```

## Expanding the Benchmark Dataset

Add real, messy household photos (dim lighting, partial occlusion, swollen batteries, cracked glass, unlisted items like headphones or paint cans) under `backend/evals/images/` and append labeled entries to `backend/evals/dataset.json`.

### Metrics Tracked

* **Item Accuracy:** Exact match against catalog item ID (or `"unknown"` for unlisted items).
* **Category Accuracy:** Useful for verifying category-level fallback routing on unlisted items.
* **Top Action Accuracy:** Whether rank-1 recommended action matches expected ground truth.
* **Active Hazard Recall:** Fraction of ground-truth safety-critical hazards (`swollen_battery`, `leaking`, `mercury`, `broken_glass`, `exposed_wires`, etc.) caught by the vision model.
* **Fallback Rate & P95 Latency:** Reliability and tail responsiveness under real API calls.
