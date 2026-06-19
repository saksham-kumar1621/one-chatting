// ============================================================
// ONE CHATTING — Room Module
// Room lifecycle: create, join, enter, exit, leave.
// Room listener, members list, typing indicator, expiry timer,
// pin banner, QR modal, invite copy, export (txt + PDF),
// share card, search, shortcuts panel, mobile sheet,
// room info panel, desktop chat bar.
// ============================================================

import {
  db,
  collection, doc, addDoc, updateDoc, deleteField, getDocs,
  query, where, limit, onSnapshot, serverTimestamp,
} from './firebase.js';
import { state } from './state.js';
import { AVATAR_COLORS } from './constants.js';
import { nameToColor, escapeHtml, generateRoomCode, formatTime } from './utils.js';
import {
  $,
  headerRoomName, roomCodeDisplay, chatContainer,
  memberCount, membersPanel, membersBtn,
  membersList, sbMemberCount, sbMembersList,
  sbRoomName, sbRoomCode, leaveBtn, copyLinkBtn,
  messageInput,
} from './dom.js';
import {
  showError, showSuccess, showScreen,
  cancelReply, closeEmojiPicker,
  updateUnreadBadge, autoScroll,
} from './ui.js';
import { validateName, showNameError, clearNameError } from './ui.js';
import { getJoinCode, clearCodeCells } from './auth.js';

// Forward ref — set by messages.js after it's loaded
let _initMessagesListener = null;
let _closeSearch          = null;
let _renderMessages       = null;   // needed to re-render optimistic on error

export function setMessageHandlers(initML, closeS) {
  _initMessagesListener = initML;
  _closeSearch          = closeS;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ROOM AVATAR
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function updateRoomAvatar(name, code) {
  const el = $('room-avatar');
  if (!el) return;
  const letter = (name || code || 'R').trim()[0].toUpperCase();
  const idx    = (code || 'A').charCodeAt(0) % AVATAR_COLORS.length;
  const [fg, bg] = AVATAR_COLORS[idx];
  el.textContent   = letter;
  el.style.background  = `linear-gradient(135deg, ${bg}, ${bg}cc)`;
  el.style.borderColor = fg + '44';
  el.style.color       = fg;
  el.style.boxShadow   = `0 0 0 2px ${fg}22`;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// PROBLEM 1 FIX — RATE LIMITING
// Max 3 room creations per hour per browser session.
// Stored in localStorage — stops casual abuse & bots without
// requiring a backend.
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function checkRateLimit() {
  const KEY = 'oc_room_times';
  const now = Date.now();
  const times = JSON.parse(localStorage.getItem(KEY) || '[]')
    .filter(t => now - t < 3_600_000);   // last 1 hour only
  if (times.length >= 3) {
    const wait = Math.ceil((3_600_000 - (now - times[0])) / 60_000);
    showError(`Too many rooms created. Wait ~${wait} min before creating another.`);
    return false;
  }
  times.push(now);
  localStorage.setItem(KEY, JSON.stringify(times));
  return true;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// PROBLEM 2 FIX — LAZY EXPIRED ROOM CLEANUP
// When any user opens the app we silently delete up to 10
// expired rooms from Firestore. No backend / Cloud Function
// needed — the cleanup is distributed across all users.
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export async function cleanupExpiredRooms() {
  try {
    const q = query(
      collection(db, 'rooms'),
      where('expiresAt', '<', new Date()),
      limit(10)
    );
    const snap = await getDocs(q);
    snap.docs.forEach(d => {
      // delete subcollection messages first would need server SDK;
      // just mark it deleted so the listener kicks users out
      updateDoc(d.ref, { _deleted: true }).catch(() => {});
    });
    if (snap.size > 0) console.log(`[Cleanup] Marked ${snap.size} expired rooms.`);
  } catch (err) {
    console.warn('[Cleanup] Could not clean expired rooms:', err);
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// CREATE ROOM
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export async function handleCreateRoom() {
  if (!checkRateLimit()) return;
  const nameInput = document.getElementById('display-name-input');
  const chosenName = nameInput?.value.trim() || '';
  const nameErr = validateName(chosenName);
  if (nameErr) { showNameError(nameErr); return; }
  clearNameError();


  state.myDisplayName = chosenName;
  sessionStorage.setItem('oc_display_name', state.myDisplayName);

  const btn = document.getElementById('create-room-btn');
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="btn-spinner"></span> Creating…'; }

  try {
    const code      = generateRoomCode();
    const roomName  = document.getElementById('room-name-input')?.value.trim() || `Room ${code}`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const purposeEl = $('room-purpose-input');
    const purpose   = purposeEl ? purposeEl.value.trim().slice(0, 60) : '';

    const roomRef = await addDoc(collection(db, 'rooms'), {
      roomCode:   code,
      name:       roomName,
      purpose:    purpose || '',
      createdAt:  serverTimestamp(),
      createdBy:  state.currentUser.uid,
      maxMembers: state.maxMembers,
      members:    { [state.currentUser.uid]: state.myDisplayName },
      expiresAt,
    });
    await addDoc(collection(db, 'rooms', roomRef.id, 'messages'), {
      type: 'system', text: `${state.myDisplayName} created this room`,
      createdAt: serverTimestamp(), uid: state.currentUser.uid, displayName: state.myDisplayName,
    });
    history.pushState({}, '', `?room=${code}`);
    enterRoom(roomRef.id, code, roomName);
  } catch (err) {
    console.error('Create room error:', err);
    showError('Failed to create room. Check connection.');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Create Room';
    }
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// JOIN ROOM
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export async function handleJoinRoom() {
  const nameInput  = document.getElementById('display-name-input');
  const chosenName = nameInput?.value.trim() || '';
  const nameErr    = validateName(chosenName);
  if (nameErr) { showNameError(nameErr); return; }

  const code = getJoinCode();
  if (code.length !== 6 || !/^[A-Z0-9]{6}$/.test(code)) {
    showError('Enter a complete 6-character room code.');
    document.querySelector('.code-cell')?.focus();
    return;
  }
  clearNameError();

  const btn = document.getElementById('join-room-btn');
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="btn-spinner"></span> Joining…'; }

  try {
    const q    = query(collection(db, 'rooms'), where('roomCode', '==', code));
    const snap = await getDocs(q);
    if (snap.empty) { showError('Room not found — double-check the code.'); clearCodeCells(); return; }

    const roomDoc  = snap.docs[0];
    const roomData = roomDoc.data();
    const members  = roomData.members || {};
    const count    = Object.keys(members).length;
    const isAlready = state.currentUser.uid in members;

    if (!isAlready) {
      const takenNames = Object.values(members).map(n => n.toLowerCase());
      if (takenNames.includes(chosenName.toLowerCase())) {
        const takenExact = Object.values(members).find(n => n.toLowerCase() === chosenName.toLowerCase());
        showNameError(`"${takenExact || chosenName}" is already taken. Choose a different name.`);
        return;
      }
      if (count >= roomData.maxMembers) {
        showError(`Room is full (${count}/${roomData.maxMembers} members).`);
        clearCodeCells();
        return;
      }
      state.myDisplayName = chosenName;
      sessionStorage.setItem('oc_display_name', state.myDisplayName);
      await updateDoc(roomDoc.ref, { [`members.${state.currentUser.uid}`]: state.myDisplayName });
      await addDoc(collection(db, 'rooms', roomDoc.id, 'messages'), {
        type: 'system', text: `${state.myDisplayName} joined the room`,
        createdAt: serverTimestamp(), uid: state.currentUser.uid, displayName: state.myDisplayName,
      });
    } else {
      state.myDisplayName = chosenName;
      sessionStorage.setItem('oc_display_name', state.myDisplayName);
    }
    history.pushState({}, '', `?room=${code}`);
    enterRoom(roomDoc.id, code, roomData.name || `Room ${code}`);
  } catch (err) {
    console.error('Join error:', err);
    showError('Failed to join. Check your connection.');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg> Join Room';
    }
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ENTER / EXIT ROOM
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// PROBLEM 3 FIX — GHOST MEMBERS (lastSeen heartbeat)
// Update lastSeen every 60 s so stale members can be detected.
// On exitRoom we clear the interval.
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
let _heartbeatInterval = null;

function startHeartbeat(roomId) {
  clearInterval(_heartbeatInterval);
  const pulse = () => {
    if (!state.currentUser || !roomId) return;
    updateDoc(doc(db, 'rooms', roomId), {
      [`lastSeen.${state.currentUser.uid}`]: new Date(),
    }).catch(() => {});
  };
  pulse();  // immediate first ping
  _heartbeatInterval = setInterval(pulse, 60_000);
}

export function enterRoom(roomId, code, name) {
  state.currentRoomId   = roomId;
  state.currentRoomCode = code;

  headerRoomName.textContent = name;
  roomCodeDisplay.textContent = code;
  updateRoomAvatar(name, code);
  if (sbRoomName) sbRoomName.textContent = name;
  if (sbRoomCode) sbRoomCode.textContent = code;
  const dcbName = $('dcb-room-name');
  if (dcbName) dcbName.textContent = name;

  state.isAtBottom = true;
  showScreen('chat');
  initRoomListener(roomId);
  _initMessagesListener?.(roomId);
  startHeartbeat(roomId);   // ← ghost-member fix
  requestAnimationFrame(() => messageInput.focus());
}

export function exitRoom() {
  state.unsubMessages?.(); state.unsubMessages = null;
  state.unsubRoom?.();     state.unsubRoom     = null;

  state.currentRoomId   = null;
  state.currentRoomCode = null;
  state.currentRoomData = null;
  if (leaveBtn) leaveBtn.disabled = false;
  state.membersPanelOpen = false;
  membersPanel.setAttribute('aria-hidden', 'true');
  membersPanel.classList.remove('open');
  membersBtn.classList.remove('active');
  chatContainer.innerHTML = '';
  state.renderedMsgIds.clear();
  state.allRenderedMsgs = [];
  cancelReply();
  state.unreadCount = 0;
  updateUnreadBadge();
  clearInterval(state.expiryInterval);
  state.reactionsCache.clear();
  closeEmojiPicker();
  clearInterval(_heartbeatInterval);  // ← stop ghost-member heartbeat
  const typBar = $('typing-bar');
  if (typBar) { typBar.innerHTML = ''; typBar.classList.remove('active'); }
  state.msgTextCache.clear();
  state.msgDeletedCache.clear();
  state.editingMsgId = null;
  if (state.searchActive) _closeSearch?.();
  const pb = $('pin-banner');
  if (pb) pb.style.display = 'none';
  history.pushState({}, '', window.location.pathname);
  clearCodeCells();
  showScreen('lobby');
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// LEAVE ROOM
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export async function handleLeaveRoom() {
  if (!state.currentRoomId) return;
  if (leaveBtn) leaveBtn.disabled = true;
  try {
    clearTyping();
    await addDoc(collection(db, 'rooms', state.currentRoomId, 'messages'), {
      type: 'system', text: `${state.myDisplayName} left the room`,
      createdAt: serverTimestamp(), uid: state.currentUser.uid, displayName: state.myDisplayName,
    });
    await updateDoc(doc(db, 'rooms', state.currentRoomId), {
      [`members.${state.currentUser.uid}`]: deleteField(),
    });
  } catch (err) { console.warn('Leave non-critical error:', err); }
  exitRoom();
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ROOM LISTENER (members, name, typing, expiry, pin)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function initRoomListener(roomId) {
  state.unsubRoom?.();
  state.unsubRoom = onSnapshot(doc(db, 'rooms', roomId), snap => {
    if (!snap.exists() || snap.data()?._deleted) { showError('This room is no longer available.'); exitRoom(); return; }
    state.currentRoomData = snap.data();
    const members = state.currentRoomData.members || {};
    const count   = Object.keys(members).length;
    const max     = state.currentRoomData.maxMembers;

    memberCount.textContent = `${count}/${max}`;
    if (sbMemberCount) sbMemberCount.textContent = `${count}/${max}`;
    const hdrSub = $('header-member-sub');
    if (hdrSub) hdrSub.textContent = `${count}/${max} members`;

    const name = state.currentRoomData.name;
    if (name) {
      headerRoomName.textContent = name;
      if (sbRoomName) sbRoomName.textContent = name;
      updateRoomAvatar(name, state.currentRoomCode);
    }
    const purpose = state.currentRoomData.purpose || '';
    const slots = ['header-purpose-slot','sb-purpose-slot','dcb-purpose'];
    slots.forEach(id => { const el = $(id); if (el) el.textContent = purpose; });

    renderMembersList(members);
    renderTypingIndicator(state.currentRoomData.typing || {});
    startExpiryTimer(state.currentRoomData.expiresAt);
    renderPinBanner(state.currentRoomData.pinned || null);
  }, err => console.error('Room listener error:', err));
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// MEMBERS LIST
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function renderMembersList(members) {
  const entries = Object.entries(members);

  // Mobile panel
  membersList.innerHTML = '';
  if (entries.length === 0) {
    membersList.innerHTML = '<li class="member-empty">No members yet</li>';
  } else {
    entries.forEach(([uid, name]) => {
      const isMe = uid === state.currentUser.uid;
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

  // Desktop sidebar
  if (!sbMembersList) return;
  sbMembersList.innerHTML = '';
  if (entries.length === 0) {
    const li = document.createElement('li');
    li.className = 'sb-member-item'; li.textContent = 'No members yet';
    sbMembersList.appendChild(li);
  } else {
    entries.forEach(([uid, name]) => {
      const isMe = uid === state.currentUser.uid;
      const { fg, gradient } = nameToColor(name);
      const li = document.createElement('li');
      li.className = `sb-member-item${isMe ? ' sb-member-me' : ''}`;
      const av = document.createElement('div');
      av.className = 'sb-member-av';
      av.style.background  = gradient;
      av.style.color       = fg;
      av.style.borderColor = fg + '55';
      av.style.boxShadow   = `0 0 0 2px ${fg}22`;
      av.textContent       = name.charAt(0).toUpperCase();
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

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TYPING INDICATOR
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function setTyping(on) {
  if (!state.currentRoomId || !state.currentUser) return;
  const update = on
    ? { [`typing.${state.currentUser.uid}`]: state.myDisplayName }
    : { [`typing.${state.currentUser.uid}`]: deleteField() };
  updateDoc(doc(db, 'rooms', state.currentRoomId), update).catch(() => {});
}
export function clearTyping() {
  clearTimeout(state.typingTimeout);
  setTyping(false);
}
export function handleInputTyping() {
  setTyping(true);
  clearTimeout(state.typingTimeout);
  state.typingTimeout = setTimeout(() => setTyping(false), 3500);
}
export function renderTypingIndicator(typing) {
  const bar = $('typing-bar');
  if (!bar) return;
  const others = Object.entries(typing)
    .filter(([uid]) => uid !== state.currentUser?.uid)
    .map(([, name]) => name);
  if (others.length === 0) { bar.innerHTML = ''; bar.classList.remove('active'); return; }
  const label = others.length === 1
    ? `${escapeHtml(others[0])} is typing`
    : others.length === 2
      ? `${escapeHtml(others[0])} and ${escapeHtml(others[1])} are typing`
      : `${escapeHtml(others[0])} and ${others.length - 1} others are typing`;
  bar.innerHTML = `<div class="typing-dots"><span></span><span></span><span></span></div>${label}…`;
  bar.classList.add('active');
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// EXPIRY TIMER
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function startExpiryTimer(expiresAt) {
  clearInterval(state.expiryInterval);
  if (!expiresAt) return;
  const end = expiresAt instanceof Date ? expiresAt : expiresAt.toDate?.() ?? new Date(expiresAt);
  function tick() {
    const ms = end - Date.now();
    if (ms <= 0) { showError('Room has expired.'); exitRoom(); return; }
    const h = Math.floor(ms / 3_600_000);
    const m = Math.floor((ms % 3_600_000) / 60_000);
    const s = Math.floor((ms % 60_000) / 1_000);
    const label = h > 0 ? `${h}h ${String(m).padStart(2,'0')}m` : m > 0 ? `${m}m ${String(s).padStart(2,'0')}s` : `${s}s`;
    const chip = `<span class="expiry-chip${ms < 300_000 ? ' danger' : ms < 1_800_000 ? ' warn' : ''}">⏱ ${label}</span>`;
    [$('sb-expiry-slot'), $('header-expiry-slot')].forEach(el => { if (el) el.innerHTML = chip; });
  }
  tick();
  state.expiryInterval = setInterval(tick, 1000);
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// PIN BANNER
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function renderPinBanner(pinData) {
  const banner   = $('pin-banner');
  const textEl   = $('pin-banner-text');
  const unpinBtn = $('pin-unpin-btn');
  if (!banner) return;
  if (!pinData?.msgId) { banner.style.display = 'none'; return; }
  banner.style.display = 'flex';
  textEl.textContent = pinData.text.length > 120 ? pinData.text.slice(0, 120) + '…' : pinData.text;
  const isCreator = state.currentRoomData?.createdBy === state.currentUser?.uid;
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

export async function handlePinMessage(msg) {
  if (!state.currentRoomId) return;
  try {
    await updateDoc(doc(db, 'rooms', state.currentRoomId), {
      pinned: { msgId: msg.id, text: msg.text || '', pinnedBy: state.myDisplayName },
    });
    showSuccess('Message pinned 📌');
  } catch { showError('Failed to pin message.'); }
}

export async function handleUnpinMessage() {
  if (!state.currentRoomId) return;
  try {
    await updateDoc(doc(db, 'rooms', state.currentRoomId), { pinned: deleteField() });
    showSuccess('Message unpinned');
  } catch { showError('Failed to unpin.'); }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// QR MODAL
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function openQrModal() {
  if (!state.currentRoomCode) return;
  const url      = `${location.origin}${location.pathname}?room=${state.currentRoomCode}`;
  const qrModal  = $('qr-modal');
  const qrImg    = $('qr-img');
  const qrLabel  = $('qr-code-label');
  if (!qrModal || !qrImg) return;
  qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=10&data=${encodeURIComponent(url)}`;
  if (qrLabel) qrLabel.textContent = state.currentRoomCode;
  qrModal.style.display = 'flex';
  qrModal.focus();
}
export function closeQrModal() {
  const qrModal = $('qr-modal');
  if (qrModal) qrModal.style.display = 'none';
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// INVITE LINK
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function copyInviteLink() {
  const url = `${location.origin}${location.pathname}?room=${state.currentRoomCode}`;
  const original = copyLinkBtn.querySelector('span')?.textContent;
  const doFallback = () => {
    const ta = Object.assign(document.createElement('textarea'), { value: url });
    Object.assign(ta.style, { position: 'fixed', opacity: '0' });
    document.body.append(ta); ta.select();
    try { document.execCommand('copy'); showSuccess('Link copied!'); }
    catch { showError(`Code: ${state.currentRoomCode}`); }
    ta.remove();
  };
  if (navigator.clipboard) {
    navigator.clipboard.writeText(url).then(() => {
      showSuccess(`Invite link copied! Code: ${state.currentRoomCode}`);
      if (original) {
        copyLinkBtn.querySelector('span').textContent = 'Copied!';
        setTimeout(() => { if (copyLinkBtn.querySelector('span')) copyLinkBtn.querySelector('span').textContent = original; }, 2000);
      }
    }).catch(doFallback);
  } else { doFallback(); }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// EXPORT CHAT (TXT)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function exportChat() {
  if (!state.allRenderedMsgs.length) { showError('No messages to export.'); return; }
  const lines = state.allRenderedMsgs.filter(m => m.type !== 'system').map(m => {
    let t = '??:??';
    try { const d = m.createdAt?.toDate ? m.createdAt.toDate() : (m.createdAt || new Date()); t = formatTime(d); } catch (_) {}
    return `[${t}] ${m.displayName || 'Anonymous'}: ${m.text || ''}`;
  });
  const header = [`One Chatting — Room: ${state.currentRoomData?.name || state.currentRoomCode}`, `Exported: ${new Date().toLocaleString()}`, '─'.repeat(50), ''];
  const content = [...header, ...lines].join('\n');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = Object.assign(document.createElement('a'), { href: url, download: `chat-${state.currentRoomCode || 'export'}.txt` });
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showSuccess('Chat exported! 💾');
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// EXPORT CHAT (PDF)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function exportChatPDF() {
  if (!state.allRenderedMsgs.length) { showError('No messages to export.'); return; }
  const msgs = state.allRenderedMsgs.filter(m => m.type !== 'system' && !m.deleted);
  if (!msgs.length) { showError('No messages to export.'); return; }
  const roomName = escapeHtml(state.currentRoomData?.name || `Room ${state.currentRoomCode}`);
  const exported = new Date().toLocaleString();
  const rows = msgs.map(m => {
    const isOwn = m.uid === state.currentUser?.uid;
    const name  = escapeHtml(m.displayName || 'Anonymous');
    const text  = escapeHtml(m.text || '').replace(/\n/g, '<br>');
    let time = ''; try { time = formatTime(m.createdAt?.toDate?.() ?? new Date()); } catch (_) {}
    const color = isOwn ? '#6366f1' : '#34d399';
    return `<div class="mr ${isOwn ? 'own' : 'oth'}"><div class="mm"><span class="mn" style="color:${color}">${isOwn ? 'You' : name}</span><span class="mt">${time}</span></div><div class="mb">${text}</div>${m.edited ? '<div class="med">✏ edited</div>' : ''}</div>`;
  }).join('');
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Chat — ${roomName}</title><style>@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Inter',sans-serif;background:#fff;color:#1a1a2e}.hd{background:linear-gradient(135deg,#0f0f1a,#1a1a2e);color:#fff;padding:28px 32px}.hd h1{font-size:20px;font-weight:700;color:#a5b4fc}.hd p{font-size:12px;color:rgba(255,255,255,.45);margin-top:5px}.bd{padding:20px 32px}.mr{margin-bottom:14px;padding:10px 14px;border-radius:8px;border-left:3px solid #e5e7eb}.mr.own{border-color:#6366f1;background:#f5f3ff}.mr.oth{border-color:#34d399;background:#f0fdf4}.mm{display:flex;align-items:center;gap:10px;margin-bottom:4px}.mn{font-size:12px;font-weight:700}.mt{font-size:11px;color:#9ca3af}.mb{font-size:13px;line-height:1.65;color:#374151}.med{font-size:10px;color:#9ca3af;font-style:italic;margin-top:3px}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body><div class="hd"><h1>One Chatting — ${roomName}</h1><p>Exported ${exported} · ${msgs.length} message${msgs.length !== 1 ? 's' : ''}</p></div><div class="bd">${rows}</div><script>window.onload=()=>{window.print();setTimeout(()=>window.close(),800)}<\/script></body></html>`;
  const win = window.open('', '_blank', 'width=750,height=950');
  if (!win) { showError('Pop-up blocked — allow pop-ups and try again.'); return; }
  win.document.write(html); win.document.close();
  showSuccess('PDF preview opened — use Ctrl+P → Save as PDF 📄');
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// SHARE ROOM CARD (html2canvas)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function shareRoomCard() {
  if (!state.currentRoomCode) { showError('Join a room first.'); return; }
  const doCapture = () => {
    const url    = `${location.origin}${location.pathname}?room=${state.currentRoomCode}`;
    const qrSrc  = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=6&data=${encodeURIComponent(url)}&color=a5b4fc&bgcolor=0d0d1a`;
    const purpose = state.currentRoomData?.purpose ? escapeHtml(state.currentRoomData.purpose) : 'Private · Real-time · No sign-up needed';
    const name    = escapeHtml(state.currentRoomData?.name || 'Chat Room');
    const card = document.createElement('div');
    card.style.cssText = 'width:480px;background:linear-gradient(135deg,#0d0d1a 0%,#12122a 100%);border:1px solid rgba(99,102,241,.35);border-radius:22px;padding:32px 30px;display:flex;align-items:center;gap:28px;font-family:Inter,system-ui,sans-serif;position:fixed;left:-9999px;top:-9999px;box-shadow:0 0 60px rgba(99,102,241,.2)';
    card.innerHTML = `<div style="flex:1;min-width:0"><div style="font-size:10px;font-weight:700;color:#6366f1;letter-spacing:.14em;text-transform:uppercase;margin-bottom:12px">ONE CHATTING</div><div style="font-size:26px;font-weight:800;color:#e4e4ed;letter-spacing:-.03em;line-height:1.15;margin-bottom:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${name}</div><div style="font-size:12px;color:#8a8a9e;margin-bottom:22px;line-height:1.5">${purpose}</div><div style="display:inline-flex;align-items:center;gap:10px;background:rgba(99,102,241,.12);border:1px solid rgba(99,102,241,.3);border-radius:999px;padding:8px 18px"><span style="font-size:11px;color:#a5b4fc;font-weight:700;letter-spacing:.1em">CODE</span><span style="font-family:'Courier New',monospace;font-size:18px;font-weight:800;color:#e4e4ed;letter-spacing:.22em">${state.currentRoomCode}</span></div></div><div style="flex-shrink:0;display:flex;flex-direction:column;align-items:center;gap:8px"><img id="_qr_tmp" src="${qrSrc}" crossorigin="anonymous" width="130" height="130" style="border-radius:14px;background:#fff;padding:6px;display:block" /><div style="font-size:9px;color:#8a8a9e;letter-spacing:.08em;text-align:center">SCAN TO JOIN</div></div>`;
    document.body.appendChild(card);
    const capture = () => {
      window.html2canvas(card, { scale:2, useCORS:true, allowTaint:false, backgroundColor:null })
        .then(canvas => {
          document.body.removeChild(card);
          const link = document.createElement('a');
          link.download = `one-chatting-${state.currentRoomCode}.png`;
          link.href = canvas.toDataURL('image/png'); link.click();
          showSuccess('Room card saved as image 🖼');
        }).catch(() => { document.body.removeChild(card); showError('Failed to generate image. Try again.'); });
    };
    const qrImg = card.querySelector('#_qr_tmp');
    qrImg.onload = capture; qrImg.onerror = capture;
    setTimeout(() => { if (document.body.contains(card)) capture(); }, 3000);
  };
  if (window.html2canvas) { doCapture(); return; }
  showSuccess('Loading image generator…');
  const s = document.createElement('script');
  s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
  s.onload = doCapture; s.onerror = () => showError('Failed to load image generator.');
  document.head.appendChild(s);
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// MEMBERS PANEL
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function toggleMembersPanel() {
  state.membersPanelOpen = !state.membersPanelOpen;
  membersPanel.classList.toggle('open', state.membersPanelOpen);
  membersPanel.setAttribute('aria-hidden', String(!state.membersPanelOpen));
  membersBtn.classList.toggle('active', state.membersPanelOpen);
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// SEARCH
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function openSearch() {
  state.searchActive = true;
  const bar = $('search-bar');
  if (bar) bar.style.display = 'flex';
  setTimeout(() => $('search-input')?.focus(), 50);
}
export function closeSearch() {
  state.searchActive = false;
  const bar = $('search-bar');
  if (bar) bar.style.display = 'none';
  const input = $('search-input');
  if (input) input.value = '';
  const countEl = $('search-count');
  if (countEl) countEl.textContent = '';
  applySearch('');
}
export function applySearch(query) {
  const q = query.trim().toLowerCase();
  const allMsgs = chatContainer.querySelectorAll('.msg, .system-msg');
  if (!q) {
    allMsgs.forEach(el => el.classList.remove('msg-no-match'));
    chatContainer.querySelectorAll('.date-sep').forEach(el => el.classList.remove('date-no-match'));
    const countEl = $('search-count'); if (countEl) countEl.textContent = '';
    return;
  }
  let matchCount = 0;
  allMsgs.forEach(el => {
    const textEl = el.querySelector('.msg-text, .system-msg-inner');
    const text = (textEl?.textContent || el.textContent).toLowerCase();
    if (text.includes(q)) { el.classList.remove('msg-no-match'); matchCount++; }
    else el.classList.add('msg-no-match');
  });
  chatContainer.querySelectorAll('.date-sep').forEach(sep => {
    let next = sep.nextElementSibling;
    while (next && next.classList.contains('date-sep')) next = next.nextElementSibling;
    sep.classList.toggle('date-no-match', !next || next.classList.contains('msg-no-match'));
  });
  const countEl = $('search-count');
  if (countEl) countEl.textContent = matchCount > 0 ? `${matchCount} match${matchCount !== 1 ? 'es' : ''}` : 'No matches';
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// SHORTCUTS PANEL
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function showShortcutsPanel() {
  const m = $('shortcuts-modal');
  if (m) { m.style.display = 'flex'; m.querySelector('.shortcuts-box')?.focus?.(); }
}
export function closeShortcutsPanel() {
  const m = $('shortcuts-modal');
  if (m) m.style.display = 'none';
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// MOBILE SHEET
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function openMobileSheet() {
  const mobileSheet = $('mobile-sheet');
  const backdrop    = $('mobile-sheet-backdrop');
  if (!mobileSheet) return;
  mobileSheet.style.display = 'block';
  backdrop.style.display    = 'block';
  requestAnimationFrame(() => {
    mobileSheet.classList.add('mobile-sheet--open');
    backdrop.classList.add('mobile-sheet-backdrop--open');
  });
}
export function closeMobileSheet() {
  const mobileSheet = $('mobile-sheet');
  const backdrop    = $('mobile-sheet-backdrop');
  if (!mobileSheet) return;
  mobileSheet.classList.remove('mobile-sheet--open');
  backdrop.classList.remove('mobile-sheet-backdrop--open');
  mobileSheet.addEventListener('transitionend', () => {
    mobileSheet.style.display = 'none';
    backdrop.style.display    = 'none';
  }, { once: true });
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ROOM INFO PANEL (Telegram-style, mobile)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function openRoomInfoPanel() {
  const roomInfoPanel = $('room-info-panel');
  if (!roomInfoPanel) return;
  roomInfoPanel.classList.add('open');
  roomInfoPanel.setAttribute('aria-hidden', 'false');
  const n = $('rip-name');    if (n) n.textContent = state.currentRoomData?.name    || state.currentRoomCode || '';
  const p = $('rip-purpose'); if (p) p.textContent = state.currentRoomData?.purpose || '';
  const ripExp = $('rip-expiry-slot');
  const hdrExp = $('header-expiry-slot');
  if (ripExp && hdrExp) ripExp.innerHTML = hdrExp.innerHTML;
}
export function closeRoomInfoPanel() {
  const roomInfoPanel = $('room-info-panel');
  if (!roomInfoPanel) return;
  roomInfoPanel.classList.remove('open');
  roomInfoPanel.setAttribute('aria-hidden', 'true');
}
export function toggleRoomInfoPanel() {
  const roomInfoPanel = $('room-info-panel');
  if (roomInfoPanel?.classList.contains('open')) closeRoomInfoPanel();
  else openRoomInfoPanel();
}
