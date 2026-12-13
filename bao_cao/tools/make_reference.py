"""Tạo reference.docx cho pandoc: A4, lề 3-2-2-2 cm, Times New Roman 13, tiêu đề đen, bảng có viền, số trang ở chân trang.

Chạy: python3 tools/make_reference.py <đường_dẫn_ra.docx>
"""
import re
import subprocess
import sys
import zipfile

out = sys.argv[1]
default = subprocess.run(
    ["pandoc", "--print-default-data-file", "reference.docx"], check=True, capture_output=True
).stdout
src = zipfile.ZipFile(__import__("io").BytesIO(default))
files = {n: src.read(n) for n in src.namelist()}

FONT = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman" />'


def style_block(s: str, sid: str) -> tuple[int, int]:
    m = re.search(r'<w:style [^>]*w:styleId="%s".*?</w:style>' % sid, s, re.S)
    if not m:
        raise KeyError(sid)
    return m.start(), m.end()


def set_run(s: str, sid: str, rpr: str) -> str:
    """Thay toàn bộ <w:rPr> của style bằng rpr (giữ phần còn lại)."""
    a, b = style_block(s, sid)
    blk = s[a:b]
    blk = re.sub(r"<w:rPr>.*?</w:rPr>", "", blk, flags=re.S)
    blk = blk.replace("</w:style>", f"<w:rPr>{rpr}</w:rPr></w:style>")
    return s[:a] + blk + s[b:]


def add_ppr(s: str, sid: str, inner: str) -> str:
    a, b = style_block(s, sid)
    blk = s[a:b]
    if "<w:pPr>" in blk:
        blk = blk.replace("<w:pPr>", "<w:pPr>" + inner, 1)
    else:
        blk = blk.replace("</w:style>", f"<w:pPr>{inner}</w:pPr></w:style>")
    return s[:a] + blk + s[b:]


styles = files["word/styles.xml"].decode()
# Phông chữ và màu mặc định
styles = re.sub(r"<w:rFonts [^>]*w:asciiTheme[^>]*/>", FONT, styles)
styles = re.sub(r"<w:rFonts w:eastAsiaTheme[^>]*/>", FONT, styles)
styles = re.sub(r'<w:color w:val="[0-9A-Fa-f]+"[^>]*/>', '<w:color w:val="000000" />', styles)
styles = styles.replace('<w:sz w:val="24" />\n        <w:szCs w:val="24" />\n        <w:lang', '<w:sz w:val="26" />\n        <w:szCs w:val="26" />\n        <w:lang', 1)
styles = styles.replace('<w:lang w:val="en-US"', '<w:lang w:val="vi-VN"', 1)
styles = styles.replace(
    '<w:pPrDefault>\n      <w:pPr>\n        <w:spacing w:after="200" />',
    '<w:pPrDefault>\n      <w:pPr>\n        <w:spacing w:after="100" w:line="276" w:lineRule="auto" />',
)
# Đoạn văn: căn đều, khoảng cách nhỏ
styles = re.sub(r'(w:styleId="BodyText">.*?)<w:spacing w:before="180" w:after="180" />',
                r'\1<w:spacing w:before="60" w:after="100" /><w:jc w:val="both" />', styles, count=1, flags=re.S)
styles = set_run(styles, "Compact", '<w:sz w:val="22" /><w:szCs w:val="22" />')
styles = add_ppr(styles, "Compact", '<w:spacing w:before="20" w:after="20" w:line="240" w:lineRule="auto" /><w:jc w:val="left" />')
# Tiêu đề
for sid, sz, extra in [("Heading1", 30, "<w:b /><w:caps />"), ("Heading2", 28, "<w:b />"), ("Heading3", 26, "<w:b /><w:i />")]:
    styles = set_run(styles, sid, FONT + extra + f'<w:color w:val="000000" /><w:sz w:val="{sz}" /><w:szCs w:val="{sz}" />')
styles = add_ppr(styles, "Heading1", '<w:spacing w:before="360" w:after="120" />')
styles = add_ppr(styles, "TOCHeading", "<w:pageBreakBefore />")
styles = set_run(styles, "Title", FONT + '<w:b /><w:sz w:val="36" /><w:szCs w:val="36" />')
styles = add_ppr(styles, "Title", '<w:spacing w:before="3600" w:after="400" />')
styles = set_run(styles, "Subtitle", FONT + '<w:b /><w:sz w:val="30" /><w:szCs w:val="30" />')
styles = re.sub(r'(w:styleId="Subtitle">.*?)<w:numPr>.*?</w:numPr>', r'\1', styles, count=1, flags=re.S)
styles = add_ppr(styles, "Subtitle", '<w:spacing w:after="1200" />')
styles = set_run(styles, "Author", FONT + '<w:sz w:val="26" /><w:szCs w:val="26" />')
styles = add_ppr(styles, "Author", '<w:spacing w:before="0" w:after="80" />')
styles = set_run(styles, "Date", FONT + '<w:i /><w:sz w:val="26" /><w:szCs w:val="26" />')
styles = add_ppr(styles, "Date", '<w:spacing w:before="1600" w:after="0" />')
styles = set_run(styles, "TOCHeading", FONT + '<w:b /><w:color w:val="000000" /><w:sz w:val="30" /><w:szCs w:val="30" />')
# Chú thích hình/bảng căn giữa
styles = set_run(styles, "Caption", FONT + '<w:i /><w:sz w:val="24" /><w:szCs w:val="24" />')
styles = add_ppr(styles, "Caption", '<w:jc w:val="center" />')
styles = add_ppr(styles, "TableCaption", '<w:spacing w:before="120" w:after="60" />')
# Mã nguồn: Courier New có sẵn trên cả Windows và macOS và có đủ chữ tiếng Việt dựng sẵn.
# (Consolas không có trên macOS; LibreOffice thay bằng font khác làm lệch dấu tiếng Việt trong PDF.)
CODE_FONT = '<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:eastAsia="Courier New" w:cs="Courier New" />'
styles = set_run(styles, "VerbatimChar", CODE_FONT + '<w:sz w:val="15" /><w:szCs w:val="15" />')
# Bảng có viền
border = "".join(f'<w:{e} w:val="single" w:sz="4" w:space="0" w:color="808080" />' for e in ["top", "left", "bottom", "right", "insideH", "insideV"])
styles = re.sub(r'(w:styleId="Table">.*?<w:tblPr>)', r'\1<w:tblBorders>' + border + "</w:tblBorders>", styles, count=1, flags=re.S)
# Các style pandoc tạo động: khai báo sẵn để căn giữa hình và thu nhỏ mã nguồn
extra_styles = (
    '<w:style w:type="paragraph" w:customStyle="1" w:styleId="CaptionedFigure"><w:name w:val="Captioned Figure" />'
    '<w:basedOn w:val="Normal" /><w:pPr><w:keepNext /><w:jc w:val="center" /></w:pPr></w:style>'
    '<w:style w:type="paragraph" w:customStyle="1" w:styleId="Figure"><w:name w:val="Figure" />'
    '<w:basedOn w:val="Normal" /><w:pPr><w:jc w:val="center" /></w:pPr></w:style>'
    '<w:style w:type="paragraph" w:customStyle="1" w:styleId="SourceCode"><w:name w:val="Source Code" />'
    '<w:basedOn w:val="Normal" /><w:link w:val="VerbatimChar" /><w:pPr><w:wordWrap w:val="off" />'
    '<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2" /><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto" /></w:pPr>'
    '<w:rPr>' + CODE_FONT + '<w:sz w:val="15" /><w:szCs w:val="15" /></w:rPr></w:style>'
    # Danh mục tài liệu tham khảo: 11 pt, giãn dòng đơn, căn trái (URL dài không bị giãn chữ)
    '<w:style w:type="paragraph" w:customStyle="1" w:styleId="TaiLieuThamKhao"><w:name w:val="Tai lieu tham khao" />'
    '<w:basedOn w:val="Normal" /><w:pPr><w:spacing w:before="0" w:after="20" w:line="240" w:lineRule="auto" />'
    '<w:jc w:val="left" /></w:pPr><w:rPr><w:sz w:val="22" /><w:szCs w:val="22" /></w:rPr></w:style>'
)
styles = styles.replace("</w:styles>", extra_styles + "</w:styles>")
files["word/styles.xml"] = styles.encode()

# Khổ A4 + lề + chân trang có số trang
doc = files["word/document.xml"].decode()
sect = (
    '<w:sectPr><w:footerReference w:type="default" r:id="rIdFooterPage" />'
    '<w:pgSz w:w="11906" w:h="16838" />'
    '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1701" w:header="567" w:footer="567" w:gutter="0" />'
    "</w:sectPr>"
)
doc = re.sub(r"<w:sectPr.*?</w:sectPr>", sect, doc, flags=re.S) if "<w:sectPr" in doc else doc.replace("</w:body>", sect + "</w:body>")
if "xmlns:r=" not in doc[:2000]:
    doc = doc.replace("<w:document ", '<w:document xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ', 1)
files["word/document.xml"] = doc.encode()
files["word/footer1.xml"] = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    '<w:p><w:pPr><w:jc w:val="center" /></w:pPr>'
    '<w:r><w:fldChar w:fldCharType="begin" /></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>'
    '<w:r><w:fldChar w:fldCharType="separate" /></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end" /></w:r>'
    "</w:p></w:ftr>"
).encode()
rels = files["word/_rels/document.xml.rels"].decode()
rels = rels.replace(
    "</Relationships>",
    '<Relationship Id="rIdFooterPage" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml" /></Relationships>',
)
files["word/_rels/document.xml.rels"] = rels.encode()
ct = files["[Content_Types].xml"].decode()
ct = ct.replace(
    "</Types>",
    '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml" /></Types>',
)
files["[Content_Types].xml"] = ct.encode()

# Word hỏi cập nhật trường (mục lục, số trang) khi mở tệp
settings = files["word/settings.xml"].decode()
if "updateFields" not in settings:
    settings = re.sub(r"(<w:settings[^>]*>)", r'\1<w:updateFields w:val="true" />', settings, count=1)
files["word/settings.xml"] = settings.encode()

with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for name, data in files.items():
        z.writestr(name, data)
print("Đã tạo", out)
