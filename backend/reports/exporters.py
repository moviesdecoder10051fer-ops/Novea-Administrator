import csv
import io
from datetime import date, datetime
from decimal import Decimal

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import Image as RLImage, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def sanitize_csv_cell(value) -> str:
    if value is None:
        return ""
    s = str(value)
    if s and s[0] in FORMULA_PREFIXES:
        return "'" + s
    return s


def format_cell_value(value):
    if value is None:
        return ""
    if isinstance(value, (date, datetime)):
        return value.strftime("%Y-%m-%d")
    if isinstance(value, Decimal):
        return float(value)
    return value


def build_csv_bytes(headers: list[str], rows: list[list]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf, quoting=csv.QUOTE_MINIMAL)
    writer.writerow([sanitize_csv_cell(h) for h in headers])
    for row in rows:
        writer.writerow([sanitize_csv_cell(format_cell_value(cell)) for cell in row])
    return buf.getvalue().encode("utf-8-sig")


def build_xlsx_bytes(
    sheet_title: str,
    institution_name: str,
    report_title: str,
    headers: list[str],
    rows: list[list],
    text_columns: set[int] | None = None,
) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = sheet_title[:31]
    text_columns = text_columns or set()

    # Institution & report header
    ws.append([institution_name])
    ws.append([report_title])
    ws.append([f"Generated: {datetime.now().strftime('%Y-%m-%d %H:%M')} | Records: {len(rows)}"])
    ws.append([])

    ws["A1"].font = Font(bold=True, size=14, color="1E293B")
    ws["A2"].font = Font(bold=True, size=11, color="334155")
    ws["A3"].font = Font(italic=True, size=9, color="64748B")

    header_row_idx = 5
    ws.append(headers)

    header_fill = PatternFill(start_color="1E3A5F", end_color="1E3A5F", fill_type="solid")
    header_font = Font(bold=True, color="FFFFFF", size=10)
    thin_side = Side(style="thin", color="CBD5E1")
    cell_border = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)

    for col_idx in range(1, len(headers) + 1):
        cell = ws.cell(row=header_row_idx, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        cell.border = cell_border

    for r_idx, row in enumerate(rows, start=header_row_idx + 1):
        for c_idx, val in enumerate(row, start=1):
            formatted = format_cell_value(val)
            cell = ws.cell(row=r_idx, column=c_idx)
            if (c_idx - 1) in text_columns:
                cell.value = "" if formatted == "" else sanitize_csv_cell(str(formatted))
                cell.number_format = "@"
            elif isinstance(val, (date, datetime)):
                cell.value = val
                cell.number_format = "yyyy-mm-dd"
            elif isinstance(val, (int, float, Decimal)):
                cell.value = float(val) if isinstance(val, Decimal) else val
                cell.number_format = "0.0" if isinstance(val, Decimal) else "0"
            else:
                cell.value = sanitize_csv_cell(formatted) if isinstance(formatted, str) else formatted
            cell.alignment = Alignment(horizontal="left", vertical="top", wrap_text=True)
            cell.border = cell_border

    # Column widths
    for col_idx, header in enumerate(headers, start=1):
        max_len = len(str(header))
        for row in rows[:200]:
            val_str = str(format_cell_value(row[col_idx - 1])) if col_idx - 1 < len(row) else ""
            max_len = max(max_len, min(len(val_str), 45))
        ws.column_dimensions[get_column_letter(col_idx)].width = max(12, min(max_len + 4, 42))

    ws.freeze_panes = f"A{header_row_idx + 1}"
    if headers:
        last_col = get_column_letter(len(headers))
        last_row = max(header_row_idx, header_row_idx + len(rows))
        ws.auto_filter.ref = f"A{header_row_idx}:{last_col}{last_row}"

    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def _register_unicode_font() -> str:
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/dejavu-sans-fonts/DejaVuSans.ttf",
    ]
    for path in candidates:
        try:
            pdfmetrics.registerFont(TTFont("DejaVuSans", path))
            return "DejaVuSans"
        except Exception:
            continue
    return "Helvetica"


class NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, footer_text="", font_name="Helvetica", **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []
        self._footer_text = footer_text
        self._font_name = font_name

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_footer(num_pages)
            super().showPage()
        super().save()

    def draw_page_footer(self, page_count):
        width, _ = self._pagesize
        self.saveState()
        self.setFont(self._font_name, 8)
        self.setFillColor(colors.HexColor("#64748B"))
        self.drawString(14 * mm, 10 * mm, self._footer_text[:90])
        self.drawRightString(width - 14 * mm, 10 * mm, f"Page {self._pageNumber} of {page_count}")
        self.restoreState()


def build_pdf_bytes(
    institution_name: str,
    institution_address: str,
    report_title: str,
    report_header: str,
    report_footer: str,
    headers: list[str],
    rows: list[list],
    orientation: str = "portrait",
    include_signatures: bool = True,
    signature_labels: tuple[str, str, str] = ("Prepared By", "Verified By", "Authorized Signatory"),
    logo_path: str | None = None,
) -> bytes:
    font_name = _register_unicode_font()
    page_size = landscape(A4) if orientation == "landscape" else A4
    buf = io.BytesIO()

    doc = SimpleDocTemplate(
        buf,
        pagesize=page_size,
        leftMargin=12 * mm,
        rightMargin=12 * mm,
        topMargin=14 * mm,
        bottomMargin=18 * mm,
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "InstTitle",
        parent=styles["Heading1"],
        fontName=font_name,
        fontSize=13,
        leading=16,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=2,
    )
    sub_style = ParagraphStyle(
        "InstSub",
        parent=styles["Normal"],
        fontName=font_name,
        fontSize=8.5,
        leading=11,
        textColor=colors.HexColor("#475569"),
        spaceAfter=2,
    )
    cell_style = ParagraphStyle(
        "Cell",
        parent=styles["Normal"],
        fontName=font_name,
        fontSize=7.5,
        leading=9.5,
        textColor=colors.HexColor("#1E293B"),
        wordWrap="CJK",
    )
    header_cell_style = ParagraphStyle(
        "HeaderCell",
        parent=styles["Normal"],
        fontName=font_name,
        fontSize=8,
        leading=10,
        textColor=colors.white,
    )

    elements = []

    # Header block with optional logo
    header_text_block = [
        Paragraph(institution_name, title_style),
        Paragraph(institution_address, sub_style),
        Paragraph(f"<b>{report_header}</b> — {report_title}", sub_style),
        Paragraph(
            f"Generated: {datetime.now().strftime('%Y-%m-%d %H:%M')} | Total Records: {len(rows)}",
            sub_style,
        ),
    ]

    if logo_path:
        try:
            img = RLImage(logo_path, width=18 * mm, height=18 * mm)
            hdr_tbl = Table([[img, header_text_block]], colWidths=[22 * mm, doc.width - 22 * mm])
            hdr_tbl.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP")]))
            elements.append(hdr_tbl)
        except Exception:
            elements.extend(header_text_block)
    else:
        elements.extend(header_text_block)

    elements.append(Spacer(1, 5 * mm))

    if not rows:
        elements.append(
            Paragraph("No records match the selected report criteria.", sub_style)
        )
    else:
        table_data = [[Paragraph(str(h), header_cell_style) for h in headers]]
        for row in rows:
            table_data.append(
                [Paragraph(str(format_cell_value(cell)) or "-", cell_style) for cell in row]
            )

        num_cols = max(1, len(headers))
        col_width = doc.width / num_cols
        tbl = Table(table_data, colWidths=[col_width] * num_cols, repeatRows=1)
        tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E3A5F")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                    ("LEFTPADDING", (0, 0), (-1, -1), 4),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        elements.append(tbl)

    if include_signatures:
        elements.append(Spacer(1, 14 * mm))
        sig_data = [
            ["________________________", "________________________", "________________________"],
            [signature_labels[0], signature_labels[1], signature_labels[2]],
        ]
        sig_tbl = Table(sig_data, colWidths=[doc.width / 3] * 3)
        sig_tbl.setStyle(
            TableStyle(
                [
                    ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                    ("FONTNAME", (0, 0), (-1, -1), font_name),
                    ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                    ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#334155")),
                    ("TOPPADDING", (0, 0), (-1, -1), 3),
                ]
            )
        )
        elements.append(sig_tbl)

    doc.build(
        elements,
        canvasmaker=lambda *args, **kwargs: NumberedCanvas(
            *args, footer_text=report_footer, font_name=font_name, **kwargs
        ),
    )
    return buf.getvalue()


def build_docx_bytes(
    institution_name: str,
    report_title: str,
    headers: list[str],
    rows: list[list],
    orientation: str = "portrait",
) -> bytes:
    """Generate a genuine editable Word (.docx) document with A4 sizing, borders, and repeating table headers."""
    from docx import Document
    from docx.enum.section import WD_ORIENT
    from docx.oxml import OxmlElement, parse_xml
    from docx.oxml.ns import nsdecls, qn
    from docx.shared import Mm, Pt, RGBColor

    doc = Document()
    sec = doc.sections[0]
    if orientation == "landscape" or len(headers) > 7:
        sec.orientation = WD_ORIENT.LANDSCAPE
        sec.page_width = Mm(297)
        sec.page_height = Mm(210)
    else:
        sec.orientation = WD_ORIENT.PORTRAIT
        sec.page_width = Mm(210)
        sec.page_height = Mm(297)
    sec.top_margin = Mm(12)
    sec.bottom_margin = Mm(12)
    sec.left_margin = Mm(12)
    sec.right_margin = Mm(12)

    h1 = doc.add_paragraph()
    h1.paragraph_format.space_after = Pt(2)
    r1 = h1.add_run(institution_name)
    r1.bold = True
    r1.font.size = Pt(13)
    r1.font.color.rgb = RGBColor(0x15, 0x3E, 0x75)

    h2 = doc.add_paragraph()
    h2.paragraph_format.space_after = Pt(2)
    r2 = h2.add_run(report_title)
    r2.bold = True
    r2.font.size = Pt(11)

    h3 = doc.add_paragraph()
    h3.paragraph_format.space_after = Pt(6)
    r3 = h3.add_run(f"Generated: {datetime.now().strftime('%Y-%m-%d %H:%M')} | Records: {len(rows)}")
    r3.italic = True
    r3.font.size = Pt(8.5)
    r3.font.color.rgb = RGBColor(0x64, 0x74, 0x8B)

    if headers:
        tbl = doc.add_table(rows=1 + len(rows), cols=len(headers))
        tbl.style = "Table Grid"
        hdr_row = tbl.rows[0]
        # Repeat header row across pages
        tr_pr = hdr_row._tr.get_or_add_trPr()
        tr_pr.append(OxmlElement("w:tblHeader"))
        tr_pr.append(OxmlElement("w:cantSplit"))

        for idx, h in enumerate(headers):
            cell = hdr_row.cells[idx]
            shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="153E75"/>')
            cell._tc.get_or_add_tcPr().append(shading)
            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(2)
            p.paragraph_format.space_after = Pt(2)
            run = p.add_run(str(h))
            run.bold = True
            run.font.size = Pt(8.5)
            run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)

        for r_idx, r_data in enumerate(rows, start=1):
            row_obj = tbl.rows[r_idx]
            row_obj._tr.get_or_add_trPr().append(OxmlElement("w:cantSplit"))
            for c_idx, val in enumerate(r_data):
                cell = row_obj.cells[c_idx]
                p = cell.paragraphs[0]
                p.paragraph_format.space_before = Pt(1.5)
                p.paragraph_format.space_after = Pt(1.5)
                run = p.add_run(str(format_cell_value(val)))
                run.font.size = Pt(8)

    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()
