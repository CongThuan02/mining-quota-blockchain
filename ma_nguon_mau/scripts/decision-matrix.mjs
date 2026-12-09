// scripts/decision-matrix.mjs – ma trận quyết định có trọng số và phân tích độ nhạy cho Phần B (Đề 7).
// Chạy: node scripts/decision-matrix.mjs
// Điểm 1–5 (5 = tốt nhất theo tiêu chí). Khi đổi một trọng số, các trọng số còn lại được co giãn theo tỷ lệ để tổng vẫn = 100%.

const criteria = [
  ["K1", "Chống sửa đổi/thao túng đơn phương", 0.25],
  ["K2", "Thực thi quy tắc tức thời (chặn vượt hạn mức, 2/3)", 0.20],
  ["K3", "Quyền riêng tư và tuân thủ pháp lý", 0.15],
  ["K4", "Chi phí năm đầu", 0.20],
  ["K5", "Độ phức tạp vận hành, năng lực triển khai", 0.10],
  ["K6", "Kiểm chứng độc lập bởi kiểm toán", 0.10],
];
const options = {
  P1: ["CSDL + ký số + nhật ký kiểm toán", [2, 2, 5, 5, 5, 3]],
  P2: ["Chuỗi liên kết QBFT + MiningQuota", [4, 5, 4, 2, 2, 4]],
  P3: ["CSDL + neo gốc Merkle tuần lên chuỗi công khai", [3, 2, 4, 4, 4, 5]],
  P4: ["Chuỗi công khai (L2) + MiningQuota", [5, 4, 1, 3, 1, 5]],
};

const score = (w, s) => w.reduce((t, wi, i) => t + wi * s[i], 0);
const withWeight = (base, i, wi) => {
  const rest = 1 - base[i];
  return base.map((w, j) => (j === i ? wi : (w * (1 - wi)) / rest));
};
const rank = (w) =>
  Object.entries(options).map(([k, [, s]]) => [k, score(w, s)]).sort((a, b) => b[1] - a[1]);
const fmt = (x) => x.toFixed(2).replace(".", ",");
const pct = (x) => `${(x * 100).toFixed(1).replace(".", ",")}%`;

const base = criteria.map((c) => c[2]);
console.log("Bảng B.x. Ma trận quyết định (trọng số cơ sở)\n");
console.log(`| Tiêu chí | Trọng số | ${Object.keys(options).join(" | ")} |`);
console.log(`|---|---:|${Object.keys(options).map(() => "---:").join("|")}|`);
criteria.forEach(([id, name, w], i) =>
  console.log(`| ${id}. ${name} | ${pct(w)} | ${Object.values(options).map(([, s]) => s[i]).join(" | ")} |`));
console.log(`| **Điểm có trọng số** | 100% | ${Object.values(options).map(([, s]) => `**${fmt(score(base, s))}**`).join(" | ")} |`);

console.log("\nĐộ nhạy: mỗi trọng số thay đổi ±15% (tương đối), các trọng số khác co giãn theo tỷ lệ\n");
console.log("| Trọng số thay đổi | Giá trị mới | P1 | P2 | P3 | P4 | Dẫn đầu | Đổi kết luận? |");
console.log("|---|---:|---:|---:|---:|---:|---|---|");
const baseWinner = rank(base)[0][0];
for (let i = 0; i < criteria.length; i++)
  for (const f of [0.85, 1.15]) {
    const w = withWeight(base, i, base[i] * f);
    const r = rank(w);
    const s = Object.values(options).map(([, sc]) => fmt(score(w, sc)));
    console.log(`| ${criteria[i][0]} ${f < 1 ? "−" : "+"}15% | ${pct(w[i])} | ${s.join(" | ")} | ${r[0][0]} | ${r[0][0] === baseWinner ? "Không" : "**Có**"} |`);
  }

console.log("\nĐộ nhạy mạnh hơn: ±15 điểm phần trăm (tuyệt đối) cho hai trọng số chính\n");
console.log("| Kịch bản | P1 | P2 | P3 | P4 | Dẫn đầu |");
console.log("|---|---:|---:|---:|---:|---|");
for (const [i, d] of [[0, -0.15], [0, 0.15], [3, -0.15], [3, 0.15]]) {
  const w = withWeight(base, i, base[i] + d);
  const r = rank(w);
  console.log(`| ${criteria[i][0]} = ${pct(w[i])} | ${Object.values(options).map(([, s]) => fmt(score(w, s))).join(" | ")} | ${r[0][0]} |`);
}

console.log("\nNgưỡng đổi chiều (quét trọng số từ 0% đến 60%, bước 0,5%)\n");
for (let i = 0; i < criteria.length; i++) {
  let prev = null;
  const flips = [];
  for (let x = 0; x <= 0.6 + 1e-9; x += 0.005) {
    const w = withWeight(base, i, x);
    const [[top, best]] = rank(w);
    // Đổi người dẫn đầu chỉ khi vượt hẳn (bỏ qua trường hợp hòa điểm do sai số dấu phẩy động).
    if (prev && top !== prev && best - score(w, options[prev][1]) > 1e-9) {
      flips.push(`${prev}→${top} tại ${pct(x)}`);
      prev = top;
    }
    prev ??= top;
  }
  console.log(`- ${criteria[i][0]} (cơ sở ${pct(base[i])}): ${flips.length ? flips.join("; ") : "không đổi"}`);
}
