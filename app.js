// ============================================================
// ONE CHATTING — Private Room Chat
// Firebase v9 Modular SDK
// ============================================================

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import {
  getAuth,
  signInAnonymously,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteField,
  arrayUnion,
  arrayRemove,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';

// ── Firebase Config ──────────────────────────────────────────
const firebaseConfig = {
  apiKey: "AIzaSyBuTffPayws7c_TlXyDn4IwyQYk9U0f5yQ",
  authDomain: "chatting-9b0bd.firebaseapp.com",
  databaseURL: "https://chatting-9b0bd-default-rtdb.firebaseio.com",
  projectId: "chatting-9b0bd",
  storageBucket: "chatting-9b0bd.firebasestorage.app",
  messagingSenderId: "239219464419",
  appId: "1:239219464419:web:7428d2011f386025a9cdd6",
  measurementId: "G-PWYG0N3KP4"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// ── Display Name Pool ─────────────────────────────────────────
const ADJ = ['Swift', 'Cosmic', 'Neon', 'Silent', 'Bold', 'Lunar', 'Glitch', 'Pixel', 'Wandering', 'Frosty', 'Stealth', 'Aurora', 'Blazing', 'Crimson', 'Drifting'];
const NOUN = ['Panda', 'Comet', 'Shark', 'Phoenix', 'Ghost', 'Sparrow', 'Titan', 'Echo', 'Fox', 'Storm', 'Cipher', 'Raven', 'Nova', 'Lynx', 'Haze'];
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, no 1/I

// ── Helpers ──────────────────────────────────────────────────
function randomName() {
  return `${ADJ[Math.random() * ADJ.length | 0]} ${NOUN[Math.random() * NOUN.length | 0]}`;
}

function getOrCreateDisplayName() {
  let name = sessionStorage.getItem('oc_display_name');
  if (!name) { name = randomName(); sessionStorage.setItem('oc_display_name', name); }
  return name;
}

function generateRoomCode() {
  return Array.from({ length: 6 }, () => ROOM_CHARS[Math.random() * ROOM_CHARS.length | 0]).join('');
}

// Consistent avatar color derived from display name
// Returns {fg, bg} from AVATAR_COLORS using same hash as message avatars
function nameToColor(name = '') {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  const [fg, bg] = AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
  return { fg, bg, gradient: `linear-gradient(135deg, ${bg}, ${bg}dd)` };
}

function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  const d = document.createElement('div');
  d.appendChild(document.createTextNode(str));
  return d.innerHTML;
}

function formatTime(date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDate(date) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yest = new Date(today.getTime() - 86_400_000);
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  if (day.getTime() === today.getTime()) return 'Today';
  if (day.getTime() === yest.getTime()) return 'Yesterday';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

// ── DOM ───────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);

const loadingScreen = $('loading-screen');
const loaderText = document.querySelector('.loader-text');
const screenLobby = $('screen-lobby');
const screenChat = $('screen-chat');
// Lobby
const roomNameInput = $('room-name-input');
const stepperMinus = $('stepper-minus');
const stepperPlus = $('stepper-plus');
const stepperVal = $('stepper-value');
const createRoomBtn = $('create-room-btn');
const cardJoin = $('card-join');
const joinRoomBtn = $('join-room-btn');
const codeCells = $$('.code-cell');
// Chat
const leaveBtn = $('leave-btn');
const headerRoomName = $('header-room-name');
const roomCodeDisplay = $('room-code-display');
const copyLinkBtn = $('copy-link-btn');
const membersBtn = $('members-btn');
const memberCount = $('member-count');
const membersPanel = $('members-panel');
const closeMemberBtn = $('close-members-btn');
const membersList = $('members-list');
const chatContainer = $('chat-container');
const scrollBtn = $('scroll-btn');
const messageForm = $('message-form');
const messageInput = $('message-input');
const sendBtn = $('send-btn');
const charCountEl = $('char-count');
const errorToast = $('error-toast');
const successToast = $('success-toast');
// Sidebar (desktop)
const sbRoomName = $('sb-room-name');
const sbRoomCode = $('sb-room-code');
const sbCopyBtn = $('sb-copy-btn');
const sbLeaveBtn = $('sb-leave-btn');
const sbMemberCount = $('sb-member-count');
const sbMembersList = $('sb-members-list');
// Name input
const displayNameInput = $('display-name-input');
const nameErrorEl = $('name-error');
const nameCharCount = $('name-char-count');

// ── State ─────────────────────────────────────────────────────
let currentUser = null;
let myDisplayName = '';
let currentRoomId = null;
let currentRoomCode = null;
let currentRoomData = null;
let unsubMessages = null;
let unsubRoom = null;
let errTimer = null;
let okTimer = null;
let isAtBottom = true;
let maxMembers = 10;
let membersPanelOpen = false;
// Incremental render state — prevents full DOM rebuild on every message
const renderedMsgIds = new Set();
let allRenderedMsgs = [];

// ── New feature state ─────────────────────────────────────────
let replyingTo = null;   // { id, text, name } or null
let unreadCount = 0;
let typingTimeout = null;
let expiryInterval = null;
// Reactions
const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];
const reactionsCache = new Map(); // msgId -> JSON string
let openPickerMsgId = null;

// ── Feature: Message Edit / Delete / Pin caches ───────────────
const msgTextCache    = new Map(); // msgId → text string
const msgDeletedCache = new Map(); // msgId → boolean
let editingMsgId = null;           // msgId currently being inline-edited

// ── Feature: Search ──────────────────────────────────────────
let searchActive = false;

// ── Feature: Sound notification ─────────────────────────────────
let soundEnabled = localStorage.getItem('oc_sound') !== 'false';
function playPing() {
  if (!soundEnabled) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const now = ctx.currentTime;
    [[880, 0, 0.06], [659, 0.07, 0.13]].forEach(([freq, start, end]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now + start);
      gain.gain.linearRampToValueAtTime(0.18, now + start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + end);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now + start); osc.stop(now + end + 0.01);
    });
  } catch (_) { /* silent fail */ }
}

// ── Feature: Tab title unread count ─────────────────────────────
const BASE_TITLE = document.title;
let tabUnread = 0; // separate counter just for the title
function updateTabTitle() {
  document.title = tabUnread > 0 ? `(${tabUnread}) ${BASE_TITLE}` : BASE_TITLE;
}
// Reset when the window regains focus (covers: tab switch, window switch, side-by-side)
function resetTabTitle() {
  tabUnread = 0;
  updateTabTitle();
}
window.addEventListener('focus', resetTabTitle);
document.addEventListener('visibilitychange', () => { if (!document.hidden) resetTabTitle(); });

// ── Feature: Message text formatter (runs after HTML-escape) ─────
// members = array of display name strings in the current room (optional)
function formatMsgText(escaped, members = []) {
  // ── Fenced code blocks ```lang\ncode\n``` (run FIRST before other formatting)
  escaped = escaped.replace(/```([a-zA-Z0-9]*)\r?\n([\s\S]*?)```/g, (_, lang, code) => {
    const cls = lang ? ` class="language-${lang.toLowerCase()}"` : '';
    return `<pre class="msg-pre"><code${cls}>${code.trimEnd()}</code></pre>`;
  });
  // ── Single-line code fence ```code``` (no newline)
  escaped = escaped.replace(/```([^`\n]+?)```/g, '<code class="msg-code">$1</code>');

  escaped = escaped.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  escaped = escaped.replace(/\*([^*\n]+?)\*/g, '<strong>$1</strong>');
  escaped = escaped.replace(/_([^_\n]+?)_/g, '<em>$1</em>');
  escaped = escaped.replace(/`([^`\n]+?)`/g, '<code class="msg-code">$1</code>');
  // URLs — linkify https://... AND bare domains (netlify.com, www.github.com, etc.)

  // Uses a regex literal to avoid double-escaping issues.

  escaped = escaped.replace(

    /(https?:\/\/[^\s<>\"']+)|(?<![=\"\w\-\/>])\b((?:www\.)?[a-zA-Z0-9][a-zA-Z0-9-]*\.(?:com|net|org|io|co|app|dev|edu|gov|me|xyz|ai|tech|tv|uk|in|us|ca|de|fr|au|media|store|site|live|news|social|chat|to)(?:\/[^\s<>\"'),!?]*)?)\b/g,

    (_, full, bare) => {

      const href = full || ('https://' + bare);

      const text = full || bare;

      return `<a href="${href}" target="_blank" rel="noopener noreferrer" class="msg-link">${text}</a>`;

    }

  );

  // @mentions — ONLY highlight names that are real room members
  if (members.length > 0) {
    members.forEach(name => {
      // Match on first word of the member's display name (e.g. "Blazing" from "Blazing Nova")
      const firstName = name.split(' ')[0];
      const safe = firstName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      escaped = escaped.replace(
        new RegExp('(?<![\\w/])@(' + safe + ')\\b', 'gi'),
        '<span class="msg-mention">@$1</span>'
      );
    });
  }
  return escaped;
}

// ── Feature: Rich Link Preview (Instagram / Telegram style) ────
const linkPreviewCache = new Map(); // url → data object or null

function extractFirstUrl(text) {
  // 1. Try full URL with protocol
  let m = text.match(/(https?:\/\/[^\s<>"']{4,})/);
  if (m) return m[1];
  // 2. Try bare domain — auto-prepend https://
  const TLDS = 'com|net|org|io|co|app|dev|edu|gov|me|xyz|ai|tech|tv|uk|in|us|ca|de|fr|au|media|store|site|live|news|social|chat|to';
  m = text.match(
    new RegExp('\\b((?:www\\.)?[a-zA-Z0-9][a-zA-Z0-9-]*\\.(?:' + TLDS + ')(?:\\/[^\\s,.)!?]*)?)\\b')
  );
  if (m) return 'https://' + m[1];
  return null;
}

function getDomain(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); }
  catch { return url; }
}

function renderLinkPreview(bubble, url) {
  const domain  = getDomain(url);
  const favicon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`;

  const card = document.createElement('a');
  card.className   = 'link-card';
  card.href        = url;
  card.target      = '_blank';
  card.rel         = 'noopener noreferrer';
  card.setAttribute('aria-label', `Open link: ${domain}`);

  // Initial skeleton — shown immediately
  card.innerHTML = `
    <div class="lc-body">
      <div class="lc-header">
        <img class="lc-favicon" src="${favicon}" alt="" width="14" height="14" onerror="this.style.display='none'" />
        <span class="lc-domain">${escapeHtml(domain)}</span>
      </div>
      <div class="lc-title lc-shimmer">Loading preview…</div>
    </div>`;
  bubble.appendChild(card);

  // Already cached?
  if (linkPreviewCache.has(url)) {
    applyLinkPreviewData(card, url, linkPreviewCache.get(url));
    return;
  }

  // Async fetch via microlink.io (free, no key needed)
  fetchLinkMeta(url).then(data => {
    linkPreviewCache.set(url, data);
    applyLinkPreviewData(card, url, data);
  });
}

async function fetchLinkMeta(url) {
  // ── Attempt 1: jsonlink.io — fast, free, reliable CORS ──────
  try {
    const res  = await Promise.race([
      fetch(`https://jsonlink.io/api/extract?url=${encodeURIComponent(url)}`),
      new Promise((_, rej) => setTimeout(() => rej('timeout'), 7000))
    ]);
    const d = await res.json();
    if (d?.title) {
      return {
        title:       d.title,
        description: d.description || '',
        image:       d.images?.[0] ? { url: d.images[0] } : null
      };
    }
  } catch (_) {}

  // ── Attempt 2: microlink.io fallback ─────────────────────────
  try {
    const res  = await Promise.race([
      fetch(`https://api.microlink.io/?url=${encodeURIComponent(url)}&palette=false&audio=false&video=false&iframe=false`),
      new Promise((_, rej) => setTimeout(() => rej('timeout'), 7000))
    ]);
    const d = await res.json();
    if (d?.status === 'success' && d.data?.title) return d.data;
  } catch (_) {}

  return null;   // both failed — card stays as domain+favicon
}

function applyLinkPreviewData(card, url, data) {
  const domain  = getDomain(url);
  const favicon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`;
  const title   = data?.title   || domain;
  const desc    = data?.description
    ? data.description.slice(0, 130) + (data.description.length > 130 ? '…' : '')
    : '';
  const imgUrl  = data?.image?.url || data?.screenshot?.url || null;

  card.innerHTML = `
    ${imgUrl ? `<img class="lc-image" src="${escapeHtml(imgUrl)}" alt="" loading="lazy" onerror="this.remove()" />` : ''}
    <div class="lc-body">
      <div class="lc-header">
        <img class="lc-favicon" src="${favicon}" alt="" width="14" height="14" onerror="this.style.display='none'" />
        <span class="lc-domain">${escapeHtml(domain)}</span>
      </div>
      <div class="lc-title">${escapeHtml(title)}</div>
      ${desc ? `<div class="lc-desc">${escapeHtml(desc)}</div>` : ''}
    </div>`;
}

// ── Screen Switching ──────────────────────────────────────────
function showScreen(name) {
  screenLobby.classList.toggle('active', name === 'lobby');
  screenChat.classList.toggle('active', name === 'chat');
  document.body.classList.toggle('in-chat', name === 'chat');
}

// ── Name validation ───────────────────────────────────────────
function validateName(name) {
  const t = name.trim();
  if (t.length < 2) return 'Name must be at least 2 characters.';
  if (t.length > 20) return 'Name can be at most 20 characters.';
  if (!/^[a-zA-Z0-9 _\-]+$/.test(t)) return 'Letters, numbers, spaces, - and _ only.';
  return null;
}

function showNameError(msg) {
  nameErrorEl.textContent = msg;
  nameErrorEl.classList.add('visible');
  displayNameInput.classList.add('input-error');
  displayNameInput.focus();
  displayNameInput.select();
}

function clearNameError() {
  nameErrorEl.textContent = '';
  nameErrorEl.classList.remove('visible');
  displayNameInput.classList.remove('input-error');
}

// ── Auth ──────────────────────────────────────────────────────
function initAuth() {
  onAuthStateChanged(auth, user => {
    if (user) {
      currentUser = user;
      myDisplayName = getOrCreateDisplayName();
      // Populate the name input with the stored/random name
      if (displayNameInput) {
        displayNameInput.value = myDisplayName;
        updateNameCharCount();
      }
      hideLoading();
      checkUrlRoom();
      showScreen('lobby');
    } else {
      signInAnonymously(auth).catch(err => {
        console.error('Auth error:', err);
        loaderText.style.color = '#f87171';
        loaderText.textContent = 'Sign-in failed — enable Anonymous Auth in Firebase Console.';
      });
    }
  });
}

// ── URL Auto-join ─────────────────────────────────────────────
function checkUrlRoom() {
  const code = new URLSearchParams(window.location.search).get('room');
  if (code && /^[A-Z0-9]{6}$/i.test(code)) {
    const upper = code.toUpperCase();
    // Fill OTP cells
    upper.split('').forEach((ch, i) => { if (codeCells[i]) codeCells[i].value = ch; });
    // Scroll join card into view after render
    requestAnimationFrame(() => {
      cardJoin.classList.add('highlighted');
      cardJoin.scrollIntoView({ behavior: 'smooth', block: 'center' });
      codeCells[0]?.focus();
    });
  }
}

// ── Stepper ───────────────────────────────────────────────────
function setMaxMembers(val) {
  maxMembers = Math.max(2, Math.min(10, val));
  stepperVal.textContent = maxMembers;
  stepperMinus.disabled = maxMembers <= 2;
  stepperPlus.disabled = maxMembers >= 10;
}
setMaxMembers(10); // initial

// ── OTP Code Cells ────────────────────────────────────────────
codeCells.forEach((cell, idx) => {
  cell.addEventListener('input', () => {
    cell.value = cell.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-1);
    if (cell.value && idx < codeCells.length - 1) codeCells[idx + 1].focus();
  });
  cell.addEventListener('keydown', e => {
    if (e.key === 'Backspace') {
      if (!cell.value && idx > 0) { codeCells[idx - 1].focus(); codeCells[idx - 1].value = ''; }
    }
    if (e.key === 'Enter') handleJoinRoom();
    if (e.key === 'ArrowLeft' && idx > 0) codeCells[idx - 1].focus();
    if (e.key === 'ArrowRight' && idx < codeCells.length - 1) codeCells[idx + 1].focus();
  });
  cell.addEventListener('paste', e => {
    e.preventDefault();
    const paste = (e.clipboardData || window.clipboardData).getData('text')
      .toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    paste.split('').forEach((ch, i) => { if (codeCells[idx + i]) codeCells[idx + i].value = ch; });
    const next = Math.min(idx + paste.length, codeCells.length - 1);
    codeCells[next].focus();
  });
  // Select all on focus for easy overwrite
  cell.addEventListener('focus', () => cell.select());
});

function getJoinCode() {
  return Array.from(codeCells).map(c => c.value).join('');
}

function clearCodeCells() {
  codeCells.forEach(c => (c.value = ''));
  codeCells[0]?.focus();
}

// ── Create Room ───────────────────────────────────────────────
async function handleCreateRoom() {
  // Validate display name first
  const chosenName = displayNameInput.value.trim();
  const nameErr = validateName(chosenName);
  if (nameErr) { showNameError(nameErr); return; }
  clearNameError();

  // Commit name
  myDisplayName = chosenName;
  sessionStorage.setItem('oc_display_name', myDisplayName);

  createRoomBtn.disabled = true;
  createRoomBtn.innerHTML = `<span class="btn-spinner"></span> Creating…`;

  try {
    const code = generateRoomCode();
    const roomName = roomNameInput.value.trim() || `Room ${code}`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h from now

    const purposeInput = $('room-purpose-input');
    const purpose = purposeInput ? purposeInput.value.trim().slice(0, 60) : '';
    const roomRef = await addDoc(collection(db, 'rooms'), {
      roomCode: code,
      name: roomName,
      purpose: purpose || '',
      createdAt: serverTimestamp(),
      createdBy: currentUser.uid,
      maxMembers: maxMembers,
      members: { [currentUser.uid]: myDisplayName },
      expiresAt: expiresAt,
    });

    await addDoc(collection(db, 'rooms', roomRef.id, 'messages'), {
      type: 'system',
      text: `${myDisplayName} created this room`,
      createdAt: serverTimestamp(),
      uid: currentUser.uid,
      displayName: myDisplayName,
    });

    history.pushState({}, '', `?room=${code}`);
    enterRoom(roomRef.id, code, roomName);
  } catch (err) {
    console.error('Create room error:', err);
    showError('Failed to create room. Check connection.');
  } finally {
    createRoomBtn.disabled = false;
    createRoomBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Create Room`;
  }
}

// ── Join Room ─────────────────────────────────────────────────
async function handleJoinRoom() {
  // Validate display name first
  const chosenName = displayNameInput.value.trim();
  const nameErr = validateName(chosenName);
  if (nameErr) { showNameError(nameErr); return; }

  const code = getJoinCode();
  if (code.length !== 6 || !/^[A-Z0-9]{6}$/.test(code)) {
    showError('Enter a complete 6-character room code.');
    codeCells[0].focus();
    return;
  }
  clearNameError();

  joinRoomBtn.disabled = true;
  joinRoomBtn.innerHTML = `<span class="btn-spinner"></span> Joining…`;

  try {
    const q = query(collection(db, 'rooms'), where('roomCode', '==', code));
    const snap = await getDocs(q);

    if (snap.empty) {
      showError('Room not found — double-check the code.');
      clearCodeCells();
      return;
    }

    const roomDoc = snap.docs[0];
    const roomData = roomDoc.data();
    const members = roomData.members || {};
    const count = Object.keys(members).length;
    const isAlreadyMember = currentUser.uid in members;

    if (!isAlreadyMember) {
      // ── Name uniqueness check ──────────────────────────────
      const takenNames = Object.values(members).map(n => n.toLowerCase());
      if (takenNames.includes(chosenName.toLowerCase())) {
        // Find the exact taken name for a friendly error message
        const takenExact = Object.values(members).find(
          n => n.toLowerCase() === chosenName.toLowerCase()
        );
        showNameError(`"${takenExact || chosenName}" is already taken in this room. Choose a different name.`);
        return;
      }

      if (count >= roomData.maxMembers) {
        showError(`Room is full (${count}/${roomData.maxMembers} members).`);
        clearCodeCells();
        return;
      }

      // Commit name now that it's clear
      myDisplayName = chosenName;
      sessionStorage.setItem('oc_display_name', myDisplayName);

      await updateDoc(roomDoc.ref, {
        [`members.${currentUser.uid}`]: myDisplayName,
      });
      await addDoc(collection(db, 'rooms', roomDoc.id, 'messages'), {
        type: 'system',
        text: `${myDisplayName} joined the room`,
        createdAt: serverTimestamp(),
        uid: currentUser.uid,
        displayName: myDisplayName,
      });
    } else {
      // Rejoining — just commit the name (may have changed)
      myDisplayName = chosenName;
      sessionStorage.setItem('oc_display_name', myDisplayName);
    }

    history.pushState({}, '', `?room=${code}`);
    enterRoom(roomDoc.id, code, roomData.name || `Room ${code}`);
  } catch (err) {
    console.error('Join error:', err);
    showError('Failed to join. Check your connection.');
  } finally {
    joinRoomBtn.disabled = false;
    joinRoomBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg> Join Room`;
  }
}

// ── Enter Room ────────────────────────────────────────────────
function enterRoom(roomId, code, name) {
  currentRoomId = roomId;
  currentRoomCode = code;

  // Mobile header
  headerRoomName.textContent = name;
  roomCodeDisplay.textContent = code;
  updateRoomAvatar(name, code);
  // Desktop sidebar
  if (sbRoomName) sbRoomName.textContent = name;
  if (sbRoomCode) sbRoomCode.textContent = code;
  // Desktop top bar
  const dcbName = $('dcb-room-name');
  if (dcbName) dcbName.textContent = name;

  isAtBottom = true;
  showScreen('chat');
  initRoomListener(roomId);
  initMessagesListener(roomId);
  requestAnimationFrame(() => messageInput.focus());
}

// ── Room Avatar (colored initial) ──────────────────────────────
const AVATAR_COLORS = [
  ['#a78bfa','#2e1065'],  // violet (primary)
  ['#06b6d4','#0a3d4d'],  // cyan
  ['#3b82f6','#0a2040'],  // blue
  ['#f43f5e','#4c0519'],  // rose
  ['#f59e0b','#3d1f00'],  // amber
  ['#10b981','#052e16'],  // emerald
  ['#e879f9','#4a044e'],  // fuchsia
  ['#0ea5e9','#082f49'],  // sky
  ['#818cf8','#1e1b4b'],  // indigo-light
];
function updateRoomAvatar(name, code) {
  const el = $('room-avatar');
  if (!el) return;
  const letter = (name || code || 'R').trim()[0].toUpperCase();
  const idx = (code || 'A').charCodeAt(0) % AVATAR_COLORS.length;
  const [fg, bg] = AVATAR_COLORS[idx];
  el.textContent = letter;
  el.style.background = `linear-gradient(135deg, ${bg}, ${bg}cc)`;
  el.style.borderColor = fg + '44';
  el.style.color = fg;
  el.style.boxShadow = `0 0 0 2px ${fg}22`;
}

// ── Leave Room ────────────────────────────────────────────────
async function handleLeaveRoom() {
  if (!currentRoomId) return;
  if (leaveBtn) leaveBtn.disabled = true;

  try {
    // Clear our own typing indicator
    clearTyping();
    // System message: left
    await addDoc(collection(db, 'rooms', currentRoomId, 'messages'), {
      type: 'system',
      text: `${myDisplayName} left the room`,
      createdAt: serverTimestamp(),
      uid: currentUser.uid,
      displayName: myDisplayName,
    });
    // Remove from members map
    await updateDoc(doc(db, 'rooms', currentRoomId), {
      [`members.${currentUser.uid}`]: deleteField(),
    });
  } catch (err) {
    console.warn('Leave non-critical error:', err);
  }

  exitRoom();
}

function exitRoom() {
  unsubMessages?.(); unsubMessages = null;
  unsubRoom?.(); unsubRoom = null;

  currentRoomId = null;
  currentRoomCode = null;
  currentRoomData = null;
  if (leaveBtn) leaveBtn.disabled = false;
  membersPanelOpen = false;
  membersPanel.setAttribute('aria-hidden', 'true');
  membersPanel.classList.remove('open');
  membersBtn.classList.remove('active');
  chatContainer.innerHTML = '';
  // Reset incremental-render state for the next room
  renderedMsgIds.clear();
  allRenderedMsgs = [];
  // Reset feature state
  cancelReply();
  unreadCount = 0;
  updateUnreadBadge();
  clearInterval(expiryInterval);
  reactionsCache.clear();
  closeEmojiPicker();
  const typBar = $('typing-bar');
  if (typBar) { typBar.innerHTML = ''; typBar.classList.remove('active'); }
  // Clear new caches
  msgTextCache.clear();
  msgDeletedCache.clear();
  editingMsgId = null;
  // Close search if open
  if (searchActive) closeSearch();
  // Hide pin banner
  const pb = $('pin-banner');
  if (pb) pb.style.display = 'none';

  history.pushState({}, '', window.location.pathname);
  clearCodeCells();
  showScreen('lobby');
}

// ── Best-effort leave on page close ──────────────────────────
// Note: async operations are unreliable in pagehide.
// Ghost members are a known prototype trade-off.
window.addEventListener('pagehide', () => {
  if (!currentRoomId || !currentUser) return;
  // Attempt sync XHR trick (unreliable but best effort)
  try {
    updateDoc(doc(db, 'rooms', currentRoomId), {
      [`members.${currentUser.uid}`]: deleteField(),
    });
  } catch (_) { /* silent */ }
});

// ── Room Listener (members, name, typing, expiry) ─────────────
function initRoomListener(roomId) {
  unsubRoom?.();
  unsubRoom = onSnapshot(doc(db, 'rooms', roomId), snap => {
    if (!snap.exists()) {
      showError('This room no longer exists.');
      exitRoom();
      return;
    }
    currentRoomData = snap.data();
    const members = currentRoomData.members || {};
    const count = Object.keys(members).length;
    const max = currentRoomData.maxMembers;

    memberCount.textContent = `${count}/${max}`;
    if (sbMemberCount) sbMemberCount.textContent = `${count}/${max}`;
    // Update mobile header sub-line
    const hdrSub = $('header-member-sub');
    if (hdrSub) hdrSub.textContent = `${count}/${max} members`;
    const name = currentRoomData.name;
    if (name) {
      headerRoomName.textContent = name;
      if (sbRoomName) sbRoomName.textContent = name;
      updateRoomAvatar(name, currentRoomCode);
    }
    // Feature: Room Purpose
    const purpose = currentRoomData.purpose || '';
    const purposeSlot = $('header-purpose-slot');
    if (purposeSlot) purposeSlot.textContent = purpose;
    const sbPurposeSlot = $('sb-purpose-slot');
    if (sbPurposeSlot) sbPurposeSlot.textContent = purpose;
    const dcbPurpose = $('dcb-purpose');
    if (dcbPurpose) dcbPurpose.textContent = purpose;
    renderMembersList(members);
    renderTypingIndicator(currentRoomData.typing || {});
    startExpiryTimer(currentRoomData.expiresAt);
    renderPinBanner(currentRoomData.pinned || null);
  }, err => {
    console.error('Room listener error:', err);
  });
}

function renderMembersList(members) {
  const entries = Object.entries(members);

  // ── Mobile panel list ──
  membersList.innerHTML = '';
  if (entries.length === 0) {
    membersList.innerHTML = '<li class="member-empty">No members yet</li>';
  } else {
    entries.forEach(([uid, name]) => {
      const isMe = uid === currentUser.uid;
      const { fg, gradient } = nameToColor(name);
      const li = document.createElement('li');
      li.className = `member-item${isMe ? ' member-me' : ''}`;
      li.innerHTML = `
        <span class="member-av" style="background:${gradient};color:${fg};border-color:${fg}55;">${escapeHtml(name.charAt(0).toUpperCase())}</span>
        <span class="member-name">${escapeHtml(name)}</span>
        ${isMe ? '<span class="you-tag">you</span>' : ''}
      `;
      membersList.appendChild(li);
    });
  }

  // ── Desktop sidebar list ──
  if (!sbMembersList) return;
  sbMembersList.innerHTML = '';
  if (entries.length === 0) {
    const li = document.createElement('li');
    li.className = 'sb-member-item'; li.textContent = 'No members yet';
    sbMembersList.appendChild(li);
  } else {
    entries.forEach(([uid, name]) => {
      const isMe = uid === currentUser.uid;
      const { fg, gradient } = nameToColor(name);
      const li = document.createElement('li');
      li.className = `sb-member-item${isMe ? ' sb-member-me' : ''}`;
      const av = document.createElement('div');
      av.className = 'sb-member-av';
      av.style.background = gradient;
      av.style.color = fg;
      av.style.borderColor = fg + '55';
      av.style.boxShadow = `0 0 0 2px ${fg}22`;
      av.textContent = name.charAt(0).toUpperCase();
      const nm = document.createElement('span');
      nm.className = 'sb-member-name'; nm.textContent = name;
      li.appendChild(av); li.appendChild(nm);
      if (isMe) {
        const tag = document.createElement('span');
        tag.className = 'sb-you-tag'; tag.textContent = 'you';
        li.appendChild(tag);
      }
      sbMembersList.appendChild(li);
    });
  }
}

// ============================================================
// FEATURE: TYPING INDICATOR
// ============================================================
function setTyping(on) {
  if (!currentRoomId || !currentUser) return;
  const update = on
    ? { [`typing.${currentUser.uid}`]: myDisplayName }
    : { [`typing.${currentUser.uid}`]: deleteField() };
  updateDoc(doc(db, 'rooms', currentRoomId), update).catch(() => { });
}

function clearTyping() {
  clearTimeout(typingTimeout);
  setTyping(false);
}

function handleInputTyping() {
  setTyping(true);
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => setTyping(false), 3500);
}

function renderTypingIndicator(typing) {
  const bar = $('typing-bar');
  if (!bar) return;
  const others = Object.entries(typing)
    .filter(([uid]) => uid !== currentUser?.uid)
    .map(([, name]) => name);
  if (others.length === 0) {
    bar.innerHTML = '';
    bar.classList.remove('active');
    return;
  }
  const label = others.length === 1
    ? `${escapeHtml(others[0])} is typing`
    : others.length === 2
      ? `${escapeHtml(others[0])} and ${escapeHtml(others[1])} are typing`
      : `${escapeHtml(others[0])} and ${others.length - 1} others are typing`;
  bar.innerHTML = `<div class="typing-dots"><span></span><span></span><span></span></div>${label}…`;
  bar.classList.add('active');
}

// ============================================================
// FEATURE: ROOM EXPIRY TIMER
// ============================================================
function startExpiryTimer(expiresAt) {
  clearInterval(expiryInterval);
  if (!expiresAt) return;
  const end = expiresAt instanceof Date ? expiresAt : expiresAt.toDate?.() ?? new Date(expiresAt);

  function tick() {
    const ms = end - Date.now();
    if (ms <= 0) {
      showError('Room has expired.');
      exitRoom();
      return;
    }
    const h = Math.floor(ms / 3_600_000);
    const m = Math.floor((ms % 3_600_000) / 60_000);
    const s = Math.floor((ms % 60_000) / 1_000);
    const label = h > 0
      ? `${h}h ${String(m).padStart(2, '0')}m`
      : m > 0
        ? `${m}m ${String(s).padStart(2, '0')}s`
        : `${s}s`;
    // HTML for the chip
    const chip = `<span class="expiry-chip${ms < 300_000 ? ' danger' : ms < 1_800_000 ? ' warn' : ''}">⏱ ${label}</span>`;
    // Inject into sidebar and header sub-line
    const sbSlot = $('sb-expiry-slot');
    if (sbSlot) sbSlot.innerHTML = chip;
    const hSlot = $('header-expiry-slot');
    if (hSlot) hSlot.innerHTML = chip;
  }
  tick();
  expiryInterval = setInterval(tick, 1000);
}

// ============================================================
// FEATURE: REPLY TO MESSAGE
// ============================================================
function setReply(msg) {
  replyingTo = { id: msg.id, text: msg.text, name: msg.displayName || 'Anonymous' };
  const bar = $('reply-bar');
  if (!bar) return;
  $('reply-bar-name').textContent = replyingTo.name;
  $('reply-bar-text').textContent = replyingTo.text;
  bar.style.display = 'flex';
  messageInput.focus();
}

function cancelReply() {
  replyingTo = null;
  const bar = $('reply-bar');
  if (bar) bar.style.display = 'none';
}

// ============================================================
// FEATURE: UNREAD COUNT
// ============================================================
function updateUnreadBadge() {
  const badge = $('unread-badge');
  if (!badge) return;
  if (unreadCount <= 0) {
    badge.style.display = 'none';
  } else {
    badge.style.display = 'flex';
    badge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
  }
}

// ============================================================
// FEATURE: MESSAGE REACTIONS
// ============================================================
function closeEmojiPicker() {
  if (!openPickerMsgId) return;
  document.getElementById(`picker-${openPickerMsgId}`)?.remove();
  openPickerMsgId = null;
}

function showEmojiPicker(msgId, anchorEl) {
  closeEmojiPicker();
  openPickerMsgId = msgId;
  const picker = document.createElement('div');
  picker.className = 'emoji-picker';
  picker.id = `picker-${msgId}`;
  REACTION_EMOJIS.forEach(emoji => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'emoji-btn';
    btn.textContent = emoji;
    btn.title = emoji;
    btn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); });
    btn.addEventListener('click', e => { e.stopPropagation(); toggleReaction(msgId, emoji); });
    picker.appendChild(btn);
  });
  anchorEl.appendChild(picker);
}

function toggleReaction(msgId, emoji) {
  if (!currentRoomId || !currentUser) return;
  const msgRef = doc(db, 'rooms', currentRoomId, 'messages', msgId);
  const field = `reactions.${emoji}`;
  const cached = JSON.parse(reactionsCache.get(msgId) || '{}');
  const uids = Array.isArray(cached[emoji]) ? cached[emoji] : [];
  updateDoc(msgRef, {
    [field]: uids.includes(currentUser.uid)
      ? arrayRemove(currentUser.uid)
      : arrayUnion(currentUser.uid),
  }).catch(err => console.error('Reaction error:', err));
  closeEmojiPicker();
}

function buildReactionChipsEl(msgId, reactions) {
  const container = document.createElement('div');
  container.className = 'msg-reactions';
  const entries = Object.entries(reactions)
    .filter(([, v]) => Array.isArray(v) && v.length > 0);
  entries.forEach(([emoji, uids]) => {
    const mine = uids.includes(currentUser?.uid);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `reaction-chip${mine ? ' mine' : ''}`;
    chip.title = mine ? 'Remove reaction' : 'React';
    chip.innerHTML = `${emoji}<span class="reaction-count">${uids.length}</span>`;
    chip.addEventListener('pointerdown', e => e.preventDefault());
    chip.addEventListener('click', e => { e.stopPropagation(); toggleReaction(msgId, emoji); });
    container.appendChild(chip);
  });
  return container;
}

function updateReactionChips(msgId, reactions) {
  const el = chatContainer.querySelector(`[data-msg-id="${msgId}"]`);
  if (!el) return;
  // Never show reactions on a deleted message
  if (el.classList.contains('msg-is-deleted')) return;
  el.querySelector('.msg-reactions')?.remove();
  const chips = buildReactionChipsEl(msgId, reactions);
  if (chips.children.length > 0) el.appendChild(chips);
}

// ── Messages Listener ─────────────────────────────────────────
function initMessagesListener(roomId) {
  unsubMessages?.();
  const q = query(
    collection(db, 'rooms', roomId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  unsubMessages = onSnapshot(q, snap => {
    const msgs = [];
    snap.forEach(d => msgs.push({ id: d.id, ...d.data() }));
    msgs.reverse(); // oldest first for display
    const wasAtBottom = isAtBottom;
    // BUG FIX: capture count BEFORE renderMessages overwrites allRenderedMsgs
    const prevNonSystem = allRenderedMsgs.filter(m => m.type !== 'system').length;
    renderMessages(msgs);
    // Count new messages → sound + tab title + unread badge
    const nowNonSystem = msgs.filter(m => m.type !== 'system').length;
    const added = nowNonSystem - prevNonSystem;
    if (added > 0) {
      const lastNew = msgs[msgs.length - 1];
      const fromOther = lastNew && lastNew.uid !== currentUser?.uid && lastNew.type !== 'system';
      // Unread badge: only when scrolled up
      if (!wasAtBottom) { unreadCount += added; updateUnreadBadge(); }
      // Tab title: update whenever window doesn't have focus (works side-by-side too)
      if (fromOther && !document.hasFocus()) { tabUnread += added; updateTabTitle(); }
      // Sound: play when window doesn't have focus OR scrolled up
      if (fromOther && (!document.hasFocus() || !wasAtBottom)) playPing();
    }
    if (wasAtBottom) autoScroll();
  }, err => {
    console.error('Messages listener error:', err);
    if (err.code === 'failed-precondition') {
      showError('Firestore index needed — check browser console.');
      console.warn(
        '%c[One Chatting] Firestore index missing.\n' +
        'Go to Firebase Console → Firestore → Indexes → Add:\n' +
        'Collection group: messages | Field: createdAt Descending',
        'color:#fbbf24; font-weight:bold'
      );
    } else if (err.code === 'permission-denied') {
      showError('Permission denied — deploy firestore.rules to your project.');
    } else {
      showError('Connection issue — messages may be delayed.');
    }
  });
}

// ── DOM helpers for incremental rendering ────────────────────
function makeDateSep(dateStr) {
  const d = document.createElement('div');
  d.className = 'date-sep';
  d.dataset.date = dateStr;
  const s = document.createElement('span');
  s.textContent = dateStr;
  d.appendChild(s);
  return d;
}

function calcPos(msg, msgList, idx) {
  const prevReal = msgList.slice(0, idx).reverse().find(m => m.type !== 'system');
  const nextReal = msgList.slice(idx + 1).find(m => m.type !== 'system');
  const wp = prevReal && prevReal.uid === msg.uid;
  const wn = nextReal && nextReal.uid === msg.uid;
  if (!wp && !wn) return 'solo';
  if (!wp) return 'first';
  if (wn) return 'mid';
  return 'last';
}

function buildMsgEl(msg, msgList, idx) {
  if (msg.type === 'system') {
    const d = document.createElement('div');
    d.className = 'system-msg';
    const inner = document.createElement('span');
    inner.className = 'system-msg-inner';
    inner.textContent = msg.text || '';
    d.appendChild(inner);
    if (msg.id) d.dataset.msgId = msg.id;
    return d;
  }

  const isOwn = msg.uid === currentUser.uid;
  const name = msg.displayName || 'Anonymous';
  const color = nameToColor(name);
  const time = msg.createdAt ? formatTime(msg.createdAt.toDate()) : '...';
  const pos = calcPos(msg, msgList, idx);

  // Classic left/right chat layout
  const showSender = !isOwn && (pos === 'solo' || pos === 'first');
  const showTime   = pos === 'solo' || pos === 'last';
  const showAvatar = pos === 'solo' || pos === 'last';

  const wrap = document.createElement('div');
  wrap.className = `msg ${isOwn ? 'msg-own' : 'msg-other'} msg-${pos}`;
  if (msg.id) wrap.dataset.msgId = msg.id;
  if (idx < 20) wrap.style.animationDelay = `${Math.min(idx * 0.02, 0.3)}s`;

  // Avatar for others only
  if (!isOwn) {
    const av = document.createElement('div');
    if (showAvatar) {
      av.className = 'msg-av';
      av.title = name;
      av.textContent = name.charAt(0).toUpperCase();
      // Use nameToColor (full-string hash) — same as sidebar so colors always match
      const { fg: avFg, gradient: avGrad } = nameToColor(name);
      av.style.background = avGrad;
      av.style.color = avFg;
      av.style.borderColor = avFg + '55';
      av.style.boxShadow = `0 0 0 2px ${avFg}22`;
    } else {
      av.className = 'msg-av msg-av-ghost';
    }
    wrap.appendChild(av);
  }

  // ── Soft-deleted: render stripped bubble ──
  if (msg.deleted) {
    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble msg-deleted-bubble';
    bubble.innerHTML = `<em class="msg-deleted-text">\uD83D\uDEAB This message was deleted</em>`;
    wrap.appendChild(bubble);
    wrap.classList.add('msg-is-deleted');
    return wrap;
  }

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';

  if (showSender) {
    const sEl = document.createElement('div');
    sEl.className = 'msg-sender';
    sEl.textContent = name;
    bubble.appendChild(sEl);
  }

  // ── Reply quote block ──
  if (msg.replyTo) {
    const q = document.createElement('div');
    q.className = 'msg-reply-quote';
    // Truncate preview to 80 chars so it never stretches the bubble
    const previewText = msg.replyTo.text.length > 80
      ? msg.replyTo.text.slice(0, 80) + '…'
      : msg.replyTo.text;
    q.innerHTML = `<div><div class="msg-reply-quote-name">${escapeHtml(msg.replyTo.name)}</div><div class="msg-reply-quote-text">${escapeHtml(previewText)}</div></div>`;
    q.addEventListener('click', () => {
      const target = chatContainer.querySelector(`[data-msg-id="${msg.replyTo.id}"]`);
      if (target) { target.scrollIntoView({ behavior: 'smooth', block: 'center' }); target.classList.add('msg-highlight'); setTimeout(() => target.classList.remove('msg-highlight'), 1500); }
    });
    bubble.appendChild(q);
  }

  const tEl = document.createElement('div');
  tEl.className = 'msg-text';
  // Pass room member names so only real @mentions get highlighted
  const roomMembers = currentRoomData?.members ? Object.values(currentRoomData.members) : [];
  tEl.innerHTML = formatMsgText(escapeHtml(msg.text || ''), roomMembers);
  bubble.appendChild(tEl);
  // @mention: highlight bubble only when OUR exact name is mentioned (@Name\b)
  if (!isOwn && myDisplayName) {
    const namePart = myDisplayName.split(' ')[0]; // match first word of name
    const safe = namePart.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp('@' + safe + '\\b', 'i').test(msg.text || '')) {
      wrap.classList.add('msg-mentioned');
    }
  }

  // ── Rich link preview (Instagram/Telegram style) ──────────────
  if (msg.type !== 'system') {
    const firstUrl = extractFirstUrl(msg.text || '');
    if (firstUrl) renderLinkPreview(bubble, firstUrl);
  }

  if (showTime) {
    const tmEl = document.createElement('div');
    tmEl.className = 'msg-time';
    tmEl.textContent = time;
    bubble.appendChild(tmEl);
  }
  // ── Edited label ──
  if (msg.edited) {
    const editedEl = document.createElement('span');
    editedEl.className = 'msg-edited-label';
    editedEl.textContent = '✏ edited';
    bubble.appendChild(editedEl);
  }

  // ── Desktop hover react button (shown only on mouse devices via CSS) ── 
  // Now replaced by the action bar below.

  // Append bubble first, then interactions
  wrap.appendChild(bubble);

  // ── Unified Action Bar: Reply | React ──────────────────────────────────
  // Desktop: appears on hover (CSS handles this via .msg:hover .msg-actions)
  // Mobile:  appears on long-press (JS adds .active)
  if (msg.type !== 'system') {
    const bar = document.createElement('div');
    bar.className = 'msg-actions';

    const mkSep = () => { const s = document.createElement('span'); s.className = 'msg-action-sep'; return s; };

    const isCreator = currentRoomData?.createdBy === currentUser?.uid;
    const fiveMinAgo = Date.now() - 5 * 60 * 1000;
    const msgTime = msg.createdAt?.toDate?.()?.getTime?.() ?? 0;

    if (!isOwn) {
      // ── Reply ──
      const repBtn = document.createElement('button');
      repBtn.type = 'button'; repBtn.className = 'msg-action-btn msg-reply-btn';
      repBtn.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg> Reply`;
      repBtn.title = 'Reply';
      repBtn.addEventListener('pointerdown', e => e.preventDefault());
      repBtn.addEventListener('click', e => { e.stopPropagation(); bar.classList.remove('active'); setReply(msg); });
      bar.appendChild(repBtn);
      bar.appendChild(mkSep());
      // ── React ──
      const rctBtn = document.createElement('button');
      rctBtn.type = 'button'; rctBtn.className = 'msg-action-btn';
      rctBtn.innerHTML = '😊'; rctBtn.title = 'React'; rctBtn.setAttribute('aria-label', 'Add reaction');
      rctBtn.addEventListener('pointerdown', e => e.preventDefault());
      rctBtn.addEventListener('click', e => { e.stopPropagation(); bar.classList.remove('active'); showEmojiPicker(msg.id, bubble); });
      bar.appendChild(rctBtn);
    }

    if (isOwn) {
      // ── Edit (only within 5 min) ──
      if (msgTime > fiveMinAgo) {
        const editBtn = document.createElement('button');
        editBtn.type = 'button'; editBtn.className = 'msg-action-btn msg-edit-btn';
        editBtn.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg> Edit`;
        editBtn.title = 'Edit (within 5 min)';
        editBtn.addEventListener('pointerdown', e => e.preventDefault());
        editBtn.addEventListener('click', e => { e.stopPropagation(); bar.classList.remove('active'); startInlineEdit(msg); });
        bar.appendChild(editBtn);
        bar.appendChild(mkSep());
      }
    }

    // ── Delete (own message OR room creator moderating) ──
    if (isOwn || isCreator) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button'; delBtn.className = 'msg-action-btn msg-delete-btn';
      delBtn.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg> Delete`;
      delBtn.title = isOwn ? 'Delete your message' : 'Delete (moderator)';
      delBtn.addEventListener('pointerdown', e => e.preventDefault());
      delBtn.addEventListener('click', e => { e.stopPropagation(); bar.classList.remove('active'); handleDeleteMessage(msg.id); });
      bar.appendChild(delBtn);
    }

    // ── Pin (room creator only) ──
    if (isCreator) {
      if (bar.children.length > 0) bar.appendChild(mkSep());
      const isPinned = currentRoomData?.pinned?.msgId === msg.id;
      const pinBtn = document.createElement('button');
      pinBtn.type = 'button'; pinBtn.className = 'msg-action-btn msg-pin-btn';
      pinBtn.innerHTML = isPinned ? '📌 Unpin' : '📌 Pin';
      pinBtn.title = isPinned ? 'Unpin this message' : 'Pin this message';
      pinBtn.addEventListener('pointerdown', e => e.preventDefault());
      pinBtn.addEventListener('click', e => {
        e.stopPropagation(); bar.classList.remove('active');
        isPinned ? handleUnpinMessage() : handlePinMessage(msg);
      });
      bar.appendChild(pinBtn);
    }

    if (bar.children.length > 0) {
      bubble.appendChild(bar);
    }

    // Mobile long-press → activate bar (ALL messages now)
    let lpTimer = null;
    wrap.addEventListener('pointerdown', e => {
      if (e.target.closest('.msg-actions, .reaction-chip, .emoji-picker, .msg-edit-wrap')) return;
      const sx = e.clientX, sy = e.clientY;
      const cancelFn = mv => {
        if (Math.abs(mv.clientX - sx) + Math.abs(mv.clientY - sy) > 8) { clearTimeout(lpTimer); lpTimer = null; }
      };
      lpTimer = setTimeout(() => {
        document.querySelectorAll('.msg-actions.active').forEach(el => el.classList.remove('active'));
        bar.classList.add('active'); lpTimer = null;
      }, 550);
      wrap.addEventListener('pointermove', cancelFn, { passive: true });
      wrap.addEventListener('pointerup',     () => { clearTimeout(lpTimer); wrap.removeEventListener('pointermove', cancelFn); }, { once: true });
      wrap.addEventListener('pointercancel', () => { clearTimeout(lpTimer); wrap.removeEventListener('pointermove', cancelFn); }, { once: true });
    });
  }


  // ── Swipe-to-reply (mobile, other messages only) ──────────────
  if (!isOwn) {
    let swipeStartX = null;
    let swipeMoved  = false;
    wrap.addEventListener('touchstart', e => { swipeStartX = e.touches[0].clientX; swipeMoved = false; }, { passive: true });
    wrap.addEventListener('touchmove', e => {
      if (swipeStartX === null) return;
      const dx = e.touches[0].clientX - swipeStartX;
      if (dx > 0 && dx < 120) { wrap.style.transform = `translateX(${dx * 0.45}px)`; swipeMoved = dx > 60; }
    }, { passive: true });
    wrap.addEventListener('touchend', () => {
      wrap.style.transform = ''; wrap.style.transition = 'transform .2s var(--ease)';
      setTimeout(() => wrap.style.transition = '', 220);
      if (swipeMoved && msg.type !== 'system') setReply(msg);
      swipeStartX = null; swipeMoved = false;
    });
  }

  // ── Initial reaction chips (appended after bubble) ──
  if (msg.reactions) {
    reactionsCache.set(msg.id, JSON.stringify(msg.reactions));
    const chips = buildReactionChipsEl(msg.id, msg.reactions);
    if (chips.children.length > 0) wrap.appendChild(chips);
  }

  // ── Prism.js syntax highlighting ──
  if (window.Prism && wrap.querySelector('.msg-pre code')) {
    requestAnimationFrame(() => Prism.highlightAllUnder(wrap));
  }

  return wrap;
}

// ── Render Messages — incremental, no innerHTML flash ─────────
function renderMessages(messages) {
  allRenderedMsgs = messages;

  // ── Empty state ──
  if (messages.length === 0) {
    chatContainer.innerHTML = '';
    renderedMsgIds.clear();
    const el = document.createElement('div');
    el.className = 'empty-state';
    el.innerHTML = `
      <div class="empty-icon">💬</div>
      <div class="empty-title">No messages yet</div>
      <div class="empty-desc">You're <strong>${escapeHtml(myDisplayName)}</strong>. Say hello!</div>`;
    chatContainer.appendChild(el);
    return;
  }

  // Remove empty state if it's there
  chatContainer.querySelector('.empty-state')?.remove();

  // Which messages haven't been added to the DOM yet?
  const newMsgs = messages.filter(m => m.id && !renderedMsgIds.has(m.id));

  // Always update already-rendered messages — deletion FIRST so the guard in
  // updateReactionChips can skip re-adding chips on deleted messages.
  messages.forEach(msg => {
    if (!msg.id || !renderedMsgIds.has(msg.id)) return;

    // ── 1. Text edit / soft delete (must run BEFORE reactions) ──
    const newText    = msg.text || '';
    const newDeleted = !!msg.deleted;
    if (msgTextCache.get(msg.id) !== newText || msgDeletedCache.get(msg.id) !== newDeleted) {
      msgTextCache.set(msg.id, newText);
      msgDeletedCache.set(msg.id, newDeleted);
      updateMsgContent(msg);
    }

    // ── 2. Reactions (skipped by updateReactionChips if msg is deleted) ──
    const reactStr = JSON.stringify(msg.reactions || {});
    if (reactionsCache.get(msg.id) !== reactStr) {
      reactionsCache.set(msg.id, reactStr);
      updateReactionChips(msg.id, msg.reactions || {});
    }
  });

  if (newMsgs.length === 0) return; // nothing new to add to DOM

  // ── INITIAL full render (entering room) ──────────────────────
  if (renderedMsgIds.size === 0) {
    chatContainer.innerHTML = '';
    const frag = document.createDocumentFragment();
    let lastDate = '';
    messages.forEach((msg, i) => {
      if (msg.type !== 'system' && msg.createdAt) {
        const ds = formatDate(msg.createdAt.toDate());
        if (ds !== lastDate) { frag.appendChild(makeDateSep(ds)); lastDate = ds; }
      }
      frag.appendChild(buildMsgEl(msg, messages, i));
      if (msg.id) {
        renderedMsgIds.add(msg.id);
        msgTextCache.set(msg.id, msg.text || '');
        msgDeletedCache.set(msg.id, !!msg.deleted);
      }
    });
    chatContainer.appendChild(frag);
    return;
  }

  // ── INCREMENTAL append — only add new bubbles ────────────────
  // 1. If the previous "last" bubble is now followed by a new bubble
  //    from the same sender, update it in-place (change group class,
  //    remove time, ghost avatar).
  const prevIdx = messages.length - newMsgs.length - 1;
  const prevMsg = prevIdx >= 0 ? messages[prevIdx] : null;
  const firstNew = newMsgs.find(m => m.type !== 'system');

  if (prevMsg && firstNew &&
    prevMsg.type !== 'system' && prevMsg.uid === firstNew.uid) {
    const prevEl = chatContainer.querySelector(`[data-msg-id="${prevMsg.id}"]`);
    if (prevEl) {
      const newPos = calcPos(prevMsg, messages, prevIdx);
      ['solo', 'first', 'mid', 'last'].forEach(p => prevEl.classList.remove(`msg-${p}`));
      prevEl.classList.add(`msg-${newPos}`);
      // Remove timestamp (no longer the last bubble)
      prevEl.querySelector('.msg-time')?.remove();
      // Ghost the avatar on other-people's messages
      if (prevEl.classList.contains('msg-other')) {
        const av = prevEl.querySelector('.msg-av:not(.msg-av-ghost)');
        if (av) {
          av.className = 'msg-av msg-av-ghost';
          av.textContent = '';
          av.removeAttribute('style');
          av.removeAttribute('title');
        }
      }
    }
  }

  // 2. Append each new message element
  const frag = document.createDocumentFragment();
  const lastExisting = prevMsg;
  let lastDate = lastExisting?.createdAt ? formatDate(lastExisting.createdAt.toDate()) : '';

  newMsgs.forEach(msg => {
    const idx = messages.findIndex(m => m.id === msg.id);
    if (msg.type !== 'system' && msg.createdAt) {
      const ds = formatDate(msg.createdAt.toDate());
      if (ds !== lastDate) { frag.appendChild(makeDateSep(ds)); lastDate = ds; }
    }
    frag.appendChild(buildMsgEl(msg, messages, idx));
    if (msg.id) {
      renderedMsgIds.add(msg.id);
      msgTextCache.set(msg.id, msg.text || '');
      msgDeletedCache.set(msg.id, !!msg.deleted);
    }
  });

  chatContainer.appendChild(frag);
}

// ============================================================
// FEATURE: UPDATE MSG CONTENT IN-PLACE (edit / delete)
// ============================================================
function updateMsgContent(msg) {
  const el = chatContainer.querySelector(`[data-msg-id="${msg.id}"]`);
  if (!el) return;
  if (editingMsgId === msg.id) return; // don't clobber active edit UI

  if (msg.deleted) {
    const bubble = el.querySelector('.msg-bubble');
    if (bubble && !bubble.classList.contains('msg-deleted-bubble')) {
      bubble.classList.add('msg-deleted-bubble');
      const tEl = bubble.querySelector('.msg-text');
      if (tEl) { tEl.innerHTML = '<em class="msg-deleted-text">\uD83D\uDEAB This message was deleted</em>'; }
      bubble.querySelector('.link-card')?.remove();
      bubble.querySelector('.msg-actions')?.remove();
      bubble.querySelector('.msg-edited-label')?.remove();
      el.querySelector('.msg-reactions')?.remove();
      el.classList.add('msg-is-deleted');
    }
    return;
  }

  // Update text
  const tEl = el.querySelector('.msg-text');
  if (tEl) {
    const roomMembers = currentRoomData?.members ? Object.values(currentRoomData.members) : [];
    tEl.innerHTML = formatMsgText(escapeHtml(msg.text || ''), roomMembers);
    if (window.Prism && tEl.querySelector('.msg-pre code')) Prism.highlightAllUnder(tEl);
  }
  // Add edited label if not already present
  if (msg.edited && !el.querySelector('.msg-edited-label')) {
    const bubble = el.querySelector('.msg-bubble');
    const editedEl = document.createElement('span');
    editedEl.className = 'msg-edited-label';
    editedEl.textContent = '✏ edited';
    bubble?.appendChild(editedEl);
  }
}

// ============================================================
// FEATURE: INLINE EDIT (own message, within 5 min)
// ============================================================
function startInlineEdit(msg) {
  if (editingMsgId) return;
  const el = chatContainer.querySelector(`[data-msg-id="${msg.id}"]`);
  if (!el) return;
  const tEl = el.querySelector('.msg-text');
  if (!tEl) return;

  editingMsgId = msg.id;

  const editWrap = document.createElement('div');
  editWrap.className = 'msg-edit-wrap';

  const ta = document.createElement('textarea');
  ta.className = 'msg-edit-input';
  ta.value = msg.text || '';
  ta.maxLength = 500;
  ta.rows = 1;

  const actions = document.createElement('div');
  actions.className = 'msg-edit-actions';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button'; cancelBtn.className = 'msg-edit-cancel'; cancelBtn.textContent = 'Cancel';
  const saveBtn = document.createElement('button');
  saveBtn.type = 'button'; saveBtn.className = 'msg-edit-save'; saveBtn.textContent = 'Save';
  actions.appendChild(cancelBtn); actions.appendChild(saveBtn);
  editWrap.appendChild(ta); editWrap.appendChild(actions);

  tEl.replaceWith(editWrap);
  ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px';
  ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 160) + 'px'; });

  const finishEdit = (newText) => {
    editingMsgId = null;
    const restoredTEl = document.createElement('div');
    restoredTEl.className = 'msg-text';
    const roomMembers = currentRoomData?.members ? Object.values(currentRoomData.members) : [];
    restoredTEl.innerHTML = formatMsgText(escapeHtml(newText || msg.text || ''), roomMembers);
    editWrap.replaceWith(restoredTEl);
    if (window.Prism && restoredTEl.querySelector('.msg-pre code')) Prism.highlightAllUnder(restoredTEl);
  };

  const saveEdit = async () => {
    const newText = ta.value.trim();
    if (!newText) { showError('Message cannot be empty.'); return; }
    if (newText === msg.text) { finishEdit(newText); return; }
    saveBtn.disabled = true; cancelBtn.disabled = true;
    try {
      await updateDoc(doc(db, 'rooms', currentRoomId, 'messages', msg.id), {
        text: newText, edited: true, editedAt: serverTimestamp(),
      });
      finishEdit(newText);
      msgTextCache.set(msg.id, newText);
      if (!el.querySelector('.msg-edited-label')) {
        const editedEl = document.createElement('span');
        editedEl.className = 'msg-edited-label'; editedEl.textContent = '✏ edited';
        el.querySelector('.msg-bubble')?.appendChild(editedEl);
      }
      showSuccess('Message edited ✏');
    } catch (err) {
      console.error('Edit error:', err);
      showError('Failed to edit message.');
      saveBtn.disabled = false; cancelBtn.disabled = false;
    }
  };

  cancelBtn.addEventListener('click', () => finishEdit(msg.text));
  saveBtn.addEventListener('click', saveEdit);
  ta.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveEdit(); }
    if (e.key === 'Escape') finishEdit(msg.text);
  });
}

// ============================================================
// FEATURE: DELETE MESSAGE (soft — sender OR room creator)
// ============================================================
async function handleDeleteMessage(msgId) {
  if (!currentRoomId) return;
  if (!window.confirm('Delete this message? This cannot be undone.')) return;
  try {
    await updateDoc(doc(db, 'rooms', currentRoomId, 'messages', msgId), {
      deleted: true, deletedAt: serverTimestamp(),
    });
  } catch (err) {
    console.error('Delete error:', err);
    showError('Failed to delete message.');
  }
}

// ============================================================
// FEATURE: PIN MESSAGE (room creator only)
// ============================================================
async function handlePinMessage(msg) {
  if (!currentRoomId) return;
  try {
    await updateDoc(doc(db, 'rooms', currentRoomId), {
      pinned: { msgId: msg.id, text: msg.text || '', pinnedBy: myDisplayName },
    });
    showSuccess('Message pinned 📌');
  } catch (err) {
    showError('Failed to pin message.');
  }
}

async function handleUnpinMessage() {
  if (!currentRoomId) return;
  try {
    await updateDoc(doc(db, 'rooms', currentRoomId), { pinned: deleteField() });
    showSuccess('Message unpinned');
  } catch (err) {
    showError('Failed to unpin.');
  }
}

function renderPinBanner(pinData) {
  const banner  = $('pin-banner');
  const textEl  = $('pin-banner-text');
  const unpinBtn = $('pin-unpin-btn');
  if (!banner) return;
  if (!pinData?.msgId) { banner.style.display = 'none'; return; }

  banner.style.display = 'flex';
  textEl.textContent = pinData.text.length > 120 ? pinData.text.slice(0, 120) + '…' : pinData.text;

  const isCreator = currentRoomData?.createdBy === currentUser?.uid;
  if (unpinBtn) unpinBtn.style.display = isCreator ? 'flex' : 'none';

  banner.onclick = e => {
    if (unpinBtn && (e.target === unpinBtn || unpinBtn.contains(e.target))) return;
    const target = chatContainer.querySelector(`[data-msg-id="${pinData.msgId}"]`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.classList.add('msg-highlight');
      setTimeout(() => target.classList.remove('msg-highlight'), 1500);
    }
  };
}

// ============================================================
// FEATURE: MESSAGE SEARCH
// ============================================================
function openSearch() {
  searchActive = true;
  const bar = $('search-bar');
  if (bar) bar.style.display = 'flex';
  setTimeout(() => $('search-input')?.focus(), 50);
}

function closeSearch() {
  searchActive = false;
  const bar = $('search-bar');
  if (bar) bar.style.display = 'none';
  const input = $('search-input');
  if (input) input.value = '';
  const countEl = $('search-count');
  if (countEl) countEl.textContent = '';
  applySearch('');
}

function applySearch(query) {
  const q = query.trim().toLowerCase();
  const allMsgs = chatContainer.querySelectorAll('.msg, .system-msg');
  if (!q) {
    allMsgs.forEach(el => el.classList.remove('msg-no-match'));
    chatContainer.querySelectorAll('.date-sep').forEach(el => el.classList.remove('date-no-match'));
    const countEl = $('search-count');
    if (countEl) countEl.textContent = '';
    return;
  }
  let matchCount = 0;
  allMsgs.forEach(el => {
    const textEl = el.querySelector('.msg-text, .system-msg-inner');
    const text = (textEl?.textContent || el.textContent).toLowerCase();
    if (text.includes(q)) { el.classList.remove('msg-no-match'); matchCount++; }
    else el.classList.add('msg-no-match');
  });
  // Dim date separators that are between non-matching messages
  chatContainer.querySelectorAll('.date-sep').forEach(sep => {
    let next = sep.nextElementSibling;
    while (next && next.classList.contains('date-sep')) next = next.nextElementSibling;
    sep.classList.toggle('date-no-match', !next || next.classList.contains('msg-no-match'));
  });
  const countEl = $('search-count');
  if (countEl) countEl.textContent = matchCount > 0 ? `${matchCount} match${matchCount !== 1 ? 'es' : ''}` : 'No matches';
}

// ── Send Message — Optimistic UI ─────────────────────────────────
let isSending = false;

async function handleSubmit(e) {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text || !currentRoomId || isSending) return;
  if (text.length > 500) { showError('Max 500 characters.'); return; }

  isSending = true;
  sendBtn.disabled = true;

  // Send button pulse
  sendBtn.classList.remove('pulse');
  requestAnimationFrame(() => sendBtn.classList.add('pulse'));
  setTimeout(() => sendBtn.classList.remove('pulse'), 500);

  // 1. Clear input immediately (keyboard stays open)
  messageInput.value = '';
  updateCharCount();
  resetTxHeight();
  isAtBottom = true;
  unreadCount = 0;
  updateUnreadBadge();

  // Capture reply state then clear it
  const reply = replyingTo ? { ...replyingTo } : null;
  cancelReply();
  clearTyping();

  // 2. Get a Firestore doc ref SYNCHRONOUSLY
  const msgRef = doc(collection(db, 'rooms', currentRoomId, 'messages'));

  // 3. Optimistic message object
  const optimisticMsg = {
    id: msgRef.id,
    text,
    uid: currentUser.uid,
    displayName: myDisplayName,
    createdAt: { toDate: () => new Date() },
    replyTo: reply,
    _optimistic: true,
  };

  // 4. Show instantly
  const idx = allRenderedMsgs.length;
  allRenderedMsgs = [...allRenderedMsgs, optimisticMsg];
  chatContainer.querySelector('.empty-state')?.remove();
  const el = buildMsgEl(optimisticMsg, allRenderedMsgs, idx);
  el.classList.add('msg-optimistic');
  chatContainer.appendChild(el);
  renderedMsgIds.add(msgRef.id);
  autoScroll();

  try {
    const payload = {
      text,
      createdAt: serverTimestamp(),
      uid: currentUser.uid,
      displayName: myDisplayName,
    };
    if (reply) payload.replyTo = reply;
    await setDoc(msgRef, payload);
    el.classList.remove('msg-optimistic');
  } catch (err) {
    console.error('Send error:', err);
    el.remove();
    renderedMsgIds.delete(msgRef.id);
    allRenderedMsgs = allRenderedMsgs.filter(m => m.id !== msgRef.id);
    messageInput.value = text;
    updateCharCount();
    autoResizeTx();
    showError('Failed to send. Try again.');
  } finally {
    isSending = false;
    sendBtn.disabled = false;
  }
}

// ── QR Code Modal ─────────────────────────────────────────────
function openQrModal() {
  if (!currentRoomCode) return;
  const url = `${location.origin}${location.pathname}?room=${currentRoomCode}`;
  const qrModal = $('qr-modal');
  const qrImg   = $('qr-img');
  const qrLabel = $('qr-code-label');
  if (!qrModal || !qrImg) return;
  const encoded = encodeURIComponent(url);
  qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=10&data=${encoded}`;
  if (qrLabel) qrLabel.textContent = currentRoomCode;
  qrModal.style.display = 'flex';
  qrModal.focus();
}
function closeQrModal() {
  const qrModal = $('qr-modal');
  if (qrModal) qrModal.style.display = 'none';
}

// ── Export Chat ────────────────────────────────────────────────
function exportChat() {
  if (!allRenderedMsgs.length) { showError('No messages to export.'); return; }
  const lines = allRenderedMsgs
    .filter(m => m.type !== 'system')
    .map(m => {
      let t = '??:??';
      try {
        // Firestore Timestamp has .toDate(); optimistic msgs have a plain Date or {toDate:()=>Date}
        const d = m.createdAt?.toDate ? m.createdAt.toDate() : (m.createdAt || new Date());
        t = formatTime(d);
      } catch (_) {}
      return `[${t}] ${m.displayName || 'Anonymous'}: ${m.text || ''}`;
    });
  const header = [
    `One Chatting — Room: ${currentRoomData?.name || currentRoomCode}`,
    `Exported: ${new Date().toLocaleString()}`,
    '─'.repeat(50),
    ''
  ];
  // Blob first arg MUST be an array — joining into single string then wrapping in []
  const content = [...header, ...lines].join('\n');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = Object.assign(document.createElement('a'), {
    href: url,
    download: `chat-${currentRoomCode || 'export'}.txt`
  });
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showSuccess('Chat exported! 💾');
}

// ── Copy Invite Link ──────────────────────────────────────────
function copyInviteLink() {
  const url = `${location.origin}${location.pathname}?room=${currentRoomCode}`;
  const original = copyLinkBtn.querySelector('span')?.textContent;

  const doFallback = () => {
    const ta = Object.assign(document.createElement('textarea'), { value: url });
    Object.assign(ta.style, { position: 'fixed', opacity: '0' });
    document.body.append(ta);
    ta.select();
    try { document.execCommand('copy'); showSuccess('Link copied!'); }
    catch { showError(`Code: ${currentRoomCode}`); }
    ta.remove();
  };

  if (navigator.clipboard) {
    navigator.clipboard.writeText(url).then(() => {
      showSuccess(`Invite link copied! Code: ${currentRoomCode}`);
      if (original) {
        copyLinkBtn.querySelector('span').textContent = 'Copied!';
        setTimeout(() => { if (copyLinkBtn.querySelector('span')) copyLinkBtn.querySelector('span').textContent = original; }, 2000);
      }
    }).catch(doFallback);
  } else {
    doFallback();
  }
}

// ── Members Panel ─────────────────────────────────────────────
function toggleMembersPanel() {
  membersPanelOpen = !membersPanelOpen;
  membersPanel.classList.toggle('open', membersPanelOpen);
  membersPanel.setAttribute('aria-hidden', String(!membersPanelOpen));
  membersBtn.classList.toggle('active', membersPanelOpen);
}

// ── UI Helpers ────────────────────────────────────────────────
// NOTE: never disable messageInput — that closes the mobile keyboard.
// Use the isSending guard + only toggle sendBtn instead.
function setInputState(on) {
  sendBtn.disabled = !on;
}

function hideLoading() {
  loadingScreen.classList.add('hidden');
}

function autoScroll() {
  // Double-rAF: first frame commits layout, second frame reads final scrollHeight
  requestAnimationFrame(() => requestAnimationFrame(() => {
    chatContainer.scrollTop = chatContainer.scrollHeight;
  }));
}

function showError(msg) {
  errorToast.textContent = msg;
  errorToast.classList.add('visible');
  clearTimeout(errTimer);
  errTimer = setTimeout(() => errorToast.classList.remove('visible'), 5000);
}

function showSuccess(msg) {
  successToast.textContent = msg;
  successToast.classList.add('visible');
  clearTimeout(okTimer);
  okTimer = setTimeout(() => successToast.classList.remove('visible'), 3000);
}

function updateCharCount() {
  const len = messageInput.value.length;
  charCountEl.textContent = `${len}/500`;
  charCountEl.classList.toggle('warn', len >= 350 && len < 450);
  charCountEl.classList.toggle('danger', len >= 450);
}

function updateNameCharCount() {
  if (!displayNameInput || !nameCharCount) return;
  const len = displayNameInput.value.length;
  nameCharCount.textContent = `${len}/20`;
  nameCharCount.classList.toggle('warn', len >= 16 && len < 20);
  nameCharCount.classList.toggle('danger', len >= 20);
}

function autoResizeTx() {
  messageInput.style.height = 'auto';
  messageInput.style.height = `${Math.min(messageInput.scrollHeight, 120)}px`;
}

function resetTxHeight() {
  messageInput.style.height = 'auto';
}

// ── Event Listeners ───────────────────────────────────────────
// Name input — live char count + clear error on change
if (displayNameInput) {
  displayNameInput.addEventListener('input', () => {
    updateNameCharCount();
    clearNameError(); // clear conflict error as soon as user changes name
  });
  displayNameInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') e.preventDefault(); // don't submit form on Enter
  });
}

// UX FIX: pressing Enter in room-name-input triggers Create Room
if (roomNameInput) {
  roomNameInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); handleCreateRoom(); }
  });
}

// Stepper
stepperMinus.addEventListener('click', () => setMaxMembers(maxMembers - 1));
stepperPlus.addEventListener('click', () => setMaxMembers(maxMembers + 1));

// Create / Join
createRoomBtn.addEventListener('click', handleCreateRoom);
joinRoomBtn.addEventListener('click', handleJoinRoom);

// Leave & Copy
if (leaveBtn) leaveBtn.addEventListener('click', handleLeaveRoom);
copyLinkBtn.addEventListener('click', copyInviteLink);

// Members Panel
membersBtn.addEventListener('click', toggleMembersPanel);
closeMemberBtn.addEventListener('click', toggleMembersPanel);

// Close members panel on outside click
// BUG FIX: merged with picker/bar close handler below — removed this duplicate

// Message form
// KEY: pointerdown preventDefault on the send button stops it from stealing
// focus from the textarea when tapped → keyboard stays open on mobile.
// The click + form submit events still fire normally.
sendBtn.addEventListener('pointerdown', e => e.preventDefault());
messageForm.addEventListener('submit', handleSubmit);
// Note: input listener and keydown (Enter + mention nav) are added below

// Scroll tracking → show/hide FAB + reset unread
chatContainer.addEventListener('scroll', () => {
  const d = chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight;
  isAtBottom = d < 80;
  scrollBtn.classList.toggle('visible', !isAtBottom);
  if (isAtBottom) { unreadCount = 0; updateUnreadBadge(); }
});
scrollBtn.addEventListener('click', () => {
  chatContainer.scrollTop = chatContainer.scrollHeight;
  unreadCount = 0; updateUnreadBadge();
});

// ── Feature: @mention autocomplete ───────────────────────────
const mentionPopup = $('mention-popup');
let mentionActive  = false;
let mentionAnchor  = -1;   // position of the triggering '@' in input.value
let selectedIdx    = -1;

function getRoomMemberNames() {
  if (!currentRoomData?.members) return [];
  return Object.values(currentRoomData.members).filter(n => n !== myDisplayName);
}

function getMentionQuery() {
  const pos  = messageInput.selectionStart;
  const text = messageInput.value.slice(0, pos);
  const m    = text.match(/@([A-Za-z0-9_]*)$/);
  if (!m) return null;
  return { query: m[1], start: pos - m[0].length };
}

function renderMentionPopup(members, query) {
  const items = members.filter(n =>
    n.toLowerCase().startsWith(query.toLowerCase())
  );
  if (!items.length) { hideMentionPopup(); return; }
  mentionPopup.innerHTML = items.map((name, i) => {
    const initial = name.charAt(0).toUpperCase();
    const { fg, gradient } = nameToColor(name);
    return `<div class="mention-item" role="option" data-name="${escapeHtml(name)}" data-idx="${i}">
      <div class="mention-av" style="background:${gradient};color:${fg};border-color:${fg}55;">${initial}</div>
      <span class="mention-name">${escapeHtml(name)}</span>
    </div>`;
  }).join('');
  mentionPopup.classList.add('visible');
  // Wire click handlers
  mentionPopup.querySelectorAll('.mention-item').forEach(el => {
    el.addEventListener('mousedown', e => {
      e.preventDefault();
      insertMention(el.dataset.name);
    });
  });
  selectedIdx = -1;
  updateMentionSelection();
}

function hideMentionPopup() {
  mentionPopup?.classList.remove('visible');
  mentionActive = false;
  mentionAnchor = -1;
  selectedIdx   = -1;
}

function updateMentionSelection() {
  const items = mentionPopup?.querySelectorAll('.mention-item') || [];
  items.forEach((el, i) => el.classList.toggle('mention-selected', i === selectedIdx));
}

function insertMention(name) {
  const firstName = name.split(' ')[0];
  const pos   = messageInput.selectionStart;
  const value = messageInput.value;
  const before = value.slice(0, pos).replace(/@([A-Za-z0-9_]*)$/, '');
  const after  = value.slice(pos);
  const insert = `@${firstName} `;
  messageInput.value = before + insert + after;
  const newPos = before.length + insert.length;
  messageInput.setSelectionRange(newPos, newPos);
  hideMentionPopup();
  updateCharCount();
  autoResizeTx();
  messageInput.focus();
}

// Typing indicator + mention trigger
messageInput.addEventListener('input', () => {
  updateCharCount(); autoResizeTx();
  if (currentRoomId) handleInputTyping();
  // @mention autocomplete
  const info = getMentionQuery();
  if (info && info.query !== undefined) {
    mentionActive = true;
    mentionAnchor = info.start;
    renderMentionPopup(getRoomMemberNames(), info.query);
  } else {
    hideMentionPopup();
  }
});

// Arrow key navigation + Enter/Tab to select + Escape to close
messageInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit(e); }
  if (!mentionActive || !mentionPopup?.classList.contains('visible')) return;
  const items = mentionPopup.querySelectorAll('.mention-item');
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    selectedIdx = Math.min(selectedIdx + 1, items.length - 1);
    updateMentionSelection();
    items[selectedIdx]?.scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    selectedIdx = Math.max(selectedIdx - 1, 0);
    updateMentionSelection();
    items[selectedIdx]?.scrollIntoView({ block: 'nearest' });
  } else if ((e.key === 'Enter' || e.key === 'Tab') && selectedIdx >= 0) {
    e.preventDefault();
    insertMention(items[selectedIdx].dataset.name);
  } else if (e.key === 'Escape') {
    hideMentionPopup();
  }
});

// Hide popup on blur (with small delay to allow click to register)
messageInput.addEventListener('blur', () => setTimeout(hideMentionPopup, 150));


// Reply cancel
const replyCancelBtn = $('reply-cancel-btn');
if (replyCancelBtn) replyCancelBtn.addEventListener('click', cancelReply);

// BUG FIX: single unified click handler (was split into two conflicting ones)
// Handles: close emoji picker, close action bars, close members panel
document.addEventListener('click', e => {
  // Close emoji picker (picker buttons already stopPropagation)
  closeEmojiPicker();
  // Close action bars
  if (!e.target.closest('.msg-actions')) {
    document.querySelectorAll('.msg-actions.active').forEach(el => el.classList.remove('active'));
  }
  // Close members panel when clicking outside
  if (membersPanelOpen && !membersPanel.contains(e.target) && !membersBtn.contains(e.target)) {
    toggleMembersPanel();
  }
});

// Escape key — dismisses everything in order of priority
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (mobileSheet?.classList.contains('mobile-sheet--open')) { closeMobileSheet(); return; }
  if ($('shortcuts-modal')?.style.display === 'flex') { closeShortcutsPanel(); return; }
  if ($('qr-modal')?.style.display === 'flex') { closeQrModal(); return; }
  if (searchActive) { closeSearch(); return; }
  if (editingMsgId) { /* finishEdit via its own ESC handler */ return; }
  if (openPickerMsgId) { closeEmojiPicker(); return; }
  if (replyingTo) { cancelReply(); return; }
  if (membersPanelOpen) { toggleMembersPanel(); return; }
  document.querySelectorAll('.msg-actions.active').forEach(el => el.classList.remove('active'));
});

// Sidebar (desktop) — leave + copy
if (sbLeaveBtn) sbLeaveBtn.addEventListener('click', handleLeaveRoom);
if (sbCopyBtn) sbCopyBtn.addEventListener('click', copyInviteLink);

// ── Feature: QR modal ─────────────────────────────────────────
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

// ── Feature: Export chat ───────────────────────────────────────
const exportBtn = $('export-btn');
if (exportBtn) exportBtn.addEventListener('click', exportChat);

// ── Feature: Pin unpin banner button ──────────────────────────
const pinUnpinBtnEl = $('pin-unpin-btn');
if (pinUnpinBtnEl) pinUnpinBtnEl.addEventListener('click', handleUnpinMessage);

// ── Feature: Search buttons ────────────────────────────────────
const searchBtnMobile = $('search-btn-mobile');
const searchBtnSb     = $('search-btn-sb');
const searchCloseBtnEl = $('search-close-btn');
const searchInputEl    = $('search-input');
if (searchBtnMobile)  searchBtnMobile.addEventListener('click', openSearch);
if (searchBtnSb)      searchBtnSb.addEventListener('click', openSearch);
if (searchCloseBtnEl) searchCloseBtnEl.addEventListener('click', closeSearch);
if (searchInputEl) {
  searchInputEl.addEventListener('input', () => applySearch(searchInputEl.value));
  searchInputEl.addEventListener('keydown', e => { if (e.key === 'Escape') closeSearch(); });
}

// ── Feature: Sound toggle button ─────────────────────────────
const muteBtn = $('mute-btn');
function updateMuteBtn() {
  if (!muteBtn) return;
  muteBtn.innerHTML = soundEnabled
    ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>'
    : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
  muteBtn.title = soundEnabled ? 'Mute notifications' : 'Unmute notifications';
}
if (muteBtn) {
  updateMuteBtn();
  muteBtn.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    localStorage.setItem('oc_sound', String(soundEnabled));
    updateMuteBtn();
    showSuccess(soundEnabled ? 'Sound on 🔔' : 'Sound muted 🔇');
  });
}

// ============================================================
// FEATURE: EXPORT CHAT AS PDF (styled print window)
// ============================================================
function exportChatPDF() {
  if (!allRenderedMsgs.length) { showError('No messages to export.'); return; }
  const msgs = allRenderedMsgs.filter(m => m.type !== 'system' && !m.deleted);
  if (!msgs.length) { showError('No messages to export.'); return; }

  const roomName = escapeHtml(currentRoomData?.name || `Room ${currentRoomCode}`);
  const exported = new Date().toLocaleString();

  const rows = msgs.map(m => {
    const isOwn = m.uid === currentUser?.uid;
    const name = escapeHtml(m.displayName || 'Anonymous');
    const text = escapeHtml(m.text || '').replace(/\n/g, '<br>');
    let time = '';
    try { time = formatTime(m.createdAt?.toDate?.() ?? new Date()); } catch (_) {}
    const color = isOwn ? '#6366f1' : '#34d399';
    const label = isOwn ? 'You' : name;
    return `<div class="mr ${isOwn ? 'own' : 'oth'}">
      <div class="mm"><span class="mn" style="color:${color}">${label}</span><span class="mt">${time}</span></div>
      <div class="mb">${text}</div>
      ${m.edited ? '<div class="med">✏ edited</div>' : ''}
    </div>`;
  }).join('');

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8">
<title>Chat — ${roomName}</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:'Inter',sans-serif;background:#fff;color:#1a1a2e}
  .hd{background:linear-gradient(135deg,#0f0f1a,#1a1a2e);color:#fff;padding:28px 32px}
  .hd h1{font-size:20px;font-weight:700;color:#a5b4fc}
  .hd p{font-size:12px;color:rgba(255,255,255,.45);margin-top:5px}
  .bd{padding:20px 32px}
  .mr{margin-bottom:14px;padding:10px 14px;border-radius:8px;border-left:3px solid #e5e7eb}
  .mr.own{border-color:#6366f1;background:#f5f3ff}
  .mr.oth{border-color:#34d399;background:#f0fdf4}
  .mm{display:flex;align-items:center;gap:10px;margin-bottom:4px}
  .mn{font-size:12px;font-weight:700}
  .mt{font-size:11px;color:#9ca3af}
  .mb{font-size:13px;line-height:1.65;color:#374151}
  .med{font-size:10px;color:#9ca3af;font-style:italic;margin-top:3px}
  @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head>
<body>
<div class="hd"><h1>One Chatting — ${roomName}</h1>
<p>Exported ${exported} · ${msgs.length} message${msgs.length !== 1 ? 's' : ''}</p></div>
<div class="bd">${rows}</div>
<script>window.onload=()=>{window.print();setTimeout(()=>window.close(),800)}<\/script>
</body></html>`;

  const win = window.open('', '_blank', 'width=750,height=950');
  if (!win) { showError('Pop-up blocked — allow pop-ups and try again.'); return; }
  win.document.write(html);
  win.document.close();
  showSuccess('PDF preview opened — use Ctrl+P → Save as PDF 📄');
}

// ============================================================
// FEATURE: SHARE ROOM AS IMAGE (html2canvas card)
// ============================================================
function shareRoomCard() {
  if (!currentRoomCode) { showError('Join a room first.'); return; }

  const doCapture = () => {
    const url = `${location.origin}${location.pathname}?room=${currentRoomCode}`;
    const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=6&data=${encodeURIComponent(url)}&color=a5b4fc&bgcolor=0d0d1a`;
    const purpose = currentRoomData?.purpose ? escapeHtml(currentRoomData.purpose) : 'Private · Real-time · No sign-up needed';
    const name = escapeHtml(currentRoomData?.name || 'Chat Room');

    const card = document.createElement('div');
    card.style.cssText = [
      'width:480px', 'background:linear-gradient(135deg,#0d0d1a 0%,#12122a 100%)',
      'border:1px solid rgba(99,102,241,.35)', 'border-radius:22px', 'padding:32px 30px',
      'display:flex', 'align-items:center', 'gap:28px',
      'font-family:Inter,system-ui,sans-serif',
      'position:fixed', 'left:-9999px', 'top:-9999px',
      'box-shadow:0 0 60px rgba(99,102,241,.2)',
    ].join(';');

    card.innerHTML = `
      <div style="flex:1;min-width:0">
        <div style="font-size:10px;font-weight:700;color:#6366f1;letter-spacing:.14em;text-transform:uppercase;margin-bottom:12px">ONE CHATTING</div>
        <div style="font-size:26px;font-weight:800;color:#e4e4ed;letter-spacing:-.03em;line-height:1.15;margin-bottom:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${name}</div>
        <div style="font-size:12px;color:#8a8a9e;margin-bottom:22px;line-height:1.5">${purpose}</div>
        <div style="display:inline-flex;align-items:center;gap:10px;background:rgba(99,102,241,.12);border:1px solid rgba(99,102,241,.3);border-radius:999px;padding:8px 18px">
          <span style="font-size:11px;color:#a5b4fc;font-weight:700;letter-spacing:.1em">CODE</span>
          <span style="font-family:'Courier New',monospace;font-size:18px;font-weight:800;color:#e4e4ed;letter-spacing:.22em">${currentRoomCode}</span>
        </div>
      </div>
      <div style="flex-shrink:0;display:flex;flex-direction:column;align-items:center;gap:8px">
        <img id="_qr_tmp" src="${qrSrc}" crossorigin="anonymous" width="130" height="130"
          style="border-radius:14px;background:#fff;padding:6px;display:block" />
        <div style="font-size:9px;color:#8a8a9e;letter-spacing:.08em;text-align:center">SCAN TO JOIN</div>
      </div>`;

    document.body.appendChild(card);

    const capture = () => {
      window.html2canvas(card, { scale: 2, useCORS: true, allowTaint: false, backgroundColor: null })
        .then(canvas => {
          document.body.removeChild(card);
          const link = document.createElement('a');
          link.download = `one-chatting-${currentRoomCode}.png`;
          link.href = canvas.toDataURL('image/png');
          link.click();
          showSuccess('Room card saved as image 🖼');
        }).catch(() => {
          document.body.removeChild(card);
          showError('Failed to generate image. Try again.');
        });
    };

    const qrImg = card.querySelector('#_qr_tmp');
    qrImg.onload  = capture;
    qrImg.onerror = capture; // capture even if QR fails
    // Fallback: capture after 3 seconds regardless
    setTimeout(() => { if (document.body.contains(card)) capture(); }, 3000);
  };

  if (window.html2canvas) { doCapture(); return; }

  showSuccess('Loading image generator…');
  const s = document.createElement('script');
  s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
  s.onload  = doCapture;
  s.onerror = () => showError('Failed to load image generator.');
  document.head.appendChild(s);
}

// ============================================================
// FEATURE: KEYBOARD SHORTCUTS PANEL
// ============================================================
function showShortcutsPanel() {
  const m = $('shortcuts-modal');
  if (m) { m.style.display = 'flex'; m.querySelector('.shortcuts-box')?.focus?.(); }
}
function closeShortcutsPanel() {
  const m = $('shortcuts-modal');
  if (m) m.style.display = 'none';
}

// ── Button listeners ──────────────────────────────────────────
const exportPdfBtn   = $('export-pdf-btn');
const shareCardBtn   = $('share-card-btn');
const shortcutsBtn   = $('shortcuts-btn');
const shortcutsClose = $('shortcuts-close');
const shortcutsModal = $('shortcuts-modal');

if (exportPdfBtn)   exportPdfBtn.addEventListener('click', exportChatPDF);
if (shareCardBtn)   shareCardBtn.addEventListener('click', shareRoomCard);
if (shortcutsBtn)   shortcutsBtn.addEventListener('click', showShortcutsPanel);
if (shortcutsClose) shortcutsClose.addEventListener('click', closeShortcutsPanel);
if (shortcutsModal) shortcutsModal.addEventListener('click', e => {
  if (e.target === shortcutsModal) closeShortcutsPanel();
});

// ============================================================
// FEATURE: MOBILE BOTTOM SHEET (More Options)
// ============================================================
const mobileSheet         = $('mobile-sheet');
const mobileSheetBackdrop = $('mobile-sheet-backdrop');
const moreBtnMobile       = $('more-btn-mobile');

function openMobileSheet() {
  if (!mobileSheet) return;
  mobileSheet.style.display         = 'block';
  mobileSheetBackdrop.style.display = 'block';
  // Trigger animation on next frame
  requestAnimationFrame(() => {
    mobileSheet.classList.add('mobile-sheet--open');
    mobileSheetBackdrop.classList.add('mobile-sheet-backdrop--open');
  });
}
function closeMobileSheet() {
  if (!mobileSheet) return;
  mobileSheet.classList.remove('mobile-sheet--open');
  mobileSheetBackdrop.classList.remove('mobile-sheet-backdrop--open');
  mobileSheet.addEventListener('transitionend', () => {
    mobileSheet.style.display         = 'none';
    mobileSheetBackdrop.style.display = 'none';
  }, { once: true });
}

// more-btn-mobile now handled by Room Info Panel (see below)
if (mobileSheetBackdrop) mobileSheetBackdrop.addEventListener('click', closeMobileSheet);

// Wire bottom sheet items
const msActions = {
  'ms-qr':         () => { closeMobileSheet(); openQrModal(); },
  'ms-export-txt': () => { closeMobileSheet(); exportChat(); },
  'ms-export-pdf': () => { closeMobileSheet(); exportChatPDF(); },
  'ms-share-card': () => { closeMobileSheet(); shareRoomCard(); },
  'ms-search':     () => { closeMobileSheet(); if (!searchActive) openSearch(); else $('search-input')?.focus(); },
  'ms-shortcuts':  () => { closeMobileSheet(); showShortcutsPanel(); },
  'ms-leave':      () => { closeMobileSheet(); handleLeaveRoom(); },
};
Object.entries(msActions).forEach(([id, fn]) => {
  const btn = $(id);
  if (btn) btn.addEventListener('click', fn);
});

// ── Keyboard shortcuts: Ctrl+/ and Ctrl+K ─────────────────────
document.addEventListener('keydown', e => {
  // Ctrl+/ → shortcuts panel
  if ((e.ctrlKey || e.metaKey) && e.key === '/') {
    e.preventDefault();
    const isOpen = $('shortcuts-modal')?.style.display === 'flex';
    isOpen ? closeShortcutsPanel() : showShortcutsPanel();
    return;
  }
  // Ctrl+K → focus search
  if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
    e.preventDefault();
    if (!currentRoomId) return;
    if (!searchActive) openSearch();
    else $('search-input')?.focus();
    return;
  }
});

// ============================================================
// FEATURE: ROOM INFO PANEL (Telegram-style, mobile)
// ============================================================
const roomInfoPanel   = $('room-info-panel');
const roomInfoTrigger = $('room-info-trigger');

function openRoomInfoPanel() {
  if (!roomInfoPanel) return;
  roomInfoPanel.classList.add('open');
  roomInfoPanel.setAttribute('aria-hidden', 'false');
  // Sync content
  const n = $('rip-name');   if (n) n.textContent = currentRoomData?.name   || currentRoomCode || '';
  const p = $('rip-purpose');if (p) p.textContent = currentRoomData?.purpose || '';
  // Copy expiry chip into rip-expiry-slot if present
  const ripExp = $('rip-expiry-slot');
  const hdrExp = $('header-expiry-slot');
  if (ripExp && hdrExp) ripExp.innerHTML = hdrExp.innerHTML;
}
function closeRoomInfoPanel() {
  if (!roomInfoPanel) return;
  roomInfoPanel.classList.remove('open');
  roomInfoPanel.setAttribute('aria-hidden', 'true');
}
function toggleRoomInfoPanel() {
  if (roomInfoPanel?.classList.contains('open')) closeRoomInfoPanel();
  else openRoomInfoPanel();
}

// ⋮ More button opens the Room Info Panel
const moreBtn = $('more-btn-mobile');
if (moreBtn) moreBtn.addEventListener('click', toggleRoomInfoPanel);
// Room name is now just informational (not a trigger)

// Close panel when tapping the chat area
$('chat-container')?.addEventListener('click', closeRoomInfoPanel);

// Wire panel action buttons
const ripActions = {
  'rip-qr':     () => { closeRoomInfoPanel(); openQrModal(); },
  'rip-search': () => { closeRoomInfoPanel(); if (!searchActive) openSearch(); else $('search-input')?.focus(); },
  'rip-pdf':    () => { closeRoomInfoPanel(); exportChatPDF(); },
  'rip-share':  () => { closeRoomInfoPanel(); shareRoomCard(); },
  'rip-txt':    () => { closeRoomInfoPanel(); exportChat(); },
  'rip-leave':  () => { closeRoomInfoPanel(); handleLeaveRoom(); },
};
Object.entries(ripActions).forEach(([id, fn]) => {
  const btn = $(id);
  if (btn) btn.addEventListener('click', fn);
});

// Escape closes panel
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && roomInfoPanel?.classList.contains('open')) {
    closeRoomInfoPanel();
  }
});

// Keep room-code-display in sync (it's now inside the panel)
// The existing updateRoomCode() calls $('room-code-display') — already handled

// ── Desktop Chat Bar button wiring ────────────────────────────
const dcbBtns = {
  'dcb-search': () => { if (!searchActive) openSearch(); else $('search-input')?.focus(); },
  'dcb-pdf':    exportChatPDF,
  'dcb-share':  shareRoomCard,
};
Object.entries(dcbBtns).forEach(([id, fn]) => {
  const btn = $(id);
  if (btn) btn.addEventListener('click', fn);
});

// ── Kick off ──────────────────────────────────────────────────
initAuth();
