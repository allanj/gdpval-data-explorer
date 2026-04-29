# GDPval Data Explorer

A small static website for exploring the OpenAI GDPval dataset, with a finance-focused view for the `Finance and Insurance` sector.

This repository intentionally does not include the GDPval dataset, derived JSON, reference files, or deliverable files.

## Local Setup

1. Download the dataset from Hugging Face:

   ```bash
   git lfs install
   git clone https://huggingface.co/datasets/openai/gdpval gdpval-data
   ```

2. Run the data generator, pointing it at the downloaded parquet file:

   ```bash
   python3 -m pip install pandas pyarrow
   GDPVAL_PARQUET_PATH=/path/to/gdpval-data/data/train-00000-of-00001.parquet python3 scripts/build_site_data.py
   ```

3. Start a local static server:

   ```bash
   python3 -m http.server 8787 --bind 127.0.0.1
   ```

4. Open:

   ```text
   http://127.0.0.1:8787/site/
   ```

## Included

- `site/` static HTML, CSS, and JavaScript
- `scripts/build_site_data.py` parquet-to-JSON generator

## Excluded

- GDPval parquet data
- generated `site/data/gdpval.json`
- reference and deliverable files
