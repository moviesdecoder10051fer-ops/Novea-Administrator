"""A4 layout regression checks. No database or external images required."""
import base64
import io

import pytest
from PIL import Image
from pypdf import PdfReader
from weasyprint import HTML

from declarations.services import _JINJA_ENV, _safe_url_fetcher


@pytest.mark.parametrize("form,count", [("faculty", 6), ("faculty_sr_tutor", 7), ("resident_sr", 5)])
@pytest.mark.parametrize("filled", [False, True])
def test_a4_declaration(form, count, filled):
    data = dict(full_name="Martin (TEST DATA)", salutation_name="Martin (TEST DATA)",
                department="Anatomy", designation="Assistant Professor", college_name="VMCH",
                salary_month_rows=[dict(label=str(n)) for n in range(1, 13)])
    if filled:
        buf = io.BytesIO()
        Image.new("RGB", (350, 450), "white").save(buf, format="PNG")
        data.update(photo_data_uri="data:image/png;base64," + base64.b64encode(buf.getvalue()).decode(),
                    present_address="Example Road Test District, State 000000 " * 4 + "ENDONE",
                    permanent_address="Demo Test District, State 000000 " * 5 + "ENDTWO")
    html = _JINJA_ENV.get_template(form + ".html").render(e=data, draft_mode=True)
    doc = HTML(string=html, url_fetcher=_safe_url_fetcher).render()
    pages = PdfReader(io.BytesIO(doc.write_pdf())).pages
    assert len(pages) == count
    texts = [" ".join(page.extract_text().split()) for page in pages]
    assert [i for i, text in enumerate(texts, 1) if "Write NA" in text] == [3]
    assert "DRAFT COPY" in texts[0]
    if form == "faculty":
        assert "12. Details of Teaching experience of Residents" in texts[2]
    if filled:
        assert len(pages[0].images) >= 1
        assert all(key in " ".join(texts) for key in ("ENDONE", "ENDTWO"))
    for page in pages:
        assert float(page.mediabox.width) == pytest.approx(595.28, abs=0.1)
        assert float(page.mediabox.height) == pytest.approx(841.89, abs=0.1)

    # WeasyPrint layout coordinates are CSS pixels at 96 dpi.
    mm = 96 / 25.4
    boxes = [box for page in doc.pages for box in page._page_box.descendants()
             if box.element is not None and type(box).__name__ in ("BlockBox", "TableCellBox")]
    photo, = [box for box in boxes if box.element.get("class") == "photo"]
    assert photo.border_width() == pytest.approx(35 * mm)
    assert photo.border_height() == pytest.approx(45 * mm)
    addresses = [box for box in boxes if box.element.get("class") == "address-value"]
    assert len(addresses) == 2
    assert all(box.height >= 18 * mm - 0.1 for box in addresses)
    if form != "faculty_sr_tutor":
        assert all(box.position_x + box.border_width() + 4 * mm <= photo.position_x for box in addresses)
