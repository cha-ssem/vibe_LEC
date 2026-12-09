/**
 * Firebase 연동 설정 파일
 * Firebase Console(https://console.firebase.google.com)에서
 * 웹 앱 등록 후 발급받은 설정 값을 아래 항목에 입력해 주세요.
 *
 * - Authentication: Google 로그인 및 이메일/비밀번호 로그인 활성화 필요
 * - Firestore Database: 데이터베이스 이름 'CLUADE-master' 생성 필요
 */

window.CLAUDE_MASTER_FIREBASE = {
  // Firestore 데이터베이스 이름 (프로젝트 cluade-master의 기본 DB: "(default)")
  databaseId: "(default)",

  // 아래 값을 실제 Firebase 프로젝트의 웹 앱 설정으로 교체하세요.
  config: {
    apiKey: "AIzaSyDkLsmiITe7iw0NPj9kBciKZ4tTxtUTLtw",
    authDomain: "cluade-master.firebaseapp.com",
    projectId: "cluade-master",
    storageBucket: "cluade-master.firebasestorage.app",
    messagingSenderId: "190649078123",
    appId: "1:190649078123:web:a51cb59b7c6e741c5bfc2e"
  }
};
