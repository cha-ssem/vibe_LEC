/**
 * CLAUDE MASTER 과정 — 로그인 · 회원가입 모달 및 Firebase 연동 모듈
 * - Firebase Auth (Google 원클릭 로그인, 이메일/비밀번호 로그인·회원가입)
 * - Cloud Firestore (데이터베이스 ID: CLUADE-master, 컬렉션: users, usernames)
 */

(function initAuthModule() {
  "use strict";

  const ADMIN_EMAILS = ["teacha99@gmail.com"];

  const ROLE_DETAILS = {
    student: {
      label: "대학생",
      emoji: "🎓",
      loginSummary: "[대학생 맞춤 과정] 기초 AI 리터러시, 과제·발표 프롬프트 설계 및 진로·취업 준비 자동화 코스로 연결됩니다.",
      signupSummary: "대학생 모드: 기초 디지털 리터러시부터 실무 AI 도구 활용, 진로·취업 준비 로드맵이 제공됩니다.",
      orgLabel: "학교명",
      orgPlaceholder: "예: 한국대학교",
      deptLabel: "학과",
      deptPlaceholder: "예: 컴퓨터공학과"
    },
    staff: {
      label: "교직원",
      emoji: "🏛️",
      loginSummary: "[교직원 맞춤 과정] 학생상담·진로지원센터 및 대학일자리플러스센터 실무 문서·상담일지 자동화 코스로 연결됩니다.",
      signupSummary: "교직원 모드: 학생 상담일지 자동화, 비교과·취업 프로그램 기획 및 사업보고서 업무자동화 교안이 제공됩니다.",
      orgLabel: "학교명",
      orgPlaceholder: "예: 한국대학교",
      deptLabel: "부서 / 센터",
      deptPlaceholder: "예: 학생상담·진로지원센터"
    },
    practitioner: {
      label: "실무자",
      emoji: "💼",
      loginSummary: "[실무자 맞춤 과정] 반복 행정·보고서·데이터 정리 업무를 Claude Desktop App과 바이브코딩으로 자동화하는 코스로 연결됩니다.",
      signupSummary: "실무자 모드: 실무 프롬프트 4+2 공식, 문서 변환(MarkItDown) 및 업무자동화 워크플로우 가이드가 제공됩니다.",
      orgLabel: "소속 기관 / 기업명",
      orgPlaceholder: "예: (주)OOO",
      deptLabel: "부서 / 직무",
      deptPlaceholder: "예: 기획운영팀"
    },
    admin: {
      label: "관리자",
      emoji: "🛡️",
      loginSummary: "[관리자] 회원가입 승인 처리 및 회원 역할 관리 대시보드에 접근할 수 있습니다.",
      signupSummary: "관리자 모드",
      orgLabel: "소속",
      orgPlaceholder: "",
      deptLabel: "부서",
      deptPlaceholder: ""
    }
  };

  const STATUS_LABELS = {
    pending: "승인 대기",
    approved: "승인 완료",
    rejected: "반려"
  };

  const openAuthBtn = document.getElementById("openAuthModalBtn");
  const authUserBox = document.getElementById("authUserBox");
  const authUserLabel = document.getElementById("authUserLabel");
  const openProfileModalBtn = document.getElementById("openProfileModalBtn");
  const quickNav = document.getElementById("quickNav");
  const adminQuickNavItem = document.getElementById("adminQuickNavItem");
  const openAdminBtn = document.getElementById("openAdminDashboardBtn");
  const logoutBtn = document.getElementById("logoutBtn");

  const adminModal = document.getElementById("adminModal");
  const adminCloseBtn = document.getElementById("adminModalCloseBtn");
  const adminRefreshBtn = document.getElementById("adminRefreshBtn");
  const adminFilterButtons = Array.from(document.querySelectorAll("[data-admin-filter]"));
  const adminSearchInput = document.getElementById("adminSearchInput");
  const adminStatusEl = document.getElementById("adminStatusMsg");
  const adminUsersTbody = document.getElementById("adminUsersTbody");
  const adminStatTotal = document.getElementById("adminStatTotal");
  const adminStatPending = document.getElementById("adminStatPending");
  const adminStatApproved = document.getElementById("adminStatApproved");
  const adminStatRejected = document.getElementById("adminStatRejected");

  const authModal = document.getElementById("authModal");
  const authCloseBtn = document.getElementById("authModalCloseBtn");
  const loginView = document.getElementById("authLoginView");
  const signupView = document.getElementById("authSignupView");
  const pendingView = document.getElementById("authPendingView");
  const pendingBadge = document.getElementById("pendingBadge");
  const pendingTitle = document.getElementById("pendingTitle");
  const pendingSubtitle = document.getElementById("pendingSubtitle");
  const pendingStatusCard = document.getElementById("pendingStatusCard");
  const pendingUserSummary = document.getElementById("pendingUserSummary");
  const pendingLiveText = document.getElementById("pendingLiveText");
  const pendingStatusEl = document.getElementById("pendingStatusMsg");
  const pendingLogoutBtn = document.getElementById("pendingLogoutBtn");
  const toSignupBtn = document.getElementById("switchToSignupBtn");
  const toLoginBtn = document.getElementById("switchToLoginBtn");

  const loginRoleButtons = Array.from(document.querySelectorAll("[data-login-role]"));
  const loginRoleDesc = document.getElementById("loginRoleDesc");
  const loginMethodButtons = Array.from(document.querySelectorAll("[data-login-method]"));
  const googleMethodPanel = document.getElementById("loginGooglePanel");
  const idMethodPanel = document.getElementById("loginIdPanel");
  const googleSignInBtn = document.getElementById("googleSignInBtn");
  const idLoginForm = document.getElementById("idLoginForm");
  const loginStatusEl = document.getElementById("loginStatusMsg");

  const signupRoleButtons = Array.from(document.querySelectorAll("[data-signup-role]"));
  const signupRoleDesc = document.getElementById("signupRoleDesc");
  const signupOrgLabel = document.getElementById("signupOrgLabel");
  const signupOrgInput = document.getElementById("signupOrg");
  const signupDeptLabel = document.getElementById("signupDeptLabel");
  const signupDeptInput = document.getElementById("signupDept");
  const signupForm = document.getElementById("signupForm");
  const signupStatusEl = document.getElementById("signupStatusMsg");

  if (!authModal) {
    return;
  }

  let selectedLoginRole = "staff";
  let selectedSignupRole = "staff";
  let lastTriggerEl = null;
  let firebaseHandles = null;
  let isAuthActionInProgress = false;
  let currentUserState = null;
  let adminUsersCache = [];
  let activeAdminFilter = "all";
  let unsubscribeUserDoc = null;
  let unsubscribeAdminUsers = null;

  /**
   * 지정된 이메일이 기본 관리자 계정인지 판별합니다.
   * @param {string} email - 확인할 이메일 주소
   * @returns {boolean}
   */
  function isAdminEmail(email) {
    if (!email) {
      return false;
    }
    return ADMIN_EMAILS.includes(String(email).trim().toLowerCase());
  }

  /**
   * 모달 내부 상태 메시지를 표시합니다.
   * @param {HTMLElement | null} el - 메시지 출력 요소
   * @param {string} message - 안내 문구
   * @param {"info" | "error" | "success"} type - 메시지 유형
   */
  function setStatusMessage(el, message, type) {
    if (!el) {
      return;
    }
    if (!message) {
      el.hidden = true;
      el.textContent = "";
      el.className = "auth-status";
      return;
    }
    el.hidden = false;
    el.textContent = message;
    el.className = "auth-status is-" + (type || "info");
  }

  /**
   * Firebase 설정값이 실제 프로젝트 정보로 채워져 있는지 확인합니다.
   * @returns {boolean} 설정 완료 여부
   */
  function isFirebaseConfigured() {
    const cfg = window.CLAUDE_MASTER_FIREBASE && window.CLAUDE_MASTER_FIREBASE.config;
    if (!cfg || !cfg.apiKey || !cfg.projectId) {
      return false;
    }
    return !String(cfg.apiKey).startsWith("YOUR_") && !String(cfg.projectId).startsWith("YOUR_");
  }

  /**
   * Firebase SDK(Auth, Firestore)를 지연 로드하고 CLUADE-master DB에 연결합니다.
   * @returns {Promise<object>} Firebase 인증·DB 핸들
   */
  async function ensureFirebase() {
    if (firebaseHandles) {
      return firebaseHandles;
    }
    if (!isFirebaseConfigured()) {
      throw new Error("FIREBASE_NOT_CONFIGURED");
    }

    const fbSettings = window.CLAUDE_MASTER_FIREBASE;
    const databaseId = fbSettings.databaseId || "(default)";

    const [appMod, authMod, fsMod] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js")
    ]);

    const app = appMod.getApps().length > 0
      ? appMod.getApps()[0]
      : appMod.initializeApp(fbSettings.config);
    const auth = authMod.getAuth(app);
    const db = databaseId === "(default)"
      ? fsMod.getFirestore(app)
      : fsMod.getFirestore(app, databaseId);

    firebaseHandles = {
      auth: auth,
      db: db,
      authMod: authMod,
      fsMod: fsMod,
      databaseId: databaseId
    };
    return firebaseHandles;
  }

  /**
   * 현재 로그인된 사용자가 승인된 회원(또는 관리자)인지 판별합니다.
   * @returns {boolean}
   */
  function canAccessDesktopCourse() {
    if (!currentUserState) {
      return false;
    }
    return Boolean(currentUserState.isAdmin || currentUserState.status === "approved");
  }

  /**
   * 과정 접근 권한 변경 이벤트를 전파합니다.
   */
  function notifyAccessChange() {
    window.dispatchEvent(new CustomEvent("claude-auth-access-change", {
      detail: {
        canAccessDesktop: canAccessDesktopCourse()
      }
    }));
  }

  /**
   * 로그인된 사용자 상태를 상단 헤더에 반영합니다.
   * @param {{ name: string, role: string, email?: string, isAdmin?: boolean, status?: string } | null} userProfile - 사용자 프로필 정보
   */
  function updateHeaderAuthState(userProfile) {
    currentUserState = userProfile || null;
    if (!openAuthBtn || !authUserBox || !authUserLabel) {
      notifyAccessChange();
      window.dispatchEvent(new CustomEvent("claude-auth-state-change", { detail: { user: currentUserState } }));
      return;
    }
    if (userProfile) {
      const isAdmin = Boolean(userProfile.isAdmin || isAdminEmail(userProfile.email));
      const roleInfo = isAdmin ? ROLE_DETAILS.admin : (ROLE_DETAILS[userProfile.role] || ROLE_DETAILS.staff);
      const statusSuffix = !isAdmin && userProfile.status === "pending" ? " · 승인 대기" : "";
      authUserLabel.textContent = roleInfo.emoji + " " + userProfile.name + statusSuffix;
      authUserLabel.title = roleInfo.label;
      openAuthBtn.hidden = true;
      authUserBox.hidden = false;
      if (openProfileModalBtn) {
        openProfileModalBtn.hidden = !canAccessDesktopCourse();
      }
      if (adminQuickNavItem) {
        adminQuickNavItem.hidden = !isAdmin;
      }
      if (quickNav) {
        quickNav.hidden = !canAccessDesktopCourse();
      }
    } else {
      authUserLabel.textContent = "";
      authUserLabel.removeAttribute("title");
      openAuthBtn.hidden = false;
      authUserBox.hidden = true;
      if (openProfileModalBtn) {
        openProfileModalBtn.hidden = true;
      }
      if (adminQuickNavItem) {
        adminQuickNavItem.hidden = true;
      }
      if (quickNav) {
        quickNav.hidden = true;
      }
    }
    notifyAccessChange();
    window.dispatchEvent(new CustomEvent("claude-auth-state-change", { detail: { user: currentUserState } }));
  }

  // capture.js 등 외부 모듈에서 인증 상태와 Firebase 핸들을 안전하게 공유하기 위한 인터페이스
  window.CLAUDE_MASTER_AUTH = {
    getUser: function getUser() {
      return currentUserState;
    },
    ensureFirebase: ensureFirebase,
    canAccessDesktop: canAccessDesktopCourse,
    formatFirebaseError: formatFirebaseError,
    updateLocalProfile: function updateLocalProfile(patch) {
      if (!currentUserState || !patch) {
        return;
      }
      updateHeaderAuthState(Object.assign({}, currentUserState, patch));
    }
  };

  // script.js에서 과정 접근 권한을 확인하고 로그인/승인 대기 모달을 열 수 있도록 전역 인터페이스 제공
  window.CLAUDE_MASTER_ACCESS = {
    canAccessDesktop: canAccessDesktopCourse,
    requestDesktopAccess: function requestDesktopAccess(triggerEl) {
      if (currentUserState && !canAccessDesktopCourse()) {
        renderPendingView({
          name: currentUserState.name,
          role: currentUserState.role,
          status: currentUserState.status || "pending"
        });
        openAuthModal("pending", triggerEl || null);
      } else {
        openAuthModal("login", triggerEl || null);
        setStatusMessage(loginStatusEl, "승인된 회원만 'Claude Desktop App 과정'에 입장할 수 있습니다. 로그인해 주세요.", "info");
      }
    }
  };

  /**
   * 로그인/회원가입/승인 대기 뷰를 전환합니다.
   * @param {"login" | "signup" | "pending"} viewName - 표시할 뷰 이름
   */
  function switchAuthView(viewName) {
    const isSignup = viewName === "signup";
    const isPending = viewName === "pending";
    if (loginView) {
      loginView.hidden = isSignup || isPending;
    }
    if (signupView) {
      signupView.hidden = !isSignup;
    }
    if (pendingView) {
      pendingView.hidden = !isPending;
    }
    authModal.classList.toggle("is-signup-view", isSignup);
    setStatusMessage(loginStatusEl, "", "info");
    setStatusMessage(signupStatusEl, "", "info");
    setStatusMessage(pendingStatusEl, "", "info");
  }

  /**
   * 실시간 승인 대기 화면의 문구와 상태를 갱신합니다.
   * @param {{ name: string, role: string, status: string }} profile - 회원 상태
   */
  function renderPendingView(profile) {
    const roleLabel = (ROLE_DETAILS[profile.role] || ROLE_DETAILS.staff).label;
    const st = profile.status || "pending";

    if (pendingUserSummary) {
      pendingUserSummary.textContent = profile.name + " (" + roleLabel + ")";
    }
    if (pendingStatusCard) {
      pendingStatusCard.classList.toggle("is-approved", st === "approved");
      pendingStatusCard.classList.toggle("is-rejected", st === "rejected");
    }

    if (st === "approved") {
      if (pendingBadge) {
        pendingBadge.textContent = "APPROVED";
      }
      if (pendingTitle) {
        pendingTitle.textContent = "승인이 완료되었습니다";
      }
      if (pendingSubtitle) {
        pendingSubtitle.textContent = "관리자 승인이 완료되어 맞춤 강의실로 자동 입장합니다.";
      }
      if (pendingLiveText) {
        pendingLiveText.textContent = "강의실 입장 준비 완료";
      }
      setStatusMessage(pendingStatusEl, profile.name + "님(" + roleLabel + "), 승인이 완료되어 강의실에 입장했습니다.", "success");
    } else if (st === "rejected") {
      if (pendingBadge) {
        pendingBadge.textContent = "APPROVAL REJECTED";
      }
      if (pendingTitle) {
        pendingTitle.textContent = "승인이 반려되었습니다";
      }
      if (pendingSubtitle) {
        pendingSubtitle.textContent = "관리자에 의해 입장이 보류 또는 반려되었습니다. 담당자에게 문의해 주세요.";
      }
      if (pendingLiveText) {
        pendingLiveText.textContent = "현재 상태: 반려 (관리자 재승인 시 자동 입장)";
      }
      setStatusMessage(pendingStatusEl, "승인이 반려된 계정입니다. 관리자가 다시 승인하면 즉시 입장됩니다.", "error");
    } else {
      if (pendingBadge) {
        pendingBadge.textContent = "APPROVAL PENDING";
      }
      if (pendingTitle) {
        pendingTitle.textContent = "관리자 승인 대기 중입니다";
      }
      if (pendingSubtitle) {
        pendingSubtitle.textContent = "관리자가 승인 처리하면 새로고침 없이 이 화면이 자동으로 닫히며 강의실로 입장됩니다.";
      }
      if (pendingLiveText) {
        pendingLiveText.textContent = "실시간 승인 대기 중...";
      }
      setStatusMessage(pendingStatusEl, "", "info");
    }
  }

  /**
   * 로그인된 사용자의 Firestore 문서를 실시간(onSnapshot) 구독합니다.
   * 관리자가 승인하거나 역할을 변경하면 즉시 화면에 반영되고 자동 입장합니다.
   * @param {string} uid - 사용자 UID
   */
  async function subscribeUserApprovalStatus(uid) {
    if (unsubscribeUserDoc) {
      unsubscribeUserDoc();
      unsubscribeUserDoc = null;
    }
    if (!uid) {
      return;
    }
    try {
      const fb = await ensureFirebase();
      const userRef = fb.fsMod.doc(fb.db, "users", uid);
      unsubscribeUserDoc = fb.fsMod.onSnapshot(
        userRef,
        function onUserDocSnapshot(docSnap) {
          if (!docSnap.exists()) {
            return;
          }
          const data = docSnap.data();
          const email = data.email || (currentUserState ? currentUserState.email : "");
          const adminFlag = isAdminEmail(email) || Boolean(data.isAdmin);
          const role = adminFlag ? "admin" : (data.role || "staff");
          const status = adminFlag ? "approved" : (data.status || "pending");
          const name = data.name || (currentUserState ? currentUserState.name : "학습자");

          const wasPendingModalOpen = !authModal.hidden && pendingView && !pendingView.hidden;

          updateHeaderAuthState({
            uid: uid,
            name: name,
            role: role,
            email: email,
            org: data.org || data.organization || "",
            dept: data.dept || data.department || "",
            isAdmin: adminFlag,
            status: status
          });

          if (wasPendingModalOpen) {
            renderPendingView({ name: name, role: role, status: status });
            if (status === "approved") {
              window.setTimeout(closeAuthModal, 1100);
            }
          }
        },
        function onSnapshotError() {
          // 실시간 구독 오류 시 기존 UI 상태를 유지합니다.
        }
      );
    } catch (error) {
      // 구독 초기화 실패 시 무시합니다.
    }
  }

  /**
   * 인증 모달을 엽니다.
   * @param {"login" | "signup"} initialView - 초기 뷰
   * @param {HTMLElement | null} triggerEl - 모달을 연 버튼
   */
  function openAuthModal(initialView, triggerEl) {
    lastTriggerEl = triggerEl || null;
    switchAuthView(initialView || "login");
    authModal.hidden = false;
    document.body.style.overflow = "hidden";
    if (authCloseBtn) {
      authCloseBtn.focus();
    }
  }

  /**
   * 인증 모달을 닫습니다.
   */
  function closeAuthModal() {
    if (authModal.hidden) {
      return;
    }
    authModal.hidden = true;
    document.body.style.overflow = "";
    if (lastTriggerEl && typeof lastTriggerEl.focus === "function") {
      lastTriggerEl.focus();
    }
  }

  /**
   * 로그인 화면의 역할 선택 상태를 갱신합니다.
   * @param {string} roleKey - 역할 키
   */
  function selectLoginRole(roleKey) {
    if (!ROLE_DETAILS[roleKey]) {
      return;
    }
    selectedLoginRole = roleKey;
    loginRoleButtons.forEach(function updateBtn(btn) {
      const active = btn.getAttribute("data-login-role") === roleKey;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    if (loginRoleDesc) {
      loginRoleDesc.textContent = ROLE_DETAILS[roleKey].loginSummary;
    }
  }

  /**
   * 회원가입 화면의 역할 선택 상태 및 소속 입력 라벨을 갱신합니다.
   * @param {string} roleKey - 역할 키
   */
  function selectSignupRole(roleKey) {
    if (!ROLE_DETAILS[roleKey]) {
      return;
    }
    selectedSignupRole = roleKey;
    const info = ROLE_DETAILS[roleKey];
    signupRoleButtons.forEach(function updateBtn(btn) {
      const active = btn.getAttribute("data-signup-role") === roleKey;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    if (signupRoleDesc) {
      signupRoleDesc.textContent = info.signupSummary;
    }
    if (signupOrgLabel) {
      signupOrgLabel.textContent = info.orgLabel;
    }
    if (signupOrgInput) {
      signupOrgInput.placeholder = info.orgPlaceholder;
    }
    if (signupDeptLabel) {
      signupDeptLabel.textContent = info.deptLabel;
    }
    if (signupDeptInput) {
      signupDeptInput.placeholder = info.deptPlaceholder;
    }
  }

  /**
   * 로그인 방식 탭(Google 간편입장 / 아이디 로그인)을 전환합니다.
   * @param {"google" | "id"} method - 로그인 방식
   */
  function selectLoginMethod(method) {
    const isGoogle = method !== "id";
    loginMethodButtons.forEach(function updateBtn(btn) {
      const active = btn.getAttribute("data-login-method") === (isGoogle ? "google" : "id");
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    if (googleMethodPanel) {
      googleMethodPanel.hidden = !isGoogle;
    }
    if (idMethodPanel) {
      idMethodPanel.hidden = isGoogle;
    }
    setStatusMessage(loginStatusEl, "", "info");
  }

  /**
   * Firebase 오류 코드를 사용자 친화적인 한국어 메시지로 변환합니다.
   * @param {Error & { code?: string }} error - 발생한 오류 객체
   * @returns {string} 안내 메시지
   */
  function formatFirebaseError(error) {
    if (!error) {
      return "요청 처리 중 알 수 없는 오류가 발생했습니다.";
    }
    if (error.message === "FIREBASE_NOT_CONFIGURED") {
      return "Firebase 설정이 아직 입력되지 않았습니다. firebase-config.js에 Firebase 웹 앱 설정을 입력해 주세요. (DB: CLUADE-master)";
    }
    const code = error.code || "";
    const map = {
      "auth/popup-closed-by-user": "Google 로그인 창이 닫혔습니다. 다시 시도해 주세요.",
      "auth/email-already-in-use": "이미 가입된 이메일 주소입니다. 로그인해 주세요.",
      "auth/invalid-email": "올바른 이메일 주소 형식이 아닙니다.",
      "auth/weak-password": "비밀번호는 6자리 이상으로 입력해 주세요.",
      "auth/invalid-credential": "아이디(이메일) 또는 비밀번호가 일치하지 않습니다.",
      "auth/user-not-found": "가입된 계정을 찾을 수 없습니다.",
      "auth/wrong-password": "비밀번호가 올바르지 않습니다.",
      "auth/unauthorized-domain": "현재 접속 도메인이 Firebase 승인된 도메인에 등록되지 않았습니다. Firebase Console(Authentication > Settings > 승인된 도메인)에 도메인을 추가하거나 localhost로 접속해 주세요.",
      "auth/network-request-failed": "네트워크 연결을 확인한 뒤 다시 시도해 주세요."
    };
    return map[code] || ("인증 처리 중 오류가 발생했습니다: " + (error.message || code));
  }

  /**
   * 비동기 작업에 제한 시간을 걸어 무한 대기를 방지합니다.
   * @param {Promise<any>} promise - 실행할 Promise
   * @param {number} ms - 제한 시간(밀리초)
   * @returns {Promise<any>}
   */
  function withTimeout(promise, ms) {
    return Promise.race([
      promise,
      new Promise(function rejectOnTimeout(_, reject) {
        window.setTimeout(function onTimeout() {
          reject(new Error("FIRESTORE_TIMEOUT"));
        }, ms);
      })
    ]);
  }

  /**
   * Google 계정으로 원클릭 로그인하고 Firestore DB에 회원 정보를 저장합니다.
   */
  async function handleGoogleSignIn() {
    setStatusMessage(loginStatusEl, "Google 로그인을 진행하고 있습니다...", "info");
    if (googleSignInBtn) {
      googleSignInBtn.disabled = true;
    }
    isAuthActionInProgress = true;

    try {
      const fb = await ensureFirebase();
      const provider = new fb.authMod.GoogleAuthProvider();
      const credential = await fb.authMod.signInWithPopup(fb.auth, provider);
      const user = credential.user;
      const userEmail = user.email || "";
      const displayName = user.displayName || (userEmail ? userEmail.split("@")[0] : "학습자");
      const adminFlag = isAdminEmail(userEmail);
      const resolvedRole = adminFlag ? "admin" : selectedLoginRole;
      const roleLabel = ROLE_DETAILS[resolvedRole].label;
      let resolvedStatus = adminFlag ? "approved" : "pending";

      setStatusMessage(loginStatusEl, "회원 프로필을 저장하고 있습니다...", "info");

      try {
        const userRef = fb.fsMod.doc(fb.db, "users", user.uid);
        const existingSnap = await withTimeout(fb.fsMod.getDoc(userRef), 8000);

        if (!existingSnap.exists()) {
          await withTimeout(fb.fsMod.setDoc(userRef, {
            uid: user.uid,
            name: displayName,
            email: userEmail,
            org: "",
            dept: "",
            role: resolvedRole,
            roleLabel: roleLabel,
            isAdmin: adminFlag,
            status: resolvedStatus,
            provider: "google",
            createdAt: fb.fsMod.serverTimestamp(),
            lastLoginAt: fb.fsMod.serverTimestamp()
          }), 8000);
        } else {
          const existingData = existingSnap.data();
          const finalIsAdmin = adminFlag || Boolean(existingData.isAdmin);
          const finalRole = finalIsAdmin ? "admin" : (existingData.role || selectedLoginRole);
          const finalRoleLabel = (ROLE_DETAILS[finalRole] || ROLE_DETAILS.staff).label;
          resolvedStatus = finalIsAdmin ? "approved" : (existingData.status || "pending");

          await withTimeout(fb.fsMod.setDoc(
            userRef,
            {
              role: finalRole,
              roleLabel: finalRoleLabel,
              isAdmin: finalIsAdmin,
              status: resolvedStatus,
              lastLoginAt: fb.fsMod.serverTimestamp()
            },
            { merge: true }
          ), 8000);
        }
      } catch (dbError) {
        updateHeaderAuthState({ uid: user.uid, name: displayName, role: resolvedRole, email: userEmail, org: "", dept: "", isAdmin: adminFlag, status: resolvedStatus });
        setStatusMessage(
          loginStatusEl,
          displayName + "님, Google 로그인은 완료되었으나 Firestore 저장에 실패했습니다. (Firestore 생성 여부 및 보안 규칙을 확인해 주세요)",
          "error"
        );
        return;
      }

      const freshSnap = await withTimeout(fb.fsMod.getDoc(fb.fsMod.doc(fb.db, "users", user.uid)), 6000).catch(function ignore() { return null; });
      const freshData = freshSnap && freshSnap.exists() ? freshSnap.data() : {};
      updateHeaderAuthState({
        uid: user.uid,
        name: freshData.name || displayName,
        role: resolvedRole,
        email: userEmail,
        org: freshData.org || freshData.organization || "",
        dept: freshData.dept || freshData.department || "",
        isAdmin: adminFlag,
        status: resolvedStatus
      });
      subscribeUserApprovalStatus(user.uid);

      if (adminFlag || resolvedStatus === "approved") {
        const statusMsg = adminFlag
          ? displayName + "님(관리자), 로그인되었습니다. 우측 하단 네비게이션의 '관리자 대시보드'에서 회원을 관리할 수 있습니다."
          : displayName + "님(" + roleLabel + "), 맞춤 강의실에 입장했습니다.";
        setStatusMessage(loginStatusEl, statusMsg, "success");
        window.setTimeout(closeAuthModal, 900);
      } else {
        renderPendingView({ name: displayName, role: resolvedRole, status: resolvedStatus });
        switchAuthView("pending");
      }
    } catch (error) {
      setStatusMessage(loginStatusEl, formatFirebaseError(error), "error");
    } finally {
      isAuthActionInProgress = false;
      if (googleSignInBtn) {
        googleSignInBtn.disabled = false;
      }
    }
  }

  /**
   * 아이디(또는 이메일)와 비밀번호로 로그인합니다.
   * @param {SubmitEvent} event - 폼 제출 이벤트
   */
  async function handleIdLogin(event) {
    event.preventDefault();
    const idInput = document.getElementById("loginUserId");
    const pwInput = document.getElementById("loginPassword");
    const rawIdentifier = idInput ? idInput.value.trim() : "";
    const password = pwInput ? pwInput.value : "";

    if (!rawIdentifier || !password) {
      setStatusMessage(loginStatusEl, "아이디(또는 이메일)와 비밀번호를 모두 입력해 주세요.", "error");
      return;
    }

    setStatusMessage(loginStatusEl, "로그인 정보를 확인하고 있습니다...", "info");
    isAuthActionInProgress = true;

    try {
      const fb = await ensureFirebase();
      let emailToUse = rawIdentifier;

      if (!rawIdentifier.includes("@")) {
        const usernameRef = fb.fsMod.doc(fb.db, "usernames", rawIdentifier.toLowerCase());
        const usernameSnap = await fb.fsMod.getDoc(usernameRef);
        if (!usernameSnap.exists() || !usernameSnap.data().email) {
          setStatusMessage(loginStatusEl, "등록되지 않은 아이디입니다. 회원가입을 먼저 진행해 주세요.", "error");
          return;
        }
        emailToUse = usernameSnap.data().email;
      }

      const credential = await fb.authMod.signInWithEmailAndPassword(fb.auth, emailToUse, password);
      const user = credential.user;
      const userRef = fb.fsMod.doc(fb.db, "users", user.uid);
      const userSnap = await fb.fsMod.getDoc(userRef);
      const profile = userSnap.exists() ? userSnap.data() : {};
      const finalIsAdmin = isAdminEmail(emailToUse) || Boolean(profile.isAdmin);
      const finalRole = finalIsAdmin ? "admin" : (profile.role || selectedLoginRole);
      const roleLabel = (ROLE_DETAILS[finalRole] || ROLE_DETAILS.staff).label;
      const finalStatus = finalIsAdmin ? "approved" : (profile.status || "pending");

      await fb.fsMod.setDoc(
        userRef,
        {
          role: finalRole,
          roleLabel: roleLabel,
          isAdmin: finalIsAdmin,
          status: finalStatus,
          lastLoginAt: fb.fsMod.serverTimestamp()
        },
        { merge: true }
      );

      const displayName = profile.name || user.displayName || emailToUse.split("@")[0];
      updateHeaderAuthState({
        uid: user.uid,
        name: displayName,
        role: finalRole,
        email: emailToUse,
        org: profile.org || profile.organization || "",
        dept: profile.dept || profile.department || "",
        isAdmin: finalIsAdmin,
        status: finalStatus
      });
      subscribeUserApprovalStatus(user.uid);
      idLoginForm.reset();

      if (finalIsAdmin || finalStatus === "approved") {
        setStatusMessage(loginStatusEl, displayName + "님(" + roleLabel + "), 맞춤 강의실에 입장했습니다.", "success");
        window.setTimeout(closeAuthModal, 700);
      } else {
        renderPendingView({ name: displayName, role: finalRole, status: finalStatus });
        switchAuthView("pending");
      }
    } catch (error) {
      setStatusMessage(loginStatusEl, formatFirebaseError(error), "error");
    } finally {
      isAuthActionInProgress = false;
    }
  }

  /**
   * 신규 회원가입을 처리하고 CLUADE-master Firestore DB에 프로필을 저장합니다.
   * @param {SubmitEvent} event - 폼 제출 이벤트
   */
  async function handleSignup(event) {
    event.preventDefault();

    const nameVal = (document.getElementById("signupName").value || "").trim();
    const userIdVal = (document.getElementById("signupUserId").value || "").trim();
    const passwordVal = document.getElementById("signupPassword").value || "";
    const passwordConfirmVal = document.getElementById("signupPasswordConfirm").value || "";
    const emailVal = (document.getElementById("signupEmail").value || "").trim();
    const orgVal = (signupOrgInput.value || "").trim();
    const deptVal = (signupDeptInput.value || "").trim();

    if (!nameVal || !userIdVal || !passwordVal || !emailVal || !orgVal || !deptVal) {
      setStatusMessage(signupStatusEl, "필수 입력 항목(*)을 모두 작성해 주세요.", "error");
      return;
    }
    if (!/^[a-zA-Z0-9._-]{3,24}$/.test(userIdVal)) {
      setStatusMessage(signupStatusEl, "아이디는 영문, 숫자, 마침표(.), 밑줄(_) 3~24자로 입력해 주세요.", "error");
      return;
    }
    if (passwordVal.length < 6) {
      setStatusMessage(signupStatusEl, "비밀번호는 6자리 이상으로 입력해 주세요.", "error");
      return;
    }
    if (passwordVal !== passwordConfirmVal) {
      setStatusMessage(signupStatusEl, "비밀번호와 비밀번호 확인이 일치하지 않습니다.", "error");
      return;
    }

    setStatusMessage(signupStatusEl, "회원 정보를 데이터베이스에 등록하고 있습니다...", "info");
    isAuthActionInProgress = true;

    try {
      const fb = await ensureFirebase();
      const normalizedId = userIdVal.toLowerCase();
      const usernameRef = fb.fsMod.doc(fb.db, "usernames", normalizedId);
      const usernameSnap = await fb.fsMod.getDoc(usernameRef);

      if (usernameSnap.exists()) {
        setStatusMessage(signupStatusEl, "이미 사용 중인 아이디입니다. 다른 아이디를 입력해 주세요.", "error");
        return;
      }

      const credential = await fb.authMod.createUserWithEmailAndPassword(fb.auth, emailVal, passwordVal);
      const user = credential.user;
      const adminFlag = isAdminEmail(emailVal);
      const finalRole = adminFlag ? "admin" : selectedSignupRole;
      const roleLabel = ROLE_DETAILS[finalRole].label;
      const initialStatus = adminFlag ? "approved" : "pending";

      if (fb.authMod.updateProfile) {
        await fb.authMod.updateProfile(user, { displayName: nameVal });
      }

      await Promise.all([
        fb.fsMod.setDoc(fb.fsMod.doc(fb.db, "users", user.uid), {
          uid: user.uid,
          name: nameVal,
          userId: normalizedId,
          email: emailVal,
          role: finalRole,
          roleLabel: roleLabel,
          isAdmin: adminFlag,
          status: initialStatus,
          organization: orgVal,
          department: deptVal,
          provider: "password",
          createdAt: fb.fsMod.serverTimestamp(),
          lastLoginAt: fb.fsMod.serverTimestamp()
        }),
        fb.fsMod.setDoc(usernameRef, {
          uid: user.uid,
          email: emailVal,
          createdAt: fb.fsMod.serverTimestamp()
        })
      ]);

      updateHeaderAuthState({ name: nameVal, role: finalRole, email: emailVal, isAdmin: adminFlag, status: initialStatus });
      subscribeUserApprovalStatus(user.uid);
      signupForm.reset();

      if (adminFlag) {
        setStatusMessage(signupStatusEl, nameVal + "님(관리자), 회원가입이 완료되었습니다.", "success");
        window.setTimeout(closeAuthModal, 800);
      } else {
        renderPendingView({ name: nameVal, role: finalRole, status: initialStatus });
        switchAuthView("pending");
      }
    } catch (error) {
      setStatusMessage(signupStatusEl, formatFirebaseError(error), "error");
    } finally {
      isAuthActionInProgress = false;
    }
  }

  /**
   * 로그아웃을 처리합니다.
   */
  async function handleLogout() {
    if (unsubscribeUserDoc) {
      unsubscribeUserDoc();
      unsubscribeUserDoc = null;
    }
    if (unsubscribeAdminUsers) {
      unsubscribeAdminUsers();
      unsubscribeAdminUsers = null;
    }
    try {
      if (firebaseHandles) {
        await firebaseHandles.authMod.signOut(firebaseHandles.auth);
      }
    } catch (error) {
      // 로그아웃 오류는 무시하고 화면 상태를 초기화합니다.
    }
    closeAdminModal();
    closeAuthModal();
    updateHeaderAuthState(null);
  }

  /**
   * 기존 Firebase 로그인 세션을 복원합니다(설정이 완료된 경우에만 실행).
   */
  async function restoreAuthSession() {
    if (!isFirebaseConfigured()) {
      return;
    }
    try {
      const fb = await ensureFirebase();
      fb.authMod.onAuthStateChanged(fb.auth, async function handleAuthState(user) {
        if (isAuthActionInProgress) {
          return;
        }
        if (!user) {
          updateHeaderAuthState(null);
          return;
        }
        try {
          const userRef = fb.fsMod.doc(fb.db, "users", user.uid);
          const userSnap = await fb.fsMod.getDoc(userRef);
          const data = userSnap.exists() ? userSnap.data() : {};
          const userEmail = user.email || data.email || "";
          const adminFlag = isAdminEmail(userEmail) || Boolean(data.isAdmin);
          const finalRole = adminFlag ? "admin" : (data.role || "staff");
          const finalStatus = adminFlag ? "approved" : (data.status || "pending");
          const displayName = data.name || user.displayName || (userEmail ? userEmail.split("@")[0] : "학습자");

          // 기본 관리자(teacha99@gmail.com) 문서에 isAdmin/role/status가 누락된 경우 자동 동기화합니다.
          if (isAdminEmail(userEmail) && (!data.isAdmin || data.role !== "admin" || data.status !== "approved")) {
            await fb.fsMod.setDoc(
              userRef,
              {
                uid: user.uid,
                name: displayName,
                email: userEmail,
                role: "admin",
                roleLabel: "관리자",
                isAdmin: true,
                status: "approved",
                lastLoginAt: fb.fsMod.serverTimestamp()
              },
              { merge: true }
            );
          }

          updateHeaderAuthState({
            uid: user.uid,
            name: displayName,
            role: finalRole,
            email: userEmail,
            org: data.org || data.organization || "",
            dept: data.dept || data.department || "",
            isAdmin: adminFlag,
            status: finalStatus
          });
          subscribeUserApprovalStatus(user.uid);
        } catch (error) {
          const fallbackAdmin = isAdminEmail(user.email || "");
          updateHeaderAuthState({
            uid: user.uid,
            name: user.displayName || "학습자",
            role: fallbackAdmin ? "admin" : "staff",
            email: user.email || "",
            org: "",
            dept: "",
            isAdmin: fallbackAdmin,
            status: fallbackAdmin ? "approved" : "pending"
          });
        }
      });
    } catch (error) {
      // 초기 세션 복원 실패 시 비로그인 상태를 유지합니다.
    }
  }

  /**
   * 관리자 대시보드 통계 카드를 갱신합니다.
   */
  function updateAdminStats() {
    let pendingCount = 0;
    let approvedCount = 0;
    let rejectedCount = 0;

    adminUsersCache.forEach(function countUser(item) {
      const st = item.status || "pending";
      if (st === "approved") {
        approvedCount += 1;
      } else if (st === "rejected") {
        rejectedCount += 1;
      } else {
        pendingCount += 1;
      }
    });

    if (adminStatTotal) {
      adminStatTotal.textContent = String(adminUsersCache.length);
    }
    if (adminStatPending) {
      adminStatPending.textContent = String(pendingCount);
    }
    if (adminStatApproved) {
      adminStatApproved.textContent = String(approvedCount);
    }
    if (adminStatRejected) {
      adminStatRejected.textContent = String(rejectedCount);
    }
  }

  /**
   * 필터와 검색어에 맞는 회원 목록을 관리자 테이블에 렌더링합니다.
   */
  function renderAdminUsersTable() {
    if (!adminUsersTbody) {
      return;
    }

    const query = adminSearchInput ? adminSearchInput.value.trim().toLowerCase() : "";
    const filtered = adminUsersCache.filter(function matchUser(item) {
      const st = item.status || "pending";
      if (activeAdminFilter !== "all" && st !== activeAdminFilter) {
        return false;
      }
      if (!query) {
        return true;
      }
      const haystack = [
        item.name || "",
        item.email || "",
        item.userId || "",
        item.organization || "",
        item.department || "",
        item.roleLabel || ""
      ].join(" ").toLowerCase();
      return haystack.includes(query);
    });

    if (filtered.length === 0) {
      adminUsersTbody.innerHTML = '<tr><td colspan="5" class="admin-empty-cell">조건에 해당하는 회원이 없습니다.</td></tr>';
      return;
    }

    adminUsersTbody.innerHTML = "";
    filtered.forEach(function appendRow(item) {
      const tr = document.createElement("tr");
      const status = item.status || "pending";
      const isPrimaryAdmin = isAdminEmail(item.email);
      const currentRole = item.role || (isPrimaryAdmin ? "admin" : "staff");

      // 1. 회원 정보
      const tdInfo = document.createElement("td");
      const nameWrap = document.createElement("div");
      nameWrap.className = "admin-user-name";
      const nameSpan = document.createElement("span");
      nameSpan.textContent = item.name || "(이름 없음)";
      nameWrap.appendChild(nameSpan);
      if (item.isAdmin || isPrimaryAdmin) {
        const adminBadge = document.createElement("span");
        adminBadge.className = "status-badge is-admin";
        adminBadge.textContent = "관리자";
        nameWrap.appendChild(adminBadge);
      }
      const subSpan = document.createElement("span");
      subSpan.className = "admin-user-sub";
      const providerLabel = item.provider === "google" ? "Google" : "아이디";
      subSpan.textContent = (item.email || "-") + " · " + providerLabel + (item.userId ? " (" + item.userId + ")" : "");
      tdInfo.appendChild(nameWrap);
      tdInfo.appendChild(subSpan);

      // 2. 소속 / 부서
      const tdOrg = document.createElement("td");
      const orgText = [item.organization, item.department].filter(Boolean).join(" / ");
      tdOrg.textContent = orgText || "-";

      // 3. 학습자 역할 변경 드롭다운
      const tdRole = document.createElement("td");
      const roleSelect = document.createElement("select");
      roleSelect.className = "admin-role-select";
      roleSelect.setAttribute("aria-label", (item.name || "회원") + " 역할 변경");
      if (isPrimaryAdmin) {
        roleSelect.disabled = true;
      }
      ["student", "staff", "practitioner", "admin"].forEach(function addOpt(roleKey) {
        const opt = document.createElement("option");
        opt.value = roleKey;
        opt.textContent = ROLE_DETAILS[roleKey].label;
        if (currentRole === roleKey) {
          opt.selected = true;
        }
        roleSelect.appendChild(opt);
      });
      roleSelect.addEventListener("change", function handleRoleChange() {
        updateUserRoleByAdmin(item.uid, roleSelect.value, roleSelect);
      });
      tdRole.appendChild(roleSelect);

      // 4. 승인 상태 배지
      const tdStatus = document.createElement("td");
      const statusBadge = document.createElement("span");
      statusBadge.className = "status-badge is-" + status;
      statusBadge.textContent = STATUS_LABELS[status] || "승인 대기";
      tdStatus.appendChild(statusBadge);

      // 5. 승인 처리 버튼
      const tdActions = document.createElement("td");
      const actGroup = document.createElement("div");
      actGroup.className = "admin-action-group";

      const approveBtn = document.createElement("button");
      approveBtn.type = "button";
      approveBtn.className = "admin-act-btn is-approve";
      approveBtn.textContent = "승인";
      approveBtn.disabled = status === "approved";
      approveBtn.addEventListener("click", function handleApprove() {
        updateUserStatusByAdmin(item.uid, "approved");
      });

      const rejectBtn = document.createElement("button");
      rejectBtn.type = "button";
      rejectBtn.className = "admin-act-btn is-reject";
      rejectBtn.textContent = "반려";
      rejectBtn.disabled = isPrimaryAdmin || status === "rejected";
      rejectBtn.addEventListener("click", function handleReject() {
        updateUserStatusByAdmin(item.uid, "rejected");
      });

      const pendingBtn = document.createElement("button");
      pendingBtn.type = "button";
      pendingBtn.className = "admin-act-btn";
      pendingBtn.textContent = "대기";
      pendingBtn.disabled = isPrimaryAdmin || status === "pending";
      pendingBtn.addEventListener("click", function handlePending() {
        updateUserStatusByAdmin(item.uid, "pending");
      });

      actGroup.appendChild(approveBtn);
      actGroup.appendChild(rejectBtn);
      actGroup.appendChild(pendingBtn);
      tdActions.appendChild(actGroup);

      tr.appendChild(tdInfo);
      tr.appendChild(tdOrg);
      tr.appendChild(tdRole);
      tr.appendChild(tdStatus);
      tr.appendChild(tdActions);
      adminUsersTbody.appendChild(tr);
    });
  }

  /**
   * Firestore의 users 컬렉션을 실시간(onSnapshot) 구독해 관리자 대시보드를 자동 갱신합니다.
   */
  async function subscribeAdminUsers() {
    if (!adminUsersTbody) {
      return;
    }
    if (unsubscribeAdminUsers) {
      unsubscribeAdminUsers();
      unsubscribeAdminUsers = null;
    }

    setStatusMessage(adminStatusEl, "실시간 회원 목록에 연결 중입니다...", "info");
    adminUsersTbody.innerHTML = '<tr><td colspan="5" class="admin-empty-cell">불러오는 중...</td></tr>';

    try {
      const fb = await ensureFirebase();
      const usersCol = fb.fsMod.collection(fb.db, "users");
      unsubscribeAdminUsers = fb.fsMod.onSnapshot(
        usersCol,
        function onAdminUsersSnapshot(usersSnap) {
          const list = [];
          usersSnap.forEach(function collectDoc(docSnap) {
            const d = docSnap.data();
            const email = d.email || "";
            const adminFlag = isAdminEmail(email) || Boolean(d.isAdmin);
            list.push({
              uid: docSnap.id,
              name: d.name || "",
              userId: d.userId || "",
              email: email,
              organization: d.organization || d.org || "",
              department: d.department || d.dept || "",
              provider: d.provider || "password",
              role: adminFlag ? (d.role || "admin") : (d.role || "staff"),
              roleLabel: d.roleLabel || (ROLE_DETAILS[d.role] ? ROLE_DETAILS[d.role].label : (adminFlag ? "관리자" : "교직원")),
              isAdmin: adminFlag,
              status: adminFlag ? "approved" : (d.status || "pending")
            });
          });

          // 승인 대기 회원이 맨 위로 오도록 정렬
          const statusOrder = { pending: 0, approved: 1, rejected: 2 };
          list.sort(function sortUsers(a, b) {
            const diff = (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9);
            if (diff !== 0) {
              return diff;
            }
            return (a.name || "").localeCompare(b.name || "", "ko");
          });

          adminUsersCache = list;
          updateAdminStats();
          renderAdminUsersTable();
          setStatusMessage(adminStatusEl, "실시간 동기화 중 · 신규 가입 및 승인 변경이 즉시 반영됩니다.", "info");
        },
        function onAdminSnapshotError(error) {
          const msg = error && error.code === "permission-denied"
            ? "권한이 거부되었습니다. Firestore 보안 규칙에 관리자(teacha99@gmail.com) 전체 조회·수정 권한을 추가해 주세요."
            : formatFirebaseError(error);
          setStatusMessage(adminStatusEl, msg, "error");
          adminUsersTbody.innerHTML = '<tr><td colspan="5" class="admin-empty-cell">회원 목록을 불러오지 못했습니다.</td></tr>';
        }
      );
    } catch (error) {
      setStatusMessage(adminStatusEl, formatFirebaseError(error), "error");
    }
  }

  /**
   * 관리자가 회원의 승인 상태(approved/rejected/pending)를 변경합니다.
   * @param {string} targetUid - 대상 회원 UID
   * @param {"approved" | "rejected" | "pending"} nextStatus - 변경할 상태
   */
  async function updateUserStatusByAdmin(targetUid, nextStatus) {
    setStatusMessage(adminStatusEl, "승인 상태를 저장하고 있습니다...", "info");
    try {
      const fb = await ensureFirebase();
      await withTimeout(
        fb.fsMod.setDoc(
          fb.fsMod.doc(fb.db, "users", targetUid),
          {
            status: nextStatus,
            reviewedAt: fb.fsMod.serverTimestamp(),
            reviewedBy: currentUserState ? currentUserState.email : "admin"
          },
          { merge: true }
        ),
        8000
      );

      const target = adminUsersCache.find(function findItem(u) {
        return u.uid === targetUid;
      });
      if (target) {
        target.status = nextStatus;
      }
      updateAdminStats();
      renderAdminUsersTable();
      setStatusMessage(adminStatusEl, "승인 상태가 '" + STATUS_LABELS[nextStatus] + "'(으)로 변경되었습니다.", "success");
    } catch (error) {
      setStatusMessage(adminStatusEl, formatFirebaseError(error), "error");
    }
  }

  /**
   * 관리자가 회원의 학습자 역할을 변경합니다.
   * @param {string} targetUid - 대상 회원 UID
   * @param {string} nextRole - 변경할 역할 키
   * @param {HTMLSelectElement} selectEl - 드롭다운 요소
   */
  async function updateUserRoleByAdmin(targetUid, nextRole, selectEl) {
    if (!ROLE_DETAILS[nextRole]) {
      return;
    }
    selectEl.disabled = true;
    setStatusMessage(adminStatusEl, "회원 역할을 저장하고 있습니다...", "info");
    try {
      const fb = await ensureFirebase();
      const nextLabel = ROLE_DETAILS[nextRole].label;
      const nextIsAdmin = nextRole === "admin";
      await withTimeout(
        fb.fsMod.setDoc(
          fb.fsMod.doc(fb.db, "users", targetUid),
          {
            role: nextRole,
            roleLabel: nextLabel,
            isAdmin: nextIsAdmin,
            updatedAt: fb.fsMod.serverTimestamp(),
            updatedBy: currentUserState ? currentUserState.email : "admin"
          },
          { merge: true }
        ),
        8000
      );

      const target = adminUsersCache.find(function findItem(u) {
        return u.uid === targetUid;
      });
      if (target) {
        target.role = nextRole;
        target.roleLabel = nextLabel;
        target.isAdmin = nextIsAdmin;
      }
      renderAdminUsersTable();
      setStatusMessage(adminStatusEl, "회원 역할이 '" + nextLabel + "'(으)로 변경되었습니다.", "success");
    } catch (error) {
      setStatusMessage(adminStatusEl, formatFirebaseError(error), "error");
    } finally {
      selectEl.disabled = false;
    }
  }

  /**
   * 관리자 대시보드 모달을 엽니다.
   */
  function openAdminModal() {
    if (!adminModal || !currentUserState || !currentUserState.isAdmin) {
      return;
    }
    const adminUsersPanel = document.getElementById("adminUsersPanel");
    const adminCapturesPanel = document.getElementById("adminCapturesPanel");
    const adminViewTabs = Array.from(document.querySelectorAll("[data-admin-view]"));
    if (adminUsersPanel) {
      adminUsersPanel.hidden = false;
    }
    if (adminCapturesPanel) {
      adminCapturesPanel.hidden = true;
    }
    adminViewTabs.forEach(function resetTab(tab) {
      const isUsers = tab.getAttribute("data-admin-view") === "users";
      tab.classList.toggle("is-active", isUsers);
      tab.setAttribute("aria-selected", isUsers ? "true" : "false");
    });

    if (adminSearchInput) {
      adminSearchInput.value = "";
    }

    adminModal.hidden = false;
    document.body.style.overflow = "hidden";
    subscribeAdminUsers();
    if (adminCloseBtn) {
      adminCloseBtn.focus();
    }
  }

  /**
   * 관리자 대시보드 모달을 닫고 실시간 구독을 정리합니다.
   */
  function closeAdminModal() {
    if (unsubscribeAdminUsers) {
      unsubscribeAdminUsers();
      unsubscribeAdminUsers = null;
    }
    if (!adminModal || adminModal.hidden) {
      return;
    }
    adminModal.hidden = true;
    document.body.style.overflow = "";
    if (openAdminBtn && adminQuickNavItem && !adminQuickNavItem.hidden) {
      openAdminBtn.focus();
    }
  }

  // 이벤트 바인딩
  if (openAdminBtn) {
    openAdminBtn.addEventListener("click", openAdminModal);
  }

  if (adminCloseBtn) {
    adminCloseBtn.addEventListener("click", closeAdminModal);
  }

  if (adminRefreshBtn) {
    adminRefreshBtn.addEventListener("click", subscribeAdminUsers);
  }

  if (pendingLogoutBtn) {
    pendingLogoutBtn.addEventListener("click", function handlePendingLogout() {
      handleLogout().then(function reopenLogin() {
        openAuthModal("login", openAuthBtn);
      });
    });
  }

  if (adminModal) {
    adminModal.addEventListener("click", function handleAdminBackdrop(event) {
      if (event.target.hasAttribute("data-admin-close")) {
        closeAdminModal();
      }
    });
  }

  adminFilterButtons.forEach(function bindAdminFilter(btn) {
    btn.addEventListener("click", function handleFilterClick() {
      activeAdminFilter = btn.getAttribute("data-admin-filter") || "all";
      adminFilterButtons.forEach(function updateActive(b) {
        b.classList.toggle("is-active", b === btn);
      });
      renderAdminUsersTable();
    });
  });

  if (adminSearchInput) {
    adminSearchInput.addEventListener("input", renderAdminUsersTable);
  }

  if (openAuthBtn) {
    openAuthBtn.addEventListener("click", function handleOpenClick() {
      openAuthModal("login", openAuthBtn);
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", handleLogout);
  }

  if (authCloseBtn) {
    authCloseBtn.addEventListener("click", closeAuthModal);
  }

  authModal.addEventListener("click", function handleBackdrop(event) {
    if (event.target.hasAttribute("data-auth-close")) {
      closeAuthModal();
    }
  });

  document.addEventListener("keydown", function handleEscape(event) {
    if (event.key !== "Escape") {
      return;
    }
    const lightboxEl = document.getElementById("lightbox");
    if (lightboxEl && !lightboxEl.hidden) {
      return;
    }
    if (adminModal && !adminModal.hidden) {
      closeAdminModal();
    } else if (!authModal.hidden) {
      closeAuthModal();
    }
  });

  if (toSignupBtn) {
    toSignupBtn.addEventListener("click", function handleToSignup() {
      selectSignupRole(selectedLoginRole);
      switchAuthView("signup");
    });
  }

  if (toLoginBtn) {
    toLoginBtn.addEventListener("click", function handleToLogin() {
      selectLoginRole(selectedSignupRole);
      switchAuthView("login");
    });
  }

  loginRoleButtons.forEach(function bindLoginRole(btn) {
    btn.addEventListener("click", function handleClick() {
      selectLoginRole(btn.getAttribute("data-login-role"));
    });
  });

  signupRoleButtons.forEach(function bindSignupRole(btn) {
    btn.addEventListener("click", function handleClick() {
      selectSignupRole(btn.getAttribute("data-signup-role"));
    });
  });

  loginMethodButtons.forEach(function bindMethod(btn) {
    btn.addEventListener("click", function handleClick() {
      selectLoginMethod(btn.getAttribute("data-login-method"));
    });
  });

  if (googleSignInBtn) {
    googleSignInBtn.addEventListener("click", handleGoogleSignIn);
  }

  if (idLoginForm) {
    idLoginForm.addEventListener("submit", handleIdLogin);
  }

  if (signupForm) {
    signupForm.addEventListener("submit", handleSignup);
  }

  // 초기 UI 상태 설정
  selectLoginRole(selectedLoginRole);
  selectSignupRole(selectedSignupRole);
  selectLoginMethod("google");
  notifyAccessChange();
  restoreAuthSession();
})();
