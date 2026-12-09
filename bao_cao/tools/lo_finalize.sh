#!/usr/bin/env bash
# lo_finalize.sh <vào.docx> <ra.pdf> – mở .docx bằng LibreOffice (headless), cập nhật mục lục, xuất PDF.
# Dùng macro Basic trong một hồ sơ LibreOffice tạm (không đụng tới hồ sơ của người dùng).
set -euo pipefail
SOFFICE=${SOFFICE:-soffice}
src=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
dst=$(cd "$(dirname "$2")" && pwd)/$(basename "$2")
profile=$(mktemp -d /tmp/lo_profile_XXXX)
trap 'rm -rf "$profile"' EXIT

"$SOFFICE" -env:UserInstallation="file://$profile" --headless --terminate_after_init >/dev/null 2>&1
lib="$profile/user/basic/Standard"
cat > "$lib/Finalize.xba" <<'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE script:module PUBLIC "-//OpenOffice.org//DTD OfficeDocument 1.0//EN" "module.dtd">
<script:module xmlns:script="http://openoffice.org/2000/script" script:name="Finalize" script:language="StarBasic">
Sub ExportWithToc(src As String, dst As String)
  Dim openArgs(0) As New com.sun.star.beans.PropertyValue
  openArgs(0).Name = &quot;Hidden&quot; : openArgs(0).Value = True
  doc = StarDesktop.loadComponentFromURL(ConvertToURL(src), &quot;_blank&quot;, 0, openArgs())
  idx = doc.getDocumentIndexes()
  For i = 0 To idx.getCount() - 1
    idx.getByIndex(i).update()
  Next i
  Dim pdfArgs(0) As New com.sun.star.beans.PropertyValue
  pdfArgs(0).Name = &quot;FilterName&quot; : pdfArgs(0).Value = &quot;writer_pdf_Export&quot;
  doc.storeToURL(ConvertToURL(dst), pdfArgs())
  doc.close(True)
End Sub
</script:module>
EOF
sed -i '' 's#</library:library>#<library:element library:name="Finalize"/></library:library>#' "$lib/script.xlb"

"$SOFFICE" -env:UserInstallation="file://$profile" --headless --invisible \
  "macro:///Standard.Finalize.ExportWithToc(\"$src\",\"$dst\")" >/dev/null 2>&1
test -s "$dst" && echo "Đã xuất $dst"
