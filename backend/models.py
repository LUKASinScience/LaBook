import json
from pydantic import BaseModel, model_validator, Field

# ── Auth ──────────────────────────────────────────────────────────────────────
class UserCreate(BaseModel):
    name: str
    pin: str = ""
    data_dir: str

class UserLogin(BaseModel):
    name: str
    pin: str = ""

class UserOut(BaseModel):
    id: int | None = None
    name: str
    has_pin: bool = False
    data_dir: str = ""

# ── Projects ──────────────────────────────────────────────────────────────────
class ProjectCreate(BaseModel):
    name: str
    description: str = ""
    color: str = "#1d4ed8"
    notion_page_id: str = ""
    investigators: str = ""

class ProjectOut(BaseModel):
    id: int
    user_id: int
    name: str
    description: str = ""
    color: str = "#1d4ed8"
    notion_page_id: str = ""
    investigators: str = ""
    created_at: str

# ── Vaults ────────────────────────────────────────────────────────────────────
class VaultCreate(BaseModel):
    name: str
    description: str = ""

class VaultOut(BaseModel):
    id: int
    project_id: int
    name: str
    description: str = ""
    is_default: bool
    created_at: str
    updated_at: str

# ── Papers ────────────────────────────────────────────────────────────────────
class PaperCreate(BaseModel):
    title: str
    authors: str = ""
    journal: str = ""
    year: str = ""
    doi: str = ""
    url: str = ""
    notes: str = ""
    methods_text: str = ""  # pasted from the paper; the assistant drafts protocols from it

class PaperOut(BaseModel):
    id: int
    project_id: int
    title: str
    authors: str = ""
    journal: str = ""
    year: str = ""
    doi: str = ""
    url: str = ""
    notes: str = ""
    methods_text: str = ""  # only on a single paper, the list leaves it out
    has_methods: bool = False
    created_at: str

# ── Entries ───────────────────────────────────────────────────────────────────
class ActivityMove(BaseModel):
    target_id: int

class EntryCreate(BaseModel):
    title: str
    entry_date: str
    experiment_id: str = ""
    conductors: str = ""
    supervisor: str = ""
    storage_path: str = ""
    software: str = ""
    notes: str = ""
    activities: list[dict] = []
    paper_ids: list[int] = []
    protocol_ids: list[int] = []
    protocol_deviations: dict = {}
    protocol_details: dict = {}
    updated_at: str = ""  # the version the client loaded; a mismatch on save means someone else saved in between

    @model_validator(mode="before")
    @classmethod
    def _no_lone_surrogates(cls, data):
        # half a UTF-16 pair parses from JSON but, once stored, makes the whole entry list unreadable
        return json.loads(json.dumps(data, ensure_ascii=False).encode("utf-8", "replace"))

class EntryOut(BaseModel):
    id: int
    project_id: int
    title: str
    entry_date: str
    experiment_id: str = ""
    conductors: str = ""
    supervisor: str = ""
    storage_path: str = ""
    software: str = ""
    notes: str = ""
    activities: list[dict] = []
    attachments: list[dict] = []
    paper_ids: list[int] = []
    protocol_ids: list[int] = []
    protocol_deviations: dict = {}
    protocol_details: dict = {}
    status: str = ""
    locked_at: str = ""
    locked_hash: str = ""
    created_at: str
    updated_at: str

# ── Protocol Materials ──────────────────────────────────────────────────────────
class ProtocolMaterialItem(BaseModel):
    id: int | None = None
    name: str
    vendor: str = ""
    cat_number: str = ""
    size: str = ""
    quantity: str = ""
    storage: str = ""
    notes: str = ""

class ProtocolMaterialsIn(BaseModel):
    items: list[ProtocolMaterialItem]

# ── Protocols ─────────────────────────────────────────────────────────────────
class ProtocolCreate(BaseModel):
    title: str
    activity_type: str = ""
    author: str = ""
    date: str = ""
    version: int = 1
    verified_by: str = ""
    verified_date: str = ""
    verification_note: str = ""
    tags: str = ""
    content: str = ""
    file_type: str = "md"   # "md" or "pdf"
    source_citation: str = ""
    source_url: str = ""

class ProtocolOut(BaseModel):
    id: int
    user_id: int
    title: str
    activity_type: str = ""
    author: str = ""
    date: str = ""
    version: int = 1
    verified_by: str = ""
    verified_date: str = ""
    verification_note: str = ""
    tags: str = ""
    content: str = ""
    file_type: str = "md"
    source_citation: str = ""
    source_url: str = ""
    used_in_count: int = 0
    last_used_date: str | None = None
    used_in: list[dict] = []
    materials: list[ProtocolMaterialItem] = []
    created_at: str
    updated_at: str

# ── Inventory ─────────────────────────────────────────────────────────────────
class InventoryCreate(BaseModel):
    name: str
    vendor: str = ""
    cat_number: str = ""
    quantity: float = Field(0, allow_inf_nan=False)
    unit: str = ""
    notes: str = ""
    barcode: str = ""

class InventoryOut(BaseModel):
    id: int
    name: str
    vendor: str = ""
    cat_number: str = ""
    quantity: float = Field(0, allow_inf_nan=False)
    unit: str = ""
    notes: str = ""
    barcode: str = ""
    updated_at: str

# ── Stock Solutions (shared lab-wide, own-vs-shared) ────────────────────────────
class StockCreate(BaseModel):
    name: str
    concentration: str = ""
    solvent: str = ""
    volume: str = ""
    storage_location: str = ""
    owner: str = ""
    shared: bool = True
    prepared_date: str = ""
    expiry_date: str = ""
    notes: str = ""

class StockOut(BaseModel):
    id: int
    name: str
    concentration: str = ""
    solvent: str = ""
    volume: str = ""
    storage_location: str = ""
    owner: str = ""
    shared: bool = True
    prepared_date: str = ""
    expiry_date: str = ""
    notes: str = ""
    created_at: str
    updated_at: str

# ── Order List ────────────────────────────────────────────────────────────────
class OrderListItem(BaseModel):
    name: str
    vendor: str = ""
    cat_number: str = ""
    size: str = ""
    quantity: str = ""
    storage: str = ""
    notes: str = ""
    protocol_id: int
    protocol_title: str
    entry_id: int
    entry_title: str
    project_id: int
    missing: bool = False

# ── Planned Experiments ────────────────────────────────────────────────────────
class PlannedCreate(BaseModel):
    title: str
    planned_date: str
    notes: str = ""
    protocol_ids: list[int] = []
    cell_line_id: int | None = None
    repeat_every_days: int | None = None  # transient — used only on create to stamp out extra rows, not persisted
    repeat_count: int | None = None

class PlannedOut(BaseModel):
    id: int
    project_id: int
    title: str
    planned_date: str
    notes: str = ""
    protocol_ids: list[int] = []
    cell_line_id: int | None = None
    status: str = "planned"
    converted_entry_id: int | None = None
    created_at: str
    updated_at: str

# ── Samples ───────────────────────────────────────────────────────────────────
class SampleCreate(BaseModel):
    name: str
    parent_sample_id: int | None = None
    sample_type: str = ""
    storage_location: str = ""
    status: str = "available"
    source_entry_id: int | None = None
    expiry_date: str = ""
    notes: str = ""

class SampleOut(BaseModel):
    id: int
    project_id: int
    parent_sample_id: int | None = None
    name: str
    sample_type: str = ""
    storage_location: str = ""
    status: str = "available"
    source_entry_id: int | None = None
    expiry_date: str = ""
    notes: str = ""
    created_at: str
    updated_at: str

# ── Cell Lines ──────────────────────────────────────────────────────────────
class CellLineCreate(BaseModel):
    name: str
    parent_cell_line_id: int | None = None
    source: str = ""
    species: str = ""
    vector_construct: str = ""
    cellosaurus_id: str = ""
    storage_location: str = ""
    current_passage: int = 0
    status: str = "active"
    notes: str = ""

class CellLineOut(CellLineCreate):
    id: int
    project_id: int
    created_at: str
    updated_at: str

class CellLineEventCreate(BaseModel):
    event_type: str = "splitting"
    date: str
    vessel_type: str = ""
    passage_from: int | None = None
    passage_to: int | None = None
    splitting_ratio: str = ""
    seeding_density_target: str = ""
    cell_count_actual: str = ""
    viability_pct: float | None = None
    media_id: int | None = None
    volume_ml: float | None = None
    entry_id: int | None = None
    protocol_id: int | None = None
    counter_method: str = ""
    total_conc_cells_ml: float | None = None
    live_conc_cells_ml: float | None = None
    dead_conc_cells_ml: float | None = None
    avg_diameter_um: float | None = None
    cell_count_notes: str = ""
    freezing_method: str = ""
    freezing_media: str = ""
    cryovial_count: int | None = None
    cells_per_vial: float | None = None
    volume_per_vial_ml: float | None = None
    storage_location: str = ""
    notes: str = ""

class CellLineEventOut(CellLineEventCreate):
    id: int
    cell_line_id: int
    created_at: str

class MycoplasmaTestCreate(BaseModel):
    date: str
    result: str = "pending"
    method: str = ""
    notes: str = ""

class MycoplasmaTestOut(MycoplasmaTestCreate):
    id: int
    cell_line_id: int
    created_at: str

# ── Media Stocks ──────────────────────────────────────────────────────────────
class MediaAdditive(BaseModel):
    name: str
    concentration: str = ""
    unit: str = ""

class MediaStockCreate(BaseModel):
    name: str
    base_media: str = ""
    storage_location: str = ""
    prepared_date: str = ""
    expiry_date: str = ""
    volume_total_ml: float = Field(0, allow_inf_nan=False)
    volume_remaining_ml: float = Field(0, allow_inf_nan=False)
    status: str = "available"
    notes: str = ""
    additives: list[MediaAdditive] = []

class MediaStockOut(BaseModel):
    id: int
    project_id: int
    name: str
    base_media: str = ""
    storage_location: str = ""
    prepared_date: str = ""
    expiry_date: str = ""
    volume_total_ml: float = Field(0, allow_inf_nan=False)
    volume_remaining_ml: float = Field(0, allow_inf_nan=False)
    status: str = "available"
    notes: str = ""
    created_at: str
    updated_at: str
    additives: list[MediaAdditive] = []

# ── Cluster Run Log ─────────────────────────────────────────────────────────
class ClusterNodeCreate(BaseModel):
    name: str
    label: str = ""
    notes: str = ""

class ClusterNodeOut(ClusterNodeCreate):
    id: int
    project_id: int
    created_at: str

class ClusterRunCreate(BaseModel):
    tool: str = ""
    node_id: int | None = None
    entry_id: int | None = None
    started_at: str = ""
    finished_at: str = ""
    status: str = "running"
    exit_info: str = ""
    notes: str = ""

class ClusterRunOut(ClusterRunCreate):
    id: int
    project_id: int
    created_at: str

# ── Grid Storage (Puck / Box / Grid) ──────────────────────────────────────────
class GridBoxCreate(BaseModel):
    puck_name: str = ""
    box_name: str
    owner: str = ""
    notes: str = ""

class GridBoxOut(GridBoxCreate):
    id: int
    project_id: int
    created_at: str
    updated_at: str

class GridCreate(BaseModel):
    slot: int
    sample_id: int | None = None
    sample_name: str = ""
    grid_type: str = ""
    glow_discharge: str = ""
    freezing_instrument: str = ""
    freezing_settings: str = ""
    screened: bool = False
    data_acquired: bool = False
    acquisition_date: str = ""
    data_location: str = ""
    data_name: str = ""
    discarded: bool = False
    comments: str = ""

class GridOut(GridCreate):
    id: int
    box_id: int
    updated_at: str

# ── Bench Log (quick capture + time tracking) ─────────────────────────────────
class BenchLogCreate(BaseModel):
    entry_id: int | None = None
    protocol_id: int | None = None
    sample_id: int | None = None
    title: str = ""
    text: str
    activity_type: str = ""
    logged_at: str = ""
    ended_at: str = ""

class BenchLogOut(BenchLogCreate):
    id: int
    project_id: int
    created_at: str
# ── Chromatography ────────────────────────────────────────────────────────────
class ChromSettings(BaseModel):
    channel: str = "UV"
    vo_ml: float | None = None
    vt_ml: float | None = None
    column_cv_ml: float | None = None
    params: dict = {}
    technique: str | None = None
    column_id: str | None = None
    path_cm: float | None = None
    calibration: dict | None = None
    buffer_ph: float | None = None
    protein_seq: str | None = None

class ChromPools(BaseModel):
    pools: list[dict] = []

class ChromWindow(BaseModel):
    x0: float
    x1: float

class ChromPoolPreview(BaseModel):
    fractions: list[int]

class ChromProtocolCreate(BaseModel):
    name: str
    from_run_id: int
    protein_seq: str = ""
    column_name: str = ""
    tolerances: dict = {}

class ChromCompare(BaseModel):
    protocol_id: int

class ProteinSeq(BaseModel):
    sequence: str

class PurifWorkflowIn(BaseModel):
    entry_id: int
    name: str = ""
    protein_seq: str = ""
    reference_id: int | None = None  # start from this reference purification
    reference_protocol_id: int | None = None  # or from a protocol saved from a workflow

class PurifWorkflowUpdate(BaseModel):
    name: str | None = None
    protein_seq: str | None = None
    lysis_method: str | None = None  # free text; the app offers a list
    lysis_note: str | None = None

class PurifStepIn(BaseModel):
    position: int | None = None
    strategy_step: str = ""
    column_name: str = ""
    buffer: str = ""
    chrom_run_id: int | None = None
    pool_id: int | None = None
    volume_ml: float | None = None
    protein_mg: float | None = None
    specific_activity: float | None = None
    sds_purity_pct: float | None = None
    note: str = ""

class PurifCheckIn(BaseModel):
    kind: str
    status: str = "open"
    value: float | None = None
    unit: str = ""
    limit_min: float | None = None
    limit_max: float | None = None
    note: str = ""

class PurifSkip(BaseModel):
    reason: str

class PurifReference(BaseModel):
    is_reference: bool
