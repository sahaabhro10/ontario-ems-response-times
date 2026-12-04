# Raw data sources

All files are the English CSVs of the Ontario Data Catalogue package
[Land Ambulance Response Time Standard – Response Times](https://data.ontario.ca/dataset/land-ambulance-response-time-standard-response-times),
maintained by the Ministry of Health (Emergency Health Regulatory and Accountability Branch),
licensed under the [Open Government Licence – Ontario](https://www.ontario.ca/page/open-government-licence-ontario).
Catalogue data current as of 2024-04-29.

| Local file | Catalogue resource |
|---|---|
| `population_density_avg_response.csv` | Population Estimates, Land Area, Population Density and Average Response Times |
| `service_plans_performance.csv` | Paramedic Services Response Time Plans and Performance |
| `avg_response_call_volumes.csv` | Average Response Times and Call Volumes (dispatch centres) |
| `cacc_plans_performance.csv` | CACC Response Time Plans and Performance |

`SHA256SUMS` pins the exact bytes the published numbers come from; `python -m ems verify`
checks them and `python -m ems download` refreshes the files and the checksums.

Coverage-area boundaries for the website (`site/public/data/coverage-areas.geojson`) are built by
`site/scripts/build-geo.mjs` from Ontario GeoHub's *Municipal Boundary – Upper Tier and District*
and *Municipal Boundary – Lower and Single Tier* layers (same licence).
