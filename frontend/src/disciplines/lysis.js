// Cell lysis: one method list for the "Cell Lysis" activity and the purification workflow.
export const LYSIS_METHODS = [
  "Sonication (probe)", "Sonication (bath)", "French press",
  "High-pressure homogenizer (Emulsiflex, Microfluidizer)", "Freeze-thaw cycles",
  "Bead beating (glass or zirconia beads)", "Dounce / Potter homogenizer", "Mortar and pestle (liquid N₂)",
  "Nitrogen cavitation", "Osmotic shock (periplasm)", "Hypotonic lysis", "Detergent lysis",
  "Commercial reagent (BugBuster, B-PER)", "Lysozyme + Benzonase / DNase", "Zymolyase / Lyticase (yeast)",
  "Cellulase / Macerozyme (plant)", "Chaotropic (urea, guanidine; inclusion bodies)", "Other",
]

// Flat field set: the parameters of a method are left empty when they do not apply.
export const LYSIS_FIELDS = {
  "Lysis Method": "", "Cell Type / Organism": "", "Cell Pellet (g)": "", "Lysis Buffer": "", "Buffer Volume (mL)": "",
  "Additives": "", "Lysis Temperature (°C)": "",
  "Sonication Amplitude (%)": "", "Sonication Pulse On/Off (s)": "", "Sonication Total Time (min)": "",
  "Pressure (bar)": "", "Passes / Cycles": "",
  "Clarification Spin (g)": "", "Clarification Time (min)": "", "Filtered (0.45 µm)": "", "Soluble Fraction (%)": "",
  "Manufacturer Instructions (PDF)": "",
}

export const LYSIS_OPTIONS = {
  "Lysis Method": LYSIS_METHODS,
  "Additives": ["Lysozyme 1 mg/ml", "Benzonase 25 U/ml", "DNase I 10 µg/ml", "Protease inhibitor cocktail", "1 mM PMSF", "1 mM DTT", "5 mM MgCl₂", "1% Triton X-100", "0.5% DDM", "1 mM EDTA"],
  "Lysis Temperature (°C)": ["4", "RT", "37"],
  "Clarification Spin (g)": ["12000", "20000", "30000", "40000"],
  "Filtered (0.45 µm)": ["yes", "no"],
}
