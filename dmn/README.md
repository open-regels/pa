# DMN decisions

This directory holds the PA decisions for 2026. `pa_prognose_2026.dmn` arrives in Part 4.

## Passing inputs

Proven on Operaton 2.1.5 by the engine spike (`api/test/dmn/spike.test.js`), via
`POST /decision-definition/key/<key>/evaluate`.

- **A list of contexts** is sent as a `Json` variable whose `value` is the JSON text of the list:
  `{ "bronnen": { "type": "Json", "value": "[{\"bruto\":12000},{\"bruto\":20000.5}]" } }`.
  Inside FEEL it is a list of contexts: `count(bronnen)`, `sum(bronnen.bruto)` and
  `bronnen.bruto` (a list of numbers) all work. The `Object` variant with
  `serializationDataFormat` was not needed.
- **A date** is sent as a `String` in ISO form: `{ "peildatum": { "type": "String", "value": "2026-08-31" } }`.
  The decision converts it with `date(peildatum)`.
- **Decision form:** a decision with a literal expression (`expressionLanguage="feel"`) and a
  `<variable name="resultaat">`. The `<variable>` element comes before the
  `<informationRequirement>` elements, otherwise Operaton refuses the file (ENGINE-22004).
- **Date parts:** use `date(peildatum).month`. `month of` is not a FEEL built-in (DMN 1.3 has
  `month of year(date)`, which returns the month name, and the `.month` property). Operaton
  yields `null` silently for an unknown function, so a typo in a function name is not an
  error: test every expression.
- **Nulls:** a `null` field in a list element reaches FEEL as `null` and comes back as `null`.

## Reading the result

The response is a list with one entry per result; the entry maps the decision variable to
`{ "type": null, "value": ..., "valueInfo": null }`. A FEEL context comes back as a plain JSON
object in `value`, with numbers as JSON numbers; no parsing of a string is needed:

```json
[
  {
    "resultaat": {
      "type": null,
      "value": {
        "aantal": 2,
        "totaal": 32000.5,
        "maandenNaPeildatum": 4,
        "perBron": [12000, 20000.5]
      },
      "valueInfo": null
    }
  }
]
```

Unwrapping is therefore `results[0].<name>.value`.
