# ArchMind AI

ArchMind AI is a two-interface construction material intelligence application:

- **Project Overview** — project context, architecture, capabilities, sustainability and team.
- **Prediction Studio** — STL upload, 3D geometry inspection, structural configuration, material estimation, SHAP-style attribution and report exports.

## Current model integration

The Python inference worker looks for the trained model at:

`backend/models/archmind_model.pkl`

You can override this with `ARCHMIND_MODEL_PATH` on the server. The model file stays on the backend and is never served to the browser.

**The supplied trained model is included** at `backend/models/archmind_model.pkl`. Inspection confirmed a scikit-learn `MultiOutputRegressor` with two XGBoost regressors and five input features in this exact order: `area_sqft`, `num_floors`, `foundation_depth_ft`, `wall_thickness_in`, `soil_type_score`. The backend maps the canonical geometry/configuration inputs to that original schema. Model output 0 is cement bags (50 kg per bag); output 1 is steel tonnes.

The supplied model was loaded in a restricted inspection environment and a reference prediction was executed successfully. The reference input from the original Streamlit screenshot (9,024 sqft, 24 floors, 10 ft foundation, 9 in walls, medium soil) returned approximately 18,944.66 cement bags and 99.79 steel tonnes. The backend's report schema converts cement bags to tonnes and back to 50 kg bags; displayed rounding can differ by one bag from the original Streamlit `int()` truncation.

The backend still explicitly reports `inference_mode: "reference_structural_engine"` if the pickle cannot be loaded. Always check `/api/system-status` and the prediction response for `pkl_loaded: true` and `inference_mode: "trained_pickle_model"` before claiming the trained model ran.

## Run locally

Prerequisites:
- Node.js 22+
- Python 3.10+
- npm

Install JavaScript dependencies:

```bash
npm install
```

Install Python dependencies:

```bash
python -m pip install -r requirements.txt
```

Start the application:

```bash
npm run dev
```

Open the local URL printed by Vite/Express.

On Windows, if `python3` is not available, set `PYTHON_BIN=python` in your environment before starting the server.

## Configure the trained model

To configure a different model build:

1. Place `archmind_model.pkl` in `backend/models/`.
2. Confirm the model's Python and scikit-learn versions.
3. Install compatible dependency versions from `requirements.txt`.
4. Start the application and check `/api/system-status`.
5. Confirm `pkl_loaded: true` and `inference_mode: trained_pickle_model` in a real prediction response.

Only load pickle files from a trusted source. Pickle deserialization can execute code.

## Deploy with Docker / Cloud Run

The included `Dockerfile` installs Node.js and Python dependencies, builds the frontend and starts the Express server. Deploy using a platform that supports Docker containers. The model file must be included in the server image or mounted securely at runtime; never put it in a public frontend assets directory.

## Important limitations

- STL geometry does not contain semantic BIM information by itself. Floor estimates and geometry-derived quantities depend on the uploaded mesh, unit scale and assumptions.
- Material estimates are planning estimates, not certified structural quantities or engineering approval.
- Cost forecasting, vendor integration and manpower forecasting must remain labelled as future work unless separately implemented and tested.
