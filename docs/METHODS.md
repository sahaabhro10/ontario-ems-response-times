# Methods

Every number quoted here is checked against `reports/metrics.json` by `scripts/check_numbers.py`.

## 1. Data and cleaning

Source: four English CSVs from the Ontario Data Catalogue package *Land Ambulance Response Time Standard – Response Times* (see `data/raw/SOURCES.md`). Bytes are pinned in `data/raw/SHA256SUMS`.

| Issue in the raw files | Handling |
|---|---|
| Times as `"11 min 46 sec"`, `"6 min 43 sec "`, `"7 min"` | `parse_duration` → seconds; seconds ≥ 60 raise an error |
| `"TBD"`, `"No data available"`, `"See Thunder Bay (City)"` | Missing (`None`), never zero |
| Percentages as `"80.00%"`, `0.75`, `75` | `parse_percent` → fraction; values above 100% raise an error |
| Plan minutes or percentages of `0` | Missing: the source uses 0 for blank plans |
| `"York"` vs `"York Region"`, `"Wellington"` vs `"Guelph"` | `areas.ALIASES`; a test fails on any unmapped name |
| Thunder Bay reported as city and district until 2015 | Merged into one area; the row with a value wins |
| Published density is rounded | Recomputed as population ÷ land area |

Result: <!--m:n_area_years-->496<!--/m--> area-years with a response time across <!--m:n_areas-->56<!--/m--> areas, <!--m:first_year-->2015<!--/m-->–<!--m:last_year-->2023<!--/m-->.

**Definition.** For coverage areas, "average response time" runs from when an ambulance is assigned to when it arrives on scene, for highest-priority calls only, and excludes call processing. Dispatch centres are kept for one note only: <!--m:n_cacc-->22<!--/m--> centres, median <!--m:cacc_median-->2 min 04 s<!--/m--> to process a call.

## 2. Provincial trend

For each year: median and interquartile range across services (the *typical service*), and the population-weighted mean (the *typical resident*). The unweighted mean counts a service covering a few hundred people the same as Toronto; in <!--m:last_year-->2023<!--/m--> it exceeds the weighted mean by <!--m:weighted_gap_last-->47 s<!--/m-->.

## 3. The 2021 shift

1. **Composition.** The set of areas reporting in 2020 and 2021 is identical, and <!--m:n_balanced-->49<!--/m--> areas report every year. All year-over-year changes are computed on that fixed set, so the jump cannot come from a change in mix.
2. **Within-area change.** For each area: mean of 2021–22 minus mean of 2017–19 (2020 excluded as a transition year). <!--m:n_slower-->55<!--/m--> of <!--m:n_areas_compared-->56<!--/m--> areas were slower (one-sided sign test p < 1e-15).
3. **Who shifted more.** Rural median <!--m:rural_median_shift-->+1 min 57 s<!--/m--> vs urban <!--m:urban_median_shift-->+1 min 24 s<!--/m-->. On one number per area (Mann–Whitney) p = <!--m:shift_urban_rural_p-->0.083<!--/m-->; the mixed model's density × post-2021 interaction (<!--m:mixed_interaction_coef-->-0.39 min<!--/m-->, CI <!--m:mixed_interaction_ci-->-0.49 to -0.30<!--/m-->) uses all years and is sharper.

External context, not tested here: Ottawa's CTAS 1 performance fell from 75.7% (2020) to 66.8% (2021) and 61.8% (2022), and the city's paramedic chief attributes it to hospital offload delay ([City of Ottawa memo, Dec 2024](https://documents.ottawa.ca/sites/default/files/Memo_rural_data_en.pdf)). These figures match `data/raw/service_plans_performance.csv`.

## 4. Inference that respects the panel

Rows from one area are repeated measurements, not independent draws.

| Approach | Unit | Result |
|---|---|---|
| Mann–Whitney, urban vs rural | <!--m:n_urban_rows-->121<!--/m--> urban + <!--m:n_rural_rows-->323<!--/m--> rural rows | p <!--m:naive_p-->< 1e-15<!--/m--> (overstated) |
| Mann–Whitney on area means | <!--m:n_urban_areas-->14<!--/m--> urban, <!--m:n_rural_areas-->36<!--/m--> rural areas | p = <!--m:area_level_p-->2.7e-4<!--/m--> |
| OLS, SEs clustered by area | area-years | SEs <!--m:se_inflation-->3.8×<!--/m--> wider than naive |
| **Linear mixed model** | area-years, random intercept per area | main model |

Main model (statsmodels `MixedLM`, REML), fitted on <!--m:mixed_n_rows-->444<!--/m--> area-years from <!--m:mixed_n_areas-->50<!--/m--> areas:

```
response_min ~ log10(density) + (year − 2021) + post2021 + (1 | area)
```

| Term | Estimate |
|---|---|
| log₁₀ density | <!--m:mixed_density_coef-->-0.96 min<!--/m--> (95% CI <!--m:mixed_density_ci-->-1.39 to -0.52<!--/m-->) |
| post-2021 | <!--m:mixed_post_coef-->+1.53 min<!--/m--> (95% CI <!--m:mixed_post_ci-->+1.37 to +1.69<!--/m-->) |
| year trend | <!--m:mixed_year_coef-->+0.04 min<!--/m--> per year |
| intra-class correlation | <!--m:mixed_icc-->91%<!--/m--> |

First Nations services are excluded from density models because per-km² density misdescribes reserves and non-contiguous territory. Including them gives a density effect of <!--m:mixed_fn_density_coef-->-1.09 min<!--/m-->.

## 5. Plans and compliance

Services set their own response-time plans for CTAS 1–5 but must report performance for sudden cardiac arrest within 6 minutes and CTAS 1 within 8 minutes ([Ontario: response times](https://ontario.ca/page/response-times-ontario)). Those two fixed-minute measures are the only fair cross-service comparison:

- SCA ≤ 6 min, median service: <!--m:sca_median_first-->50%<!--/m--> (<!--m:compliance_first_year-->2013<!--/m-->) → <!--m:sca_median_last-->48%<!--/m--> (<!--m:compliance_last_year-->2022<!--/m-->)
- CTAS 1 ≤ 8 min, median service: <!--m:ctas1_median_first-->67%<!--/m--> → <!--m:ctas1_median_last-->63%<!--/m-->

**Plan looseness.** For CTAS 2–5, an area's plan minutes divided by the provincial median for that severity and year, averaged. Looser plans are met more often (Spearman ρ = <!--m:looseness_rho-->+0.26<!--/m-->, p = <!--m:looseness_p-->0.049<!--/m-->), and low-acuity plans are met <!--m:met_rate_low_acuity-->83%<!--/m--> of the time against <!--m:met_rate_ctas1-->70%<!--/m--> for CTAS 1 and <!--m:met_rate_sca-->65%<!--/m--> for SCA. "Met its plan" measures promise-keeping, not speed.

## 6. Classifier (secondary)

- **Target:** area-year slower than the 75th percentile of *training* area-years (<!--m:slow_threshold-->9 min 40 s<!--/m--> on the hold-out split).
- **Features:** log density, log population, log land area, year, post-2021.
- **Split:** by area, drawn with NumPy's seeded generator so results do not depend on the scikit-learn release. Hold-out: 25% of areas (<!--m:n_test_areas-->12<!--/m--> test areas). Reported scores: 5-fold grouped CV repeated with 5 seeds (25 folds), threshold recomputed inside each fold.
- **Baseline:** "rural or year ≥ 2021".

| Model | F1, grouped 5 × 5-fold CV | F1, hold-out |
|---|---|---|
| Baseline rule | <!--m:baseline_f1-->0.46<!--/m--> | <!--m:holdout_baseline_f1-->0.43<!--/m--> |
| Logistic regression | <!--m:logistic_f1-->0.68<!--/m--> | <!--m:holdout_logistic_f1-->0.74<!--/m--> |
| Random forest (depth 4) | <!--m:rf_f1-->0.62<!--/m--> | <!--m:holdout_rf_f1-->0.65<!--/m--> |

The best model beats the rule by <!--m:lift_over_baseline-->+0.22<!--/m--> F1. Folds hold about ten areas each, so fold-to-fold spread is wide; the site shows ± 1 sd across the 25 folds. Turning a continuous outcome into yes/no discards information, which is why the regression is the main model.

## 7. Reproducibility

`make all` runs: checksum verification → pipeline → tests → number check → site build. CI runs the same on every push and monthly. The site never computes statistics; it renders `site/public/data/*.json`.
