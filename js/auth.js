// ============================================================
// ONE CHATTING — Auth Module
// Firebase anonymous auth, URL auto-join, lobby setup:
// stepper, OTP code cells, name input, create/join wiring.
// ============================================================

import { auth, signInAnonymously, onAuthStateChanged } from './firebase.js';
import { state } from './state.js';
import { getOrCreateDisplayName } from './utils.js';
import {
  displayNameInput, codeCells, cardJoin,
  stepperMinus, stepperPlus, stepperVal,
  createRoomBtn, joinRoomBtn, roomNameInput,
} from './dom.js';
import {
  hideLoading, showScreen, updateNameCharCount,
  clearNameError, showNameError,
} from './ui.js';

// Imported lazily via initLobbyEvents to avoid circular deps at parse time
let _handleCreateRoom = null;
let _handleJoinRoom   = null;

export function setRoomHandlers(create, join) {
  _handleCreateRoom = create;
  _handleJoinRoom   = join;
}

// ── Firebase Auth ────────────────────────────────────────────
export function initAuth() {
  onAuthStateChanged(auth, user => {
    if (user) {
      state.currentUser     = user;
      state.myDisplayName   = getOrCreateDisplayName();
      if (displayNameInput) {
        displayNameInput.value = state.myDisplayName;
        updateNameCharCount();
      }
      hideLoading();
      checkUrlRoom();
      showScreen('lobby');
    } else {
      signInAnonymously(auth).catch(err => {
        console.error('Auth error:', err);
        const lt = document.querySelector('.loader-text');
        if (lt) {
          lt.style.color   = '#f87171';
          lt.textContent   = 'Sign-in failed — enable Anonymous Auth in Firebase Console.';
        }
      });
    }
  });
}

// ── URL auto-join (room code in ?room=XXXXXX) ────────────────
export function checkUrlRoom() {
  const code = new URLSearchParams(window.location.search).get('room');
  if (code && /^[A-Z0-9]{6}$/i.test(code)) {
    const upper = code.toUpperCase();
    upper.split('').forEach((ch, i) => { if (codeCells[i]) codeCells[i].value = ch; });
    requestAnimationFrame(() => {
      cardJoin.classList.add('highlighted');
      cardJoin.scrollIntoView({ behavior: 'smooth', block: 'center' });
      codeCells[0]?.focus();
    });
  }
}

// ── Max members stepper ──────────────────────────────────────
export function setMaxMembers(val) {
  state.maxMembers = Math.max(2, Math.min(10, val));
  stepperVal.textContent  = state.maxMembers;
  stepperMinus.disabled   = state.maxMembers <= 2;
  stepperPlus.disabled    = state.maxMembers >= 10;
}

// ── Code cell helpers ────────────────────────────────────────
export function getJoinCode() {
  return Array.from(codeCells).map(c => c.value).join('');
}
export function clearCodeCells() {
  codeCells.forEach(c => (c.value = ''));
  codeCells[0]?.focus();
}

// ── Lobby event wiring (called after room handlers are ready) ─
export function initLobbyEvents() {
  // Stepper
  setMaxMembers(10);
  stepperMinus.addEventListener('click', () => setMaxMembers(state.maxMembers - 1));
  stepperPlus.addEventListener('click',  () => setMaxMembers(state.maxMembers + 1));

  // Create / Join buttons
  createRoomBtn.addEventListener('click', () => _handleCreateRoom?.());
  joinRoomBtn.addEventListener('click',   () => _handleJoinRoom?.());

  // Enter key in room name triggers Create
  if (roomNameInput) {
    roomNameInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); _handleCreateRoom?.(); }
    });
  }

  // Name input: live char count + clear error
  if (displayNameInput) {
    displayNameInput.addEventListener('input', () => {
      updateNameCharCount();
      clearNameError();
    });
    displayNameInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') e.preventDefault();
    });
  }

  // OTP code cells
  codeCells.forEach((cell, idx) => {
    cell.addEventListener('input', () => {
      cell.value = cell.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-1);
      if (cell.value && idx < codeCells.length - 1) codeCells[idx + 1].focus();
    });
    cell.addEventListener('keydown', e => {
      if (e.key === 'Backspace') {
        if (!cell.value && idx > 0) { codeCells[idx - 1].focus(); codeCells[idx - 1].value = ''; }
      }
      if (e.key === 'Enter')      _handleJoinRoom?.();
      if (e.key === 'ArrowLeft'  && idx > 0)                  codeCells[idx - 1].focus();
      if (e.key === 'ArrowRight' && idx < codeCells.length - 1) codeCells[idx + 1].focus();
    });
    cell.addEventListener('paste', e => {
      e.preventDefault();
      const paste = (e.clipboardData || window.clipboardData)
        .getData('text').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      paste.split('').forEach((ch, i) => { if (codeCells[idx + i]) codeCells[idx + i].value = ch; });
      codeCells[Math.min(idx + paste.length, codeCells.length - 1)].focus();
    });
    cell.addEventListener('focus', () => cell.select());
  });
}
