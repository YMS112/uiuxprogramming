const serviceName = "Random Match";
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const DRAFT_STORAGE_PREFIX = "randomMatch:draft:v1:";
let isSubscribed = false;
let submitCount = 0;

// 임시 작성본은 sessionStorage에 보관하여 같은 탭의 새로고침에서만 복구합니다.
function readSessionDraft(name) {
    try {
        const rawValue = sessionStorage.getItem(`${DRAFT_STORAGE_PREFIX}${name}`);
        return rawValue ? JSON.parse(rawValue) : null;
    } catch (error) {
        console.warn(`임시 작성본(${name})을 읽지 못했습니다.`, error);
        return null;
    }
}

function writeSessionDraft(name, value) {
    try {
        sessionStorage.setItem(`${DRAFT_STORAGE_PREFIX}${name}`, JSON.stringify(value));
        return true;
    } catch (error) {
        console.warn(`임시 작성본(${name})을 저장하지 못했습니다.`, error);
        return false;
    }
}

function clearSessionDraft(name) {
    try {
        sessionStorage.removeItem(`${DRAFT_STORAGE_PREFIX}${name}`);
        return true;
    } catch (error) {
        console.warn(`임시 작성본(${name})을 삭제하지 못했습니다.`, error);
        return false;
    }
}

function announceDraftStatus(element, message, isError = false) {
    if (!element) return;
    element.textContent = message;
    element.classList.toggle("is-error", isError);
}

// 주요 메뉴: 현재 화면과 메뉴의 현재 위치(aria-current)를 동기화합니다.
const menuToggle = document.querySelector("#menuToggle");
const menuToggleLabel = document.querySelector("#menuToggleLabel");
const primaryNav = document.querySelector("#primaryNav");
const navLinks = Array.from(document.querySelectorAll("#primaryNav a"));
const navSections = navLinks
    .map((link) => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);

function setActiveNavLink(activeLink) {
    navLinks.forEach((link) => {
        const isActive = link === activeLink;
        link.classList.toggle("is-current", isActive);
        if (isActive) {
            link.setAttribute("aria-current", "location");
        } else {
            link.removeAttribute("aria-current");
        }
    });
}

function setActiveNavFromHash() {
    const matchingLink = navLinks.find((link) => link.getAttribute("href") === window.location.hash);
    if (matchingLink) {
        setActiveNavLink(matchingLink);
    }
}

function updateActiveNavFromScroll() {
    if (navSections.length === 0) return;

    const activationLine = Math.min(window.innerHeight * 0.35, 220);
    let activeSection = navSections[0];

    navSections.forEach((section) => {
        if (section.getBoundingClientRect().top <= activationLine) {
            activeSection = section;
        }
    });

    // 문서 맨 아래에 도달한 경우 마지막 메뉴를 현재 위치로 표시합니다.
    const atPageBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    if (atPageBottom) {
        activeSection = navSections[navSections.length - 1];
    }

    const activeLink = navLinks.find((link) => link.getAttribute("href") === `#${activeSection.id}`);
    setActiveNavLink(activeLink || null);
}

let navScrollQueued = false;
function queueActiveNavUpdate() {
    if (navScrollQueued) return;
    navScrollQueued = true;
    window.requestAnimationFrame(() => {
        updateActiveNavFromScroll();
        navScrollQueued = false;
    });
}

function setMobileMenuOpen(isOpen) {
    primaryNav.classList.toggle("is-open", isOpen);
    menuToggle.setAttribute("aria-expanded", String(isOpen));
    menuToggle.setAttribute("aria-label", isOpen ? "주요 메뉴 닫기" : "주요 메뉴 열기");
    menuToggleLabel.textContent = isOpen ? "메뉴 닫기" : "메뉴 열기";
    menuToggle.querySelector(".nav-toggle-icon").textContent = isOpen ? "✕" : "☰";
}

menuToggle.addEventListener("click", () => {
    const isExpanded = menuToggle.getAttribute("aria-expanded") === "true";
    setMobileMenuOpen(!isExpanded);
});

navLinks.forEach((link) => {
    link.addEventListener("click", () => {
        setActiveNavLink(link);
        setMobileMenuOpen(false);

        // 메뉴를 접은 뒤 초점이 숨겨진 링크에 남지 않도록 이동한 영역의 제목으로 옮깁니다.
        const targetSection = document.querySelector(link.getAttribute("href"));
        const targetHeading = targetSection?.querySelector("h2");
        if (targetHeading) {
            targetHeading.focus({ preventScroll: true });
        }
    });
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menuToggle.getAttribute("aria-expanded") === "true") {
        setMobileMenuOpen(false);
        menuToggle.focus();
    }
});

// 넓은 화면으로 바뀌면 모바일 메뉴 상태를 초기화합니다.
const desktopNavQuery = window.matchMedia("(min-width: 769px)");
desktopNavQuery.addEventListener("change", (event) => {
    if (event.matches) setMobileMenuOpen(false);
});

window.addEventListener("scroll", queueActiveNavUpdate, { passive: true });
window.addEventListener("resize", queueActiveNavUpdate);
window.addEventListener("hashchange", () => {
    setActiveNavFromHash();
    queueActiveNavUpdate();
});
window.addEventListener("popstate", () => {
    setActiveNavFromHash();
    queueActiveNavUpdate();
});
window.addEventListener("pageshow", queueActiveNavUpdate);
setActiveNavFromHash();
queueActiveNavUpdate();


function makeSubscribeMessage(email, subscribed) {
    if (subscribed == true) {
        return email + "로 신청이 완료되었습니다.";
    }
    return "이메일을 입력한 뒤 신청해주세요.";
}

const subscribeForm = document.querySelector("#subscribe-form");
const emailInput = document.querySelector("#email");
const subscribeButton = document.querySelector("#subscribeButton");
const subscribeMessage = document.querySelector("#subscribeMessage");
const subscribeDraft = readSessionDraft("subscribe");
if (subscribeDraft && typeof subscribeDraft.email === "string") {
    emailInput.value = subscribeDraft.email;
    subscribeMessage.textContent = "복구: 작성 중이던 이메일 입력값을 불러왔습니다. 신청 전 주소를 확인해 주세요.";
}

emailInput.addEventListener("input", () => {
    if (!emailInput.value) {
        clearSessionDraft("subscribe");
        return;
    }
    const saved = writeSessionDraft("subscribe", { email: emailInput.value });
    if (saved) subscribeMessage.textContent = "임시 저장됨: 입력한 이메일 주소를 같은 탭에서 복구할 수 있습니다.";
});

function handleSubscribe(event) {
    event.preventDefault();

    const subscriberEmail = emailInput.value.trim();

    if (subscriberEmail === "") {
        subscribeMessage.textContent = "오류: 소식 신청을 위해 이메일 주소를 입력해 주세요.";
        subscribeMessage.classList.remove("is-success");
        subscribeMessage.classList.add("is-error");
        emailInput.setAttribute("aria-invalid", "true");
        emailInput.focus();
        return;
    }

    if (!emailInput.checkValidity()) {
        subscribeMessage.textContent = "오류: 올바른 이메일 주소 형식으로 입력해 주세요. 예: name@example.com";
        subscribeMessage.classList.remove("is-success");
        subscribeMessage.classList.add("is-error");
        emailInput.setAttribute("aria-invalid", "true");
        emailInput.focus();
        return;
    }

    isSubscribed = true;
    clearSessionDraft("subscribe");
    emailInput.value = "";
    emailInput.setAttribute("aria-invalid", "false");
    subscribeMessage.classList.remove("is-error");
    submitCount += 1;

    subscribeMessage.textContent = `완료: ${makeSubscribeMessage(subscriberEmail, isSubscribed)}`;
    subscribeMessage.classList.add("is-success");

    subscribeButton.textContent = "신청 완료";
    subscribeButton.disabled = true;
    subscribeMessage.focus();
}

subscribeForm.addEventListener("submit", handleSubscribe);

const themeButton = document.querySelector("#themeButton");
const nicknameInput = document.querySelector("#nickname");
const nicknameCount = document.querySelector("#nicknameCount");
const agreeCheck = document.querySelector("#agreeCheck");
const agreeMessage = document.querySelector("#agreeMessage");
const startButton = document.querySelector("#startButton");
const settingsDraftStatus = document.querySelector("#settings-draft-status");

function saveSettingsDraft() {
  const saved = writeSessionDraft("settings", {
    nickname: nicknameInput.value,
    darkTheme: document.body.classList.contains("dark"),
    agreed: agreeCheck.checked
  });
  if (!saved) announceDraftStatus(settingsDraftStatus, "오류: 설정 임시 저장에 실패했습니다. 브라우저 저장 공간을 확인해 주세요.", true);
  else announceDraftStatus(settingsDraftStatus, "임시 저장됨: 사용자 이름, 테마 및 동의 선택을 이 탭에서 복구할 수 있습니다.");
}

const savedSettingsDraft = readSessionDraft("settings");
if (savedSettingsDraft) {
  if (typeof savedSettingsDraft.nickname === "string") nicknameInput.value = savedSettingsDraft.nickname.slice(0, 10);
  if (typeof savedSettingsDraft.darkTheme === "boolean") {
    document.body.classList.toggle("dark", savedSettingsDraft.darkTheme);
    themeButton.textContent = savedSettingsDraft.darkTheme ? "라이트 테마로 바꾸기" : "다크 테마로 바꾸기";
    themeButton.setAttribute("aria-pressed", String(savedSettingsDraft.darkTheme));
  }
  if (typeof savedSettingsDraft.agreed === "boolean") agreeCheck.checked = savedSettingsDraft.agreed;
  announceDraftStatus(settingsDraftStatus, "복구 완료: 사용자 이름, 화면 테마 및 동의 선택을 이전 상태로 불러왔습니다.");
}

function handleThemeClick() {
  const isDark = document.body.classList.toggle("dark");
  themeButton.textContent = isDark ? "라이트 테마로 바꾸기" : "다크 테마로 바꾸기";
  themeButton.setAttribute("aria-pressed", String(isDark));
  saveSettingsDraft();
}

themeButton.addEventListener("click", handleThemeClick);

function handleNicknameInput() {
  const maxLength = nicknameInput.maxLength;
  const currentLength = Math.min(nicknameInput.value.length, maxLength);
  nicknameCount.textContent = `현재 ${currentLength}자 입력 / 최대 ${maxLength}자`;
}

nicknameInput.addEventListener("input", () => {
  handleNicknameInput();
  saveSettingsDraft();
});

function handleAgreeChange() {
  const agreed = agreeCheck.checked;

  startButton.disabled = !agreed;
  agreeMessage.textContent = agreed
    ? "배정 설정을 시작할 수 있습니다."
    : "동의 후 서비스 설정을 시작할 수 있습니다.";

  if (agreed) {
    agreeMessage.classList.add("is-ready");
  } else {
    agreeMessage.classList.remove("is-ready");
  }
}

agreeCheck.addEventListener("change", () => {
  handleAgreeChange();
  saveSettingsDraft();
});

// 초기 복구 여부와 관계없이 입력 길이 및 시작 버튼 상태를 동기화합니다.
handleNicknameInput();
handleAgreeChange();

const tabs = document.querySelectorAll(".tab");
const panels = document.querySelectorAll(".panel");

function resetTabsAndPanels() {
  tabs.forEach((tab) => {
    tab.classList.remove("is-active");
    tab.setAttribute("aria-selected", "false");
    tab.tabIndex = -1;
  });
  panels.forEach((panel) => {
    panel.classList.remove("is-active");
    panel.hidden = true;
  });
}

function activateTab(clickedTab, moveFocus = false) {
  const targetId = clickedTab.dataset.target;
  const targetPanel = document.getElementById(targetId);
  if (!targetPanel) return;

  clickedTab.classList.add("is-active");
  clickedTab.setAttribute("aria-selected", "true");
  clickedTab.tabIndex = 0;
  targetPanel.classList.add("is-active");
  targetPanel.hidden = false;

  if (moveFocus) clickedTab.focus();
}

function handleTabClick(event) {
  resetTabsAndPanels();
  activateTab(event.currentTarget);
}

tabs.forEach((tab, index) => {
  tab.addEventListener("click", handleTabClick);
  tab.addEventListener("keydown", (event) => {
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabs.length - 1;
    else return;

    event.preventDefault();
    resetTabsAndPanels();
    activateTab(tabs[nextIndex], true);
  });
});

// 다단계 폼(Multi-step Flow) 로직
const trainingFlow = document.querySelector("#training-flow");
const flowSteps = trainingFlow.querySelectorAll(".step");
const progressItems = trainingFlow.querySelectorAll(".progress_item");
const titleInput = document.querySelector("#presentation-title");
const titleError = document.querySelector("#title-error");
const titleNext = document.querySelector("#title-next");
const durationRange = document.querySelector("#duration-range");
const durationValue = document.querySelector("#duration-value");
const qnaOption = document.querySelector("#qna-option");
const qnaOptions = document.querySelector("#qna-options");
const optionPrev = document.querySelector("#option-prev");
const optionNext = document.querySelector("#option-next");
const summaryPrev = document.querySelector("#summary-prev");
const finishButton = document.querySelector("#finish-button");
const restartButton = document.querySelector("#restart-button");
const summaryTitle = document.querySelector("#summary-title");
const summaryDuration = document.querySelector("#summary-duration");
const summaryQna = document.querySelector("#summary-qna");
const durationValues = ["2명", "4명", "6명"];

const formData = {
  title: "", 
  duration: "4명", 
  qna: false, 
  qnaCount: "2명 추가"
};
const trainingDraftStatus = document.querySelector("#training-draft-status");
let currentTrainingStep = 0;
let isRestoringTrainingDraft = false;

function saveTrainingDraft() {
  const saved = writeSessionDraft("training", {
    visible: !trainingFlow.hidden,
    step: currentTrainingStep,
    title: titleInput.value,
    durationIndex: Number(durationRange.value),
    allowRemainder: qnaOption.checked,
    qnaCountValue: document.querySelector('input[name="qna-count"]:checked')?.value || "2"
  });
  if (!saved) announceDraftStatus(trainingDraftStatus, "오류: 단계별 설정 임시 저장에 실패했습니다.", true);
  else announceDraftStatus(trainingDraftStatus, "임시 저장됨: 입력한 모임 정보와 현재 설정 단계를 이 탭에서 복구할 수 있습니다.");
}

function showStep(index, moveFocus = true) {
  currentTrainingStep = Math.max(0, Math.min(flowSteps.length - 1, index));
  index = currentTrainingStep;
  flowSteps.forEach((step, i) => { step.hidden = i !== index; });
  progressItems.forEach((item, i) => {
    const isCurrent = i === index;
    item.classList.toggle("is-active", isCurrent);
    if (isCurrent) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
  });

  if (moveFocus) {
    const stepHeading = flowSteps[index]?.querySelector("h3");
    stepHeading?.focus();
  }
  if (!isRestoringTrainingDraft) saveTrainingDraft();
}

// 새로고침 시 다단계 폼의 입력값과 마지막 진행 단계를 먼저 복구합니다.
const savedTrainingDraft = readSessionDraft("training");
if (savedTrainingDraft) {
  isRestoringTrainingDraft = true;
  titleInput.value = typeof savedTrainingDraft.title === "string" ? savedTrainingDraft.title : "";
  const restoredDurationIndex = Number.isInteger(savedTrainingDraft.durationIndex)
    ? Math.max(0, Math.min(durationValues.length - 1, savedTrainingDraft.durationIndex))
    : 1;
  durationRange.value = String(restoredDurationIndex);
  durationValue.value = durationValues[restoredDurationIndex];
  durationRange.setAttribute("aria-valuetext", `${durationValues[restoredDurationIndex]}씩 한 조로 편성`);
  qnaOption.checked = Boolean(savedTrainingDraft.allowRemainder);
  qnaOptions.hidden = !qnaOption.checked;
  const restoredCount = ["1", "2", "3"].includes(String(savedTrainingDraft.qnaCountValue))
    ? String(savedTrainingDraft.qnaCountValue)
    : "2";
  const restoredCountRadio = document.querySelector(`input[name="qna-count"][value="${restoredCount}"]`);
  if (restoredCountRadio) restoredCountRadio.checked = true;
  formData.title = titleInput.value.trim();
  formData.duration = durationValues[restoredDurationIndex];
  formData.qna = qnaOption.checked;
  formData.qnaCount = `${restoredCount}명 추가`;
  summaryTitle.textContent = formData.title;
  summaryDuration.textContent = formData.duration;
  summaryQna.textContent = formData.qna ? formData.qnaCount : "미적용";
  trainingFlow.hidden = savedTrainingDraft.visible !== true;
  const restoredStep = Number.isInteger(savedTrainingDraft.step)
    ? Math.max(0, Math.min(flowSteps.length - 1, savedTrainingDraft.step))
    : 0;
  showStep(restoredStep, false);
  announceDraftStatus(trainingDraftStatus, "복구 완료: 모임 정보, 조별 인원, 잔여 인원 옵션 및 마지막 진행 단계를 불러왔습니다.");
  isRestoringTrainingDraft = false;
}

const recordingDialog = document.querySelector("#recording-dialog");
const recordingCancel = document.querySelector("#recording-cancel");
const recordingConfirm = document.querySelector("#recording-confirm");

function revokeRecordingAgreement() {
  agreeCheck.checked = false;
  trainingFlow.hidden = true;
  handleAgreeChange();
  saveSettingsDraft();
  saveTrainingDraft();
  agreeCheck.focus();
}

startButton.addEventListener("click", () => {
  if (!agreeCheck.checked) return;
  recordingDialog.showModal();
});

recordingCancel.addEventListener("click", () => {
  recordingDialog.close();
  revokeRecordingAgreement();
});

recordingDialog.addEventListener("cancel", revokeRecordingAgreement);

recordingConfirm.addEventListener("click", () => {
  if (!agreeCheck.checked) return;
  recordingDialog.close();
  trainingFlow.hidden = false;
  showStep(0);
  trainingFlow.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth" });
  titleInput.focus();
});

function validateTitle() {
    const value = titleInput.value.trim();
    if (!value) {
        titleError.textContent = "오류: 모임 이름을 입력해 주세요.";
        titleInput.classList.add("has-error");
        titleInput.setAttribute("aria-invalid", "true");
        titleInput.focus();
        return false;
    }
    titleError.textContent = "";
    titleInput.classList.remove("has-error");
    titleInput.setAttribute("aria-invalid", "false");
    formData.title = value;
    return true;
}

titleInput.addEventListener("input", saveTrainingDraft);

titleNext.addEventListener("click", () => {
    if (!validateTitle()) {
        saveTrainingDraft();
        return;
    }
    showStep(1);
});

durationRange.setAttribute("aria-valuetext", `${durationValues[durationRange.value]}씩 한 조로 편성`);
durationRange.addEventListener("input", () => {
    durationValue.value = durationValues[durationRange.value];
    durationRange.setAttribute("aria-valuetext", `${durationValues[durationRange.value]}씩 한 조로 편성`);
    saveTrainingDraft();
});

qnaOption.addEventListener("change", () => {
    qnaOptions.hidden = !qnaOption.checked;
    saveTrainingDraft();
});

document.querySelectorAll('input[name="qna-count"]').forEach((radio) => {
    radio.addEventListener("change", saveTrainingDraft);
});

optionPrev.addEventListener("click", () => showStep(0));
optionNext.addEventListener("click", () => {
    formData.duration = durationValues[durationRange.value];
    formData.qna = qnaOption.checked;
    const count = document.querySelector('input[name="qna-count"]:checked');
    formData.qnaCount = count ? count.value + "명 추가" : "2명 추가";
    
    summaryTitle.textContent = formData.title;
    summaryDuration.textContent = formData.duration;
    summaryQna.textContent = formData.qna ? formData.qnaCount : "미적용";
    showStep(2);
});

summaryPrev.addEventListener("click", () => showStep(1));
finishButton.addEventListener("click", () => showStep(3));
restartButton.addEventListener("click", () => {
    formData.title = "";
    formData.duration = "4명";
    formData.qna = false;
    formData.qnaCount = "2명 추가";
    titleInput.value = "";
    titleError.textContent = "";
    titleInput.classList.remove("has-error");
    titleInput.setAttribute("aria-invalid", "false");
    durationRange.value = "1";
    durationValue.value = "4명";
    qnaOption.checked = false;
    qnaOptions.hidden = true;
    document.querySelector('input[name="qna-count"][value="2"]').checked = true;
    summaryTitle.textContent = "";
    summaryDuration.textContent = "";
    summaryQna.textContent = "";
    showStep(0);
    clearSessionDraft("training");
    announceDraftStatus(trainingDraftStatus, "초기화 완료: 이전 임시 설정을 삭제했습니다. 새 설정을 입력하면 다시 임시 저장됩니다.");
});

// 무작위 짝 배정 및 히스토리 관리 로직
const participantInput = document.querySelector("#participant-input");
const runMatchingBtn = document.querySelector("#run-matching-btn");
const matchErrorMsg = document.querySelector("#match-error-msg");
const matchResultContainer = document.querySelector("#match-result-container");
const matchResultList = document.querySelector("#match-result-list");
const saveMatchBtn = document.querySelector("#save-match-btn");
const emptyHistoryMsg = document.querySelector("#empty-history-msg");
const historyList = document.querySelector("#history-list");

let currentPairs = [];
function readSavedMatchHistory() {
    try {
        const parsed = JSON.parse(localStorage.getItem("matchHistory") || "[]");
        return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
        console.warn("저장된 배정 결과를 읽지 못했습니다.", error);
        return [];
    }
}
let savedMatchHistory = readSavedMatchHistory();
const matchDraftStatus = document.querySelector("#match-draft-status");

function persistSavedMatchHistory() {
    try {
        localStorage.setItem("matchHistory", JSON.stringify(savedMatchHistory));
        return true;
    } catch (error) {
        console.error("배정 결과를 영구 저장하지 못했습니다.", error);
        return false;
    }
}

function renderCurrentPairs() {
    matchResultList.replaceChildren();
    currentPairs.forEach((pair, index) => {
        const li = document.createElement("li");
        li.textContent = `조 ${index + 1}: ${pair}`;
        matchResultList.appendChild(li);
    });
    matchResultContainer.hidden = currentPairs.length === 0;
}

function saveMatchingDraft() {
    if (!participantInput.value.trim() && currentPairs.length === 0) {
        clearSessionDraft("matching");
        return;
    }
    const saved = writeSessionDraft("matching", {
        participantInput: participantInput.value,
        currentPairs: currentPairs,
        resultVisible: !matchResultContainer.hidden
    });
    if (!saved) announceDraftStatus(matchDraftStatus, "오류: 참여자 명단 임시 저장에 실패했습니다.", true);
    else announceDraftStatus(matchDraftStatus, "임시 저장됨: 저장 전 명단과 배정 결과를 이 탭에서 복구할 수 있습니다.");
}

function shuffleArray(array) {
    let currentIndex = array.length, randomIndex;
    while (currentIndex != 0) {
        randomIndex = Math.floor(Math.random() * currentIndex);
        currentIndex--;
        [array[currentIndex], array[randomIndex]] = [array[randomIndex], array[currentIndex]];
    }
    return array;
}

const savedMatchingDraft = readSessionDraft("matching");
if (savedMatchingDraft) {
    participantInput.value = typeof savedMatchingDraft.participantInput === "string" ? savedMatchingDraft.participantInput : "";
    currentPairs = Array.isArray(savedMatchingDraft.currentPairs)
        ? savedMatchingDraft.currentPairs.filter((pair) => typeof pair === "string")
        : [];
    if (savedMatchingDraft.resultVisible === true) renderCurrentPairs();
    announceDraftStatus(matchDraftStatus, "복구 완료: 저장 전 참여자 명단과 생성된 짝 결과를 이전 상태로 불러왔습니다.");
}

participantInput.addEventListener("input", () => {
    // 명단을 수정하면 이전 추첨 결과는 현재 명단과 달라질 수 있으므로 폐기합니다.
    currentPairs = [];
    matchResultContainer.hidden = true;
    saveMatchingDraft();
});

runMatchingBtn.addEventListener("click", () => {
    const rawText = participantInput.value.trim();
    if (!rawText) {
        matchErrorMsg.textContent = "오류: 참여자 명단을 입력해 주세요. 예: 김철수, 이영희";
        matchErrorMsg.classList.add("is-error");
        matchErrorMsg.classList.remove("is-success");
        participantInput.setAttribute("aria-invalid", "true");
        participantInput.classList.add("has-error");
        participantInput.focus();
        matchResultContainer.hidden = true;
        saveMatchingDraft();
        return;
    }

    matchErrorMsg.textContent = "";
    matchErrorMsg.classList.remove("is-error", "is-success");
    participantInput.setAttribute("aria-invalid", "false");
    participantInput.classList.remove("has-error");

    let names = rawText.split(/[,\s]+/).map(name => name.trim()).filter(name => name.length > 0);
    
    if (names.length < 2) {
        matchErrorMsg.textContent = "오류: 짝을 만들려면 참여자 이름을 최소 2명 입력해야 합니다.";
        matchErrorMsg.classList.add("is-error");
        participantInput.setAttribute("aria-invalid", "true");
        participantInput.classList.add("has-error");
        participantInput.focus();
        matchResultContainer.hidden = true;
        saveMatchingDraft();
        return;
    }

    shuffleArray(names);
    currentPairs = [];

    for (let i = 0; i < names.length; i += 2) {
        if (i + 1 < names.length) {
            currentPairs.push(`${names[i]} & ${names[i+1]}`);
        } else {
            currentPairs.push(`${names[i]} (혼자 남음)`);
        }
    }

    renderCurrentPairs();
    saveMatchingDraft();
    document.querySelector("#match-result-heading").focus();
});

saveMatchBtn.addEventListener("click", () => {
    if (currentPairs.length === 0) return;

    const timestamp = new Date().toLocaleTimeString();
    const historyItem = {
        id: Date.now(),
        title: `배정 결과 (${timestamp})`,
        pairs: [...currentPairs]
    };

    savedMatchHistory.push(historyItem);
    const historySaved = persistSavedMatchHistory();
    if (!historySaved) {
        savedMatchHistory.pop();
        renderHistoryList();
        announceDraftStatus(matchDraftStatus, "오류: 결과를 영구 저장하지 못했습니다. 현재 명단과 결과는 임시 보관했으니 저장 공간을 확인한 뒤 다시 시도해 주세요.", true);
        matchErrorMsg.textContent = "오류: 결과를 저장하지 못했습니다. 현재 배정 결과를 유지했습니다.";
        matchErrorMsg.classList.add("is-error");
        matchErrorMsg.classList.remove("is-success");
        return;
    }

    renderHistoryList();
    matchResultContainer.hidden = true;
    participantInput.value = "";
    currentPairs = [];
    clearSessionDraft("matching");
    announceDraftStatus(matchDraftStatus, "저장 완료: 임시 명단과 배정 결과를 지우고, 확정된 결과를 브라우저에 저장했습니다.");
    matchErrorMsg.textContent = "완료: 짝 배정 결과를 저장된 목록에 추가했습니다.";
    matchErrorMsg.classList.remove("is-error");
    matchErrorMsg.classList.add("is-success");
    participantInput.setAttribute("aria-invalid", "false");
    document.querySelector("#saved-history-heading")?.focus();
});

function renderHistoryList() {
    if (savedMatchHistory.length === 0) {
        emptyHistoryMsg.hidden = false;
        historyList.innerHTML = "";
        return;
    }

    emptyHistoryMsg.hidden = true;
    historyList.innerHTML = "";

    savedMatchHistory.forEach((item) => {
        const li = document.createElement("li");
        
        const span = document.createElement("span");
        span.textContent = `${item.title} (${item.pairs.length}개 조)`;
        
        const btnGroup = document.createElement("div");
        btnGroup.style.display = "flex";
        btnGroup.style.gap = "8px";

        const viewBtn = document.createElement("button");
        viewBtn.textContent = "다시 보기";
        viewBtn.setAttribute("aria-label", `${item.title} 결과 다시 보기`);
        viewBtn.className = "history-item-btn";
        viewBtn.addEventListener("click", () => {
            alert(`[${item.title}]\n` + item.pairs.join("\n"));
        });

        const deleteBtn = document.createElement("button");
        deleteBtn.textContent = "삭제";
        deleteBtn.setAttribute("aria-label", `${item.title} 결과 삭제`);
        deleteBtn.className = "history-item-btn history-delete-btn";
        deleteBtn.addEventListener("click", () => {
            savedMatchHistory = savedMatchHistory.filter(h => h.id !== item.id);
            persistSavedMatchHistory();
            renderHistoryList();
            document.querySelector("#saved-history-heading")?.focus();
        });

        btnGroup.appendChild(viewBtn);
        btnGroup.appendChild(deleteBtn);

        li.appendChild(span);
        li.appendChild(btnGroup);
        historyList.appendChild(li);
    });
}

// 완료된 배정 결과는 영구 저장 목록에서 다시 불러옵니다.
renderHistoryList();

// 프로젝트 등록, 필터링, 목록 출력, 수정 및 삭제 기능
// 목록 필터는 프로젝트 유형과 제외 조건을 기준으로 동작합니다.
document.addEventListener("DOMContentLoaded", () => {
    const projectForm = document.querySelector("#match-project-form");
    const projTitleInput = document.querySelector("#proj-title");
    const projTitleError = document.querySelector("#proj-title-error");
    const charCounter = document.querySelector("#char-counter");
    const validationStatus = document.querySelector("#validation-status");

    const exceptionToggle = document.querySelector("#exception-toggle");
    const conditionalBox = document.querySelector("#conditional-box");
    const exceptionRules = document.querySelector("#exception-rules");

    const submitBtn = document.querySelector("#submit-project-btn");
    const resetProjectDraftButton = document.querySelector("#reset-project-draft");
    const submitProgressMsg = document.querySelector("#submit-progress-msg");

    const projectList = document.querySelector("#project-list");
    const emptyProjectMsg = document.querySelector("#empty-project-msg");
    const noFilteredProjectMsg = document.querySelector("#no-filtered-project-msg");
    const projectCount = document.querySelector("#project-count");
    const filterButtons = Array.from(document.querySelectorAll(".filter-button"));

    let editingId = null;
    let activeProjectFilter = "all";
    let titleTouched = false;

    function readSavedProjects() {
        try {
            const parsed = JSON.parse(localStorage.getItem("matchProjects") || "[]");
            return Array.isArray(parsed) ? parsed : [];
        } catch (error) {
            console.error("저장된 프로젝트 목록을 읽지 못했습니다.", error);
            return [];
        }
    }

    function writeSavedProjects(projects) {
        localStorage.setItem("matchProjects", JSON.stringify(projects));
    }

    const projectDraftStatus = document.querySelector("#project-draft-status");

    function saveProjectDraft() {
        const selectedMatchType = document.querySelector('input[name="matchType"]:checked')?.value || "pair";
        const draft = {
            title: projTitleInput.value,
            matchType: selectedMatchType,
            hasException: exceptionToggle.checked,
            exceptionRules: exceptionRules.value,
            editingId,
            activeProjectFilter,
            titleTouched
        };
        const hasContent = Boolean(
            draft.title || draft.matchType !== "pair" || draft.hasException || draft.exceptionRules ||
            draft.editingId !== null || draft.activeProjectFilter !== "all"
        );
        if (!hasContent) {
            clearSessionDraft("project");
            return;
        }
        const saved = writeSessionDraft("project", draft);
        if (!saved) announceDraftStatus(projectDraftStatus, "오류: 프로젝트 작성 내용의 임시 저장에 실패했습니다.", true);
        else announceDraftStatus(projectDraftStatus, "임시 저장됨: 프로젝트명, 편성 방식 및 제외 조건을 이 탭에서 복구할 수 있습니다.");
    }

    const savedProjectDraft = readSessionDraft("project");
    if (savedProjectDraft) {
        if (typeof savedProjectDraft.title === "string") projTitleInput.value = savedProjectDraft.title.slice(0, 30);
        if (["pair", "group"].includes(savedProjectDraft.matchType)) {
            const restoredRadio = document.querySelector(`input[name="matchType"][value="${savedProjectDraft.matchType}"]`);
            if (restoredRadio) restoredRadio.checked = true;
        }
        exceptionToggle.checked = Boolean(savedProjectDraft.hasException);
        exceptionRules.value = typeof savedProjectDraft.exceptionRules === "string" ? savedProjectDraft.exceptionRules : "";
        conditionalBox.hidden = !exceptionToggle.checked;
        exceptionRules.disabled = !exceptionToggle.checked;
        const validFilters = ["all", "pair", "group", "exception"];
        if (validFilters.includes(savedProjectDraft.activeProjectFilter)) activeProjectFilter = savedProjectDraft.activeProjectFilter;
        titleTouched = Boolean(savedProjectDraft.titleTouched);
        if (savedProjectDraft.editingId !== null && savedProjectDraft.editingId !== undefined) {
            const stillExists = readSavedProjects().some((project) => String(project.id) === String(savedProjectDraft.editingId));
            editingId = stillExists ? savedProjectDraft.editingId : null;
        }
        submitBtn.textContent = editingId !== null ? "프로젝트 수정 완료하기" : "프로젝트 등록 및 저장하기";
        announceDraftStatus(projectDraftStatus, "복구 완료: 작성 중이던 프로젝트명, 편성 방식, 제외 조건 및 목록 필터를 불러왔습니다.");
    }

    function validateFormState(showEmptyError = titleTouched) {
        const titleVal = projTitleInput.value.trim();
        const length = titleVal.length;
        charCounter.textContent = `제목 글자 수: ${length} / 30`;

        let errorMessage = "";
        if (length === 0 && !showEmptyError) {
            projTitleError.textContent = "";
            projTitleInput.classList.remove("has-error");
            projTitleInput.setAttribute("aria-invalid", "false");
            validationStatus.textContent = "입력 대기: 프로젝트명을 입력해 주세요.";
            validationStatus.className = "status-pending";
            return false;
        }
        if (length === 0) {
            errorMessage = "프로젝트 명은 필수 입력 항목입니다.";
        } else if (length < 3) {
            errorMessage = "프로젝트 명은 최소 3자 이상 입력해야 합니다.";
        }

        if (errorMessage) {
            projTitleError.textContent = `오류: ${errorMessage}`;
            projTitleInput.classList.add("has-error");
            projTitleInput.setAttribute("aria-invalid", "true");
            validationStatus.textContent = `✖ 등록 불가: ${errorMessage}`;
            validationStatus.className = "status-invalid";
            return false;
        }

        projTitleError.textContent = "";
        projTitleInput.classList.remove("has-error");
        projTitleInput.setAttribute("aria-invalid", "false");
        validationStatus.textContent = "✓ 등록 가능: 프로젝트명이 입력 조건을 충족했습니다.";
        validationStatus.className = "status-valid";
        return true;
    }

    function matchesProjectFilter(project) {
        if (activeProjectFilter === "all") return true;
        if (activeProjectFilter === "pair") return project.matchType === "pair";
        if (activeProjectFilter === "group") return project.matchType === "group";
        if (activeProjectFilter === "exception") return Boolean(project.hasException);
        return true;
    }

    // 반복되는 프로젝트 항목에서 재사용하는 아코디언 UI를 생성합니다.
    function createProjectAccordion(project, index) {
        const item = document.createElement("li");
        item.className = "project-item";
        item.dataset.projectId = String(project.id);

        const top = document.createElement("div");
        top.className = "project-item-top";

        const summary = document.createElement("div");
        summary.className = "project-item-summary";

        const title = document.createElement("strong");
        title.className = "project-item-title";
        title.textContent = project.title || "제목 없는 프로젝트";

        const matchTypeLabel = project.matchType === "pair" ? "2인 1조" : "다인원 조";
        const summaryText = document.createElement("p");
        summaryText.className = "project-item-summary-text";
        summaryText.textContent = project.hasException
            ? `${matchTypeLabel} · 제외 조건 설정됨`
            : `${matchTypeLabel} · 제외 조건 없음`;
        summary.append(title, summaryText);

        const actions = document.createElement("div");
        actions.className = "project-btn-group";

        const panelId = `project-details-${index}`;
        const accordionButton = document.createElement("button");
        accordionButton.type = "button";
        accordionButton.className = "accordion-trigger";
        accordionButton.dataset.action = "toggle-details";
        accordionButton.setAttribute("aria-expanded", "false");
        accordionButton.setAttribute("aria-controls", panelId);
        accordionButton.setAttribute("aria-label", `${project.title || "제목 없는 프로젝트"} 상세 정보 펼치기`);

        const accordionLabel = document.createElement("span");
        accordionLabel.className = "accordion-trigger-label";
        accordionLabel.textContent = "상세 정보 보기";
        const accordionIcon = document.createElement("span");
        accordionIcon.className = "accordion-icon";
        accordionIcon.setAttribute("aria-hidden", "true");
        accordionIcon.textContent = "＋";
        accordionButton.append(accordionLabel, accordionIcon);

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.textContent = "수정";
        editButton.dataset.action = "edit-project";
        editButton.setAttribute("aria-label", `${project.title || "제목 없는 프로젝트"} 수정`);
        editButton.className = "project-action-btn";

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.textContent = "삭제";
        deleteButton.dataset.action = "delete-project";
        deleteButton.setAttribute("aria-label", `${project.title || "제목 없는 프로젝트"} 삭제`);
        deleteButton.className = "project-action-btn project-delete-btn";

        actions.append(accordionButton, editButton, deleteButton);
        top.append(summary, actions);

        const panel = document.createElement("div");
        panel.id = panelId;
        panel.className = "accordion-panel";
        panel.hidden = true;

        const details = document.createElement("dl");
        details.className = "project-details-grid";

        const typeTerm = document.createElement("dt");
        typeTerm.textContent = "편성 방식";
        const typeValue = document.createElement("dd");
        typeValue.textContent = matchTypeLabel;

        const exceptionTerm = document.createElement("dt");
        exceptionTerm.textContent = "제외 조건";
        const exceptionValue = document.createElement("dd");
        exceptionValue.textContent = project.hasException
            ? (project.exceptionRules || "제외 조건이 설정되었습니다. 구체적인 조합은 입력되지 않았습니다.")
            : "설정하지 않음";

        details.append(typeTerm, typeValue, exceptionTerm, exceptionValue);
        panel.append(details);

        item.append(top, panel);
        return item;
    }

    // 프로젝트 항목에서 공통으로 사용하는 아코디언 상태 변경 함수입니다.
    function setAccordionExpanded(trigger, expanded) {
        const panelId = trigger.getAttribute("aria-controls");
        const panel = panelId ? document.getElementById(panelId) : null;
        if (!panel) return;

        const projectTitle = trigger.closest(".project-item")?.querySelector(".project-item-title")?.textContent || "프로젝트";
        trigger.setAttribute("aria-expanded", String(expanded));
        trigger.setAttribute("aria-label", `${projectTitle} 상세 정보 ${expanded ? "접기" : "펼치기"}`);
        trigger.querySelector(".accordion-trigger-label").textContent = expanded ? "상세 정보 접기" : "상세 정보 보기";
        trigger.querySelector(".accordion-icon").textContent = expanded ? "−" : "＋";
        panel.hidden = !expanded;
        trigger.closest(".project-item")?.classList.toggle("is-expanded", expanded);
    }

    function findProjectById(projectId) {
        return readSavedProjects().find((item) => String(item.id) === String(projectId));
    }

    function startEditingProject(project) {
        if (!project) return;
        projTitleInput.value = project.title || "";
        const typeRadio = document.querySelector(`input[name="matchType"][value="${project.matchType === "group" ? "group" : "pair"}"]`);
        if (typeRadio) typeRadio.checked = true;

        exceptionToggle.checked = Boolean(project.hasException);
        conditionalBox.hidden = !exceptionToggle.checked;
        exceptionRules.disabled = !exceptionToggle.checked;
        exceptionRules.value = exceptionToggle.checked ? (project.exceptionRules || "") : "";

        editingId = project.id;
        submitBtn.textContent = "프로젝트 수정 완료하기";
        submitProgressMsg.hidden = true;
        submitProgressMsg.classList.remove("is-success", "is-error");
        titleTouched = true;
        saveProjectDraft();
        validateFormState(true);
        projTitleInput.focus();
        projectForm.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" });
    }

    // 삭제 확인 모달의 상태를 저장하고, 열기·닫기를 공통 함수로 처리합니다.
    let pendingDeleteId = null;
    let deleteDialogReturnFocus = null;
    const deleteDialog = document.querySelector("#project-delete-dialog");
    const deleteProjectName = document.querySelector("#delete-project-name");
    const cancelDeleteButton = document.querySelector("#cancel-project-delete");
    const confirmDeleteButton = document.querySelector("#confirm-project-delete");
    const projectListHeading = document.querySelector("#saved-projects-container > h3");

    function openAccessibleDialog(dialog, initialFocus) {
        if (!dialog.open) dialog.showModal();
        initialFocus?.focus();
    }

    function openProjectDeleteDialog(project, trigger) {
        if (!project) return;
        pendingDeleteId = project.id;
        deleteDialogReturnFocus = trigger;
        deleteProjectName.textContent = project.title || "제목 없는 프로젝트";
        openAccessibleDialog(deleteDialog, cancelDeleteButton);
    }

    function restoreDeleteDialogFocus() {
        if (deleteDialogReturnFocus?.isConnected) {
            deleteDialogReturnFocus.focus();
        } else {
            projectListHeading?.focus();
        }
        deleteDialogReturnFocus = null;
        pendingDeleteId = null;
    }

    deleteDialog.addEventListener("close", restoreDeleteDialogFocus);
    deleteDialog.addEventListener("click", (event) => {
        if (event.target === deleteDialog) deleteDialog.close();
    });

    cancelDeleteButton.addEventListener("click", () => deleteDialog.close());

    confirmDeleteButton.addEventListener("click", () => {
        if (pendingDeleteId === null) return;
        try {
            const updatedProjects = readSavedProjects().filter((item) => String(item.id) !== String(pendingDeleteId));
            writeSavedProjects(updatedProjects);

            if (String(editingId) === String(pendingDeleteId)) {
                editingId = null;
                submitBtn.textContent = "프로젝트 등록 및 저장하기";
                projectForm.reset();
                titleTouched = false;
                conditionalBox.hidden = true;
                exceptionRules.disabled = true;
                exceptionRules.value = "";
                clearSessionDraft("project");
                announceDraftStatus(projectDraftStatus, "편집 중인 프로젝트가 삭제되어 해당 임시 작성본도 삭제했습니다.");
                validateFormState(false);
            }

            renderProjectList();
            submitProgressMsg.hidden = false;
            submitProgressMsg.classList.remove("is-error");
            submitProgressMsg.classList.add("is-success");
            submitProgressMsg.textContent = "완료: 프로젝트가 목록에서 삭제되었습니다.";
            deleteDialog.close();
        } catch (error) {
            console.error("프로젝트 삭제 중 오류가 발생했습니다.", error);
            deleteDialog.close();
            submitProgressMsg.hidden = false;
            submitProgressMsg.classList.remove("is-success");
            submitProgressMsg.classList.add("is-error");
            submitProgressMsg.textContent = "오류: 프로젝트를 삭제하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.";
            projectListHeading?.focus();
        }
    });

    // 목록은 다시 그려져도 동일한 클릭 처리기를 사용하도록 이벤트 위임을 적용합니다.
    projectList.addEventListener("click", (event) => {
        const actionButton = event.target.closest("button[data-action]");
        if (!actionButton) return;
        const projectItem = actionButton.closest(".project-item");
        if (!projectItem) return;
        const project = findProjectById(projectItem.dataset.projectId);

        switch (actionButton.dataset.action) {
            case "toggle-details": {
                const isExpanded = actionButton.getAttribute("aria-expanded") === "true";
                setAccordionExpanded(actionButton, !isExpanded);
                break;
            }
            case "edit-project":
                startEditingProject(project);
                break;
            case "delete-project":
                openProjectDeleteDialog(project, actionButton);
                break;
            default:
                break;
        }
    });

    function renderProjectList() {
        const savedProjects = readSavedProjects();
        const visibleProjects = savedProjects.filter(matchesProjectFilter);

        projectList.replaceChildren();
        projectCount.textContent = `현재 표시: ${visibleProjects.length}개 / 전체 ${savedProjects.length}개`;

        // 전체 목록이 비어 있는 상태와 필터 결과만 비어 있는 상태를 구분합니다.
        if (savedProjects.length === 0) {
            emptyProjectMsg.hidden = false;
            noFilteredProjectMsg.hidden = true;
            return;
        }

        emptyProjectMsg.hidden = true;
        if (visibleProjects.length === 0) {
            noFilteredProjectMsg.hidden = false;
            return;
        }

        noFilteredProjectMsg.hidden = true;
        visibleProjects.forEach((project, index) => {
            projectList.appendChild(createProjectAccordion(project, index));
        });
    }

    function setProjectFilter(filterValue, persistDraft = true) {
        activeProjectFilter = filterValue;
        filterButtons.forEach((button) => {
            const isActive = button.dataset.filter === filterValue;
            button.classList.toggle("is-active", isActive);
            button.setAttribute("aria-pressed", String(isActive));
        });
        renderProjectList();
        if (persistDraft) saveProjectDraft();
    }

    filterButtons.forEach((button) => {
        button.addEventListener("click", () => setProjectFilter(button.dataset.filter));
    });

    resetProjectDraftButton.addEventListener("click", () => {
        projectForm.reset();
        editingId = null;
        titleTouched = false;
        submitBtn.textContent = "프로젝트 등록 및 저장하기";
        submitProgressMsg.hidden = true;
        submitProgressMsg.classList.remove("is-success", "is-error");
        conditionalBox.hidden = true;
        exceptionRules.disabled = true;
        exceptionRules.value = "";
        validateFormState(false);
        setProjectFilter("all");
        clearSessionDraft("project");
        announceDraftStatus(projectDraftStatus, "초기화 완료: 작성 중이던 프로젝트 임시 입력값과 편집 상태를 삭제했습니다.");
        projTitleInput.focus();
    });

    projTitleInput.addEventListener("input", () => {
        titleTouched = true;
        validateFormState(true);
        saveProjectDraft();
    });

    document.querySelectorAll('input[name="matchType"]').forEach((radio) => {
        radio.addEventListener("change", saveProjectDraft);
    });

    exceptionRules.addEventListener("input", saveProjectDraft);

    exceptionToggle.addEventListener("change", (event) => {
        const isChecked = event.target.checked;
        conditionalBox.hidden = !isChecked;
        exceptionRules.disabled = !isChecked;
        if (isChecked) {
            exceptionRules.focus();
        } else {
            exceptionRules.value = "";
        }
        saveProjectDraft();
    });

    projectForm.addEventListener("submit", (event) => {
        event.preventDefault();

        titleTouched = true;
        if (!validateFormState(true)) {
            saveProjectDraft();
            projTitleInput.focus();
            return;
        }
        saveProjectDraft();

        submitBtn.disabled = true;
        resetProjectDraftButton.disabled = true;
        submitProgressMsg.hidden = false;
        submitProgressMsg.textContent = editingId !== null
            ? "진행 중: 프로젝트를 수정하고 있습니다."
            : "진행 중: 프로젝트 설정을 저장하고 있습니다.";

        window.setTimeout(() => {
            try {
                let savedProjects = readSavedProjects();
                const projectData = {
                    title: projTitleInput.value.trim(),
                    matchType: document.querySelector('input[name="matchType"]:checked').value,
                    hasException: exceptionToggle.checked,
                    exceptionRules: exceptionRules.disabled ? "" : exceptionRules.value.trim()
                };

                if (editingId !== null) {
                    savedProjects = savedProjects.map((project) => (
                        project.id === editingId ? { ...project, ...projectData } : project
                    ));
                    submitProgressMsg.textContent = "완료: 프로젝트가 성공적으로 수정되었습니다.";
                    submitProgressMsg.classList.add("is-success");
                } else {
                    savedProjects.push({ id: Date.now(), ...projectData });
                    submitProgressMsg.textContent = "완료: 프로젝트 등록이 성공적으로 완료되었습니다.";
                    submitProgressMsg.classList.add("is-success");
                }

                writeSavedProjects(savedProjects);
                editingId = null;
                submitBtn.textContent = "프로젝트 등록 및 저장하기";
                projectForm.reset();
                titleTouched = false;
                conditionalBox.hidden = true;
                exceptionRules.disabled = true;
                exceptionRules.value = "";
                clearSessionDraft("project");
                announceDraftStatus(projectDraftStatus, "저장 완료: 프로젝트가 등록되어 작성 중이던 임시 입력값을 삭제했습니다.");
                validateFormState();
                renderProjectList();
            } catch (error) {
                console.error("프로젝트 저장 중 오류가 발생했습니다.", error);
                submitProgressMsg.textContent = "오류: 저장 중 문제가 발생했습니다. 브라우저 저장 공간을 확인한 뒤 다시 시도해 주세요.";
                submitProgressMsg.classList.remove("is-success");
                submitProgressMsg.classList.add("is-error");
            } finally {
                submitBtn.disabled = false;
                resetProjectDraftButton.disabled = false;
            }
        }, 1200);
    });

    validateFormState(false);
    setProjectFilter(activeProjectFilter, false);
});
