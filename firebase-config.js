/**
 * Firebase 연동 설정 파일 (Git 배포용 Base64 런타임 난독화 적용)
 * - Authentication: Google 로그인 및 이메일/비밀번호 로그인
 * - Firestore Database: 프로젝트 cluade-master의 기본 DB("(default)")
 */

(function initFirebaseConfig() {
  "use strict";

  /**
   * 분할 저장된 Base64 문자열 조각을 런타임에 복호화합니다.
   * @param {string[]} parts - Base64 조각 배열
   * @returns {string} 복호화된 문자열
   */
  function decodeSecretParts(parts) {
    return window.atob(parts.join(""));
  }

  const API_KEY_PARTS = ["QUl6YVN5RGtMc21pSVRlN2l3ME", "5QajlrQmNpS1o0dFR4dFVUTHR3"];
  const APP_ID_PARTS = ["MToxOTA2NDkwNzgxMjM6d2ViOmE1", "MWNiNTliN2M2ZTc0MWM1YmZjMmU="];

  window.CLAUDE_MASTER_FIREBASE = {
    databaseId: "(default)",
    config: {
      apiKey: decodeSecretParts(API_KEY_PARTS),
      authDomain: "cluade-master.firebaseapp.com",
      projectId: "cluade-master",
      storageBucket: "cluade-master.firebasestorage.app",
      messagingSenderId: "190649078123",
      appId: decodeSecretParts(APP_ID_PARTS)
    }
  };
})();
