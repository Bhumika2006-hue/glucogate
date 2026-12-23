# GlucoGate

A diabetes risk screening website with a 3D body, blood-flow and sugar simulations. It is a research prototype, not a medical device.

## Run it

Double-click `index.html`. An internet connection is needed, because React, Framer Motion, Three.js and the fonts load from the web. There is nothing to install or build.

To serve it instead:

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

Then open http://localhost:8765.

## Files

| File | What it holds |
|---|---|
| `js/engine.js` | Screening rules: both risk scores, lab thresholds, safety gate |
| `js/check.js` | Risk check page |
| `js/pages.js` | Home, simulator, glucose log, food and remedies, architecture, how it works |
| `js/body3d.js` | Skeleton, organs, arteries, veins and blood flow, all generated in code |
| `js/scenes3d.js` | Blood vessel, architecture, safety gate and data views |
| `js/stage.js` | Shared 3D viewport |
| `css/style.css` | Design |

## What is real and what is illustration

- The scores, lab thresholds and safety rules are the working part.
- The sugar simulator shows typical curve shapes. It does not predict any one person's sugar.
- The 3D body is schematic, not anatomically exact.
- There is no trained machine-learning model and no connection to sensors.

## Experiment

`experiment/` holds the leakage and "not sure" (conformal prediction) study; results and limits are in [RESULTS.md](experiment/RESULTS.md). The datasets are not stored here. Create `experiment_data/` and add:

- `diabetes_data_upload.csv`: [Early Stage Diabetes Risk Prediction](https://archive.ics.uci.edu/dataset/529/early+stage+diabetes+risk+prediction+dataset), UCI Machine Learning Repository
- `pima.arff`: [Pima Indians Diabetes](https://www.openml.org/d/37), OpenML dataset 37
