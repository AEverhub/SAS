// RMS智慧科技 官網設定 —— 部署前只需要看這個檔案
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyAdyumqIGFQNJYnlhEUGe_b7NMSdBQNsMA",
  authDomain: "rms-quiz-system-dbserver.firebaseapp.com",
  databaseURL: "https://rms-quiz-system-dbserver-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "rms-quiz-system-dbserver",
  storageBucket: "rms-quiz-system-dbserver.firebasestorage.app",
  messagingSenderId: "769519554299",
  appId: "1:769519554299:web:fcb6e641fb77dacffc2a5e",
  measurementId: "G-939JE1X57X"
};

// 站內帳號會在背後自動接上這個後綴變成 Email，畫面上永遠不顯示
export const AUTH_SUFFIX = "@id.vrms.cloud";   // vrms.cloud 底下的子網域，DNS 設為不收信（見建置說明）

// 官網資料放在資料庫的這個節點底下，不會動到測驗系統的資料
export const ROOT = "rmsweb";

export const SITE_NAME = "RMS智慧科技";

// 是否啟用 Google Analytics（使用 measurementId）
export const ANALYTICS = true;

// 正式網址（分享預覽圖、Google 標準網址、sitemap 用）
export const SITE_URL = "https://vrms.cloud";

// 公開內容改用 REST 讀取（一次性 HTTP，不佔即時資料庫 100 條同時連線上限）
export const REST_BASE = FIREBASE_CONFIG.databaseURL;

// 條款與隱私權政策版本（改條款時更新，註冊會記錄同意的版本）
export const TERMS_VER = "2026-12-05";

// RMS Cross World AI（Android App）下載連結，網頁版 Bot-lite 到處都會引導到這裡
export const APP_URL = "https://drive.google.com/file/d/1VLo6xlJ1VWT5lIuf-9ojODFNiwLteK0D/view?usp=drivesdk";
// 網頁版 Bot-lite 的預設設定（資料庫 cwai/webcfg 沒有設定時使用）
export const BOT_DEFAULTS = { model: "gemini-3.5-flash-lite", daily: 30, on: true, nudge: 3 };
