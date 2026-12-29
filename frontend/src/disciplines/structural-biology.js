import { LYSIS_FIELDS, LYSIS_OPTIONS } from './lysis.js'
// ── Structural Biology / Cryo-EM discipline pack ──────────────────────────────
const ACTIVITY_CATEGORIES = [
  {
    id: 'wetlab',
    label: 'Wet Lab',
    color: '#1d4ed8',
    light: '#dbeafe',
    activities: [
      'Cell Culture', 'FACS / Flow Cytometry', 'Migration Assays',
      'Optical Microscopy', 'Western Blot', 'SDS-PAGE', 'Native PAGE',
      'Microbiology', 'PCR', 'Cloning', 'Transfection', 'Luciferase Assay',
      'RNA Extraction', 'Buffer Preparation',
    ],
  },
  {
    id: 'protein',
    label: 'Protein Chemistry',
    color: '#1e3a8a',
    light: '#dbeafe',
    activities: [
      'Cell Lysis', 'Protein Purification', 'Protein Expression in E. coli',
      'Protein Expression in Insect Cells', 'Protein Concentration or Buffer Exchange',
      'Protein Quantification (BCA/Bradford)',
    ],
  },
  {
    id: 'cryoem',
    label: 'Cryo-EM',
    color: '#0f766e',
    light: '#ccfbf1',
    activities: [
      'Cryo-EM Sample Preparation', 'In-situ Sample Preparation',
      'FIB Milling', 'Cryo-EM Data Collection',
    ],
  },
  {
    id: 'processing',
    label: 'Processing / In-situ',
    color: '#6d28d9',
    light: '#ede9fe',
    activities: [
      'Cryo-EM Data Processing', 'Relion 5', 'WarpTools', 'PyTom2relay',
      'IsoNet', 'EMAN2 STA', 'AreTomo', 'Cluster Activity',
    ],
  },
  {
    id: 'analysis',
    label: 'Data Analysis / Visualisation',
    color: '#15803d',
    light: '#dcfce7',
    activities: [
      'AlphaFold', 'ChimeraX', 'COOT / COOT2', 'Phenix / REFMAC',
      'PyMOL', 'IMOD', 'DeePiCt', 'CoPick', 'Dynamo', 'Custom',
    ],
  },
  {
    id: 'compute',
    label: 'Compute',
    color: '#0369a1',
    light: '#e0f2fe',
    activities: ['Compute Job'],
  },
]

// ── Dropdown options per field ────────────────────────────────────────────────
const FIELD_OPTIONS = {
  // Cell Culture
  "Cell Line":    ["HEK293T", "HEK293F", "HeLa", "U2OS", "MCF7", "Sf9", "Sf21", "High Five", "Vero", "CHO", "Jurkat"],
  "Media":        ["DMEM", "DMEM/F-12", "RPMI-1640", "MEM", "Sf-900 III SFM", "Grace's Insect Medium", "ExCell 420", "Freestyle 293"],
  "Incubator":    ["37°C, 5% CO₂", "27°C (insect cells)", "37°C, ambient CO₂"],
  "Supplements":  ["10% FBS", "5% FBS", "1% P/S", "2 mM L-Glutamine", "1× GlutaMAX", "1 mM Na-Pyruvate", "Puromycin 1 µg/ml", "G418 500 µg/ml", "Blasticidin 10 µg/ml"],

  // FACS
  "Instrument":   ["BD LSRFortessa", "BD FACSAria III", "BD FACSCanto II", "Cytek Aurora", "Sony SH800", "Beckman Coulter CytoFLEX"],
  "Software":     ["FlowJo v10", "BD FACSDiva", "Cytek SpectroFlo", "Kaluza"],
  "Antibodies / Markers": ["CD3-FITC", "CD4-PE", "CD8-APC", "DAPI", "PI", "Annexin V-FITC", "BrdU-APC", "Ki67-PE", "GFP (no stain)", "mCherry (no stain)"],

  ...LYSIS_OPTIONS,

  // Purification
  "Column Group": ["Affinity", "Size Exclusion (SEC)", "Ion Exchange (IEX)", "Hydrophobic Interaction (HIC)", "Reversed Phase", "Gel Filtration"],
  "Column":       ["HisTrap HP 5ml", "HisTrap HP 1ml", "StrepTrap HP", "GSTrap HP", "Superdex 200 10/300", "Superdex 75 10/300", "HiLoad 16/600 Superdex 200", "MonoQ 5/50", "MonoS 5/50", "HiTrap Q HP"],

  // E. coli expression
  "Strain":       ["BL21(DE3)", "BL21(DE3)pLysS", "Rosetta(DE3)", "Rosetta2(DE3)", "BL21(DE3)Star", "Shuffle T7", "SHuffle Express", "C41(DE3)", "C43(DE3)"],
  "Inducer":      ["IPTG", "Arabinose", "Anhydrotetracycline (ATc)"],
  "Inducer Concentration (mM)": ["0.1", "0.2", "0.5", "1.0"],
  "Temperature (°C)": ["16", "18", "25", "30", "37"],
  "Lysis Buffer": ["50 mM HEPES pH 7.5, 300 mM NaCl, 5% glycerol", "50 mM Tris pH 8.0, 500 mM NaCl, 10 mM imidazole", "PBS pH 7.4, 300 mM NaCl, 5% glycerol"],

  // Insect cell expression
  "Cell Line (insect)": ["Sf9", "Sf21", "High Five (BTI-Tn-5B1-4)"],

  // PCR
  "Polymerase":   ["Phusion HF (NEB)", "Q5 HF (NEB)", "KAPA HiFi", "DreamTaq (ThermoFisher)", "Taq (standard)", "Pfu (Agilent)"],
  "Cycles":       ["25", "30", "35", "40"],
  "Annealing Temp (°C)": ["55", "58", "60", "62", "65", "68", "72"],
  "Extension Time (s)": ["15", "30", "45", "60", "90", "120"],

  // Cloning
  "Strategy":     ["Gibson Assembly", "Restriction–Ligation", "Golden Gate", "TOPO Cloning", "In-Fusion", "Seamless Ligation"],
  "Ligation Method": ["T4 DNA Ligase", "Gibson Assembly HiFi", "Golden Gate BsaI", "In-Fusion HD Cloning"],

  // Transfection
  "Plate Format": ["6-well", "12-well", "24-well", "48-well", "96-well", "384-well", "35 mm dish", "60 mm dish", "100 mm dish", "150 mm dish", "T25 flask", "T75 flask"],
  "Transfection Reagent": ["Lipofectamine 2000", "Lipofectamine 3000", "PromoFectin", "PEI MAX", "Calcium Phosphate", "FuGENE HD", "Electroporation"],

  // Luciferase Assay
  "Luciferase Kit": ["Dual-Glo (Promega)", "Dual-Luciferase Reporter (Promega)", "Steady-Glo (Promega)", "Bright-Glo (Promega)", "ONE-Glo (Promega)", "Nano-Glo (Promega)"],
  "Luminometer":  ["GloMax (Promega)", "Tecan Spark", "BioTek Synergy", "PerkinElmer EnVision"],

  // Protein Quantification
  "Quantification Assay": ["Pierce BCA (Thermo Fisher)", "Bradford (Bio-Rad)", "Pierce 660nm", "A280 (Nanodrop)"],
  "Wavelength (nm)": ["562", "595", "660", "280"],

  // RNA Extraction
  "RNA Extraction Kit": ["Roche High Pure RNA", "Qiagen RNeasy", "TRIzol", "Zymo Direct-zol", "Monarch Total RNA (NEB)"],

  // Cryo-EM Sample Prep
  "Instrument (vitrification)": ["Vitrobot Mark IV", "Leica EM GP2", "Spotiton (Chameleon)", "Manual plunging"],
  "Grid Type":    ["Quantifoil R1.2/1.3 Au 300", "Quantifoil R2/1 Cu 300", "Quantifoil R2/2 Cu 300", "UltrAuFoil R1.2/1.3 Au 300", "C-flat 1.2/1.3 Cu 300", "Lacey carbon Cu 300", "2 nm carbon on Quantifoil"],
  "Humidity (%)": ["95", "100"],
  "Temperature (°C) (vitrification)": ["4", "22"],
  "FIB Milling":  ["No", "Yes"],
  "Grid Storage": ["LN₂ box", "LN₂ Dewar", "Autoloader cassette"],

  // Data Collection
  "Microscope":   ["Titan Krios G3i", "Titan Krios G4", "Talos Arctica", "Glacios", "Tecnai F20"],
  "Detector":     ["Gatan K3 (no GIF)", "Gatan K3 + GIF Bioquantum", "Gatan K2 Summit", "Falcon 4 + EF", "Falcon 4i"],
  "Voltage (kV)": ["300", "200"],
  "Total Dose (e⁻/Å²)": ["40", "50", "60", "80", "100", "120"],
  "Software (collection)": ["EPU 2/3", "SerialEM", "Leginon", "TOMO5"],

  // Data Processing
  "Software (processing)": ["Relion 5", "cryoSPARC", "CTFFIND4", "MotionCor2", "Topaz", "crYOLO", "IsoNet", "AreTomo"],
  "Step (processing)": ["Import", "Motion correction", "CTF estimation", "Particle picking", "Extraction", "2D classification", "3D classification", "3D refinement", "CTF refinement", "Polishing", "Post-processing", "Tomo reconstruction", "Subtomogram averaging"],

  // Relion 5
  "Step (relion)": ["Import movies", "MotionCor", "CtfFind", "AutoPick", "ManualPick", "Extract", "Class2D", "InitialModel", "Class3D", "Refine3D", "CtfRefine", "Polish", "PostProcess", "LocalRes", "TomoImport", "TomoReconstruct", "TomoSubtomogramAverage"],
  "Version (relion)": ["5.0", "4.0", "3.1"],

  // WarpTools
  "Step (warptools)": ["FrameSeries", "TiltSeries", "Reconstruct", "Export STAR", "Filter micrographs", "Template matching"],

  // IsoNet
  "Step (isonet)": ["deconv", "make_mask", "prepare_subtomo", "train", "predict", "refine"],

  // AreTomo
  "Step (aretomo)": ["Alignment", "Reconstruction", "Dark frames removal", "Global alignment", "Local alignment"],

  // Cluster Activity
  "Cluster":      ["Cluster A", "Cluster B", "Local GPU workstation", "AWS EC2", "Custom HPC"],
  "Job Type":     ["SLURM", "PBS/Torque", "SGE/Son of Grid Engine", "LSF", "Direct GPU (no scheduler)"],
  "CPUs / GPUs":  ["1 CPU", "4 CPUs", "8 CPUs", "16 CPUs", "1× GPU", "2× GPU", "4× GPU", "8× GPU"],

  // AlphaFold
  "Version (af)": ["AlphaFold2 (monomer)", "AlphaFold2 (multimer)", "AlphaFold3", "ColabFold", "LocalColabFold"],
  "Databases":    ["Full (UniRef90 + MGnify + PDB70)", "Reduced (fast preset)", "PDB only"],

  // ChimeraX
  "Version (chimerax)": ["1.7", "1.6", "1.5", "daily build"],
  "Plugins":      ["ChopChopMF", "AtriaX", "CoPick", "volseg", "ArtiaX", "isolde", "modelAngelo", "phenix (built-in)", "EMDB-SFF", "ChimeraX-STAR"],

  // COOT
  "Version (coot)": ["COOT 0.9.x", "COOT2 (0.9.8+)", "CCP4 COOT"],
  "Task (coot)":  ["Manual model building", "Real-space refinement", "Ligand fitting", "Regularisation", "Difference map inspection", "Validation"],

  // Phenix / REFMAC
  "Program":      ["phenix.refine", "phenix.real_space_refine", "phenix.autobuild", "REFMAC5", "REFMAC5 jelly body"],

  // PyMOL
  "Version (pymol)": ["PyMOL 2.x (open-source)", "PyMOL 2.x (Schrödinger)", "PyMOL 3.x"],

  // IMOD
  "Task (imod)":  ["Tilt series alignment", "Tomogram reconstruction", "Segmentation", "Model building", "Patch tracking"],

  // DeePiCt
  "Step (deepict)": ["Train", "Predict", "Evaluate", "Post-process"],

  // CoPick
  "Step (copick)": ["Pick particles", "Export picks", "Import picks", "Visualise in ChimeraX"],

  // FIB Milling
  "FIB Instrument": ["Aquilos 2 (Thermo Fisher)", "Aquilos (Thermo Fisher)", "Helios 5 CX (Thermo Fisher)", "SCIOS 2 (Thermo Fisher)", "ZEISS Crossbeam 550"],
  "Lamella Thickness (nm)": ["150", "200", "250", "300", "350"],
  "Milling Pattern": ["Rectangle", "Wedge", "U-shape", "Staircase"],
  "Milling Stage": ["Rough milling", "Fine milling", "Polishing"],

  // Western Blot
  "Gel Type":     ["4-20% gradient SDS-PAGE", "10% SDS-PAGE", "12% SDS-PAGE", "4-12% Bis-Tris (NuPAGE)", "3-8% Tris-Acetate (NuPAGE)", "Any% native PAGE"],
  "Membrane":     ["PVDF (0.45 µm)", "PVDF (0.2 µm)", "Nitrocellulose (0.45 µm)", "Nitrocellulose (0.2 µm)"],
  "Blocking":     ["5% milk / TBST", "5% BSA / TBST", "Odyssey Blocking Buffer", "3% BSA / PBST"],
  "Detection":    ["ECL (HRP)", "ECL Plus (HRP)", "Fluorescence (LI-COR)", "Colorimetric (AP)"],

  // SDS-PAGE
  "Gel Type (sds)": ["4-20% gradient", "10%", "12%", "15%", "4-12% Bis-Tris", "3-8% Tris-Acetate"],
  "Staining":     ["Coomassie R-250", "Coomassie G-250 (colloidal)", "InstantBlue", "SYPRO Ruby", "Silver stain"],
  "Marker":       ["PageRuler Unstained (TF)", "PageRuler Prestained (TF)", "NEB Broad Range", "BioRad Precision Plus", "SeeBlue Plus2 (Invitrogen)"],
}

// ── ChimeraX plugins ─────────────────────────────────────────────────────────
const CHIMERAX_PLUGINS = [
  "ArtiaX", "AtriaX", "ChopChopMF", "CoPick", "DeePiCt viewer",
  "EMDB-SFF", "isolde", "modelAngelo", "phenix (built-in)",
  "volseg", "ChimeraX-STAR", "Segger", "Color Zone", "Volume Tracer",
]

const BASE = { "Storage Location": "", "Notes": "" }

const ACTIVITY_DEFAULTS = {
  "Cell Culture": {
    "Cell Line": "", "Passage": "", "Media": "", "Supplements": "",
    "Confluence (%)": "", "Incubator": "", "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "FACS / Flow Cytometry": {
    "Cell Type": "", "Antibodies / Markers": "", "Instrument": "",
    "Events Collected": "", "Software": "", "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "Migration Assays": {
    "Assay Type": "", "Cell Type": "", "Substrate": "", "Chemoattractant": "",
    "Imaging Interval (s)": "", "Microscope": "", "Objective": "", "Climate": "",
    "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "Optical Microscopy": {
    "Microscope": "", "Objective": "", "Channels": "", "Acquisition Software": "",
    "Storage Path": "", "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "Western Blot": {
    "Sample": "", "Gel Type": "", "Membrane": "", "Blocking": "",
    "Primary Antibody": "", "Primary Dilution": "", "Secondary Antibody": "",
    "Secondary Dilution": "", "Detection": "", "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "SDS-PAGE": {
    "Sample": "", "Gel Type (sds)": "", "Staining": "", "Marker": "",
    "Loading Volume (µl)": "", "Running Buffer": "", "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "Native PAGE": {
    "Sample": "", "Gel %": "", "Running Buffer": "", "Staining": "",
    "Loading Volume (µl)": "", "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "Microbiology": {
    "Organism": "", "Strain": "", "Medium": "", "Growth Condition": "",
    "OD600": "", "Storage": "", ...BASE,
  },
  "Cell Lysis": { ...LYSIS_FIELDS, ...BASE },
  "Protein Purification": {
    "Column Group": "", "Column": "", "Binding Buffer": "", "Elution Buffer": "",
    "Flow Rate (ml/min)": "", "Peak Fraction (ml)": "", "Protein Concentration (mg/ml)": "",
    "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "Protein Expression in E. coli": {
    "Construct": "", "Strain": "", "OD600 at Induction": "", "Inducer": "",
    "Inducer Concentration (mM)": "", "Temperature (°C)": "", "Expression Time (h)": "",
    "Lysis Buffer": "", "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "Protein Expression in Insect Cells": {
    "Cell Line (insect)": "", "Virus": "", "MOI": "", "Volume (mL)": "",
    "Days Post Infection": "", "Lysis Buffer": "", "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "Protein Concentration or Buffer Exchange": {
    "Device": "", "MWCO (kDa)": "", "Start Volume (mL)": "",
    "Final Volume (mL)": "", "Buffer": "", "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "Buffer Preparation": {
    "Buffer Name": "", "Composition": "", "Volume (L)": "", "pH": "", "Storage": "", ...BASE,
  },
  "PCR": {
    "Template": "", "Primers": "", "Polymerase": "", "Annealing Temp (°C)": "",
    "Extension Time (s)": "", "Cycles": "", "Expected Band Size (bp)": "",
    "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "Cloning": {
    "Strategy": "", "Vector": "", "Insert": "", "Restriction Enzymes": "",
    "Ligation Method": "", "Colonies Screened": "", "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "Transfection": {
    "Cell Line": "", "Plate Format": "", "Transfection Reagent": "",
    "DNA Amount (ng)": "", "Reagent Volume (µl)": "", "Media": "",
    "Incubation Time (h)": "", "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "Luciferase Assay": {
    "Luciferase Kit": "", "Plate Format": "", "Luminometer": "",
    "Read Time Post-Treatment (h)": "", "Normalization": "", "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "Protein Quantification (BCA/Bradford)": {
    "Quantification Assay": "", "Standard Curve Range (µg/ml)": "", "Plate Format": "",
    "Wavelength (nm)": "", "Dilution Factor": "", "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "RNA Extraction": {
    "RNA Extraction Kit": "", "Sample Type": "", "Elution Volume (µl)": "",
    "Yield (ng/µl)": "", "A260/A280": "", "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "Cryo-EM Sample Preparation": {
    "Grid Type": "", "Instrument (vitrification)": "", "Blot Time (s)": "",
    "Humidity (%)": "", "Temperature (°C) (vitrification)": "", "FIB Milling": "",
    "Grid Storage": "", "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "In-situ Sample Preparation": {
    "Sample": "", "Concentration (mg/ml)": "", "Grid Type": "",
    "Vitrification Instrument": "", "Grid Storage": "", "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "FIB Milling": {
    "FIB Instrument": "", "Target Thickness (nm)": "", "Lamella Thickness (nm)": "",
    "Milling Pattern": "", "Milling Stage": "", "Sample": "", "Notes from session": "", ...BASE,
  },
  "Cryo-EM Data Collection": {
    "Microscope": "", "Voltage (kV)": "", "Detector": "", "Total Micrographs": "",
    "Pixel Size (Å)": "", "Total Dose (e⁻/Å²)": "", "Software (collection)": "",
    "SSD Path": "", ...BASE,
  },
  "Cryo-EM Data Processing": {
    "Software (processing)": "", "Version": "", "Server / Cluster": "",
    "Storage Path": "", "Step (processing)": "", "Particles Picked": "",
    "Final Resolution (Å)": "", "Command": "", ...BASE,
  },
  "Relion 5": {
    "Version (relion)": "", "Step (relion)": "", "Server": "",
    "Storage Path": "", "Particles In": "", "Particles Out": "",
    "Resolution (Å)": "", "Command": "", ...BASE,
  },
  "WarpTools": {
    "Version": "", "Step (warptools)": "", "Server / Cluster": "",
    "Storage Path": "", "Command": "", ...BASE,
  },
  "PyTom2relay": {},
  "IsoNet": {
    "Version": "", "Step (isonet)": "", "Server / Cluster": "",
    "Storage Path": "", "Command": "", ...BASE,
  },
  "EMAN2 STA": {
    "Version": "", "Step": "", "Server / Cluster": "",
    "Storage Path": "", "Command": "", ...BASE,
  },
  "AreTomo": {
    "Version": "", "Step (aretomo)": "", "Server / Cluster": "",
    "Input Tilt Series": "", "Output Path": "", "Command": "", ...BASE,
  },
  "Cluster Activity": {
    "Cluster": "", "Job Type": "", "Nodes": "", "CPUs / GPUs": "",
    "Wall Time": "", "Job ID": "", "Command": "", ...BASE,
  },
  "AlphaFold": {
    "Version (af)": "", "Input FASTA": "", "Databases": "",
    "Server / Cluster": "", "Storage Path": "", "Command": "", ...BASE,
  },
  "ChimeraX": {
    "Version (chimerax)": "", "Plugins used": "",
    "Session file": "", "Storage Path": "", ...BASE,
  },
  "COOT / COOT2": {
    "Version (coot)": "", "Task (coot)": "", "Input model": "",
    "Input map": "", "Output model": "", ...BASE,
  },
  "Phenix / REFMAC": {
    "Program": "", "Version": "", "Input model": "",
    "Input map / MTZ": "", "Resolution (Å)": "", "R-factor / R-free": "",
    "Command": "", ...BASE,
  },
  "PyMOL": {
    "Version (pymol)": "", "Session file": "", "Storage Path": "", ...BASE,
  },
  "IMOD": {
    "Version": "", "Task (imod)": "", "Input": "",
    "Storage Path": "", "Command": "", ...BASE,
  },
  "DeePiCt": {
    "Version": "", "Step (deepict)": "", "Model": "",
    "Server / Cluster": "", "Storage Path": "", "Command": "", ...BASE,
  },
  "CoPick": {
    "Version": "", "Step (copick)": "", "Run name": "",
    "Storage Path": "", ...BASE,
  },
  "Dynamo": {
    "Version": "", "Step": "", "Table file": "",
    "Storage Path": "", "Command": "", ...BASE,
  },
  "Compute Job": {
    "Job Name": "", "Tool / Cluster": "", "Submitted At": "", "Finished At": "",
    "Runtime": "", "Nodes / CPUs / GPUs": "", "Status": "", "Command": "",
    "Output Path": "", ...BASE,
  },
  "Custom": { "Title": "", "Details": "", "Command": "", ...BASE },
}

export default {
  id: 'structural-biology',
  label: 'Structural Biology / Cryo-EM',
  categories: ACTIVITY_CATEGORIES,
  fieldOptions: FIELD_OPTIONS,
  activityDefaults: ACTIVITY_DEFAULTS,
  chimeraxPlugins: CHIMERAX_PLUGINS,
}
