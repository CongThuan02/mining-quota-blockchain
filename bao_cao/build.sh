#!/usr/bin/env bash
# build.sh – dựng báo cáo: hình (mermaid) -> .docx (pandoc) -> .pdf (LibreOffice, cập nhật mục lục)
# Yêu cầu: pandoc, python3; tùy chọn: mmdc (mermaid-cli), LibreOffice.
set -euo pipefail
cd "$(dirname "$0")"
NAME="8080806_TieuLuan_De7_Hoang_Cong_Thuan"

if [ "${RENDER_FIGS:-1}" = 1 ] && command -v mmdc >/dev/null; then
  for f in hinh/*.mmd; do mmdc -q -i "$f" -o "${f%.mmd}.png" -s 3 -b white -w 1400; done
fi

python3 tools/make_reference.py tools/reference.docx
pandoc src/00_metadata.yaml src/0[1-9]_*.md \
  --from markdown+tex_math_dollars+pipe_tables \
  --reference-doc tools/reference.docx \
  --resource-path . \
  --toc --toc-depth 2 \
  -o "$NAME.docx"
echo "Đã tạo $NAME.docx"

if command -v soffice >/dev/null; then
  rm -f "$NAME.pdf"
  tools/lo_finalize.sh "$NAME.docx" "$NAME.pdf"
  command -v pdfinfo >/dev/null && pdfinfo "$NAME.pdf" | grep Pages
fi
