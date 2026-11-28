"""CLI runner for WasteVisor offline fixture checks and live VLM benchmarks."""

import argparse
import asyncio
import mimetypes
import sys
import time
from pathlib import Path

import httpx
from app.core.config import Settings
from app.data.demo import load_demo_fixtures
from app.data.loader import load_startup_data
from app.services.ranking import rank_actions
from app.services.vision import (
    GeminiVisionProvider,
    GroqVisionProvider,
    VisionProvider,
    build_vision_providers,
    identify_image,
)

from evals.metrics import (
    CaseResult,
    EvalSummary,
    aggregate_results,
    format_markdown_report,
    load_eval_dataset,
    score_case,
)

BACKEND_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DATASET_PATH = Path(__file__).resolve().parent / "dataset.json"


def _detect_media_type(image_path: Path) -> str:
    guessed, _ = mimetypes.guess_type(str(image_path))
    if guessed in {"image/jpeg", "image/png", "image/webp"}:
        return guessed
    raise ValueError(f"Unsupported evaluation image type for {image_path.name}: {guessed}")


def _select_providers(
    provider_choice: str,
    settings: Settings,
    client: httpx.AsyncClient,
) -> list[VisionProvider]:
    if provider_choice == "auto":
        return build_vision_providers(settings, client)
    if provider_choice == "gemini":
        if not settings.gemini_api_key.strip():
            return []
        return [
            GeminiVisionProvider(
                api_key=settings.gemini_api_key.strip(),
                model_id=settings.gemini_model_id.strip(),
                client=client,
            )
        ]
    if provider_choice == "groq":
        if not settings.groq_api_key.strip():
            return []
        return [
            GroqVisionProvider(
                api_key=settings.groq_api_key.strip(),
                model_id=settings.groq_model_id.strip(),
                client=client,
            )
        ]
    raise ValueError(f"Unknown provider choice: {provider_choice}")


async def run_evaluation(
    *,
    dataset_path: Path,
    mode: str,
    provider_choice: str,
    settings: Settings | None = None,
) -> EvalSummary:
    """Execute the full identify -> rank pipeline across every case in the dataset."""
    dataset = load_eval_dataset(dataset_path)
    knowledge, factors = load_startup_data()
    fixtures = load_demo_fixtures()
    active_settings = settings or Settings()
    results: list[CaseResult] = []

    if mode == "fixtures":
        for case in dataset.cases:
            image_file = BACKEND_ROOT / case.image_path
            if not image_file.is_file():
                raise FileNotFoundError(f"Evaluation image missing: {case.image_path}")
            if not case.fixture_id or case.fixture_id not in fixtures:
                raise ValueError(
                    f"Case '{case.id}' has no matching demo fixture for fixtures mode."
                )
            start = time.perf_counter()
            identification = fixtures[case.fixture_id].identification
            recommendation = rank_actions(
                identification.item,
                identification.condition,
                knowledge,
                factors,
                hazard_flags=identification.hazard_flags,
                category=identification.category,
            )
            elapsed_ms = (time.perf_counter() - start) * 1000.0
            results.append(score_case(case, identification, recommendation, latency_ms=elapsed_ms))
        return aggregate_results(results, mode="fixtures", provider="cached")

    if mode != "live":
        raise ValueError(f"Unsupported evaluation mode: {mode}")

    async with httpx.AsyncClient(timeout=active_settings.vision_timeout_seconds) as client:
        providers = _select_providers(provider_choice, active_settings, client)
        if not providers:
            raise RuntimeError(
                f"No credentials configured for provider='{provider_choice}'. "
                "Set GEMINI_API_KEY and/or GROQ_API_KEY before running live evals."
            )

        for case in dataset.cases:
            image_file = BACKEND_ROOT / case.image_path
            if not image_file.is_file():
                raise FileNotFoundError(f"Evaluation image missing: {case.image_path}")
            image_bytes = image_file.read_bytes()
            media_type = _detect_media_type(image_file)

            start = time.perf_counter()
            identification = await identify_image(
                image_bytes,
                media_type,
                knowledge,
                providers=providers,
            )
            recommendation = rank_actions(
                identification.item,
                identification.condition,
                knowledge,
                factors,
                hazard_flags=identification.hazard_flags,
                category=identification.category,
            )
            elapsed_ms = (time.perf_counter() - start) * 1000.0
            results.append(score_case(case, identification, recommendation, latency_ms=elapsed_ms))

    return aggregate_results(results, mode="live", provider=provider_choice)


def main() -> None:
    """Parse CLI arguments, execute the benchmark, and optionally persist JSON output."""
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser(description="Run WasteVisor vision + ranking evaluation.")
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET_PATH)
    parser.add_argument("--mode", choices=["fixtures", "live"], default="fixtures")
    parser.add_argument("--provider", choices=["auto", "gemini", "groq"], default="auto")
    parser.add_argument("--output", type=Path, default=None, help="Optional JSON report path.")
    args = parser.parse_args()

    try:
        summary = asyncio.run(
            run_evaluation(
                dataset_path=args.dataset,
                mode=args.mode,
                provider_choice=args.provider,
            )
        )
    except (FileNotFoundError, RuntimeError, ValueError) as exc:
        raise SystemExit(f"Evaluation failed: {exc}") from None

    print(format_markdown_report(summary))
    if args.output is not None:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(summary.model_dump_json(indent=2), encoding="utf-8")
        print(f"\nSaved JSON report to {args.output}")


if __name__ == "__main__":
    main()
