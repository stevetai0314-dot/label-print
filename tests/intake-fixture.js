// 假的入庫紀錄
const row = (at, type, spec, color, grade, len, per, box, rem, o = {}) => [at, type, spec, color, grade, len, String(per), String(box), String(rem), String(per * box + rem), o.cust || 'Nhập kho', o.why || '', o.staff || 'Test A', '', o.note || ''];
module.exports = () => [
  row('2026-11-30 09:00:00', 'NY', '25A', 'A170', 'A1', '27.5 YD (25M)', 10, 1, 0),
  row('2026-12-23 08:00:00', 'NY', '50B', 'A170', 'A1', '27.5 YD (25M)', 10, 3, 3, { cust: 'CUST-X' }),
  row('2026-12-23 09:00:00', 'NY', '50B', '1234', 'A1', '27.5 YD (25M)', 10, 3, 3, { staff: 'Trần Văn' }),
  row('2026-12-23 09:00:00', 'TN', '25A', 'A170', 'A3', '27.5 YD (25M)', 0, 0, 5, { why: 'A2-AAA01-沾污Đai dơ' }),
  row('2026-12-23 10:00:00', 'NY', '50B', 'KM-77', 'A1', '1375Y', 0, 0, 2, { why: 'XVN' }),
  row('2026-12-23 11:00:00', 'NY', 'N107A', 'A170', 'A1', '73M', 20, 2, 0)
];
module.exports.row = row;
