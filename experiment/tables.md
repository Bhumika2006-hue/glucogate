## UCI early-stage data

| Setting | Model | Accuracy % | Sensitivity % | Specificity % | AUC | Brier |
|---|---|---|---|---|---|---|
| Random split (copies can leak) | Logistic regression | 92.7 ± 0.3 | 93.5 ± 0.4 | 91.5 ± 0.5 | 0.971 | 0.060 |
| Random split (copies can leak) | Random forest | 98.1 ± 0.4 | 98.2 ± 0.5 | 97.8 ± 0.5 | 0.998 | 0.018 |
| Random split (copies can leak) | Gradient boosting | 97.2 ± 0.7 | 97.1 ± 1.0 | 97.3 ± 0.6 | 0.989 | 0.027 |
| Random split (copies can leak) | Soft-voting ensemble | 97.2 ± 0.6 | 97.0 ± 0.9 | 97.6 ± 0.5 | 0.995 | 0.028 |
| Copies kept in one fold | Logistic regression | 88.5 ± 2.0 | 91.3 ± 2.0 | 83.9 ± 2.5 | 0.956 | 0.081 |
| Copies kept in one fold | Random forest | 93.3 ± 1.1 | 94.4 ± 0.9 | 91.4 ± 1.8 | 0.974 | 0.062 |
| Copies kept in one fold | Gradient boosting | 90.8 ± 1.6 | 91.8 ± 1.0 | 89.1 ± 3.2 | 0.955 | 0.077 |
| Copies kept in one fold | Soft-voting ensemble | 91.8 ± 1.0 | 93.1 ± 1.2 | 89.6 ± 1.2 | 0.972 | 0.064 |
| Duplicates removed | Logistic regression | 87.3 ± 0.6 | 90.9 ± 0.9 | 79.5 ± 2.5 | 0.948 | 0.088 |
| Duplicates removed | Random forest | 93.3 ± 0.9 | 95.3 ± 0.7 | 89.1 ± 2.7 | 0.976 | 0.061 |
| Duplicates removed | Gradient boosting | 90.6 ± 0.9 | 92.3 ± 0.9 | 86.9 ± 2.0 | 0.958 | 0.074 |
| Duplicates removed | Soft-voting ensemble | 91.5 ± 0.7 | 93.6 ± 0.6 | 86.9 ± 2.1 | 0.967 | 0.066 |

## Pima data

| Setting | Model | Accuracy % | Sensitivity % | Specificity % | AUC | Brier |
|---|---|---|---|---|---|---|
| No balancing | Logistic regression | 76.9 ± 0.4 | 56.0 ± 0.8 | 88.1 ± 0.5 | 0.835 | 0.157 |
| No balancing | Random forest | 76.2 ± 1.0 | 60.3 ± 2.0 | 84.7 ± 0.9 | 0.827 | 0.159 |
| No balancing | Gradient boosting | 75.5 ± 0.8 | 60.4 ± 1.9 | 83.6 ± 0.7 | 0.829 | 0.162 |
| No balancing | Soft-voting ensemble | 76.2 ± 0.7 | 58.6 ± 1.3 | 85.6 ± 0.9 | 0.840 | 0.154 |
| SMOTE inside training folds | Logistic regression | 75.5 ± 0.6 | 71.9 ± 0.8 | 77.4 ± 0.8 | 0.833 | 0.167 |
| SMOTE inside training folds | Random forest | 75.9 ± 0.7 | 70.3 ± 1.1 | 78.9 ± 1.0 | 0.824 | 0.163 |
| SMOTE inside training folds | Gradient boosting | 75.2 ± 0.7 | 71.1 ± 1.5 | 77.4 ± 1.0 | 0.826 | 0.168 |
| SMOTE inside training folds | Soft-voting ensemble | 76.3 ± 0.7 | 72.9 ± 1.6 | 78.1 ± 0.7 | 0.839 | 0.159 |
| SMOTE before splitting (leaky) | Logistic regression | 74.9 ± 0.8 | 72.4 ± 1.1 | 77.5 ± 0.9 | 0.840 | 0.164 |
| SMOTE before splitting (leaky) | Random forest | 81.8 ± 0.8 | 85.2 ± 1.3 | 78.4 ± 0.6 | 0.901 | 0.128 |
| SMOTE before splitting (leaky) | Gradient boosting | 79.9 ± 0.5 | 82.9 ± 0.5 | 76.8 ± 0.8 | 0.876 | 0.142 |
| SMOTE before splitting (leaky) | Soft-voting ensemble | 80.7 ± 0.5 | 83.6 ± 0.5 | 77.7 ± 0.8 | 0.886 | 0.137 |

## Allowing "not sure"

| Data | Method | Not sure % | Accuracy when answering % | Diabetics told 'no' % | Healthy told 'yes' % | Coverage, diabetic % | Coverage, healthy % |
|---|---|---|---|---|---|---|---|
| UCI, random split (leaky) | Always answers | 0 | 95.9 ± 0.6 | 4.0 ± 0.9 | – | – | – |
| UCI, random split (leaky) | Conformal, 90% target | 6.6 ± 1.1 | 97.3 ± 0.9 | 2.5 ± 1.0 | 2.6 ± 1.4 | 90.8 ± 1.3 | 91.0 ± 1.8 |
| UCI, random split (leaky) | Conformal, 95% target | 4.6 ± 3.0 | 96.7 ± 0.7 | 3.8 ± 1.0 | 2.1 ± 0.9 | 95.5 ± 1.2 | 96.9 ± 1.1 |
| UCI, copies kept in one fold | Always answers | 0 | 90.1 ± 2.0 | 8.1 ± 1.8 | – | – | – |
| UCI, copies kept in one fold | Conformal, 90% target | 9.8 ± 2.2 | 92.6 ± 1.6 | 6.0 ± 2.4 | 7.8 ± 3.0 | 90.8 ± 2.5 | 88.5 ± 5.9 |
| UCI, copies kept in one fold | Conformal, 95% target | 15.2 ± 5.1 | 93.9 ± 1.1 | 5.1 ± 1.5 | 5.4 ± 2.1 | 94.7 ± 1.5 | 93.9 ± 2.1 |
| UCI, duplicates removed | Always answers | 0 | 89.2 ± 1.4 | 8.2 ± 1.9 | – | – | – |
| UCI, duplicates removed | Conformal, 90% target | 8.9 ± 2.4 | 91.0 ± 1.2 | 8.2 ± 1.9 | 8.1 ± 2.5 | 91.6 ± 2.1 | 91.5 ± 2.7 |
| UCI, duplicates removed | Conformal, 95% target | 22.9 ± 4.4 | 95.1 ± 1.5 | 3.8 ± 1.5 | 3.8 ± 2.5 | 96.2 ± 1.5 | 96.2 ± 2.5 |
| Pima | Always answers | 0 | 76.2 ± 0.6 | 41.7 ± 1.4 | – | – | – |
| Pima | Conformal, 90% target | 36.6 ± 3.9 | 84.4 ± 1.3 | 9.7 ± 1.9 | 10.0 ± 1.4 | 90.3 ± 1.9 | 90.0 ± 1.4 |
| Pima | Conformal, 95% target | 57.2 ± 3.1 | 89.2 ± 1.4 | 4.4 ± 1.4 | 4.7 ± 1.0 | 95.6 ± 1.4 | 95.3 ± 1.0 |

## Does leaky calibration survive new patients? (UCI, 95% target)

| Calibration | Not sure % | Coverage, diabetic % | Coverage, healthy % |
|---|---|---|---|
| Copies shared between fitting and calibration | 4.4 ± 2.4 | 91.7 ± 2.6 | 87.4 ± 4.1 |
| Copies kept apart | 15.2 ± 5.1 | 94.7 ± 1.5 | 93.9 ± 2.1 |

Values are mean ± standard deviation over 10 repeats of 5-fold cross-validation.
