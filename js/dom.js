// ============================================================
// ONE CHATTING — DOM References
// All getElementById / querySelector calls in one place.
// Every other module imports named refs from here instead of
// calling document.getElementById inline.
// ============================================================

export const $  = id  => document.getElementById(id);
export const $$ = sel => document.querySelectorAll(sel);

// ── Loading / screens ────────────────────────────────────────
export const loadingScreen    = $('loading-screen');
export const loaderText       = document.querySelector('.loader-text');
export const screenLobby      = $('screen-lobby');
export const screenChat       = $('screen-chat');

// ── Lobby ────────────────────────────────────────────────────
export const roomNameInput    = $('room-name-input');
export const stepperMinus     = $('stepper-minus');
export const stepperPlus      = $('stepper-plus');
export const stepperVal       = $('stepper-value');
export const createRoomBtn    = $('create-room-btn');
export const cardJoin         = $('card-join');
export const joinRoomBtn      = $('join-room-btn');
export const codeCells        = $$('.code-cell');

// ── Chat (mobile header) ────────────────────────────────────
export const leaveBtn         = $('leave-btn');
export const headerRoomName   = $('header-room-name');
export const roomCodeDisplay  = $('room-code-display');
export const copyLinkBtn      = $('copy-link-btn');
export const membersBtn       = $('members-btn');
export const memberCount      = $('member-count');
export const membersPanel     = $('members-panel');
export const closeMemberBtn   = $('close-members-btn');
export const membersList      = $('members-list');

// ── Chat area ────────────────────────────────────────────────
export const chatContainer    = $('chat-container');
export const scrollBtn        = $('scroll-btn');
export const messageForm      = $('message-form');
export const messageInput     = $('message-input');
export const sendBtn          = $('send-btn');
export const charCountEl      = $('char-count');

// ── Toasts ───────────────────────────────────────────────────
export const errorToast       = $('error-toast');
export const successToast     = $('success-toast');

// ── Sidebar (desktop) ────────────────────────────────────────
export const sbRoomName       = $('sb-room-name');
export const sbRoomCode       = $('sb-room-code');
export const sbCopyBtn        = $('sb-copy-btn');
export const sbLeaveBtn       = $('sb-leave-btn');
export const sbMemberCount    = $('sb-member-count');
export const sbMembersList    = $('sb-members-list');

// ── Name input (lobby) ───────────────────────────────────────
export const displayNameInput = $('display-name-input');
export const nameErrorEl      = $('name-error');
export const nameCharCount    = $('name-char-count');

// ── Mention popup ────────────────────────────────────────────
export const mentionPopup     = $('mention-popup');
