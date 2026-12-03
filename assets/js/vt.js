// 換頁轉場被中斷（例如快速連點）時，瀏覽器會丟出未處理的錯誤；這裡把它安靜吃掉，不影響畫面
(function () {
  function quiet(e) { var v = e.viewTransition; if (!v) return; ['ready', 'finished', 'updateCallbackDone'].forEach(function (k) { if (v[k] && v[k].catch) v[k].catch(function () {}); }); }
  addEventListener('pageswap', quiet); addEventListener('pagereveal', quiet);
})();
