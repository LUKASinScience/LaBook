"""PDF export for LaBook — uses category colors matching the UI."""
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.colors import HexColor, white
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
    HRFlowable, KeepTogether
)
from reportlab.lib.enums import TA_LEFT
from io import BytesIO
from xml.sax.saxutils import escape
from datetime import datetime

W, H = A4
MARGIN = 18 * mm

# ── Category colors matching the UI ──────────────────────────────────────────
CATEGORY_COLORS = {
    # Wet Lab — Indigo
    'Cell Culture':              ('#1d4ed8', '#dbeafe'),
    'FACS Experiment':           ('#1d4ed8', '#dbeafe'),
    'Migration Assays':          ('#1d4ed8', '#dbeafe'),
    'Optical Microscopes':       ('#1d4ed8', '#dbeafe'),
    # Protein Chemistry — Navy
    'Protein Purification':      ('#1e3a8a', '#dbeafe'),
    'Cell Lysis':                ('#1e3a8a', '#dbeafe'),
    'Protein Expression in E. coli': ('#1e3a8a', '#dbeafe'),
    'Protein Expression in Insect Cells': ('#1e3a8a', '#dbeafe'),
    'Protein Concentration or Buffer Exchange': ('#1e3a8a', '#dbeafe'),
    'Buffer Preparation':        ('#1e3a8a', '#dbeafe'),
    'PCR':                       ('#1e3a8a', '#dbeafe'),
    'Cloning':                   ('#1e3a8a', '#dbeafe'),
    # Cryo-EM — Teal
    'Cryo-EM Sample Preparation':         ('#0f766e', '#ccfbf1'),
    'In-situ Cryo-EM Sample Preparation': ('#0f766e', '#ccfbf1'),
    'Cryo-EM Data Collection':            ('#0f766e', '#ccfbf1'),
    # Processing — Violet
    'Cryo-EM Data Processing':   ('#6d28d9', '#ede9fe'),
    'Relion 5':                  ('#6d28d9', '#ede9fe'),
    'WarpTools':                 ('#6d28d9', '#ede9fe'),
    'PyTom2relay':               ('#6d28d9', '#ede9fe'),
    'Cluster Activity':          ('#6d28d9', '#ede9fe'),
}

def _hex(h): return HexColor(h)

# User text must not be read as reportlab markup (<img src=...> could load files or URLs, bad markup breaks the export)
def _P(text, style): return Paragraph(escape(str(text)), style)

def _styles():
    return {
        'title': ParagraphStyle('title', fontName='Helvetica-Bold', fontSize=20, textColor=_hex('#0d2b4e'), leading=24, spaceAfter=2),
        'subtitle': ParagraphStyle('subtitle', fontName='Helvetica', fontSize=10, textColor=_hex('#6b7280'), leading=14),
        'section': ParagraphStyle('section', fontName='Helvetica-Bold', fontSize=11, textColor=_hex('#0d2b4e'), leading=14, spaceBefore=8, spaceAfter=4),
        'body': ParagraphStyle('body', fontName='Helvetica', fontSize=9, textColor=_hex('#1f2937'), leading=13),
        'bold': ParagraphStyle('bold', fontName='Helvetica-Bold', fontSize=9, textColor=_hex('#1f2937'), leading=13),
        'small': ParagraphStyle('small', fontName='Helvetica', fontSize=8, textColor=_hex('#9ca3af'), leading=11),
        'act_hdr': ParagraphStyle('act_hdr', fontName='Helvetica-Bold', fontSize=10, textColor=white, leading=14),
        'act_key': ParagraphStyle('act_key', fontName='Helvetica-Bold', fontSize=8, textColor=_hex('#1f2937'), leading=12),
        'act_val': ParagraphStyle('act_val', fontName='Helvetica', fontSize=8, textColor=_hex('#1f2937'), leading=12),
        'code': ParagraphStyle('code', fontName='Courier', fontSize=8, textColor=_hex('#3d3d3a'), leading=12, backColor=_hex('#f3f4f6'), leftIndent=6),
    }

def _page_hf(canvas, doc, entry):
    canvas.saveState()
    canvas.setFillColor(_hex('#0d2b4e'))
    canvas.rect(MARGIN, H - 12*mm, W - 2*MARGIN, 1, fill=1, stroke=0)
    canvas.setFont('Helvetica-Bold', 8); canvas.setFillColor(_hex('#0d2b4e'))
    canvas.drawString(MARGIN, H - 10*mm, f"LaBook  ·  {entry.get('project_name','')}")
    canvas.setFont('Helvetica', 8); canvas.setFillColor(_hex('#9ca3af'))
    canvas.drawRightString(W - MARGIN, H - 10*mm, f"{entry.get('entry_date','')}  ·  {entry.get('experiment_id','')}")
    canvas.setFillColor(_hex('#e5e7eb'))
    canvas.rect(MARGIN, 10*mm, W - 2*MARGIN, 0.5, fill=1, stroke=0)
    canvas.setFont('Helvetica', 7); canvas.setFillColor(_hex('#9ca3af'))
    canvas.drawCentredString(W/2, 7*mm, f"Page {doc.page}")
    canvas.restoreState()

def _activity_block(act, styles, usable):
    atype = act.get('type', 'Custom')
    fg_hex, bg_hex = CATEGORY_COLORS.get(atype, ('#374151', '#f3f4f6'))
    fg, bg = _hex(fg_hex), _hex(bg_hex)
    details = act.get('details', {})
    elems = []

    date_str = f"  ·  {act['date']}" if act.get('date') else ''
    hdr = Table([[_P(f"{atype}{date_str}", styles['act_hdr'])]], colWidths=[usable])
    hdr.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), fg),
        ('TOPPADDING', (0,0), (-1,-1), 6), ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 10), ('RIGHTPADDING', (0,0), (-1,-1), 10),
    ]))
    elems.append(hdr)

    rows = []
    for k, v in details.items():
        if v and k != 'Notes' and k != 'Command':
            rows.append([_P(k, styles['act_key']), _P(str(v), styles['act_val'])])
    if rows:
        body = Table(rows, colWidths=[60*mm, usable - 60*mm], splitInRow=1)
        body.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), bg),
            ('TOPPADDING', (0,0), (-1,-1), 3), ('BOTTOMPADDING', (0,0), (-1,-1), 3),
            ('LEFTPADDING', (0,0), (-1,-1), 10), ('RIGHTPADDING', (0,0), (-1,-1), 6),
            ('LINEBELOW', (0,0), (-1,-2), 0.3, _hex('#d1d5db')),
        ]))
        elems.append(body)

    cmd = details.get('Command')
    if cmd: elems.append(_P(cmd, styles['code']))

    notes = details.get('Notes')
    if notes:
        nt = Table([[_P(notes, styles['body'])]], colWidths=[usable], splitInRow=1)
        nt.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), bg),
            ('LEFTPADDING', (0,0), (-1,-1), 10), ('RIGHTPADDING', (0,0), (-1,-1), 10),
            ('TOPPADDING', (0,0), (-1,-1), 6), ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ]))
        elems.append(nt)

    # Linked papers
    paper_ids = act.get('paper_ids', [])
    if paper_ids:
        elems.append(Spacer(1, 3))

    elems.append(Spacer(1, 6))
    return KeepTogether(elems)

def generate_pdf(entry: dict) -> bytes:
    buf = BytesIO()
    styles = _styles()
    usable = W - 2 * MARGIN

    doc = SimpleDocTemplate(buf, pagesize=A4,
        leftMargin=MARGIN, rightMargin=MARGIN, topMargin=18*mm, bottomMargin=16*mm)

    def hf(canvas, doc): _page_hf(canvas, doc, entry)

    story = [Spacer(1, 4*mm)]
    story.append(_P(entry.get('title', ''), styles['title']))
    story.append(_P(f"{entry.get('project_name','')}  ·  {entry.get('entry_date','')}", styles['subtitle']))
    story.append(Spacer(1, 3*mm))
    story.append(HRFlowable(width=usable, thickness=1, color=_hex('#1d4ed8'), spaceAfter=5))

    # Metadata
    meta = [
        ('Experiment ID', entry.get('experiment_id') or '—'),
        ('Date',          entry.get('entry_date') or '—'),
        ('People',        entry.get('conductors') or '—'),
        ('Supervisor',    entry.get('supervisor') or '—'),
        ('Storage path',  entry.get('storage_path') or '—'),
        ('Software',      entry.get('software') or '—'),
    ]
    rows = [[_P(k, styles['act_key']), _P(v, styles['act_val'])] for k, v in meta]
    t = Table(rows, colWidths=[55*mm, usable - 55*mm], splitInRow=1)
    t.setStyle(TableStyle([
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
        ('TOPPADDING', (0,0), (-1,-1), 3), ('BOTTOMPADDING', (0,0), (-1,-1), 3),
        ('LINEBELOW', (0,0), (-1,-2), 0.3, _hex('#e5e7eb')),
    ]))
    story.append(t); story.append(Spacer(1, 5*mm))

    # Notes
    if entry.get('notes'):
        story.append(_P('Notes', styles['section']))
        nt = Table([[_P(entry['notes'], styles['body'])]], colWidths=[usable], splitInRow=1)
        nt.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,-1), _hex('#eff6ff')),
            ('LEFTPADDING', (0,0), (-1,-1), 10), ('RIGHTPADDING', (0,0), (-1,-1), 10),
            ('TOPPADDING', (0,0), (-1,-1), 8), ('BOTTOMPADDING', (0,0), (-1,-1), 8),
            ('LINERIGHT', (0,0), (0,-1), 3, _hex('#1d4ed8')),
        ]))
        story.append(nt); story.append(Spacer(1, 5*mm))

    # Activities
    activities = entry.get('activities', [])
    if activities:
        story.append(_P('Activities', styles['section']))
        story.append(HRFlowable(width=usable, thickness=0.5, color=_hex('#e5e7eb'), spaceAfter=4))
        for act in activities:
            story.append(_activity_block(act, styles, usable))

    # Attachments
    atts = entry.get('attachments', [])
    if atts:
        story.append(Spacer(1, 3*mm))
        story.append(_P('Attachments', styles['section']))
        att_rows = [['Filename', 'Type', 'Size']]
        for a in atts:
            att_rows.append([a.get('name',''), a.get('type',''), f"{round(a.get('size',0)/1024,1)} KB"])
        at = Table(att_rows, colWidths=[95*mm, 55*mm, 22*mm])
        at.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,0), _hex('#0d2b4e')),
            ('TEXTCOLOR', (0,0), (-1,0), white),
            ('FONTNAME', (0,0), (-1,0), 'Helvetica-Bold'),
            ('FONTSIZE', (0,0), (-1,-1), 8),
            ('ROWBACKGROUNDS', (0,1), (-1,-1), [white, _hex('#f9fafb')]),
            ('TOPPADDING', (0,0), (-1,-1), 4), ('BOTTOMPADDING', (0,0), (-1,-1), 4),
            ('LEFTPADDING', (0,0), (-1,-1), 8),
        ]))
        story.append(at)

    story.append(Spacer(1, 8*mm))
    story.append(_P(f"Generated by LaBook  ·  {datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')}", styles['small']))

    doc.build(story, onFirstPage=hf, onLaterPages=hf)
    return buf.getvalue()
