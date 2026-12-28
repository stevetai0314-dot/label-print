// 「怎麼用」的內容：[中文, 越南文]。按鈕名稱要跟 i18n.js 一樣
(function (root) {
  const STEPS = {
    slit: [
      ['入庫登記完，到左邊「待印」點那一筆。黃色是「內銷」，一箱一張；紫色是「外銷」，整筆一張，看到貨才印。', 'Nhập kho xong, vào "Chờ in" bên trái và bấm dòng đó. Vàng là "Nhập kho", mỗi thùng một tem; tím là "Xuất khẩu", cả phiếu một tem, thấy hàng mới in.'],
      ['點選料號。不確定就先問需求人，不要猜。', 'Bấm chọn mã hàng. Không chắc thì hỏi người yêu cầu, không đoán.'],
      ['看右邊的標籤對不對：規格、顏色、卷長、數量。對了就按「列印」。', 'Xem tem bên phải có đúng không: quy cách, màu, độ dài, số lượng. Đúng rồi thì bấm "In".'],
      ['貼到箱子上。內銷一箱貼一張；外銷一筆貼一張，同一筆的箱子放在一起。', 'Dán lên thùng. Hàng nhập kho mỗi thùng một tem; hàng xuất khẩu mỗi phiếu một tem, để các thùng cùng phiếu gần nhau.']
    ],
    wh: [
      ['選規格、顏色、卷長，填數量。', 'Chọn quy cách, màu, độ dài, nhập số lượng.'],
      ['看右邊的標籤對不對。對了就按「列印」。', 'Xem tem bên phải có đúng không. Đúng rồi thì bấm "In".'],
      ['貼到箱子上。箱子上有舊標籤的話，要整張蓋住，不然盤點會多算一箱。', 'Dán lên thùng. Nếu thùng có tem cũ thì phải che kín, nếu không kiểm kê sẽ tính thừa một thùng.']
    ]
  };
  const lost = [['剛入庫，待印沒看到', 'Vừa nhập kho mà không thấy trong "Chờ in"'], ['看右上角寫幾分鐘前同步，按一下就更新。還是沒有，到「印過的」找，可能別人印了。', 'Xem góc trên bên phải đồng bộ mấy phút trước, bấm vào để cập nhật. Vẫn không có thì tìm trong "Đã in", có thể người khác đã in.']];
  const jam = {
    slit: ['到「印過的」點那一筆，按補印。號碼不變。不要重新印一張新的。', 'Vào "Đã in", bấm dòng đó rồi in lại. Mã giữ nguyên. Không in tem mới.'],
    wh: ['到左邊「最近列印」按「補印」。號碼不變。不要重新印一張新的。', 'Vào "Vừa in" bên trái bấm "In lại". Mã giữ nguyên. Không in tem mới.']
  };
  const TROUBLE = d => [
    ...(d == 'slit' ? [lost] : []),
    [['沒印出來、卡紙、印壞', 'Không in ra, kẹt giấy, in hỏng'], jam[d]],
    [['印出來方向或大小不對', 'In ra sai hướng hoặc sai cỡ'], ['按右上「設定」，再按「標籤紙、試印」，換長邊或短邊，再按「試印一張」。看過沒問題按「印對了」。試印的標籤不要貼到箱子上。', 'Bấm "Cài đặt" ở góc trên bên phải, bấm "Giấy tem, in thử", đổi cạnh dài hoặc cạnh ngắn, rồi bấm "In thử một tem". Kiểm tra đúng thì bấm "In đúng rồi". Không dán tem in thử lên thùng.']],
    [['印歪、邊線被切掉', 'Tem lệch, mất viền'], ['按「印歪了，調一下」，用箭頭移，好了按「儲存」。', 'Bấm "Tem lệch, chỉnh lại", dùng mũi tên để dịch, xong bấm "Lưu".']],
    [['沒有網路', 'Mất mạng'], ['照常印。有網路後會自己上傳。這時不要清除瀏覽器資料。', 'Vẫn in bình thường. Có mạng lại sẽ tự gửi. Lúc này không xóa dữ liệu trình duyệt.']],
    [['出現紅色警告：同一個機台號', 'Hiện cảnh báo đỏ: trùng mã máy'], ['先停印，找負責的人處理。', 'Dừng in, báo người phụ trách.']]
  ];
  const esc = x => x.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  function html(dept, lang) {
    const L = lang ? 'vi' : 'zh', w = a => esc(a[lang]), n = STEPS[dept].length;
    return `<div class="help"><h2>${w(dept == 'wh' ? ['倉庫：印新標籤', 'Kho: in tem mới'] : ['整理課：印新標籤', 'Chỉnh lý: in tem mới'])}</h2>
      <ol>${STEPS[dept].map(s => `<li>${w(s)}</li>`).join('')}</ol>
      <img src="img/help-${dept}-${L}.webp" alt="${w(['圖上的號碼就是上面的步驟', 'Số trên hình là các bước ở trên'])}">
      <h3>${w(['出狀況時', 'Khi có sự cố'])}</h3>
      <div class="two"><table>${TROUBLE(dept).map(([a, b]) => `<tr><th>${w(a)}</th><td>${w(b)}</td></tr>`).join('')}</table>
      <img src="img/help-paper-${L}.webp" alt="${w(['標籤紙、試印', 'Giấy tem, in thử'])}"></div></div>`;
  }
  root.Help = { html };
})(self);
