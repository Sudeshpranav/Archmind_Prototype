# ArchMind AI — Trained Model

The supplied `archmind_model.pkl` is bundled in this directory.

## Inspected model structure

- scikit-learn: `MultiOutputRegressor`
- Estimator: two XGBoost `XGBRegressor` models
- Input features, in order:
  1. `area_sqft`
  2. `num_floors`
  3. `foundation_depth_ft`
  4. `wall_thickness_in`
  5. `soil_type_score`
- Output 0: cement quantity in 50 kg bags
- Output 1: reinforcement steel in tonnes

The serialized estimator metadata identifies scikit-learn 1.6.1 and XGBoost 3.2.0. `requirements.txt` pins scikit-learn to 1.6.1 and requires XGBoost 3.2.x.

## Security

Only load this pickle from the trusted ArchMind project source. Python pickle deserialization can execute code. The model must remain on the Python backend and must never be placed in a public frontend assets directory.
