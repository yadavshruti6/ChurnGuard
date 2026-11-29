# Data source

- **Dataset:** IBM Telco Customer Churn
- **Source URL:** https://raw.githubusercontent.com/IBM/telco-customer-churn-on-icp4d/master/data/Telco-Customer-Churn.csv
- **File:** `data/Telco-Customer-Churn.csv`
- **Verified:** 7,043 rows × 21 columns (header + 7,043 data rows), downloaded 29 Nov 2026.
- **Attribution:** Public dataset published by IBM (Watson Studio / telco-customer-churn-on-icp4d sample data). Used here for training the ChurnGuard churn-prediction model; demo customers in the product are labelled "Demo data — IBM Telco Customer Churn (public dataset)".
- **Target column:** `Churn` (Yes/No). 26.54% churn rate.
- **Notes:** `TotalCharges` contains 11 blank values (new customers with tenure 0); these are coerced to NaN and median-imputed inside the training pipeline (`train.py`).
