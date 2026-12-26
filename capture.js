/**
 * CLAUDE MASTER 과정 — 승인 회원 정보 수정 · 실습 화면 캡처 업로드 · 관리자 부서별 갤러리 모듈
 * - 승인 회원의 소속/부서(선택 + 직접입력) 필수 저장
 * - 클립보드 붙여넣기(Ctrl+V) 및 파일 선택 이미지의 자동 JPEG 용량 최적화(Canvas API)
 * - Firestore captures 컬렉션 실시간 연동 (횟수 제한 없음)
 * - 관리자 전용 부서별 묶음 갤러리 및 GitHub images/ 폴더용 ZIP 일괄 다운로드
 */

(function initCaptureModule() {
  "use strict";

  const PRESET_DEPTS = [
    "학생상담·진로지원센터",
    "대학일자리플러스센터",
    "취업지원센터",
    "스타트업센터",
    "현장실습지원센터"
  ];

  // 프로필 수정 모달 요소
  const openProfileModalBtn = document.getElementById("openProfileModalBtn");
  const quickProfileBtn = document.getElementById("quickProfileBtn");
  const quickProfileDot = document.getElementById("quickProfileDot");
  const profileModal = document.getElementById("profileModal");
  const profileCloseBtn = document.getElementById("profileModalCloseBtn");
  const profileForm = document.getElementById("profileForm");
  const profileNameInput = document.getElementById("profileName");
  const profileOrgInput = document.getElementById("profileOrg");
  const profileDeptSelect = document.getElementById("profileDeptSelect");
  const profileDeptCustomField = document.getElementById("profileDeptCustomField");
  const profileDeptCustomInput = document.getElementById("profileDeptCustom");
  const profileSaveBtn = document.getElementById("profileSaveBtn");
  const profileStatusEl = document.getElementById("profileStatusMsg");

  // 캡처 업로드 모달 요소
  const quickCaptureBtn = document.getElementById("quickCaptureBtn");
  const captureModal = document.getElementById("captureModal");
  const captureCloseBtn = document.getElementById("captureModalCloseBtn");
  const captureUserDeptBadge = document.getElementById("captureUserDeptBadge");
  const captureUserOrgText = document.getElementById("captureUserOrgText");
  const captureEditProfileBtn = document.getElementById("captureEditProfileBtn");
  const captureDropzone = document.getElementById("captureDropzone");
  const captureFileInput = document.getElementById("captureFileInput");
  const captureBrowseBtn = document.getElementById("captureBrowseBtn");
  const captureQueueWrap = document.getElementById("captureQueueWrap");
  const captureQueueCount = document.getElementById("captureQueueCount");
  const captureQueueList = document.getElementById("captureQueueList");
  const captureClearQueueBtn = document.getElementById("captureClearQueueBtn");
  const captureMemoInput = document.getElementById("captureMemoInput");
  const captureUploadBtn = document.getElementById("captureUploadBtn");
  const captureStatusEl = document.getElementById("captureStatusMsg");
  const captureMineCount = document.getElementById("captureMineCount");
  const captureMineGrid = document.getElementById("captureMineGrid");

  // 관리자 대시보드 탭 및 부서별 갤러리 요소
  const adminModal = document.getElementById("adminModal");
  const openAdminBtn = document.getElementById("openAdminDashboardBtn");
  const adminRefreshBtn = document.getElementById("adminRefreshBtn");
  const adminViewTabs = Array.from(document.querySelectorAll("[data-admin-view]"));
  const adminUsersPanel = document.getElementById("adminUsersPanel");
  const adminCapturesPanel = document.getElementById("adminCapturesPanel");
  const adminCaptureCountBadge = document.getElementById("adminCaptureCountBadge");
  const adminCaptureDeptChips = document.getElementById("adminCaptureDeptChips");
  const adminCaptureSearchInput = document.getElementById("adminCaptureSearchInput");
  const adminExportZipBtn = document.getElementById("adminExportZipBtn");
  const adminCaptureStatusEl = document.getElementById("adminCaptureStatusMsg");
  const adminCaptureGroups = document.getElementById("adminCaptureGroups");

  if (!profileModal || !captureModal) {
    return;
  }

  let pendingQueue = [];
  let myCapturesCache = [];
  let adminCapturesCache = [];
  let activeAdminCaptureDept = "all";
  let openCaptureAfterProfileSave = false;
  let unsubscribeMyCaptures = null;
  let unsubscribeAdminCaptures = null;

  /**
   * 현재 로그인된 사용자 정보를 반환합니다.
   * @returns {object | null}
   */
  function getCurrentUser() {
    if (!window.CLAUDE_MASTER_AUTH || typeof window.CLAUDE_MASTER_AUTH.getUser !== "function") {
      return null;
    }
    return window.CLAUDE_MASTER_AUTH.getUser();
  }

  /**
   * 승인된 회원(또는 관리자)인지 확인합니다.
   * @param {object | null} user - 사용자 정보
   * @returns {boolean}
   */
  function isApprovedUser(user) {
    return Boolean(user && (user.isAdmin || user.status === "approved"));
  }

  /**
   * 소속과 부서명이 모두 입력되었는지 확인합니다.
   * @param {object | null} user - 사용자 정보
   * @returns {boolean}
   */
  function hasRequiredOrgDept(user) {
    return Boolean(
      user &&
      String(user.org || "").trim().length > 0 &&
      String(user.dept || "").trim().length > 0
    );
  }

  /**
   * 토스트 알림을 표시합니다.
   * @param {string} msg - 안내 문구
   */
  function showToast(msg) {
    if (window.CLAUDE_MASTER_UI && typeof window.CLAUDE_MASTER_UI.showToast === "function") {
      window.CLAUDE_MASTER_UI.showToast(msg);
    }
  }

  /**
   * 기존 라이트박스로 이미지를 크게 확대해 표시합니다.
   * @param {string} src - 이미지 DataURL 또는 경로
   * @param {string} caption - 캡션 문구
   * @param {HTMLElement | null} triggerEl - 클릭된 요소
   */
  function openImageInLightbox(src, caption, triggerEl) {
    if (window.CLAUDE_MASTER_UI && typeof window.CLAUDE_MASTER_UI.openLightbox === "function") {
      window.CLAUDE_MASTER_UI.openLightbox(src, caption, triggerEl, "150");
    }
  }

  /**
   * 상태 메시지 박스를 갱신합니다.
   * @param {HTMLElement | null} el - 출력 요소
   * @param {string} message - 메시지 내용
   * @param {"info" | "error" | "success"} type - 메시지 유형
   */
  function setStatus(el, message, type) {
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
   * 바이트 크기를 읽기 쉬운 KB/MB 문자열로 변환합니다.
   * @param {number} bytes - 바이트 수
   * @returns {string}
   */
  function formatBytes(bytes) {
    if (!bytes || bytes < 1024) {
      return (bytes || 0) + " B";
    }
    if (bytes < 1024 * 1024) {
      return (bytes / 1024).toFixed(1) + " KB";
    }
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  }

  /**
   * 타임스탬프를 날짜/시각 문자열로 포맷합니다.
   * @param {number} ms - 밀리초 타임스탬프
   * @returns {string}
   */
  function formatDateTime(ms) {
    if (!ms) {
      return "";
    }
    const d = new Date(ms);
    const pad = function pad2(n) { return String(n).padStart(2, "0"); };
    return (
      d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
      " " + pad(d.getHours()) + ":" + pad(d.getMinutes())
    );
  }

  /**
   * 파일명·폴더명에 안전하게 사용할 수 있도록 특수문자를 정리합니다.
   * @param {string} raw - 원본 문자열
   * @returns {string}
   */
  function sanitizePathSegment(raw) {
    return String(raw || "미지정")
      .trim()
      .replace(/[\\/:*?"<>|]/g, "_")
      .replace(/\s+/g, "_")
      .slice(0, 40) || "미지정";
  }

  /**
   * 현재 시각 기반 타임스탬프 파일명 접두사를 생성합니다.
   * @param {number} [ms] - 기준 밀리초
   * @returns {string}
   */
  function buildFileTimestamp(ms) {
    const d = ms ? new Date(ms) : new Date();
    const pad = function pad2(n) { return String(n).padStart(2, "0"); };
    return (
      String(d.getFullYear()) +
      pad(d.getMonth() + 1) +
      pad(d.getDate()) + "_" +
      pad(d.getHours()) +
      pad(d.getMinutes()) +
      pad(d.getSeconds())
    );
  }

  /**
   * 빠른 이동 메뉴의 소속·부서 미입력 안내 배지를 동기화합니다.
   */
  function syncProfileIndicators() {
    const user = getCurrentUser();
    const needsProfile = isApprovedUser(user) && !hasRequiredOrgDept(user);
    if (quickProfileDot) {
      quickProfileDot.hidden = !needsProfile;
    }
    if (quickCaptureBtn) {
      quickCaptureBtn.classList.toggle("is-locked", needsProfile);
    }
    if (user && captureUserDeptBadge && captureUserOrgText) {
      captureUserDeptBadge.textContent = user.dept ? user.dept : "부서 미입력";
      captureUserOrgText.textContent = user.org
        ? user.org + " · " + (user.name || "회원")
        : (user.name || "회원");
    }
  }

  /* ==========================================================================
     1. 회원 정보 수정 모달 (소속 · 부서 선택 + 직접 입력)
     ========================================================================== */

  /**
   * 부서 선택 드롭다운 변경 시 직접 입력 필드를 토글합니다.
   */
  function syncDeptCustomVisibility() {
    if (!profileDeptSelect || !profileDeptCustomField) {
      return;
    }
    const isCustom = profileDeptSelect.value === "__custom__";
    profileDeptCustomField.hidden = !isCustom;
    if (isCustom && profileDeptCustomInput) {
      profileDeptCustomInput.focus();
    }
  }

  /**
   * 회원 정보 수정 모달을 엽니다.
   * @param {boolean} [redirectToCapture] - 저장 후 캡처 모달 자동 열기 여부
   * @param {string} [noticeMessage] - 상단 안내 메시지
   */
  function openProfileModal(redirectToCapture, noticeMessage) {
    const user = getCurrentUser();
    if (!isApprovedUser(user)) {
      showToast("승인된 회원만 정보를 수정할 수 있습니다.");
      return;
    }
    openCaptureAfterProfileSave = Boolean(redirectToCapture);

    if (profileNameInput) {
      profileNameInput.value = user.name || "";
    }
    if (profileOrgInput) {
      profileOrgInput.value = user.org || "";
    }

    const currentDept = String(user.dept || "").trim();
    if (profileDeptSelect) {
      if (!currentDept) {
        profileDeptSelect.value = "";
        if (profileDeptCustomInput) {
          profileDeptCustomInput.value = "";
        }
      } else if (PRESET_DEPTS.includes(currentDept)) {
        profileDeptSelect.value = currentDept;
        if (profileDeptCustomInput) {
          profileDeptCustomInput.value = "";
        }
      } else {
        profileDeptSelect.value = "__custom__";
        if (profileDeptCustomInput) {
          profileDeptCustomInput.value = currentDept;
        }
      }
      syncDeptCustomVisibility();
    }

    setStatus(profileStatusEl, noticeMessage || "", noticeMessage ? "info" : "info");
    profileModal.hidden = false;
    document.body.style.overflow = "hidden";
    if (profileOrgInput && !profileOrgInput.value) {
      profileOrgInput.focus();
    } else if (profileCloseBtn) {
      profileCloseBtn.focus();
    }
  }

  /**
   * 회원 정보 수정 모달을 닫습니다.
   */
  function closeProfileModal() {
    if (profileModal.hidden) {
      return;
    }
    profileModal.hidden = true;
    openCaptureAfterProfileSave = false;
    document.body.style.overflow = "";
  }

  /**
   * 수정된 회원 정보(이름, 소속, 부서명)를 Firestore에 저장합니다.
   * @param {SubmitEvent} event - 폼 제출 이벤트
   */
  async function handleProfileSave(event) {
    event.preventDefault();
    const user = getCurrentUser();
    if (!user || !user.uid) {
      setStatus(profileStatusEl, "로그인 정보를 확인할 수 없습니다. 다시 로그인해 주세요.", "error");
      return;
    }

    const name = profileNameInput ? profileNameInput.value.trim() : "";
    const org = profileOrgInput ? profileOrgInput.value.trim() : "";
    const selectedDept = profileDeptSelect ? profileDeptSelect.value : "";
    const customDept = profileDeptCustomInput ? profileDeptCustomInput.value.trim() : "";
    const dept = selectedDept === "__custom__" ? customDept : selectedDept.trim();

    if (!name) {
      setStatus(profileStatusEl, "이름(성명)을 입력해 주세요.", "error");
      if (profileNameInput) {
        profileNameInput.focus();
      }
      return;
    }
    if (!org) {
      setStatus(profileStatusEl, "소속(기관 또는 학교명)을 반드시 입력해 주세요.", "error");
      if (profileOrgInput) {
        profileOrgInput.focus();
      }
      return;
    }
    if (!dept) {
      setStatus(profileStatusEl, "부서명 / 센터를 선택하거나 직접 입력해 주세요.", "error");
      if (selectedDept === "__custom__" && profileDeptCustomInput) {
        profileDeptCustomInput.focus();
      } else if (profileDeptSelect) {
        profileDeptSelect.focus();
      }
      return;
    }

    if (profileSaveBtn) {
      profileSaveBtn.disabled = true;
    }
    setStatus(profileStatusEl, "회원 정보를 저장하는 중입니다...", "info");

    try {
      const fb = await window.CLAUDE_MASTER_AUTH.ensureFirebase();
      const userRef = fb.fsMod.doc(fb.db, "users", user.uid);
      await fb.fsMod.setDoc(
        userRef,
        {
          name: name,
          org: org,
          dept: dept,
          updatedAt: fb.fsMod.serverTimestamp()
        },
        { merge: true }
      );

      window.CLAUDE_MASTER_AUTH.updateLocalProfile({
        name: name,
        org: org,
        dept: dept
      });

      setStatus(profileStatusEl, "회원 정보가 저장되었습니다. (" + org + " / " + dept + ")", "success");
      showToast("회원 정보가 저장되었습니다.");

      const shouldOpenCapture = openCaptureAfterProfileSave;
      window.setTimeout(function afterProfileSaved() {
        closeProfileModal();
        if (shouldOpenCapture) {
          openCaptureModal();
        }
      }, 650);
    } catch (error) {
      const msg = window.CLAUDE_MASTER_AUTH.formatFirebaseError
        ? window.CLAUDE_MASTER_AUTH.formatFirebaseError(error)
        : "저장 중 오류가 발생했습니다.";
      setStatus(profileStatusEl, msg, "error");
    } finally {
      if (profileSaveBtn) {
        profileSaveBtn.disabled = false;
      }
    }
  }

  /* ==========================================================================
     2. 클라이언트 측 JPEG 이미지 용량 최적화 (Canvas API)
     ========================================================================== */

  /**
   * 이미지 파일/블롭을 리사이즈하고 JPEG(.jpg)로 압축합니다.
   * Firestore 문서 제한(1MB)을 넘지 않도록 자동으로 품질/해상도를 단계 조정합니다.
   * @param {Blob} blob - 원본 이미지 파일 또는 클립보드 이미지
   * @returns {Promise<{ dataUrl: string, sizeBytes: number, origBytes: number, width: number, height: number }>}
   */
  function compressImageToJpeg(blob) {
    return new Promise(function runCompression(resolve, reject) {
      const reader = new FileReader();
      reader.onerror = function onReadErr() {
        reject(new Error("이미지 파일을 읽지 못했습니다."));
      };
      reader.onload = function onReadLoad() {
        const img = new Image();
        img.onerror = function onImgErr() {
          reject(new Error("지원하지 않는 이미지 형식입니다."));
        };
        img.onload = function onImgLoad() {
          const steps = [
            { maxWidth: 1280, quality: 0.74 },
            { maxWidth: 1120, quality: 0.62 },
            { maxWidth: 960, quality: 0.54 }
          ];

          let result = null;
          for (let i = 0; i < steps.length; i += 1) {
            const step = steps[i];
            let targetW = img.naturalWidth || img.width;
            let targetH = img.naturalHeight || img.height;
            if (targetW > step.maxWidth) {
              targetH = Math.round((targetH * step.maxWidth) / targetW);
              targetW = step.maxWidth;
            }

            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, targetW);
            canvas.height = Math.max(1, targetH);
            const ctx = canvas.getContext("2d");
            // PNG 투명 영역이 검은색으로 변하지 않도록 흰색 배경으로 채웁니다.
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

            const dataUrl = canvas.toDataURL("image/jpeg", step.quality);
            const approxBytes = Math.round(((dataUrl.length - "data:image/jpeg;base64,".length) * 3) / 4);

            result = {
              dataUrl: dataUrl,
              sizeBytes: approxBytes,
              origBytes: blob.size || approxBytes,
              width: canvas.width,
              height: canvas.height
            };

            // 약 360KB 이하가 되면 즉시 확정합니다.
            if (approxBytes <= 360 * 1024) {
              break;
            }
          }

          resolve(result);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(blob);
    });
  }

  /* ==========================================================================
     3. 실습 화면 캡처 업로드 모달 (붙여넣기 + 파일 선택 + 횟수 무제한)
     ========================================================================== */

  /**
   * 업로드 대기열 UI를 렌더링합니다.
   */
  function renderPendingQueue() {
    if (!captureQueueWrap || !captureQueueList || !captureQueueCount) {
      return;
    }
    captureQueueCount.textContent = String(pendingQueue.length);
    captureQueueWrap.hidden = pendingQueue.length === 0;
    captureQueueList.textContent = "";

    pendingQueue.forEach(function appendQueueItem(item, index) {
      const card = document.createElement("div");
      card.className = "capture-queue-item";

      const thumb = document.createElement("img");
      thumb.src = item.dataUrl;
      thumb.alt = "업로드 대기 이미지 " + (index + 1);
      thumb.className = "capture-queue-thumb";

      const info = document.createElement("div");
      info.className = "capture-queue-info";

      const nameEl = document.createElement("span");
      nameEl.className = "capture-queue-name";
      nameEl.textContent = item.label;

      const metaEl = document.createElement("span");
      metaEl.className = "capture-queue-meta";
      const ratio = item.origBytes > 0
        ? Math.max(0, Math.round((1 - item.sizeBytes / item.origBytes) * 100))
        : 0;
      metaEl.textContent =
        item.width + "×" + item.height + " · JPG " + formatBytes(item.sizeBytes) +
        (ratio > 0 ? " (" + ratio + "% 경량화)" : "");

      info.appendChild(nameEl);
      info.appendChild(metaEl);

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "capture-queue-remove";
      removeBtn.textContent = "삭제";
      removeBtn.addEventListener("click", function handleRemoveQueue() {
        pendingQueue.splice(index, 1);
        renderPendingQueue();
      });

      card.appendChild(thumb);
      card.appendChild(info);
      card.appendChild(removeBtn);
      captureQueueList.appendChild(card);
    });
  }

  /**
   * 전달받은 이미지 파일 목록을 JPEG로 압축해 대기열에 추가합니다.
   * @param {FileList | Blob[]} files - 추가할 이미지 파일 목록
   */
  async function enqueueImageFiles(files) {
    const imageList = Array.from(files || []).filter(function isImage(f) {
      return f && String(f.type || "").startsWith("image/");
    });

    if (imageList.length === 0) {
      setStatus(captureStatusEl, "이미지 파일(PNG, JPG, WebP 등)만 업로드할 수 있습니다.", "error");
      return;
    }

    setStatus(captureStatusEl, "이미지 용량을 JPG 형식으로 최적화하는 중입니다...", "info");

    try {
      for (let i = 0; i < imageList.length; i += 1) {
        const file = imageList[i];
        const compressed = await compressImageToJpeg(file);
        pendingQueue.push({
          label: file.name ? file.name.replace(/\.[^.]+$/, "") + ".jpg" : "클립보드_캡처_" + (pendingQueue.length + 1) + ".jpg",
          dataUrl: compressed.dataUrl,
          sizeBytes: compressed.sizeBytes,
          origBytes: compressed.origBytes,
          width: compressed.width,
          height: compressed.height
        });
      }
      renderPendingQueue();
      setStatus(captureStatusEl, imageList.length + "장의 이미지가 JPG로 최적화되었습니다. 업로드 버튼을 눌러 저장해 주세요.", "success");
    } catch (error) {
      setStatus(captureStatusEl, error.message || "이미지 처리 중 오류가 발생했습니다.", "error");
    }
  }

  /**
   * 대기열의 모든 최적화된 JPG 이미지를 Firestore에 업로드합니다.
   */
  async function handleUploadQueue() {
    const user = getCurrentUser();
    if (!isApprovedUser(user)) {
      setStatus(captureStatusEl, "승인된 회원만 업로드할 수 있습니다.", "error");
      return;
    }
    if (!hasRequiredOrgDept(user)) {
      closeCaptureModal();
      openProfileModal(true, "캡처 이미지를 업로드하려면 소속과 부서명을 먼저 저장해 주세요.");
      return;
    }
    if (pendingQueue.length === 0) {
      setStatus(captureStatusEl, "업로드할 이미지를 먼저 붙여넣거나 선택해 주세요.", "error");
      return;
    }

    if (captureUploadBtn) {
      captureUploadBtn.disabled = true;
    }
    const memo = captureMemoInput ? captureMemoInput.value.trim() : "";
    const total = pendingQueue.length;
    setStatus(captureStatusEl, "총 " + total + "장의 캡처 이미지를 업로드하는 중입니다...", "info");

    try {
      const fb = await window.CLAUDE_MASTER_AUTH.ensureFirebase();
      const capturesCol = fb.fsMod.collection(fb.db, "captures");
      const safeDept = sanitizePathSegment(user.dept);
      const safeName = sanitizePathSegment(user.name);

      for (let i = 0; i < pendingQueue.length; i += 1) {
        const item = pendingQueue[i];
        const nowMs = Date.now() + i;
        const fileName = buildFileTimestamp(nowMs) + "_" + safeDept + "_" + safeName + ".jpg";

        await fb.fsMod.addDoc(capturesCol, {
          uid: user.uid,
          userName: user.name || "회원",
          userEmail: user.email || "",
          org: user.org,
          dept: user.dept,
          fileName: fileName,
          memo: memo,
          imageDataUrl: item.dataUrl,
          sizeBytes: item.sizeBytes,
          width: item.width,
          height: item.height,
          createdAt: fb.fsMod.serverTimestamp(),
          createdAtMs: nowMs
        });
      }

      pendingQueue = [];
      renderPendingQueue();
      if (captureMemoInput) {
        captureMemoInput.value = "";
      }
      setStatus(captureStatusEl, total + "장의 캡처 이미지가 성공적으로 업로드되었습니다.", "success");
      showToast("캡처 " + total + "장이 업로드되었습니다.");
    } catch (error) {
      const msg = window.CLAUDE_MASTER_AUTH.formatFirebaseError
        ? window.CLAUDE_MASTER_AUTH.formatFirebaseError(error)
        : "업로드 중 오류가 발생했습니다. Firestore 보안 규칙을 확인해 주세요.";
      setStatus(captureStatusEl, msg, "error");
    } finally {
      if (captureUploadBtn) {
        captureUploadBtn.disabled = false;
      }
    }
  }

  /**
   * 내가 업로드한 캡처 목록을 렌더링합니다.
   */
  function renderMyCaptures() {
    if (!captureMineGrid || !captureMineCount) {
      return;
    }
    captureMineCount.textContent = String(myCapturesCache.length);
    captureMineGrid.textContent = "";

    if (myCapturesCache.length === 0) {
      const empty = document.createElement("p");
      empty.className = "capture-empty-msg";
      empty.textContent = "아직 업로드한 캡처가 없습니다.";
      captureMineGrid.appendChild(empty);
      return;
    }

    myCapturesCache.forEach(function appendMineCard(item) {
      const card = document.createElement("div");
      card.className = "capture-card";

      const imgBtn = document.createElement("button");
      imgBtn.type = "button";
      imgBtn.className = "capture-card-thumb-btn";
      imgBtn.addEventListener("click", function handleExpand() {
        const cap = "[" + item.dept + "] " + item.userName + (item.memo ? " — " + item.memo : "");
        openImageInLightbox(item.imageDataUrl, cap, imgBtn);
      });

      const img = document.createElement("img");
      img.src = item.imageDataUrl;
      img.alt = item.memo || item.fileName || "업로드된 캡처";
      img.loading = "lazy";
      imgBtn.appendChild(img);

      const footer = document.createElement("div");
      footer.className = "capture-card-footer";

      const meta = document.createElement("div");
      meta.className = "capture-card-meta";

      const title = document.createElement("strong");
      title.className = "capture-card-title";
      title.textContent = item.memo || item.fileName || "실습 캡처";

      const sub = document.createElement("span");
      sub.className = "capture-card-sub";
      sub.textContent = item.dept + " · " + formatDateTime(item.createdAtMs) + " · " + formatBytes(item.sizeBytes);

      meta.appendChild(title);
      meta.appendChild(sub);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "admin-action-btn is-reject capture-del-btn";
      delBtn.textContent = "삭제";
      delBtn.addEventListener("click", function handleDeleteMine() {
        deleteCaptureDoc(item.id, captureStatusEl);
      });

      footer.appendChild(meta);
      footer.appendChild(delBtn);

      card.appendChild(imgBtn);
      card.appendChild(footer);
      captureMineGrid.appendChild(card);
    });
  }

  /**
   * 본인이 업로드한 캡처 목록을 실시간 구독합니다.
   */
  async function subscribeMyCaptures() {
    if (unsubscribeMyCaptures) {
      unsubscribeMyCaptures();
      unsubscribeMyCaptures = null;
    }
    const user = getCurrentUser();
    if (!user || !user.uid) {
      return;
    }
    try {
      const fb = await window.CLAUDE_MASTER_AUTH.ensureFirebase();
      const q = fb.fsMod.query(
        fb.fsMod.collection(fb.db, "captures"),
        fb.fsMod.where("uid", "==", user.uid)
      );
      unsubscribeMyCaptures = fb.fsMod.onSnapshot(
        q,
        function onSnap(snap) {
          const list = [];
          snap.forEach(function collect(docSnap) {
            list.push(Object.assign({ id: docSnap.id }, docSnap.data()));
          });
          list.sort(function sortDesc(a, b) {
            return (b.createdAtMs || 0) - (a.createdAtMs || 0);
          });
          myCapturesCache = list;
          renderMyCaptures();
        },
        function onErr(error) {
          const msg = window.CLAUDE_MASTER_AUTH.formatFirebaseError
            ? window.CLAUDE_MASTER_AUTH.formatFirebaseError(error)
            : "내 캡처 목록을 불러오지 못했습니다.";
          setStatus(captureStatusEl, msg, "error");
        }
      );
    } catch (error) {
      // 구독 초기화 실패 시 무시
    }
  }

  /**
   * 특정 캡처 문서를 삭제합니다.
   * @param {string} docId - Firestore 문서 ID
   * @param {HTMLElement | null} statusEl - 상태 출력 요소
   */
  async function deleteCaptureDoc(docId, statusEl) {
    if (!docId || !window.confirm("이 캡처 이미지를 삭제하시겠습니까?")) {
      return;
    }
    try {
      const fb = await window.CLAUDE_MASTER_AUTH.ensureFirebase();
      await fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, "captures", docId));
      showToast("캡처 이미지가 삭제되었습니다.");
    } catch (error) {
      const msg = window.CLAUDE_MASTER_AUTH.formatFirebaseError
        ? window.CLAUDE_MASTER_AUTH.formatFirebaseError(error)
        : "삭제 중 오류가 발생했습니다.";
      setStatus(statusEl, msg, "error");
    }
  }

  /**
   * 캡처 업로드 모달을 엽니다. 소속/부서 미입력 시 내 정보 수정 모달로 안내합니다.
   */
  function openCaptureModal() {
    const user = getCurrentUser();
    if (!isApprovedUser(user)) {
      showToast("승인된 회원만 캡처 이미지를 업로드할 수 있습니다.");
      return;
    }
    if (!hasRequiredOrgDept(user)) {
      openProfileModal(
        true,
        "실습 화면 캡처를 업로드하려면 먼저 소속과 부서명을 입력해 주세요. 저장 후 바로 업로드 창으로 이동합니다."
      );
      return;
    }

    syncProfileIndicators();
    setStatus(captureStatusEl, "", "info");
    captureModal.hidden = false;
    document.body.style.overflow = "hidden";
    subscribeMyCaptures();
    if (captureDropzone) {
      captureDropzone.focus();
    }
  }

  /**
   * 캡처 업로드 모달을 닫습니다.
   */
  function closeCaptureModal() {
    if (unsubscribeMyCaptures) {
      unsubscribeMyCaptures();
      unsubscribeMyCaptures = null;
    }
    if (captureModal.hidden) {
      return;
    }
    captureModal.hidden = true;
    document.body.style.overflow = "";
  }

  /* ==========================================================================
     4. 관리자 전용: 부서별 캡처 갤러리 & GitHub images/ ZIP 일괄 다운로드
     ========================================================================== */

  /**
   * 관리자 대시보드 탭(회원 관리 vs 부서별 캡처 갤러리)을 전환합니다.
   * @param {"users" | "captures"} viewName - 활성화할 탭 이름
   */
  function switchAdminView(viewName) {
    const isCaptures = viewName === "captures";
    adminViewTabs.forEach(function updateTab(tab) {
      const active = tab.getAttribute("data-admin-view") === viewName;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    if (adminUsersPanel) {
      adminUsersPanel.hidden = isCaptures;
    }
    if (adminCapturesPanel) {
      adminCapturesPanel.hidden = !isCaptures;
    }
    if (isCaptures) {
      subscribeAdminCaptures();
    }
  }

  /**
   * DataURL(base64)을 Uint8Array 바이너리로 변환합니다.
   * @param {string} dataUrl - base64 DataURL
   * @returns {Uint8Array}
   */
  function dataUrlToUint8Array(dataUrl) {
    const parts = String(dataUrl || "").split(",");
    const base64 = parts.length > 1 ? parts[1] : "";
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  /**
   * 단일 캡처 이미지를 .jpg 파일로 즉시 다운로드합니다.
   * @param {object} item - 캡처 문서 객체
   */
  function downloadSingleJpg(item) {
    const link = document.createElement("a");
    link.href = item.imageDataUrl;
    link.download = item.fileName || "capture.jpg";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  /**
   * CRC32 체크섬을 계산합니다 (표준 ZIP 생성용).
   * @param {Uint8Array} bytes - 입력 바이트 배열
   * @returns {number}
   */
  function computeCrc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) {
      crc ^= bytes[i];
      for (let j = 0; j < 8; j += 1) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  /**
   * 외부 라이브러리 없이 UTF-8 파일명을 지원하는 Store 모드 ZIP Blob을 생성합니다.
   * @param {Array<{ path: string, data: Uint8Array }>} entries - 포함할 파일 목록
   * @returns {Blob}
   */
  function buildZipBlob(entries) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    entries.forEach(function packEntry(entry) {
      const nameBytes = encoder.encode(entry.path);
      const dataBytes = entry.data;
      const crc = computeCrc32(dataBytes);

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8 파일명 플래그
      lv.setUint16(8, 0, true); // Store(무압축: JPEG은 이미 압축 포맷)
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, dataBytes);

      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + dataBytes.length;
    });

    const centralSize = centralParts.reduce(function sumLen(acc, part) {
      return acc + part.length;
    }, 0);

    const endRecord = new Uint8Array(22);
    const ev = new DataView(endRecord.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob(localParts.concat(centralParts, [endRecord]), { type: "application/zip" });
  }

  /**
   * 현재 필터링된(또는 전체) 캡처 이미지를 GitHub images/captures/{부서명}/*.jpg 구조의 ZIP으로 내보냅니다.
   */
  function handleExportZip() {
    const targets = getFilteredAdminCaptures();
    if (targets.length === 0) {
      setStatus(adminCaptureStatusEl, "내보낼 캡처 이미지가 없습니다.", "info");
      return;
    }

    try {
      const usedPaths = new Set();
      const entries = targets.map(function buildEntry(item, idx) {
        const deptFolder = sanitizePathSegment(item.dept || "미지정");
        const baseName = sanitizePathSegment((item.fileName || "capture").replace(/\.jpe?g$/i, ""));
        let filePath = "images/captures/" + deptFolder + "/" + baseName + ".jpg";
        if (usedPaths.has(filePath)) {
          filePath = "images/captures/" + deptFolder + "/" + baseName + "_" + (idx + 1) + ".jpg";
        }
        usedPaths.add(filePath);
        return {
          path: filePath,
          data: dataUrlToUint8Array(item.imageDataUrl)
        };
      });

      const zipBlob = buildZipBlob(entries);
      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "github-images-captures-" + buildFileTimestamp().slice(0, 8) + ".zip";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(function revoke() { URL.revokeObjectURL(url); }, 3000);

      setStatus(
        adminCaptureStatusEl,
        "총 " + entries.length + "장의 JPG 이미지를 ZIP으로 내려받았습니다. 프로젝트 루트에 압축 해제 후 GitHub에 커밋해 주세요.",
        "success"
      );
      showToast("GitHub images/용 ZIP 다운로드가 완료되었습니다.");
    } catch (error) {
      setStatus(adminCaptureStatusEl, "ZIP 생성 중 오류가 발생했습니다.", "error");
    }
  }

  /**
   * 현재 선택된 부서 필터와 검색어로 관리자 캡처 목록을 필터링합니다.
   * @returns {object[]}
   */
  function getFilteredAdminCaptures() {
    const keyword = adminCaptureSearchInput ? adminCaptureSearchInput.value.trim().toLowerCase() : "";
    return adminCapturesCache.filter(function matchItem(item) {
      const dept = item.dept || "부서 미지정";
      if (activeAdminCaptureDept !== "all" && dept !== activeAdminCaptureDept) {
        return false;
      }
      if (!keyword) {
        return true;
      }
      const haystack = [dept, item.org, item.userName, item.userEmail, item.memo, item.fileName]
        .join(" ")
        .toLowerCase();
      return haystack.includes(keyword);
    });
  }

  /**
   * 관리자 대시보드의 부서별 필터 칩과 부서별 그룹 갤러리를 렌더링합니다.
   */
  function renderAdminCaptureGallery() {
    if (!adminCaptureGroups || !adminCaptureDeptChips) {
      return;
    }

    if (adminCaptureCountBadge) {
      adminCaptureCountBadge.textContent = String(adminCapturesCache.length);
    }

    // 부서별 건수 집계
    const deptCounts = {};
    adminCapturesCache.forEach(function countDept(item) {
      const dept = item.dept || "부서 미지정";
      deptCounts[dept] = (deptCounts[dept] || 0) + 1;
    });
    const sortedDepts = Object.keys(deptCounts).sort(function compareKo(a, b) {
      return a.localeCompare(b, "ko");
    });

    if (activeAdminCaptureDept !== "all" && !deptCounts[activeAdminCaptureDept]) {
      activeAdminCaptureDept = "all";
    }

    // 부서 필터 칩 렌더링
    adminCaptureDeptChips.textContent = "";
    const allChip = document.createElement("button");
    allChip.type = "button";
    allChip.className = "admin-filter-btn" + (activeAdminCaptureDept === "all" ? " is-active" : "");
    allChip.textContent = "전체 (" + adminCapturesCache.length + ")";
    allChip.addEventListener("click", function selectAll() {
      activeAdminCaptureDept = "all";
      renderAdminCaptureGallery();
    });
    adminCaptureDeptChips.appendChild(allChip);

    sortedDepts.forEach(function appendChip(dept) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "admin-filter-btn" + (activeAdminCaptureDept === dept ? " is-active" : "");
      chip.textContent = dept + " (" + deptCounts[dept] + ")";
      chip.addEventListener("click", function selectDept() {
        activeAdminCaptureDept = dept;
        renderAdminCaptureGallery();
      });
      adminCaptureDeptChips.appendChild(chip);
    });

    // 필터된 항목을 부서별로 그룹핑
    const filtered = getFilteredAdminCaptures();
    adminCaptureGroups.textContent = "";

    if (filtered.length === 0) {
      const empty = document.createElement("p");
      empty.className = "capture-empty-msg";
      empty.textContent = "조건에 해당하는 캡처 이미지가 없습니다.";
      adminCaptureGroups.appendChild(empty);
      return;
    }

    const grouped = {};
    filtered.forEach(function groupItem(item) {
      const dept = item.dept || "부서 미지정";
      if (!grouped[dept]) {
        grouped[dept] = [];
      }
      grouped[dept].push(item);
    });

    Object.keys(grouped)
      .sort(function compareDept(a, b) { return a.localeCompare(b, "ko"); })
      .forEach(function renderGroup(dept) {
        const items = grouped[dept];
        const section = document.createElement("section");
        section.className = "capture-dept-section";

        const header = document.createElement("div");
        header.className = "capture-dept-header";

        const heading = document.createElement("h3");
        heading.className = "capture-dept-title";
        heading.textContent = dept;

        const countBadge = document.createElement("span");
        countBadge.className = "capture-dept-count";
        countBadge.textContent = items.length + "장";

        header.appendChild(heading);
        header.appendChild(countBadge);

        const grid = document.createElement("div");
        grid.className = "capture-gallery-grid";

        items.forEach(function renderCard(item) {
          const card = document.createElement("div");
          card.className = "capture-card";

          const imgBtn = document.createElement("button");
          imgBtn.type = "button";
          imgBtn.className = "capture-card-thumb-btn";
          imgBtn.addEventListener("click", function expandAdminImg() {
            const cap =
              "[" + dept + "] " + (item.org ? item.org + " · " : "") +
              (item.userName || "회원") + (item.memo ? " — " + item.memo : "");
            openImageInLightbox(item.imageDataUrl, cap, imgBtn);
          });

          const img = document.createElement("img");
          img.src = item.imageDataUrl;
          img.alt = dept + " " + (item.userName || "") + " 캡처";
          img.loading = "lazy";
          imgBtn.appendChild(img);

          const body = document.createElement("div");
          body.className = "capture-card-body";

          const author = document.createElement("div");
          author.className = "capture-card-author";
          author.textContent = (item.userName || "회원") + (item.org ? " (" + item.org + ")" : "");

          if (item.memo) {
            const memoEl = document.createElement("p");
            memoEl.className = "capture-card-memo";
            memoEl.textContent = item.memo;
            body.appendChild(author);
            body.appendChild(memoEl);
          } else {
            body.appendChild(author);
          }

          const sub = document.createElement("span");
          sub.className = "capture-card-sub";
          sub.textContent = formatDateTime(item.createdAtMs) + " · JPG " + formatBytes(item.sizeBytes);
          body.appendChild(sub);

          const actions = document.createElement("div");
          actions.className = "capture-card-actions";

          const dlBtn = document.createElement("button");
          dlBtn.type = "button";
          dlBtn.className = "admin-action-btn is-pending";
          dlBtn.textContent = "JPG 저장";
          dlBtn.addEventListener("click", function handleDl() {
            downloadSingleJpg(item);
          });

          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "admin-action-btn is-reject";
          delBtn.textContent = "삭제";
          delBtn.addEventListener("click", function handleDel() {
            deleteCaptureDoc(item.id, adminCaptureStatusEl);
          });

          actions.appendChild(dlBtn);
          actions.appendChild(delBtn);

          card.appendChild(imgBtn);
          card.appendChild(body);
          card.appendChild(actions);
          grid.appendChild(card);
        });

        section.appendChild(header);
        section.appendChild(grid);
        adminCaptureGroups.appendChild(section);
      });
  }

  /**
   * 관리자 계정일 때 전체 캡처 목록을 실시간 구독합니다.
   */
  async function subscribeAdminCaptures() {
    const user = getCurrentUser();
    if (!user || !user.isAdmin) {
      return;
    }
    if (unsubscribeAdminCaptures) {
      unsubscribeAdminCaptures();
      unsubscribeAdminCaptures = null;
    }

    setStatus(adminCaptureStatusEl, "", "info");
    try {
      const fb = await window.CLAUDE_MASTER_AUTH.ensureFirebase();
      const colRef = fb.fsMod.collection(fb.db, "captures");
      unsubscribeAdminCaptures = fb.fsMod.onSnapshot(
        colRef,
        function onAdminCapturesSnap(snap) {
          const list = [];
          snap.forEach(function collect(docSnap) {
            list.push(Object.assign({ id: docSnap.id }, docSnap.data()));
          });
          list.sort(function sortDesc(a, b) {
            return (b.createdAtMs || 0) - (a.createdAtMs || 0);
          });
          adminCapturesCache = list;
          renderAdminCaptureGallery();
        },
        function onAdminCapturesErr(error) {
          const msg = window.CLAUDE_MASTER_AUTH.formatFirebaseError
            ? window.CLAUDE_MASTER_AUTH.formatFirebaseError(error)
            : "부서별 캡처 목록을 불러오지 못했습니다. Firestore 보안 규칙을 확인해 주세요.";
          setStatus(adminCaptureStatusEl, msg, "error");
        }
      );
    } catch (error) {
      setStatus(adminCaptureStatusEl, "캡처 목록 연결 중 오류가 발생했습니다.", "error");
    }
  }

  /* ==========================================================================
     5. 이벤트 바인딩
     ========================================================================== */

  window.addEventListener("claude-auth-state-change", function handleAuthStateChange() {
    syncProfileIndicators();
  });

  if (openProfileModalBtn) {
    openProfileModalBtn.addEventListener("click", function handleHeaderProfileClick() {
      openProfileModal(false);
    });
  }

  if (quickProfileBtn) {
    quickProfileBtn.addEventListener("click", function handleQuickProfileClick() {
      openProfileModal(false);
    });
  }

  if (profileCloseBtn) {
    profileCloseBtn.addEventListener("click", closeProfileModal);
  }

  profileModal.addEventListener("click", function handleProfileBackdrop(event) {
    if (event.target.hasAttribute("data-profile-close")) {
      closeProfileModal();
    }
  });

  if (profileDeptSelect) {
    profileDeptSelect.addEventListener("change", syncDeptCustomVisibility);
  }

  if (profileForm) {
    profileForm.addEventListener("submit", handleProfileSave);
  }

  if (quickCaptureBtn) {
    quickCaptureBtn.addEventListener("click", openCaptureModal);
  }

  if (captureCloseBtn) {
    captureCloseBtn.addEventListener("click", closeCaptureModal);
  }

  captureModal.addEventListener("click", function handleCaptureBackdrop(event) {
    if (event.target.hasAttribute("data-capture-close")) {
      closeCaptureModal();
    }
  });

  if (captureEditProfileBtn) {
    captureEditProfileBtn.addEventListener("click", function handleEditFromCapture() {
      closeCaptureModal();
      openProfileModal(true);
    });
  }

  if (captureBrowseBtn && captureFileInput) {
    captureBrowseBtn.addEventListener("click", function handleBrowseClick(event) {
      event.stopPropagation();
      captureFileInput.click();
    });
  }

  if (captureDropzone && captureFileInput) {
    captureDropzone.addEventListener("click", function handleDropzoneClick(event) {
      if (event.target === captureBrowseBtn) {
        return;
      }
      captureDropzone.focus();
    });

    captureDropzone.addEventListener("dragover", function handleDragOver(event) {
      event.preventDefault();
      captureDropzone.classList.add("is-dragover");
    });

    captureDropzone.addEventListener("dragleave", function handleDragLeave() {
      captureDropzone.classList.remove("is-dragover");
    });

    captureDropzone.addEventListener("drop", function handleDrop(event) {
      event.preventDefault();
      captureDropzone.classList.remove("is-dragover");
      if (event.dataTransfer && event.dataTransfer.files) {
        enqueueImageFiles(event.dataTransfer.files);
      }
    });
  }

  if (captureFileInput) {
    captureFileInput.addEventListener("change", function handleFileChange() {
      if (captureFileInput.files && captureFileInput.files.length > 0) {
        enqueueImageFiles(captureFileInput.files);
        captureFileInput.value = "";
      }
    });
  }

  // 캡처 모달이 열려 있을 때 Ctrl+V 붙여넣기 즉시 감지
  document.addEventListener("paste", function handleDocumentPaste(event) {
    if (captureModal.hidden) {
      return;
    }
    const items = event.clipboardData && event.clipboardData.items
      ? Array.from(event.clipboardData.items)
      : [];
    const imageFiles = items
      .filter(function isImgItem(it) { return it.type && it.type.startsWith("image/"); })
      .map(function toFile(it) { return it.getAsFile(); })
      .filter(Boolean);

    if (imageFiles.length > 0) {
      event.preventDefault();
      enqueueImageFiles(imageFiles);
    }
  });

  if (captureClearQueueBtn) {
    captureClearQueueBtn.addEventListener("click", function handleClearQueue() {
      pendingQueue = [];
      renderPendingQueue();
      setStatus(captureStatusEl, "", "info");
    });
  }

  if (captureUploadBtn) {
    captureUploadBtn.addEventListener("click", handleUploadQueue);
  }

  // 관리자 대시보드 탭 및 캡처 갤러리 이벤트
  adminViewTabs.forEach(function bindAdminTab(tab) {
    tab.addEventListener("click", function handleAdminTabClick() {
      const targetView = tab.getAttribute("data-admin-view") || "users";
      switchAdminView(targetView);
    });
  });

  if (openAdminBtn) {
    openAdminBtn.addEventListener("click", function handleAdminOpen() {
      subscribeAdminCaptures();
    });
  }

  if (adminRefreshBtn) {
    adminRefreshBtn.addEventListener("click", function handleAdminRefresh() {
      subscribeAdminCaptures();
    });
  }

  if (adminCaptureSearchInput) {
    adminCaptureSearchInput.addEventListener("input", renderAdminCaptureGallery);
  }

  if (adminExportZipBtn) {
    adminExportZipBtn.addEventListener("click", handleExportZip);
  }

  // ESC 키로 프로필/캡처 모달 닫기 (라이트박스가 열려있지 않을 때)
  document.addEventListener("keydown", function handleEscapeClose(event) {
    if (event.key !== "Escape") {
      return;
    }
    const lightboxEl = document.getElementById("lightbox");
    if (lightboxEl && !lightboxEl.hidden) {
      return;
    }
    if (!profileModal.hidden) {
      closeProfileModal();
    } else if (!captureModal.hidden) {
      closeCaptureModal();
    }
  });

  syncProfileIndicators();
})();
