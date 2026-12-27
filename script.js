/**
 * CLAUDE MASTER 과정 인터랙티브 교안 스크립트
 * - 3개 과정 탭 전환 및 키보드 내비게이션
 * - 현재 활성 탭 기준 좌측 목차(TOC) 동적 생성 및 스크롤 추적
 * - 이미지 클릭 확대 라이트박스 (150% 줌 토글, ESC 닫기)
 * - 프롬프트·명령어 원클릭 복사 (file:// 환경 폴백 포함)
 * - 다크/라이트 테마 전환 및 저장
 */

(function initClaudeMasterWorkbook() {
  "use strict";

  const STORAGE_KEY_THEME = "claude-master-theme-v2";
  const DEFAULT_TAB_ID = "claude-ai";

  const tabButtons = Array.from(document.querySelectorAll(".tab-btn"));
  const tabPanels = Array.from(document.querySelectorAll(".tab-panel"));
  const tocNav = document.getElementById("tocNav");
  const themeToggleBtn = document.getElementById("themeToggle");
  const toastEl = document.getElementById("toast");

  const lightboxEl = document.getElementById("lightbox");
  const lightboxDialog = lightboxEl ? lightboxEl.querySelector(".lightbox-dialog") : null;
  const lightboxImage = document.getElementById("lightboxImage");
  const lightboxCaption = document.getElementById("lightboxCaption");
  const lightboxStage = document.getElementById("lightboxStage");
  const lightboxZoomBtn = document.getElementById("lightboxZoomBtn");
  const lightboxCloseBtn = document.getElementById("lightboxCloseBtn");

  let activeObserver = null;
  let lastFocusedTrigger = null;
  let activeLightboxZoomMode = "150";
  let toastTimer = null;

  /**
   * 화면 하단에 짧은 알림 토스트를 표시합니다.
   * @param {string} message - 사용자에게 안내할 메시지
   */
  function showToast(message) {
    if (!toastEl) {
      return;
    }
    toastEl.textContent = message;
    toastEl.hidden = false;

    if (toastTimer) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(function hideToast() {
      toastEl.hidden = true;
    }, 2200);
  }

  /**
   * 다크/라이트 테마를 적용하고 버튼 라벨을 갱신합니다.
   * @param {"dark" | "light"} theme - 적용할 테마 이름
   * @param {boolean} shouldPersist - 로컬 스토리지에 저장할지 여부
   */
  function applyTheme(theme, shouldPersist) {
    const resolvedTheme = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", resolvedTheme);

    if (themeToggleBtn) {
      const labelEl = themeToggleBtn.querySelector(".theme-label");
      if (labelEl) {
        labelEl.textContent = resolvedTheme === "dark" ? "라이트 모드" : "다크 모드";
      }
    }

    if (shouldPersist) {
      try {
        window.localStorage.setItem(STORAGE_KEY_THEME, resolvedTheme);
      } catch (error) {
        // 로컬 스토리지가 제한된 환경에서는 저장을 건너뜁니다.
      }
    }
  }

  /**
   * 초기 테마를 불러와 적용합니다. (기본값: 라이트 모드)
   */
  function initTheme() {
    let savedTheme = "light";
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY_THEME);
      if (stored === "light" || stored === "dark") {
        savedTheme = stored;
      }
    } catch (error) {
      savedTheme = "light";
    }
    applyTheme(savedTheme, false);

    if (themeToggleBtn) {
      themeToggleBtn.addEventListener("click", function handleThemeToggle() {
        const current = document.documentElement.getAttribute("data-theme");
        applyTheme(current === "dark" ? "light" : "dark", true);
      });
    }
  }

  /**
   * 현재 활성화된 탭 패널의 섹션 제목을 수집해 좌측 목차를 갱신합니다.
   * @param {HTMLElement} activePanel - 현재 표시 중인 탭 패널 요소
   */
  function buildTocForPanel(activePanel) {
    if (!tocNav || !activePanel) {
      return;
    }

    if (activeObserver) {
      activeObserver.disconnect();
      activeObserver = null;
    }

    tocNav.innerHTML = "";
    const sections = Array.from(activePanel.querySelectorAll(".lesson-section")).filter(function isVisible(sec) {
      return !sec.hidden;
    });
    const tocLinks = [];

    sections.forEach(function createTocItem(section, index) {
      const heading = section.querySelector(".section-heading");
      if (!heading || !section.id) {
        return;
      }

      const link = document.createElement("a");
      link.className = index === 0 ? "toc-link is-active" : "toc-link";
      link.href = "#" + section.id;
      link.textContent = (section.dataset.tocTitle || heading.textContent).trim();
      tocNav.appendChild(link);
      tocLinks.push({ id: section.id, link: link });
    });

    if ("IntersectionObserver" in window && sections.length > 0) {
      activeObserver = new IntersectionObserver(
        function handleIntersect(entries) {
          entries.forEach(function checkEntry(entry) {
            if (!entry.isIntersecting) {
              return;
            }
            tocLinks.forEach(function updateActiveLink(item) {
              item.link.classList.toggle("is-active", item.id === entry.target.id);
            });
          });
        },
        {
          rootMargin: "-90px 0px -65% 0px",
          threshold: 0
        }
      );

      sections.forEach(function observeSection(section) {
        activeObserver.observe(section);
      });
    }
  }

  /**
   * Claude Desktop App 과정 접근 가능 여부를 확인합니다.
   * @returns {boolean} 승인된 회원 또는 관리자 여부
   */
  function canAccessDesktopTab() {
    if (window.CLAUDE_MASTER_ACCESS && typeof window.CLAUDE_MASTER_ACCESS.canAccessDesktop === "function") {
      return window.CLAUDE_MASTER_ACCESS.canAccessDesktop();
    }
    return false;
  }

  /**
   * Claude Desktop App / ClaudeCode CLI 과정 탭 및 Claude.AI 과정 2~4 섹션의 접근 제한 상태를 동기화합니다.
   */
  function syncDesktopTabLockState() {
    const unlocked = canAccessDesktopTab();
    const desktopTabBtn = document.getElementById("tab-claude-desktop");
    const cliTabBtn = document.getElementById("tab-claude-cli");
    const aiJumpBtn = document.querySelector('[data-jump-tab="claude-ai"]');
    const desktopJumpBtn = document.querySelector('[data-jump-tab="claude-desktop"]');
    const cliJumpBtn = document.querySelector('[data-jump-tab="claude-cli"]');
    const restrictedSections = Array.from(document.querySelectorAll("[data-requires-approval]"));
    const aiGateCard = document.getElementById("aiCourseGateCard");

    restrictedSections.forEach(function toggleSection(sec) {
      sec.hidden = !unlocked;
    });

    if (aiGateCard) {
      aiGateCard.hidden = unlocked;
    }

    if (desktopTabBtn) {
      desktopTabBtn.classList.toggle("is-locked", !unlocked);
      desktopTabBtn.title = unlocked
        ? "Claude Desktop App 과정 보기"
        : "승인된 회원만 접근할 수 있습니다. 로그인 또는 관리자 승인을 기다려 주세요.";
    }
    if (cliTabBtn) {
      cliTabBtn.classList.toggle("is-locked", !unlocked);
      cliTabBtn.title = unlocked
        ? "ClaudeCode CLI 과정 보기"
        : "승인된 회원만 접근할 수 있습니다. 로그인 또는 관리자 승인을 기다려 주세요.";
    }
    if (aiJumpBtn) {
      aiJumpBtn.classList.toggle("is-partial-locked", !unlocked);
    }
    if (desktopJumpBtn) {
      desktopJumpBtn.classList.toggle("is-locked", !unlocked);
    }
    if (cliJumpBtn) {
      cliJumpBtn.classList.toggle("is-locked", !unlocked);
    }

    // 접근 권한이 회수된 경우(로그아웃·반려 등) 열려 있던 승인 전용 탭에서 기본 탭으로 복귀
    const isRestrictedActive =
      (desktopTabBtn && desktopTabBtn.classList.contains("is-active")) ||
      (cliTabBtn && cliTabBtn.classList.contains("is-active"));
    if (!unlocked && isRestrictedActive) {
      activateTab(DEFAULT_TAB_ID, false);
      window.history.replaceState(null, "", "#" + DEFAULT_TAB_ID);
      return;
    }

    // 현재 활성화된 탭의 좌측 목차도 공개된 섹션 기준으로 즉시 갱신
    const activePanel = tabPanels.find(function isActivePanel(p) {
      return !p.hidden;
    });
    if (activePanel) {
      buildTocForPanel(activePanel);
    }
  }

  /**
   * 지정한 ID의 과정 탭을 활성화합니다.
   * @param {string} tabId - 활성화할 탭의 data-tab 값
   * @param {boolean} shouldScrollTop - 전환 시 본문 상단으로 스크롤할지 여부
   * @param {HTMLElement | null} triggerEl - 클릭한 트리거 요소
   */
  function activateTab(tabId, shouldScrollTop, triggerEl) {
    const isRestrictedTab = tabId === "claude-desktop" || tabId === "claude-cli";
    if (isRestrictedTab && !canAccessDesktopTab()) {
      const courseName = tabId === "claude-cli" ? "ClaudeCode CLI 과정" : "Claude Desktop App 과정";
      showToast("승인된 회원만 '" + courseName + "'에 접근할 수 있습니다.");
      if (window.CLAUDE_MASTER_ACCESS && typeof window.CLAUDE_MASTER_ACCESS.requestDesktopAccess === "function") {
        window.CLAUDE_MASTER_ACCESS.requestDesktopAccess(triggerEl || null);
      }
      return false;
    }

    let targetPanel = null;

    tabButtons.forEach(function updateButton(btn) {
      const isMatch = btn.dataset.tab === tabId;
      btn.classList.toggle("is-active", isMatch);
      btn.setAttribute("aria-selected", String(isMatch));
      btn.setAttribute("tabindex", isMatch ? "0" : "-1");
    });

    tabPanels.forEach(function updatePanel(panel) {
      const isMatch = panel.dataset.panel === tabId;
      panel.hidden = !isMatch;
      panel.classList.toggle("is-active", isMatch);
      if (isMatch) {
        targetPanel = panel;
      }
    });

    if (targetPanel) {
      buildTocForPanel(targetPanel);
    }

    const desktopFlowCard = document.getElementById("desktopFlowCard");
    if (desktopFlowCard) {
      desktopFlowCard.hidden = tabId !== "claude-desktop";
    }

    const sidebarNoticeBox = document.getElementById("sidebarNoticeBox");
    const noticeToggleBtn = document.getElementById("noticeToggleBtn");
    if (sidebarNoticeBox && noticeToggleBtn) {
      const isDesktopTab = tabId === "claude-desktop";
      noticeToggleBtn.hidden = !isDesktopTab;
      sidebarNoticeBox.classList.toggle("is-compact", isDesktopTab);
      noticeToggleBtn.setAttribute("aria-expanded", isDesktopTab ? "false" : "true");
      noticeToggleBtn.textContent = "더보기 ▾";
    }

    if (shouldScrollTop) {
      const mainEl = document.getElementById("main-content");
      if (mainEl) {
        mainEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    return true;
  }

  /**
   * 탭 클릭 및 키보드 좌우 화살표 이동을 바인딩합니다.
   */
  function initTabs() {
    const enabledTabButtons = tabButtons.filter(function isEnabled(btn) {
      return !btn.disabled;
    });

    enabledTabButtons.forEach(function bindTabButton(btn, index) {
      btn.addEventListener("click", function handleTabClick() {
        const targetId = btn.dataset.tab;
        if (targetId && activateTab(targetId, true, btn)) {
          window.history.replaceState(null, "", "#" + targetId);
        }
      });

      btn.addEventListener("keydown", function handleTabKeydown(event) {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") {
          return;
        }
        event.preventDefault();
        const direction = event.key === "ArrowRight" ? 1 : -1;
        const nextIndex = (index + direction + enabledTabButtons.length) % enabledTabButtons.length;
        const nextBtn = enabledTabButtons[nextIndex];
        nextBtn.focus();
        activateTab(nextBtn.dataset.tab, false, nextBtn);
      });
    });

    const hashId = window.location.hash.replace("#", "");
    const validTabIds = enabledTabButtons.map(function getTabId(btn) {
      return btn.dataset.tab;
    });

    const jumpButtons = Array.from(document.querySelectorAll("[data-jump-tab]"));
    jumpButtons.forEach(function bindJumpButton(jumpBtn) {
      jumpBtn.addEventListener("click", function handleJumpClick() {
        const targetId = jumpBtn.getAttribute("data-jump-tab");
        if (targetId && validTabIds.includes(targetId) && activateTab(targetId, true, jumpBtn)) {
          window.history.replaceState(null, "", "#" + targetId);
        }
      });
    });

    const aiGateAuthBtn = document.getElementById("aiGateAuthBtn");
    if (aiGateAuthBtn) {
      aiGateAuthBtn.addEventListener("click", function handleGateAuthClick() {
        if (window.CLAUDE_MASTER_ACCESS && typeof window.CLAUDE_MASTER_ACCESS.requestDesktopAccess === "function") {
          window.CLAUDE_MASTER_ACCESS.requestDesktopAccess(aiGateAuthBtn);
        }
      });
    }

    syncDesktopTabLockState();
    window.addEventListener("claude-auth-access-change", syncDesktopTabLockState);

    const initialTab =
      validTabIds.includes(hashId) && ((hashId !== "claude-desktop" && hashId !== "claude-cli") || canAccessDesktopTab())
        ? hashId
        : DEFAULT_TAB_ID;
    activateTab(initialTab, false);
  }

  /**
   * 텍스트를 클립보드에 복사합니다. (보안 컨텍스트 미지원 시 폴백 사용)
   * @param {string} text - 복사할 문자열
   * @returns {Promise<boolean>} 복사 성공 여부
   */
  async function copyTextToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (error) {
        // 폴백 방식으로 재시도합니다.
      }
    }

    try {
      const tempArea = document.createElement("textarea");
      tempArea.value = text;
      tempArea.setAttribute("readonly", "");
      tempArea.style.position = "fixed";
      tempArea.style.left = "-9999px";
      document.body.appendChild(tempArea);
      tempArea.select();
      const succeeded = document.execCommand("copy");
      document.body.removeChild(tempArea);
      return succeeded;
    } catch (error) {
      return false;
    }
  }

  /**
   * 코드 및 프롬프트 블록의 복사 버튼을 초기화합니다.
   */
  function initCopyButtons() {
    const copyButtons = Array.from(document.querySelectorAll(".copy-btn"));

    copyButtons.forEach(function bindCopyButton(btn) {
      btn.addEventListener("click", async function handleCopyClick() {
        const targetId = btn.dataset.copyTarget;
        const targetEl = targetId ? document.getElementById(targetId) : null;
        if (!targetEl) {
          return;
        }

        const textToCopy = targetEl.textContent.trim();
        const copied = await copyTextToClipboard(textToCopy);

        if (copied) {
          btn.textContent = "복사됨";
          btn.classList.add("is-copied");
          showToast("클립보드에 복사되었습니다.");

          window.setTimeout(function resetCopyBtn() {
            btn.textContent = "복사";
            btn.classList.remove("is-copied");
          }, 1800);
        } else {
          showToast("복사에 실패했습니다. 텍스트를 직접 선택해 주세요.");
        }
      });
    });
  }

  /**
   * 라이트박스 줌 상태를 설정합니다.
   * @param {boolean} isZoomed - 확대 적용 여부
   */
  function setLightboxZoom(isZoomed) {
    if (!lightboxStage || !lightboxZoomBtn) {
      return;
    }
    const isOriginalZoom = activeLightboxZoomMode === "100";
    lightboxStage.classList.toggle("is-zoomed", isZoomed && !isOriginalZoom);
    lightboxStage.classList.toggle("is-zoomed-100", isZoomed && isOriginalZoom);
    if (lightboxDialog) {
      lightboxDialog.classList.toggle("is-expanded", isZoomed && isOriginalZoom);
    }
    lightboxZoomBtn.setAttribute("aria-pressed", String(isZoomed));
    lightboxZoomBtn.textContent = isZoomed
      ? "화면에 맞춤"
      : (isOriginalZoom ? "확대 (100%)" : "확대 (150%)");
  }

  /**
   * 라이트박스 모달을 열어 이미지를 확대 표시합니다.
   * @param {string} src - 이미지 경로
   * @param {string} caption - 이미지 설명 캡션
   * @param {HTMLElement} triggerEl - 모달을 연 트리거 버튼
   * @param {string} zoomMode - 확대 배율 모드 ("100" 또는 "150")
   */
  function openLightbox(src, caption, triggerEl, zoomMode) {
    if (!lightboxEl || !lightboxImage || !lightboxCaption) {
      return;
    }
    lastFocusedTrigger = triggerEl || null;
    activeLightboxZoomMode = zoomMode === "100" ? "100" : "150";
    if (lightboxDialog) {
      lightboxDialog.classList.toggle("is-compact", activeLightboxZoomMode === "100");
      lightboxDialog.classList.remove("is-expanded");
    }
    lightboxImage.src = src;
    lightboxImage.alt = caption || "확대 이미지";
    lightboxCaption.textContent = caption || "";
    setLightboxZoom(false);

    lightboxEl.hidden = false;
    document.body.style.overflow = "hidden";

    if (lightboxCloseBtn) {
      lightboxCloseBtn.focus();
    }
  }

  /**
   * 라이트박스 모달을 닫고 포커스를 원래 트리거로 복원합니다.
   */
  function closeLightbox() {
    if (!lightboxEl || lightboxEl.hidden) {
      return;
    }
    lightboxEl.hidden = true;
    lightboxImage.src = "";
    const adminModalEl = document.getElementById("adminModal");
    const captureModalEl = document.getElementById("captureModal");
    const hasOpenModal =
      (adminModalEl && !adminModalEl.hidden) ||
      (captureModalEl && !captureModalEl.hidden);
    if (!hasOpenModal) {
      document.body.style.overflow = "";
    }
    setLightboxZoom(false);

    if (lastFocusedTrigger && typeof lastFocusedTrigger.focus === "function") {
      lastFocusedTrigger.focus();
    }
  }

  /**
   * 모든 확대 가능 이미지 트리거와 라이트박스 컨트롤을 초기화합니다.
   */
  function initLightbox() {
    const triggers = Array.from(document.querySelectorAll("[data-lightbox-src]"));

    triggers.forEach(function bindTrigger(trigger) {
      trigger.addEventListener("click", function handleImageClick() {
        const src = trigger.getAttribute("data-lightbox-src");
        const caption = trigger.getAttribute("data-lightbox-caption") || "";
        const zoomMode = trigger.getAttribute("data-lightbox-zoom") || "150";
        if (src) {
          openLightbox(src, caption, trigger, zoomMode);
        }
      });
    });

    if (lightboxCloseBtn) {
      lightboxCloseBtn.addEventListener("click", closeLightbox);
    }

    if (lightboxZoomBtn) {
      lightboxZoomBtn.addEventListener("click", function handleZoomToggle() {
        const currentlyZoomed =
          lightboxStage.classList.contains("is-zoomed") ||
          lightboxStage.classList.contains("is-zoomed-100");
        setLightboxZoom(!currentlyZoomed);
      });
    }

    if (lightboxEl) {
      lightboxEl.addEventListener("click", function handleBackdropClick(event) {
        if (event.target.hasAttribute("data-lightbox-close")) {
          closeLightbox();
        }
      });
    }

    document.addEventListener("keydown", function handleGlobalKeydown(event) {
      if (event.key === "Escape" && lightboxEl && !lightboxEl.hidden) {
        closeLightbox();
      }
    });
  }

  /**
   * 작업 보고서 팝업 모달창 열기·닫기 및 iframe 임베드 상태를 초기화합니다.
   */
  function initReportModal() {
    if (window.self !== window.top && document.body.classList.contains("report-page")) {
      document.body.classList.add("is-embedded");
    }

    const closePopupBtn = document.getElementById("closePopupBtn");
    if (closePopupBtn) {
      closePopupBtn.addEventListener("click", function handlePopupClose() {
        window.close();
      });
    }

    const modalEl = document.getElementById("reportModal");
    const modalFrame = document.getElementById("reportModalFrame");
    const modalTitleEl = document.getElementById("reportModalTitle");
    const modalExternalLink = modalEl ? modalEl.querySelector(".report-modal-external") : null;
    const modalCloseBtn = document.getElementById("reportModalCloseBtn");
    const triggers = Array.from(document.querySelectorAll("[data-report-modal-src]"));

    if (!modalEl || !modalFrame || triggers.length === 0) {
      return;
    }

    let lastModalTrigger = null;

    function openReportModal(src, title, triggerEl) {
      lastModalTrigger = triggerEl || null;
      if (modalTitleEl && title) {
        modalTitleEl.textContent = title;
      }
      if (modalExternalLink) {
        modalExternalLink.setAttribute("href", src);
      }
      const separator = src.includes("?") ? "&" : "?";
      modalFrame.setAttribute("src", src + separator + "v=" + Date.now());
      modalEl.hidden = false;
      document.body.style.overflow = "hidden";
      if (modalCloseBtn) {
        modalCloseBtn.focus();
      }
    }

    function closeReportModal() {
      if (modalEl.hidden) {
        return;
      }
      modalEl.hidden = true;
      document.body.style.overflow = "";
      if (lastModalTrigger && typeof lastModalTrigger.focus === "function") {
        lastModalTrigger.focus();
      }
    }

    triggers.forEach(function bindReportTrigger(btn) {
      btn.addEventListener("click", function handleReportOpen() {
        const src = btn.getAttribute("data-report-modal-src");
        const title = btn.getAttribute("data-report-modal-title") || "작업 보고서";
        if (src) {
          openReportModal(src, title, btn);
        }
      });
    });

    if (modalCloseBtn) {
      modalCloseBtn.addEventListener("click", closeReportModal);
    }

    modalEl.addEventListener("click", function handleModalBackdrop(event) {
      if (event.target.hasAttribute("data-report-modal-close")) {
        closeReportModal();
      }
    });

    document.addEventListener("keydown", function handleModalEscape(event) {
      if (event.key === "Escape" && !modalEl.hidden && (!lightboxEl || lightboxEl.hidden)) {
        closeReportModal();
      }
    });
  }

  /**
   * 우측 하단 빠른 이동 플로팅 아이콘 토글을 초기화합니다.
   */
  function initQuickNavToggle() {
    const quickNavEl = document.getElementById("quickNav");
    const toggleBtn = document.getElementById("quickNavToggleBtn");
    const menuEl = document.getElementById("quickNavMenu");
    if (!quickNavEl || !toggleBtn || !menuEl) {
      return;
    }

    function setQuickNavOpen(isOpen) {
      quickNavEl.classList.toggle("is-open", isOpen);
      menuEl.hidden = !isOpen;
      toggleBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      toggleBtn.setAttribute("aria-label", isOpen ? "빠른 이동 메뉴 닫기" : "빠른 이동 메뉴 열기");
    }

    toggleBtn.addEventListener("click", function handleQuickNavToggle() {
      const nextOpen = !quickNavEl.classList.contains("is-open");
      setQuickNavOpen(nextOpen);
    });
  }

  /**
   * Claude Desktop App 탭의 '실습 데이터 보안 원칙' 더보기 토글을 초기화합니다.
   */
  function initSidebarNoticeToggle() {
    const noticeBox = document.getElementById("sidebarNoticeBox");
    const toggleBtn = document.getElementById("noticeToggleBtn");
    if (!noticeBox || !toggleBtn) {
      return;
    }

    toggleBtn.addEventListener("click", function handleNoticeToggle() {
      const isNowCompact = noticeBox.classList.toggle("is-compact");
      toggleBtn.setAttribute("aria-expanded", isNowCompact ? "false" : "true");
      toggleBtn.textContent = isNowCompact ? "더보기 ▾" : "접기 ▴";
    });
  }

  // 다른 모듈(capture.js 등)에서 라이트박스와 토스트를 재사용할 수 있도록 전역 인터페이스 제공
  window.CLAUDE_MASTER_UI = {
    openLightbox: openLightbox,
    showToast: showToast
  };

  // 전체 기능 초기화
  initTheme();
  initTabs();
  initCopyButtons();
  initLightbox();
  initReportModal();
  initQuickNavToggle();
  initSidebarNoticeToggle();
})();
