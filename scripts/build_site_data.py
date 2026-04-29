#!/usr/bin/env python3
"""Build compact JSON used by the local GDPval visualization site."""

from __future__ import annotations

import json
import os
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd


ROOT = Path(__file__).resolve().parents[1]
PARQUET_PATH = Path(
    os.environ.get("GDPVAL_PARQUET_PATH", ROOT / "data" / "train-00000-of-00001.parquet")
)
OUT_PATH = ROOT / "site" / "data" / "gdpval.json"


def as_list(value):
    if value is None:
        return []
    if hasattr(value, "tolist"):
        return value.tolist()
    return list(value)


def file_ext(path: str) -> str:
    name = str(path)
    return "." + name.rsplit(".", 1)[-1].lower() if "." in name else "(none)"


def short_text(text: str, limit: int = 280) -> str:
    clean = re.sub(r"\s+", " ", text or "").strip()
    if len(clean) <= limit:
        return clean
    return clean[: limit - 1].rstrip() + "..."


def parse_rubric(raw: str):
    try:
        items = json.loads(raw or "[]")
    except json.JSONDecodeError:
        items = []
    normalized = []
    for item in items:
        if not isinstance(item, dict):
            continue
        normalized.append(
            {
                "score": item.get("score") or 0,
                "criterion": item.get("criterion") or "",
                "required": item.get("required"),
                "tags": item.get("tags") or [],
            }
        )
    return normalized


def aggregate_tasks(tasks, key):
    groups = defaultdict(list)
    for task in tasks:
        groups[task[key]].append(task)

    rows = []
    for name, items in groups.items():
        rows.append(
            {
                "name": name,
                "count": len(items),
                "referenceFiles": sum(t["referenceCount"] for t in items),
                "deliverableFiles": sum(t["deliverableCount"] for t in items),
                "avgRubricScore": round(
                    sum(t["rubricScore"] for t in items) / max(len(items), 1), 1
                ),
                "avgRubricItems": round(
                    sum(t["rubricItems"] for t in items) / max(len(items), 1), 1
                ),
                "avgPromptWords": round(
                    sum(t["promptWords"] for t in items) / max(len(items), 1)
                ),
            }
        )
    return sorted(rows, key=lambda row: (-row["count"], row["name"]))


def extension_rows(tasks, columns):
    counts = Counter()
    for task in tasks:
        for column in columns:
            for file_name in task[column]:
                counts[file_ext(file_name)] += 1
    return [
        {"ext": ext, "count": count}
        for ext, count in sorted(counts.items(), key=lambda pair: (-pair[1], pair[0]))
    ]


def main() -> None:
    df = pd.read_parquet(PARQUET_PATH)
    tasks = []

    for row in df.sort_values(["sector", "occupation", "task_id"]).to_dict("records"):
        reference_files = as_list(row["reference_files"])
        deliverable_files = as_list(row["deliverable_files"])
        rubric = parse_rubric(row["rubric_json"])
        score_counts = Counter(str(item["score"]) for item in rubric)
        required_count = sum(1 for item in rubric if item["required"])
        prompt = row["prompt"] or ""
        rubric_score = sum(item["score"] for item in rubric)

        tasks.append(
            {
                "taskId": row["task_id"],
                "sector": row["sector"],
                "occupation": row["occupation"],
                "prompt": prompt,
                "promptPreview": short_text(prompt, 360),
                "promptWords": len(re.findall(r"\b\w+\b", prompt)),
                "referenceFiles": reference_files,
                "deliverableFiles": deliverable_files,
                "referenceCount": len(reference_files),
                "deliverableCount": len(deliverable_files),
                "referenceExtensions": extension_rows(
                    [{"referenceFiles": reference_files}], ["referenceFiles"]
                ),
                "deliverableExtensions": extension_rows(
                    [{"deliverableFiles": deliverable_files}], ["deliverableFiles"]
                ),
                "rubricItems": len(rubric),
                "rubricScore": rubric_score,
                "requiredRubricItems": required_count,
                "rubricScoreCounts": dict(sorted(score_counts.items())),
                "rubricPreview": [
                    {
                        "score": item["score"],
                        "criterion": short_text(item["criterion"], 190),
                        "required": item["required"],
                    }
                    for item in rubric[:8]
                ],
            }
        )

    finance_tasks = [t for t in tasks if t["sector"] == "Finance and Insurance"]
    finance_occupations = aggregate_tasks(finance_tasks, "occupation")

    payload = {
        "meta": {
            "generatedAt": datetime.now(timezone.utc).isoformat(),
            "source": "data/train-00000-of-00001.parquet",
            "taskCount": len(tasks),
            "sectorCount": len({t["sector"] for t in tasks}),
            "occupationCount": len({t["occupation"] for t in tasks}),
            "financeTaskCount": len(finance_tasks),
        },
        "summaries": {
            "sectors": aggregate_tasks(tasks, "sector"),
            "occupations": aggregate_tasks(tasks, "occupation"),
            "fileExtensions": extension_rows(tasks, ["referenceFiles", "deliverableFiles"]),
            "financeFileExtensions": extension_rows(
                finance_tasks, ["referenceFiles", "deliverableFiles"]
            ),
            "financeOccupations": finance_occupations,
        },
        "tasks": tasks,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Wrote {OUT_PATH.relative_to(ROOT)} with {len(tasks)} tasks")


if __name__ == "__main__":
    main()
