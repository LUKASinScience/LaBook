import { LYSIS_FIELDS, LYSIS_OPTIONS } from './lysis.js'
// ── Generic discipline pack — science-neutral defaults ────────────────────────
const ACTIVITY_CATEGORIES = [
  {
    id: 'experiment',
    label: 'Experiment',
    color: '#1d4ed8',
    light: '#dbeafe',
    activities: ['Experiment', 'Observation', 'Measurement', 'Sample Preparation'],
  },
  {
    id: 'molbio',
    label: 'Molecular / Cell Biology',
    color: '#0f766e',
    light: '#ccfbf1',
    activities: ['PCR', 'qPCR', 'Cloning', 'Western Blot', 'SDS-PAGE', 'Agarose Gel', 'Cell Culture', 'Buffer Preparation', 'Cell Lysis', 'Protein Purification'],
  },
  {
    id: 'analysis',
    label: 'Analysis',
    color: '#15803d',
    light: '#dcfce7',
    activities: ['Data Analysis', 'Literature Review'],
  },
  {
    id: 'compute',
    label: 'Compute',
    color: '#0369a1',
    light: '#e0f2fe',
    activities: ['Compute Job'],
  },
  {
    id: 'custom',
    label: 'Custom',
    color: '#374151',
    light: '#f3f4f6',
    activities: ['Custom'],
  },
]

const BASE = { "Storage Location": "", "Notes": "" }

const ACTIVITY_DEFAULTS = {
  "Experiment": {
    "Method": "", "Equipment": "", "Conditions": "", "Manufacturer Instructions (PDF)": "", ...BASE,
  },
  "Observation": {
    "Subject": "", "Method": "", "Location": "", ...BASE,
  },
  "Measurement": {
    "Instrument": "", "Parameter": "", "Value": "", "Unit": "", ...BASE,
  },
  "Sample Preparation": {
    "Sample": "", "Method": "", "Storage": "", ...BASE,
  },
  "PCR": {
    "Template": "", "Primers": "", "Polymerase": "", "Annealing Temp (°C)": "",
    "Extension Time (s)": "", "Cycles": "", "Expected Band Size (bp)": "", ...BASE,
  },
  "qPCR": {
    "Template": "", "Primers / Probe": "", "Master Mix": "", "Instrument": "",
    "Reference Gene": "", "Cycles": "", "Replicates": "", ...BASE,
  },
  "Cloning": {
    "Strategy": "", "Vector": "", "Insert": "", "Restriction Enzymes": "",
    "Colonies Screened": "", ...BASE,
  },
  "Western Blot": {
    "Sample": "", "Gel": "", "Membrane": "", "Blocking": "",
    "Primary Antibody": "", "Primary Dilution": "", "Secondary Antibody": "",
    "Secondary Dilution": "", "Detection": "", ...BASE,
  },
  "SDS-PAGE": {
    "Sample": "", "Gel": "", "Staining": "", "Marker": "", "Loading Volume (µl)": "", ...BASE,
  },
  "Agarose Gel": {
    "Sample": "", "Agarose (%)": "", "Stain": "", "Ladder": "", "Voltage / Time": "", ...BASE,
  },
  "Cell Culture": {
    "Cell Line": "", "Passage": "", "Media": "", "Confluence (%)": "", "Incubator": "", ...BASE,
  },
  "Buffer Preparation": {
    "Buffer Name": "", "Composition": "", "Volume (L)": "", "pH": "", ...BASE,
  },
  "Cell Lysis": { ...LYSIS_FIELDS, ...BASE },
  "Protein Purification": {
    "Method": "", "Column": "", "Binding Buffer": "", "Elution Buffer": "",
    "Protein Concentration (mg/ml)": "", ...BASE,
  },
  "Data Analysis": {
    "Software": "", "Input": "", "Output": "", "Command": "", ...BASE,
  },
  "Literature Review": {
    "Topic": "", "Sources": "", ...BASE,
  },
  "Compute Job": {
    "Job Name": "", "Tool / Cluster": "", "Submitted At": "", "Finished At": "",
    "Runtime": "", "Nodes / CPUs / GPUs": "", "Status": "", "Command": "",
    "Output Path": "", ...BASE,
  },
  "Custom": { "Title": "", "Details": "", "Command": "", ...BASE },
}

export default {
  id: 'generic',
  label: 'Generic — any science',
  categories: ACTIVITY_CATEGORIES,
  fieldOptions: LYSIS_OPTIONS,
  activityDefaults: ACTIVITY_DEFAULTS,
  chimeraxPlugins: [],
}
