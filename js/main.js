// ============================================================
// ONE CHATTING — Main Entry Point
// Wires all modules together and kicks off the app.
// No business logic lives here — only imports and event glue.
// ============================================================

import { state } from './state.js';
import { $, chatContainer, messageInput, sendBtn, messageForm, scrollBtn, membersBtn, closeMemberBtn, leaveBtn, copyLinkBtn, sbLeaveBtn, sbCopyBtn } from './dom.js';
import { showError, showSuccess, resetTabTitle, updateMuteBtn, closeEmojiPicker } from './ui.js';
import { initAuth, initLobbyEvents, setRoomHandlers } from './auth.js';
import {
  handleCreateRoom, handleJoinRoom,
  exitRoom, handleLeaveRoom,
  setMessageHandlers,
  toggleMembersPanel,
  openQrModal, closeQrModal,
  copyInviteLink,
  exportChat, exportChatPDF, shareRoomCard,
  openSearch, closeSearch, applySearch,
  showShortcutsPanel, closeShortcutsPanel,
  openMobileSheet, closeMobileSheet,
  openRoomInfoPanel, closeRoomInfoPanel, toggleRoomInfoPanel,
  handleUnpinMessage,
  cleanupExpiredRooms,
  initRoomListener,
} from './room.js';
import {
  initMessagesListener,
  handleSubmit,
  handleInputEvent, handleKeydownEvent,
  hideMentionPopup,
} from './messages.js';

// ── Inject handlers into auth.js (breaks circular dep) ───────
setRoomHandlers(handleCreateRoom, handleJoinRoom);

// ── Inject handlers into room.js (breaks circular dep) ───────
setMessageHandlers(initMessagesListener, closeSearch);

// ── Lobby event wiring ────────────────────────────────────────
initLobbyEvents();

// ── Chat event wiring ────────────────────────────────────────
// Send button
sendBtn.addEventListener('pointerdown', e => e.preventDefault());
messageForm.addEventListener('submit', handleSubmit);

// Message input — typing + mention + char count
messageInput.addEventListener('input',   handleInputEvent);
messageInput.addEventListener('keydown', handleKeydownEvent);
messageInput.addEventListener('blur',    () => setTimeout(hideMentionPopup, 150));

// Scroll tracking → FAB + unread badge
chatContainer.addEventListener('scroll', () => {
  const d = chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight;
  state.isAtBottom = d < 80;
  scrollBtn.classList.toggle('visible', !state.isAtBottom);
  if (state.isAtBottom) { state.unreadCount = 0; const badge = $('unread-badge'); if (badge) badge.style.display = 'none'; }
});
scrollBtn.addEventListener('click', () => {
  chatContainer.scrollTop = chatContainer.scrollHeight;
  state.unreadCount = 0; const badge = $('unread-badge'); if (badge) badge.style.display = 'none';
});

// Members panel
membersBtn.addEventListener('click', toggleMembersPanel);
closeMemberBtn.addEventListener('click', toggleMembersPanel);

// Leave & copy
if (leaveBtn)  leaveBtn.addEventListener('click', handleLeaveRoom);
if (copyLinkBtn) copyLinkBtn.addEventListener('click', copyInviteLink);
if (sbLeaveBtn) sbLeaveBtn.addEventListener('click', handleLeaveRoom);
if (sbCopyBtn)  sbCopyBtn.addEventListener('click', copyInviteLink);

// Reply cancel
const replyCancelBtn = $('reply-cancel-btn');
if (replyCancelBtn) replyCancelBtn.addEventListener('click', () => {
  import('./ui.js').then(m => m.cancelReply());
});

// Unified click handler — close emoji picker, action bars, members panel
document.addEventListener('click', e => {
  closeEmojiPicker();
  if (!e.target.closest('.msg-actions')) {
    document.querySelectorAll('.msg-actions.active').forEach(el => el.classList.remove('active'));
  }
  if (state.membersPanelOpen && !document.getElementById('members-panel')?.contains(e.target)
      && !membersBtn.contains(e.target)) {
    toggleMembersPanel();
  }
});

// Escape — dismisses everything in priority order
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if ($('mobile-sheet')?.classList.contains('mobile-sheet--open')) { closeMobileSheet(); return; }
  if ($('shortcuts-modal')?.style.display === 'flex') { closeShortcutsPanel(); return; }
  if ($('qr-modal')?.style.display === 'flex') { closeQrModal(); return; }
  if (state.searchActive) { closeSearch(); return; }
  if (state.editingMsgId) return;
  if (state.openPickerMsgId) { closeEmojiPicker(); return; }
  if (state.replyingTo) { import('./ui.js').then(m => m.cancelReply()); return; }
  if (state.membersPanelOpen) { toggleMembersPanel(); return; }
  if ($('room-info-panel')?.classList.contains('open')) { closeRoomInfoPanel(); return; }
  document.querySelectorAll('.msg-actions.active').forEach(el => el.classList.remove('active'));
});

// ── QR Modal ─────────────────────────────────────────────────
const qrBtn       = $('qr-btn');
const qrBtnMobile = $('qr-btn-mobile');
const qrClose     = $('qr-close');
const qrCopyBtn   = $('qr-copy-btn');
const qrModalEl   = $('qr-modal');
if (qrBtn)       qrBtn.addEventListener('click', openQrModal);
if (qrBtnMobile) qrBtnMobile.addEventListener('click', openQrModal);
if (qrClose)     qrClose.addEventListener('click', closeQrModal);
if (qrCopyBtn)   qrCopyBtn.addEventListener('click', () => { closeQrModal(); copyInviteLink(); });
if (qrModalEl)   qrModalEl.addEventListener('click', e => { if (e.target === qrModalEl) closeQrModal(); });

// ── Export / share ────────────────────────────────────────────
const exportBtn    = $('export-btn');
const exportPdfBtn = $('export-pdf-btn');
const shareCardBtn = $('share-card-btn');
if (exportBtn)    exportBtn.addEventListener('click', exportChat);
if (exportPdfBtn) exportPdfBtn.addEventListener('click', exportChatPDF);
if (shareCardBtn) shareCardBtn.addEventListener('click', shareRoomCard);

// ── Pin banner ────────────────────────────────────────────────
const pinUnpinBtnEl = $('pin-unpin-btn');
if (pinUnpinBtnEl) pinUnpinBtnEl.addEventListener('click', handleUnpinMessage);

// ── Search ────────────────────────────────────────────────────
const searchBtnMobile  = $('search-btn-mobile');
const searchBtnSb      = $('search-btn-sb');
const searchCloseBtnEl = $('search-close-btn');
const searchInputEl    = $('search-input');
if (searchBtnMobile)  searchBtnMobile.addEventListener('click', openSearch);
if (searchBtnSb)      searchBtnSb.addEventListener('click', openSearch);
if (searchCloseBtnEl) searchCloseBtnEl.addEventListener('click', closeSearch);
if (searchInputEl) {
  searchInputEl.addEventListener('input',   () => applySearch(searchInputEl.value));
  searchInputEl.addEventListener('keydown', e => { if (e.key === 'Escape') closeSearch(); });
}

// ── Sound (mute) button ───────────────────────────────────────
const muteBtn = $('mute-btn');
if (muteBtn) {
  updateMuteBtn();
  muteBtn.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    localStorage.setItem('oc_sound', String(state.soundEnabled));
    updateMuteBtn();
    showSuccess(state.soundEnabled ? 'Sound on 🔔' : 'Sound muted 🔇');
  });
}

// ── Shortcuts panel ───────────────────────────────────────────
const shortcutsBtn   = $('shortcuts-btn');
const shortcutsClose = $('shortcuts-close');
const shortcutsModal = $('shortcuts-modal');
if (shortcutsBtn)   shortcutsBtn.addEventListener('click', showShortcutsPanel);
if (shortcutsClose) shortcutsClose.addEventListener('click', closeShortcutsPanel);
if (shortcutsModal) shortcutsModal.addEventListener('click', e => { if (e.target === shortcutsModal) closeShortcutsPanel(); });

// Ctrl+/ → shortcuts | Ctrl+K → search
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === '/') {
    e.preventDefault();
    ($('shortcuts-modal')?.style.display === 'flex') ? closeShortcutsPanel() : showShortcutsPanel();
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
    e.preventDefault();
    if (!state.currentRoomId) return;
    state.searchActive ? $('search-input')?.focus() : openSearch();
  }
});

// ── Mobile bottom sheet ────────────────────────────────────────
const mobileSheetBackdrop = $('mobile-sheet-backdrop');
if (mobileSheetBackdrop) mobileSheetBackdrop.addEventListener('click', closeMobileSheet);

const msActions = {
  'ms-qr':         () => { closeMobileSheet(); openQrModal(); },
  'ms-export-txt': () => { closeMobileSheet(); exportChat(); },
  'ms-export-pdf': () => { closeMobileSheet(); exportChatPDF(); },
  'ms-share-card': () => { closeMobileSheet(); shareRoomCard(); },
  'ms-search':     () => { closeMobileSheet(); state.searchActive ? $('search-input')?.focus() : openSearch(); },
  'ms-shortcuts':  () => { closeMobileSheet(); showShortcutsPanel(); },
  'ms-leave':      () => { closeMobileSheet(); handleLeaveRoom(); },
};
Object.entries(msActions).forEach(([id, fn]) => { const btn = $(id); if (btn) btn.addEventListener('click', fn); });

// ── Room Info Panel (mobile) ──────────────────────────────────
const moreBtn = $('more-btn-mobile');
if (moreBtn) moreBtn.addEventListener('click', toggleRoomInfoPanel);
chatContainer?.addEventListener('click', closeRoomInfoPanel);

const ripActions = {
  'rip-qr':     () => { closeRoomInfoPanel(); openQrModal(); },
  'rip-search': () => { closeRoomInfoPanel(); state.searchActive ? $('search-input')?.focus() : openSearch(); },
  'rip-pdf':    () => { closeRoomInfoPanel(); exportChatPDF(); },
  'rip-share':  () => { closeRoomInfoPanel(); shareRoomCard(); },
  'rip-txt':    () => { closeRoomInfoPanel(); exportChat(); },
  'rip-leave':  () => { closeRoomInfoPanel(); handleLeaveRoom(); },
};
Object.entries(ripActions).forEach(([id, fn]) => { const btn = $(id); if (btn) btn.addEventListener('click', fn); });

// ── Desktop chat bar ──────────────────────────────────────────
const dcbBtns = {
  'dcb-search': () => { state.searchActive ? $('search-input')?.focus() : openSearch(); },
  'dcb-pdf':    exportChatPDF,
  'dcb-share':  shareRoomCard,
};
Object.entries(dcbBtns).forEach(([id, fn]) => { const btn = $(id); if (btn) btn.addEventListener('click', fn); });

// ── Sidebar copy/leave (desktop) ──────────────────────────────
const sbExportBtn = $('export-btn');
if (sbExportBtn) sbExportBtn.addEventListener('click', exportChat);

// —— Tab focus → reset unread title ——————————————————————————————
window.addEventListener('focus', resetTabTitle);
document.addEventListener('visibilitychange', () => { if (!document.hidden) resetTabTitle(); });

// —— Problem 4 Fix: Tab hidden → PAUSE Firestore listeners ——————
// Pausing listeners when tab is backgrounded cuts onSnapshot reads
// by 80%+ for inactive users. Listeners resume instantly on focus.
document.addEventListener('visibilitychange', () => {
  if (!state.currentRoomId) return;
  if (document.hidden) {
    // Pause both listeners
    state.unsubMessages?.(); state.unsubMessages = null;
    state.unsubRoom?.();     state.unsubRoom     = null;
  } else {
    // Resume on tab focus
    initRoomListener(state.currentRoomId);
    import('./messages.js').then(m => m.initMessagesListener(state.currentRoomId));
  }
});

// —— Problem 2 Fix: Lazy expired room cleanup on app open —————
// Silently runs on every page load. Distributed across all users.
// No backend, no cron job, no Cloud Function needed.
cleanupExpiredRooms();

// ── Page close — best-effort member removal ───────────────────
window.addEventListener('pagehide', () => {
  if (!state.currentRoomId || !state.currentUser) return;
  try {
    import('./firebase.js').then(({ db, doc, updateDoc, deleteField }) => {
      updateDoc(doc(db, 'rooms', state.currentRoomId), {
        [`members.${state.currentUser.uid}`]: deleteField(),
      });
    });
  } catch (_) {}
});

// ── Kick off ──────────────────────────────────────────────────
initAuth();
