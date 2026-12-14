# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
"""labchrom: chromatography run import (.res, CSV), peak analysis, protocol fingerprints. Stdlib only."""
from .res import parse_res
from .csv_import import parse_csv
from .analysis import analyze, decimate, decimate_window, method_for_technique, DEFAULT_PARAMS
from .protocol import make_fingerprint, compare
from .pool import pool_stats, fraction_ranges
