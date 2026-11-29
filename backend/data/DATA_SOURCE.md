# Demo data source

`seed-customers.json` contains the first 40 rows of the **IBM Telco Customer
Churn** public dataset (7,043 rows, 21 columns), downloaded from:

https://raw.githubusercontent.com/IBM/telco-customer-churn-on-icp4d/master/data/Telco-Customer-Churn.csv

Verified 29 Nov 2026: 7,044 lines including header (7,043 data rows).

Only the telco feature values (tenure, charges, contract, services, …) and
the original `customerID` (kept as `externalId`) and `Churn` label (kept as
`actualChurn`, for demo comparison only) come from the dataset. The
`name` / `email` columns are synthetic demo labels generated deterministically
from the row index (e.g. `aarav.sharma1@example.com`) because the public
dataset contains no names or emails — they are clearly labelled demo data in
the UI/README and must never be presented as real customers.
