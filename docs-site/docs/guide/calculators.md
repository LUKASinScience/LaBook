# Lab Calculators

Built in — no external site, no CORS, no iframe. Available in two places:
above the Markdown editor in the Protocol editor (appears as a sidebar next
to the text so you can compute and write at the same time), and standalone
in the [Tools](tools.md) tab for quick calculations without opening a
protocol.

## Protein Amount ↔ Molarity

```
molarity(µM) = (amount(µg) / MW(kDa)) / volume(µl) × 1000
```

Toggle molecular weight between Da/kDa, and switch mode between
Amount → Molarity and Molarity → Amount.

## Molarity / Mass / Volume

```
mass(g) = concentration(mol/L) × volume(L) × MW(g/mol)
```

Pick which of the three (concentration, volume, mass) to solve for; the other
two are your inputs.

## Dilution (C1V1 = C2V2)

Solve for any of C1, V1, C2, V2 given the other three. Shared unit dropdowns
for concentration and volume keep the equation consistent.
