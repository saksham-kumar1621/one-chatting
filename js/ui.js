// ============================================================
// ONE CHATTING — UI Module
// Pure UI functions: toasts, screen switching, sound, tab
// title, char counts, scroll, reply bar, emoji picker close,
// unread badge, mute button, name validation.
// No Firebase.  Depends on: state, dom.
// ============================================================

import { state } from './state.js';
import {
  loadingScreen, screenLobby, screenChat,
  errorToast, successToast,
  messageInput, charCountEl, sendBtn,
  displayNameInput, nameCharCount, nameErrorEl,
  chatContainer,
} from './dom.js';

const BASE_TITLE = document.title;

// ── Screen switching ─────────────────────────────────────────
export function showScreen(name) {
  screenLobby.classList.toggle('active', name === 'lobby');
  screenChat.classList.toggle('active', name === 'chat');
  document.body.classList.toggle('in-chat', name === 'chat');
}
export function hideLoading() {
  loadingScreen.classList.add('hidden');
}

// ── Toasts ───────────────────────────────────────────────────
export function showError(msg) {
  errorToast.textContent = msg;
  errorToast.classList.add('visible');
  clearTimeout(state.errTimer);
  state.errTimer = setTimeout(() => errorToast.classList.remove('visible'), 5000);
}
export function showSuccess(msg) {
  successToast.textContent = msg;
  successToast.classList.add('visible');
  clearTimeout(state.okTimer);
  state.okTimer = setTimeout(() => successToast.classList.remove('visible'), 3000);
}

// ── Scroll helpers ───────────────────────────────────────────
export function autoScroll() {
  // Double-rAF: first frame commits layout, second reads final scrollHeight
  requestAnimationFrame(() => requestAnimationFrame(() => {
    chatContainer.scrollTop = chatContainer.scrollHeight;
  }));
}

// ── Input helpers ─────────────────────────────────────────────
export function updateCharCount() {
  const len = messageInput.value.length;
  charCountEl.textContent = `${len}/500`;
  charCountEl.classList.toggle('warn',   len >= 350 && len < 450);
  charCountEl.classList.toggle('danger', len >= 450);
}
export function updateNameCharCount() {
  if (!displayNameInput || !nameCharCount) return;
  const len = displayNameInput.value.length;
  nameCharCount.textContent = `${len}/20`;
  nameCharCount.classList.toggle('warn',   len >= 16 && len < 20);
  nameCharCount.classList.toggle('danger', len >= 20);
}
export function autoResizeTx() {
  messageInput.style.height = 'auto';
  messageInput.style.height = `${Math.min(messageInput.scrollHeight, 120)}px`;
}
export function resetTxHeight() { messageInput.style.height = 'auto'; }
export function setInputState(on) { sendBtn.disabled = !on; }

// ── Sound ────────────────────────────────────────────────────
export function playPing() {
  if (!state.soundEnabled) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const now = ctx.currentTime;
    [[880, 0, 0.06], [659, 0.07, 0.13]].forEach(([freq, start, end]) => {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now + start);
      gain.gain.linearRampToValueAtTime(0.18, now + start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + end);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now + start); osc.stop(now + end + 0.01);
    });
  } catch (_) {}
}

// ── Tab title unread ─────────────────────────────────────────
export function updateTabTitle() {
  document.title = state.tabUnread > 0 ? `(${state.tabUnread}) ${BASE_TITLE}` : BASE_TITLE;
}
export function resetTabTitle() {
  state.tabUnread = 0;
  updateTabTitle();
}

// ── Name validation & error display ─────────────────────────
export function validateName(name) {
  const t = name.trim();
  if (t.length < 2)  return 'Name must be at least 2 characters.';
  if (t.length > 20) return 'Name can be at most 20 characters.';
  if (!/^[a-zA-Z0-9 _\-]+$/.test(t)) return 'Letters, numbers, spaces, - and _ only.';
  return null;
}
export function showNameError(msg) {
  if (!nameErrorEl) return;
  nameErrorEl.textContent = msg;
  nameErrorEl.classList.add('visible');
  displayNameInput.classList.add('input-error');
  displayNameInput.focus();
  displayNameInput.select();
}
export function clearNameError() {
  if (!nameErrorEl) return;
  nameErrorEl.textContent = '';
  nameErrorEl.classList.remove('visible');
  displayNameInput?.classList.remove('input-error');
}

// ── Reply bar ────────────────────────────────────────────────
export function setReply(msg) {
  state.replyingTo = { id: msg.id, text: msg.text, name: msg.displayName || 'Anonymous' };
  const bar = document.getElementById('reply-bar');
  if (!bar) return;
  document.getElementById('reply-bar-name').textContent = state.replyingTo.name;
  document.getElementById('reply-bar-text').textContent = state.replyingTo.text;
  bar.style.display = 'flex';
  messageInput.focus();
}
export function cancelReply() {
  state.replyingTo = null;
  const bar = document.getElementById('reply-bar');
  if (bar) bar.style.display = 'none';
}

// ── Emoji picker close ───────────────────────────────────────
export function closeEmojiPicker() {
  if (!state.openPickerMsgId) return;
  document.getElementById(`picker-${state.openPickerMsgId}`)?.remove();
  state.openPickerMsgId = null;
}

// ── Unread badge ─────────────────────────────────────────────
export function updateUnreadBadge() {
  const badge = document.getElementById('unread-badge');
  if (!badge) return;
  if (state.unreadCount <= 0) {
    badge.style.display = 'none';
  } else {
    badge.style.display = 'flex';
    badge.textContent = state.unreadCount > 99 ? '99+' : String(state.unreadCount);
  }
}

// ── Mute button ──────────────────────────────────────────────
export function updateMuteBtn() {
  const muteBtn = document.getElementById('mute-btn');
  if (!muteBtn) return;
  muteBtn.innerHTML = state.soundEnabled
    ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>'
    : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
  muteBtn.title = state.soundEnabled ? 'Mute notifications' : 'Unmute notifications';
}
