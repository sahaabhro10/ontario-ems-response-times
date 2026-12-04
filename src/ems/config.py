"""Paths, source URLs and analysis constants shared by the whole pipeline."""
from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = ROOT / "data" / "raw"
PROCESSED_DIR = ROOT / "data" / "processed"
REPORTS_DIR = ROOT / "reports"
SITE_DATA_DIR = ROOT / "site" / "public" / "data"
METRICS_PATH = REPORTS_DIR / "metrics.json"

CKAN_PACKAGE = "land-ambulance-response-time-standard-response-times"
CKAN_API = "https://data.ontario.ca/api/3/action/package_show?id=" + CKAN_PACKAGE
DATASET_URL = "https://data.ontario.ca/dataset/" + CKAN_PACKAGE

# English resources of the Ontario Data Catalogue package, keyed by our local file name.
_RES = "https://data.ontario.ca/dataset/0c4c8e2d-5e72-4a72-9101-1570e5a28677/resource"
RAW_FILES = {
    "population_density_avg_response.csv": _RES
    + "/be860641-c550-47f0-8544-fb56f52114ae/download/"
    "population_estimates_land_area_population_density_and_average_response_times.csv",
    "service_plans_performance.csv": _RES
    + "/f278a64b-3df3-4984-a894-ed7c6e1d191b/download/"
    "paramedic_services_response_time_plans_and_performance.csv",
    "cacc_plans_performance.csv": _RES
    + "/5a1d8bd1-804c-4037-9a48-269e052440b2/download/"
    "cacc_response_time_plans_and_performance.csv",
    "avg_response_call_volumes.csv": _RES
    + "/feaebc4c-a197-44ba-84e7-bd19c358e87c/download/"
    "average_response_times_and_call_volumes.csv",
}

# Analysis constants -----------------------------------------------------------------
RANDOM_SEED = 42

# An area is "urban" when its population density is at least this many people per km².
URBAN_DENSITY = 100.0

# Years used for pre/post comparisons of the 2021 shift.
PRE_YEARS = (2017, 2018, 2019)
POST_YEARS = (2021, 2022)
SHIFT_YEAR = 2021

# Legislated measures that every service must report against (Ontario Reg. 257/00):
# sudden cardiac arrest within 6 minutes and CTAS 1 within 8 minutes.
LEGISLATED_MINUTES = {"SCA": 6, "CTAS 1": 8}

# "Slow" label for the classifier: response time above this percentile of the
# training areas' area-years.
SLOW_PERCENTILE = 75

# Share of areas held out for the test set (split by area, never by row).
TEST_SIZE = 0.25
