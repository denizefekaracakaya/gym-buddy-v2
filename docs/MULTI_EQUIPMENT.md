# Multi-equipment selection in the AI workout planner

Status: merged to `main` (PR #22). The Edge Function is deployed as ai-proxy v11
(2026-12-16) and the first app build with this feature is v0.1.0-beta.5.

Live check on 2026-12-21 with a signed-in account against v11: 6 generated plans,
36 exercises, every exercise carried a valid `equipmentType` that matched the
selection, and none were removed by the app. Legacy requests (beta.4
`muscleGroups` + `equipment`, beta.1–beta.3 `muscleGroup` + `equipment`)
returned machine-only plans for `machine`. Unknown, duplicate and conflicting
values returned 400. This is a small sample, not an accuracy measurement.

## Behaviour

- The planner offers "Tümü" (default) or any combination of Makine, Serbest
  Ağırlık and Vücut Ağırlığı. "Tümü" and the categories exclude each other.
- Removing the last category leaves an invalid empty selection. The generate
  button is then disabled; empty never means "Tümü".
- Definitions and helpers are in `lib/equipment.ts`, shared by the app, the
  parser and the Edge Function.

## Request contract (`workoutPlan`)

| Input | Meaning |
|---|---|
| `equipmentTypes: []` | Tümü |
| `equipmentTypes: ["machine"]` | Only this category |
| `equipmentTypes: ["machine", "free_weights"]` | Only these categories |
| `equipment: "any"`, `"machine"`, `"free_weights"` or `"bodyweight"` | Legacy field (beta.1–beta.4), still accepted |

Rejected with HTTP 400, before Gemini is called:

- unknown values, including `"any"` inside the array;
- duplicates, or more than three values;
- anything that is not an array, including `null`;
- neither field;
- both fields with different meanings. When both are sent and agree,
  `equipmentTypes` is used.

An empty explicit selection cannot be told apart from "Tümü" as an array, so
the app refuses to send one (`toEquipmentTypes` throws).

## Enforcement

1. The prompt lists the allowed categories, names the forbidden ones, and asks
   for `equipmentType` on every exercise.
2. The parser keeps `equipmentType` only when it is exactly one of the three
   values. It never guesses.
3. The app removes exercises from unselected muscle groups, then exercises from
   unselected equipment categories (`dropUnselectedEquipment`). Exercises
   without a valid category are removed too, also for "Tümü".
4. The user sees how many exercises were removed. If none are left, an error is
   shown and there is nothing to save.

The check relies on the category the model assigned. If the model labels a push
up as `machine`, the app cannot tell. The prompt forbids this, but it has not
been measured against real Gemini output.

## Release order

1. Merge, then run the "Deploy Supabase Edge Functions" workflow from `main`.
2. Check that the live function accepts `equipmentTypes` and still accepts
   `equipment`.
3. Only then build and publish an APK with this feature.

ai-proxy v10 does not know `equipmentTypes`. It rejects **every** plan request
from the new app with HTTP 400, "Tümü" included. Installed beta versions keep
working with the new function.
