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
export const AUTH_SUFFIX = "@rms.com";

// 官網資料放在資料庫的這個節點底下，不會動到測驗系統的資料
export const ROOT = "rmsweb";

export const SITE_NAME = "RMS智慧科技";

// 是否啟用 Google Analytics（使用 measurementId）
export const ANALYTICS = true;
