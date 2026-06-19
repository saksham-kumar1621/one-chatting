// ============================================================
// ONE CHATTING — Messages Module
// Message listener, rendering (incremental), handleSubmit,
// inline edit, soft delete, reactions, @mention autocomplete.
// ============================================================

import {
  db,
  collection, doc, addDoc, setDoc, updateDoc, arrayUnion, arrayRemove, onSnapshot,
  orderBy, limit, query, serverTimestamp,
} from './firebase.js';
import { state } from './state.js';
import { REACTION_EMOJIS } from './constants.js';
import {
  nameToColor, escapeHtml, formatTime, formatDate,
  formatMsgText, extractFirstUrl, renderLinkPreview,
} from './utils.js';
import { $, chatContainer, messageInput, sendBtn, mentionPopup } from './dom.js';
import {
  showError, showSuccess, autoScroll,
  updateCharCount, autoResizeTx, resetTxHeight,
  setReply, cancelReply, closeEmojiPicker,
  updateUnreadBadge, playPing, updateTabTitle,
} from './ui.js';
import { handlePinMessage, handleUnpinMessage, closeSearch } from './room.js';

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// MESSAGES LISTENER
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function initMessagesListener(roomId) {
  state.unsubMessages?.();
  const q = query(
    collection(db, 'rooms', roomId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  state.unsubMessages = onSnapshot(q, snap => {
    const msgs = [];
    snap.forEach(d => msgs.push({ id: d.id, ...d.data() }));
    msgs.reverse();
    const wasAtBottom  = state.isAtBottom;
    const prevNonSystem = state.allRenderedMsgs.filter(m => m.type !== 'system').length;
    renderMessages(msgs);
    const nowNonSystem = msgs.filter(m => m.type !== 'system').length;
    const added = nowNonSystem - prevNonSystem;
    if (added > 0) {
      const lastNew  = msgs[msgs.length - 1];
      const fromOther = lastNew && lastNew.uid !== state.currentUser?.uid && lastNew.type !== 'system';
      if (!wasAtBottom) { state.unreadCount += added; updateUnreadBadge(); }
      if (fromOther && !document.hasFocus()) { state.tabUnread += added; updateTabTitle(); }
      if (fromOther && (!document.hasFocus() || !wasAtBottom)) playPing();
    }
    if (wasAtBottom) autoScroll();
  }, err => {
    console.error('Messages listener error:', err);
    if (err.code === 'failed-precondition') {
      showError('Firestore index needed — check browser console.');
      console.warn('%c[One Chatting] Firestore index missing.\nGo to Firebase Console → Firestore → Indexes → Add:\nCollection group: messages | Field: createdAt Descending', 'color:#fbbf24;font-weight:bold');
    } else if (err.code === 'permission-denied') {
      showError('Permission denied — deploy firestore.rules to your project.');
    } else {
      showError('Connection issue — messages may be delayed.');
    }
  });
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// DOM HELPERS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function makeDateSep(dateStr) {
  const d = document.createElement('div');
  d.className = 'date-sep'; d.dataset.date = dateStr;
  const s = document.createElement('span'); s.textContent = dateStr;
  d.appendChild(s); return d;
}
function calcPos(msg, msgList, idx) {
  const prevReal = msgList.slice(0, idx).reverse().find(m => m.type !== 'system');
  const nextReal = msgList.slice(idx + 1).find(m => m.type !== 'system');
  const wp = prevReal && prevReal.uid === msg.uid;
  const wn = nextReal && nextReal.uid === msg.uid;
  if (!wp && !wn) return 'solo';
  if (!wp) return 'first';
  if (wn)  return 'mid';
  return 'last';
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// BUILD MESSAGE ELEMENT
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function buildMsgEl(msg, msgList, idx) {
  // ── System message
  if (msg.type === 'system') {
    const d = document.createElement('div'); d.className = 'system-msg';
    const inner = document.createElement('span'); inner.className = 'system-msg-inner';
    inner.textContent = msg.text || ''; d.appendChild(inner);
    if (msg.id) d.dataset.msgId = msg.id;
    return d;
  }

  const isOwn = msg.uid === state.currentUser.uid;
  const name  = msg.displayName || 'Anonymous';
  const time  = msg.createdAt ? formatTime(msg.createdAt.toDate()) : '...';
  const pos   = calcPos(msg, msgList, idx);
  const showSender = !isOwn && (pos === 'solo' || pos === 'first');
  const showTime   = pos === 'solo' || pos === 'last';
  const showAvatar = pos === 'solo' || pos === 'last';

  const wrap = document.createElement('div');
  wrap.className = `msg ${isOwn ? 'msg-own' : 'msg-other'} msg-${pos}`;
  if (msg.id) wrap.dataset.msgId = msg.id;
  if (idx < 20) wrap.style.animationDelay = `${Math.min(idx * 0.02, 0.3)}s`;

  // ── Avatar (other messages only)
  if (!isOwn) {
    const av = document.createElement('div');
    if (showAvatar) {
      av.className = 'msg-av'; av.title = name;
      av.textContent = name.charAt(0).toUpperCase();
      const { fg: avFg, gradient: avGrad } = nameToColor(name);
      av.style.background  = avGrad;
      av.style.color       = avFg;
      av.style.borderColor = avFg + '55';
      av.style.boxShadow   = `0 0 0 2px ${avFg}22`;
    } else { av.className = 'msg-av msg-av-ghost'; }
    wrap.appendChild(av);
  }

  // ── Soft-deleted
  if (msg.deleted) {
    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble msg-deleted-bubble';
    bubble.innerHTML = '<em class="msg-deleted-text">\uD83D\uDEAB This message was deleted</em>';
    wrap.appendChild(bubble);
    wrap.classList.add('msg-is-deleted');
    return wrap;
  }

  const bubble = document.createElement('div'); bubble.className = 'msg-bubble';

  if (showSender) {
    const sEl = document.createElement('div'); sEl.className = 'msg-sender';
    sEl.textContent = name; bubble.appendChild(sEl);
  }

  // ── Reply quote
  if (msg.replyTo) {
    const q = document.createElement('div'); q.className = 'msg-reply-quote';
    const previewText = msg.replyTo.text.length > 80 ? msg.replyTo.text.slice(0, 80) + '…' : msg.replyTo.text;
    q.innerHTML = `<div><div class="msg-reply-quote-name">${escapeHtml(msg.replyTo.name)}</div><div class="msg-reply-quote-text">${escapeHtml(previewText)}</div></div>`;
    q.addEventListener('click', () => {
      const target = chatContainer.querySelector(`[data-msg-id="${msg.replyTo.id}"]`);
      if (target) { target.scrollIntoView({ behavior: 'smooth', block: 'center' }); target.classList.add('msg-highlight'); setTimeout(() => target.classList.remove('msg-highlight'), 1500); }
    });
    bubble.appendChild(q);
  }

  // ── Text
  const tEl = document.createElement('div'); tEl.className = 'msg-text';
  const roomMembers = state.currentRoomData?.members ? Object.values(state.currentRoomData.members) : [];
  tEl.innerHTML = formatMsgText(escapeHtml(msg.text || ''), roomMembers);
  bubble.appendChild(tEl);

  // @mention highlight on your own name
  if (!isOwn && state.myDisplayName) {
    const namePart = state.myDisplayName.split(' ')[0];
    const safe = namePart.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp('@' + safe + '\\b', 'i').test(msg.text || '')) wrap.classList.add('msg-mentioned');
  }

  // ── Link preview
  if (msg.type !== 'system') {
    const firstUrl = extractFirstUrl(msg.text || '');
    if (firstUrl) renderLinkPreview(bubble, firstUrl);
  }

  if (showTime) {
    const tmEl = document.createElement('div'); tmEl.className = 'msg-time';
    tmEl.textContent = time; bubble.appendChild(tmEl);
  }
  if (msg.edited) {
    const editedEl = document.createElement('span'); editedEl.className = 'msg-edited-label';
    editedEl.textContent = '✏ edited'; bubble.appendChild(editedEl);
  }

  wrap.appendChild(bubble);

  // ── Action bar (Reply | React | Edit | Delete | Pin)
  if (msg.type !== 'system') {
    const bar = document.createElement('div'); bar.className = 'msg-actions';
    const mkSep = () => { const s = document.createElement('span'); s.className = 'msg-action-sep'; return s; };
    const isCreator  = state.currentRoomData?.createdBy === state.currentUser?.uid;
    const fiveMinAgo = Date.now() - 5 * 60 * 1000;
    const msgTime    = msg.createdAt?.toDate?.()?.getTime?.() ?? 0;

    if (!isOwn) {
      const repBtn = document.createElement('button');
      repBtn.type = 'button'; repBtn.className = 'msg-action-btn msg-reply-btn';
      repBtn.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg> Reply';
      repBtn.title = 'Reply';
      repBtn.addEventListener('pointerdown', e => e.preventDefault());
      repBtn.addEventListener('click', e => { e.stopPropagation(); bar.classList.remove('active'); setReply(msg); });
      bar.appendChild(repBtn); bar.appendChild(mkSep());

      const rctBtn = document.createElement('button');
      rctBtn.type = 'button'; rctBtn.className = 'msg-action-btn';
      rctBtn.innerHTML = '😊'; rctBtn.title = 'React'; rctBtn.setAttribute('aria-label', 'Add reaction');
      rctBtn.addEventListener('pointerdown', e => e.preventDefault());
      rctBtn.addEventListener('click', e => { e.stopPropagation(); bar.classList.remove('active'); showEmojiPicker(msg.id, bubble); });
      bar.appendChild(rctBtn);
    }

    if (isOwn && msgTime > fiveMinAgo) {
      const editBtn = document.createElement('button');
      editBtn.type = 'button'; editBtn.className = 'msg-action-btn msg-edit-btn';
      editBtn.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg> Edit';
      editBtn.title = 'Edit (within 5 min)';
      editBtn.addEventListener('pointerdown', e => e.preventDefault());
      editBtn.addEventListener('click', e => { e.stopPropagation(); bar.classList.remove('active'); startInlineEdit(msg); });
      bar.appendChild(editBtn); bar.appendChild(mkSep());
    }

    if (isOwn || isCreator) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button'; delBtn.className = 'msg-action-btn msg-delete-btn';
      delBtn.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg> Delete';
      delBtn.title = isOwn ? 'Delete your message' : 'Delete (moderator)';
      delBtn.addEventListener('pointerdown', e => e.preventDefault());
      delBtn.addEventListener('click', e => { e.stopPropagation(); bar.classList.remove('active'); handleDeleteMessage(msg.id); });
      bar.appendChild(delBtn);
    }

    if (isCreator) {
      if (bar.children.length > 0) bar.appendChild(mkSep());
      const isPinned = state.currentRoomData?.pinned?.msgId === msg.id;
      const pinBtn = document.createElement('button');
      pinBtn.type = 'button'; pinBtn.className = 'msg-action-btn msg-pin-btn';
      pinBtn.innerHTML = isPinned ? '📌 Unpin' : '📌 Pin';
      pinBtn.title = isPinned ? 'Unpin this message' : 'Pin this message';
      pinBtn.addEventListener('pointerdown', e => e.preventDefault());
      pinBtn.addEventListener('click', e => { e.stopPropagation(); bar.classList.remove('active'); isPinned ? handleUnpinMessage() : handlePinMessage(msg); });
      bar.appendChild(pinBtn);
    }

    if (bar.children.length > 0) bubble.appendChild(bar);

    // Mobile long-press
    let lpTimer = null;
    wrap.addEventListener('pointerdown', e => {
      if (e.target.closest('.msg-actions, .reaction-chip, .emoji-picker, .msg-edit-wrap')) return;
      const sx = e.clientX, sy = e.clientY;
      const cancelFn = mv => { if (Math.abs(mv.clientX - sx) + Math.abs(mv.clientY - sy) > 8) { clearTimeout(lpTimer); lpTimer = null; } };
      lpTimer = setTimeout(() => {
        document.querySelectorAll('.msg-actions.active').forEach(el => el.classList.remove('active'));
        bar.classList.add('active'); lpTimer = null;
      }, 550);
      wrap.addEventListener('pointermove',  cancelFn, { passive: true });
      wrap.addEventListener('pointerup',    () => { clearTimeout(lpTimer); wrap.removeEventListener('pointermove', cancelFn); }, { once: true });
      wrap.addEventListener('pointercancel',() => { clearTimeout(lpTimer); wrap.removeEventListener('pointermove', cancelFn); }, { once: true });
    });
  }

  // ── Swipe to reply (mobile, other messages)
  if (!isOwn) {
    let swipeStartX = null, swipeMoved = false;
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

  // ── Initial reaction chips
  if (msg.reactions) {
    state.reactionsCache.set(msg.id, JSON.stringify(msg.reactions));
    const chips = buildReactionChipsEl(msg.id, msg.reactions);
    if (chips.children.length > 0) wrap.appendChild(chips);
  }

  // ── Prism syntax highlighting
  if (window.Prism && wrap.querySelector('.msg-pre code')) {
    requestAnimationFrame(() => Prism.highlightAllUnder(wrap));
  }

  return wrap;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// RENDER MESSAGES (incremental)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function renderMessages(messages) {
  state.allRenderedMsgs = messages;

  if (messages.length === 0) {
    chatContainer.innerHTML = ''; state.renderedMsgIds.clear();
    const el = document.createElement('div'); el.className = 'empty-state';
    el.innerHTML = `<div class="empty-icon">💬</div><div class="empty-title">No messages yet</div><div class="empty-desc">You're <strong>${escapeHtml(state.myDisplayName)}</strong>. Say hello!</div>`;
    chatContainer.appendChild(el); return;
  }
  chatContainer.querySelector('.empty-state')?.remove();

  const newMsgs = messages.filter(m => m.id && !state.renderedMsgIds.has(m.id));

  // Update existing messages (text edits + reactions)
  messages.forEach(msg => {
    if (!msg.id || !state.renderedMsgIds.has(msg.id)) return;
    const newText    = msg.text || '';
    const newDeleted = !!msg.deleted;
    if (state.msgTextCache.get(msg.id) !== newText || state.msgDeletedCache.get(msg.id) !== newDeleted) {
      state.msgTextCache.set(msg.id, newText);
      state.msgDeletedCache.set(msg.id, newDeleted);
      updateMsgContent(msg);
    }
    const reactStr = JSON.stringify(msg.reactions || {});
    if (state.reactionsCache.get(msg.id) !== reactStr) {
      state.reactionsCache.set(msg.id, reactStr);
      updateReactionChips(msg.id, msg.reactions || {});
    }
  });

  if (newMsgs.length === 0) return;

  // ── Initial full render
  if (state.renderedMsgIds.size === 0) {
    chatContainer.innerHTML = '';
    const frag = document.createDocumentFragment();
    let lastDate = '';
    messages.forEach((msg, i) => {
      if (msg.type !== 'system' && msg.createdAt) {
        const ds = formatDate(msg.createdAt.toDate());
        if (ds !== lastDate) { frag.appendChild(makeDateSep(ds)); lastDate = ds; }
      }
      frag.appendChild(buildMsgEl(msg, messages, i));
      if (msg.id) { state.renderedMsgIds.add(msg.id); state.msgTextCache.set(msg.id, msg.text || ''); state.msgDeletedCache.set(msg.id, !!msg.deleted); }
    });
    chatContainer.appendChild(frag); return;
  }

  // ── Incremental append
  const prevIdx  = messages.length - newMsgs.length - 1;
  const prevMsg  = prevIdx >= 0 ? messages[prevIdx] : null;
  const firstNew = newMsgs.find(m => m.type !== 'system');

  if (prevMsg && firstNew && prevMsg.type !== 'system' && prevMsg.uid === firstNew.uid) {
    const prevEl = chatContainer.querySelector(`[data-msg-id="${prevMsg.id}"]`);
    if (prevEl) {
      const newPos = calcPos(prevMsg, messages, prevIdx);
      ['solo','first','mid','last'].forEach(p => prevEl.classList.remove(`msg-${p}`));
      prevEl.classList.add(`msg-${newPos}`);
      prevEl.querySelector('.msg-time')?.remove();
      if (prevEl.classList.contains('msg-other')) {
        const av = prevEl.querySelector('.msg-av:not(.msg-av-ghost)');
        if (av) { av.className = 'msg-av msg-av-ghost'; av.textContent = ''; av.removeAttribute('style'); av.removeAttribute('title'); }
      }
    }
  }

  const frag = document.createDocumentFragment();
  let lastDate = prevMsg?.createdAt ? formatDate(prevMsg.createdAt.toDate()) : '';
  newMsgs.forEach(msg => {
    const idx = messages.findIndex(m => m.id === msg.id);
    if (msg.type !== 'system' && msg.createdAt) {
      const ds = formatDate(msg.createdAt.toDate());
      if (ds !== lastDate) { frag.appendChild(makeDateSep(ds)); lastDate = ds; }
    }
    frag.appendChild(buildMsgEl(msg, messages, idx));
    if (msg.id) { state.renderedMsgIds.add(msg.id); state.msgTextCache.set(msg.id, msg.text || ''); state.msgDeletedCache.set(msg.id, !!msg.deleted); }
  });
  chatContainer.appendChild(frag);
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// UPDATE MSG CONTENT IN-PLACE (edit / delete)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function updateMsgContent(msg) {
  const el = chatContainer.querySelector(`[data-msg-id="${msg.id}"]`);
  if (!el) return;
  if (state.editingMsgId === msg.id) return;
  if (msg.deleted) {
    const bubble = el.querySelector('.msg-bubble');
    if (bubble && !bubble.classList.contains('msg-deleted-bubble')) {
      bubble.classList.add('msg-deleted-bubble');
      const tEl = bubble.querySelector('.msg-text');
      if (tEl) tEl.innerHTML = '<em class="msg-deleted-text">\uD83D\uDEAB This message was deleted</em>';
      bubble.querySelector('.link-card')?.remove();
      bubble.querySelector('.msg-actions')?.remove();
      bubble.querySelector('.msg-edited-label')?.remove();
      el.querySelector('.msg-reactions')?.remove();
      el.classList.add('msg-is-deleted');
    }
    return;
  }
  const tEl = el.querySelector('.msg-text');
  if (tEl) {
    const roomMembers = state.currentRoomData?.members ? Object.values(state.currentRoomData.members) : [];
    tEl.innerHTML = formatMsgText(escapeHtml(msg.text || ''), roomMembers);
    if (window.Prism && tEl.querySelector('.msg-pre code')) Prism.highlightAllUnder(tEl);
  }
  if (msg.edited && !el.querySelector('.msg-edited-label')) {
    const bubble = el.querySelector('.msg-bubble');
    const editedEl = document.createElement('span'); editedEl.className = 'msg-edited-label';
    editedEl.textContent = '✏ edited'; bubble?.appendChild(editedEl);
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// INLINE EDIT
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function startInlineEdit(msg) {
  if (state.editingMsgId) return;
  const el  = chatContainer.querySelector(`[data-msg-id="${msg.id}"]`);
  const tEl = el?.querySelector('.msg-text');
  if (!tEl) return;
  state.editingMsgId = msg.id;

  const editWrap = document.createElement('div'); editWrap.className = 'msg-edit-wrap';
  const ta = document.createElement('textarea'); ta.className = 'msg-edit-input';
  ta.value = msg.text || ''; ta.maxLength = 500; ta.rows = 1;
  const actions  = document.createElement('div'); actions.className = 'msg-edit-actions';
  const cancelBtn = document.createElement('button'); cancelBtn.type = 'button'; cancelBtn.className = 'msg-edit-cancel'; cancelBtn.textContent = 'Cancel';
  const saveBtn   = document.createElement('button'); saveBtn.type = 'button';   saveBtn.className = 'msg-edit-save';   saveBtn.textContent = 'Save';
  actions.appendChild(cancelBtn); actions.appendChild(saveBtn);
  editWrap.appendChild(ta); editWrap.appendChild(actions);
  tEl.replaceWith(editWrap);
  ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px';
  ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 160) + 'px'; });

  const finishEdit = (newText) => {
    state.editingMsgId = null;
    const restoredTEl = document.createElement('div'); restoredTEl.className = 'msg-text';
    const roomMembers = state.currentRoomData?.members ? Object.values(state.currentRoomData.members) : [];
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
      await updateDoc(doc(db, 'rooms', state.currentRoomId, 'messages', msg.id), { text: newText, edited: true, editedAt: serverTimestamp() });
      finishEdit(newText);
      state.msgTextCache.set(msg.id, newText);
      if (!el.querySelector('.msg-edited-label')) {
        const editedEl = document.createElement('span'); editedEl.className = 'msg-edited-label';
        editedEl.textContent = '✏ edited'; el.querySelector('.msg-bubble')?.appendChild(editedEl);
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

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// DELETE MESSAGE (soft delete)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
async function handleDeleteMessage(msgId) {
  if (!state.currentRoomId) return;
  if (!window.confirm('Delete this message? This cannot be undone.')) return;
  try {
    await updateDoc(doc(db, 'rooms', state.currentRoomId, 'messages', msgId), { deleted: true, deletedAt: serverTimestamp() });
  } catch (err) { console.error('Delete error:', err); showError('Failed to delete message.'); }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// REACTIONS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function showEmojiPicker(msgId, anchorEl) {
  closeEmojiPicker();
  state.openPickerMsgId = msgId;
  const picker = document.createElement('div');
  picker.className = 'emoji-picker'; picker.id = `picker-${msgId}`;
  REACTION_EMOJIS.forEach(emoji => {
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'emoji-btn';
    btn.textContent = emoji; btn.title = emoji;
    btn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); });
    btn.addEventListener('click', e => { e.stopPropagation(); toggleReaction(msgId, emoji); });
    picker.appendChild(btn);
  });
  anchorEl.appendChild(picker);
}

export function toggleReaction(msgId, emoji) {
  if (!state.currentRoomId || !state.currentUser) return;
  const msgRef = doc(db, 'rooms', state.currentRoomId, 'messages', msgId);
  const field  = `reactions.${emoji}`;
  const cached = JSON.parse(state.reactionsCache.get(msgId) || '{}');
  const uids   = Array.isArray(cached[emoji]) ? cached[emoji] : [];
  updateDoc(msgRef, { [field]: uids.includes(state.currentUser.uid) ? arrayRemove(state.currentUser.uid) : arrayUnion(state.currentUser.uid) })
    .catch(err => console.error('Reaction error:', err));
  closeEmojiPicker();
}

function buildReactionChipsEl(msgId, reactions) {
  const container = document.createElement('div'); container.className = 'msg-reactions';
  Object.entries(reactions).filter(([, v]) => Array.isArray(v) && v.length > 0).forEach(([emoji, uids]) => {
    const mine = uids.includes(state.currentUser?.uid);
    const chip = document.createElement('button'); chip.type = 'button';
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
  if (!el || el.classList.contains('msg-is-deleted')) return;
  el.querySelector('.msg-reactions')?.remove();
  const chips = buildReactionChipsEl(msgId, reactions);
  if (chips.children.length > 0) el.appendChild(chips);
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// HANDLE SUBMIT (send message with optimistic UI)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
import { clearTyping } from './room.js';

export async function handleSubmit(e) {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text || !state.currentRoomId || state.isSending) return;
  if (text.length > 500) { showError('Max 500 characters.'); return; }

  state.isSending = true;
  sendBtn.disabled = true;
  sendBtn.classList.remove('pulse');
  requestAnimationFrame(() => sendBtn.classList.add('pulse'));
  setTimeout(() => sendBtn.classList.remove('pulse'), 500);

  messageInput.value = '';
  updateCharCount();
  resetTxHeight();
  state.isAtBottom = true;
  state.unreadCount = 0;
  updateUnreadBadge();

  const reply = state.replyingTo ? { ...state.replyingTo } : null;
  cancelReply();
  clearTyping();

  const msgRef = doc(collection(db, 'rooms', state.currentRoomId, 'messages'));
  const optimisticMsg = {
    id: msgRef.id, text, uid: state.currentUser.uid, displayName: state.myDisplayName,
    createdAt: { toDate: () => new Date() }, replyTo: reply, _optimistic: true,
  };
  const idx = state.allRenderedMsgs.length;
  state.allRenderedMsgs = [...state.allRenderedMsgs, optimisticMsg];
  chatContainer.querySelector('.empty-state')?.remove();
  const el = buildMsgEl(optimisticMsg, state.allRenderedMsgs, idx);
  el.classList.add('msg-optimistic');
  chatContainer.appendChild(el);
  state.renderedMsgIds.add(msgRef.id);
  autoScroll();

  try {
    const payload = { text, createdAt: serverTimestamp(), uid: state.currentUser.uid, displayName: state.myDisplayName };
    if (reply) payload.replyTo = reply;
    await setDoc(msgRef, payload);
    el.classList.remove('msg-optimistic');
  } catch (err) {
    console.error('Send error:', err);
    el.remove();
    state.renderedMsgIds.delete(msgRef.id);
    state.allRenderedMsgs = state.allRenderedMsgs.filter(m => m.id !== msgRef.id);
    messageInput.value = text;
    updateCharCount(); autoResizeTx();
    showError('Failed to send. Try again.');
  } finally {
    state.isSending   = false;
    sendBtn.disabled  = false;
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// @MENTION AUTOCOMPLETE
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
export function getRoomMemberNames() {
  if (!state.currentRoomData?.members) return [];
  return Object.values(state.currentRoomData.members).filter(n => n !== state.myDisplayName);
}
function getMentionQuery() {
  const pos  = messageInput.selectionStart;
  const text = messageInput.value.slice(0, pos);
  const m = text.match(/@([A-Za-z0-9_]*)$/);
  if (!m) return null;
  return { query: m[1], start: pos - m[0].length };
}
export function renderMentionPopup(members, query) {
  const items = members.filter(n => n.toLowerCase().startsWith(query.toLowerCase()));
  if (!items.length) { hideMentionPopup(); return; }
  mentionPopup.innerHTML = items.map((name, i) => {
    const initial = name.charAt(0).toUpperCase();
    const { fg, gradient } = nameToColor(name);
    return `<div class="mention-item" role="option" data-name="${escapeHtml(name)}" data-idx="${i}"><div class="mention-av" style="background:${gradient};color:${fg};border-color:${fg}55;">${initial}</div><span class="mention-name">${escapeHtml(name)}</span></div>`;
  }).join('');
  mentionPopup.classList.add('visible');
  mentionPopup.querySelectorAll('.mention-item').forEach(el => {
    el.addEventListener('mousedown', e => { e.preventDefault(); insertMention(el.dataset.name); });
  });
  state.selectedIdx = -1;
  updateMentionSelection();
}
export function hideMentionPopup() {
  mentionPopup?.classList.remove('visible');
  state.mentionActive = false; state.mentionAnchor = -1; state.selectedIdx = -1;
}
function updateMentionSelection() {
  const items = mentionPopup?.querySelectorAll('.mention-item') || [];
  items.forEach((el, i) => el.classList.toggle('mention-selected', i === state.selectedIdx));
}
export function insertMention(name) {
  const firstName = name.split(' ')[0];
  const pos    = messageInput.selectionStart;
  const value  = messageInput.value;
  const before = value.slice(0, pos).replace(/@([A-Za-z0-9_]*)$/, '');
  const after  = value.slice(pos);
  const insert = `@${firstName} `;
  messageInput.value = before + insert + after;
  const newPos = before.length + insert.length;
  messageInput.setSelectionRange(newPos, newPos);
  hideMentionPopup();
  updateCharCount(); autoResizeTx();
  messageInput.focus();
}

// ── Input event handler (wired in main.js)
export function handleInputEvent() {
  updateCharCount(); autoResizeTx();
  const { currentRoomId } = state;
  if (currentRoomId) {
    // handleInputTyping is in room.js — imported dynamically to avoid circular
    import('./room.js').then(m => m.handleInputTyping());
  }
  const info = getMentionQuery();
  if (info && info.query !== undefined) {
    state.mentionActive = true;
    state.mentionAnchor = info.start;
    renderMentionPopup(getRoomMemberNames(), info.query);
  } else { hideMentionPopup(); }
}

// ── Keydown handler (wired in main.js)
export function handleKeydownEvent(e) {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit(e); }
  if (!state.mentionActive || !mentionPopup?.classList.contains('visible')) return;
  const items = mentionPopup.querySelectorAll('.mention-item');
  if (e.key === 'ArrowDown') {
    e.preventDefault(); state.selectedIdx = Math.min(state.selectedIdx + 1, items.length - 1);
    updateMentionSelection(); items[state.selectedIdx]?.scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'ArrowUp') {
    e.preventDefault(); state.selectedIdx = Math.max(state.selectedIdx - 1, 0);
    updateMentionSelection(); items[state.selectedIdx]?.scrollIntoView({ block: 'nearest' });
  } else if ((e.key === 'Enter' || e.key === 'Tab') && state.selectedIdx >= 0) {
    e.preventDefault(); insertMention(items[state.selectedIdx].dataset.name);
  } else if (e.key === 'Escape') { hideMentionPopup(); }
}
