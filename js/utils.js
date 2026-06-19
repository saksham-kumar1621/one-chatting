// ============================================================
// ONE CHATTING — Pure Utility Functions
// No Firebase, no DOM refs, no state.  These are stateless
// helpers that can be unit-tested independently.
// ============================================================

import { AVATAR_COLORS, ADJ, NOUN, ROOM_CHARS } from './constants.js';

// ── Display name ─────────────────────────────────────────────
export function randomName() {
  return `${ADJ[Math.random() * ADJ.length | 0]} ${NOUN[Math.random() * NOUN.length | 0]}`;
}
export function getOrCreateDisplayName() {
  let name = sessionStorage.getItem('oc_display_name');
  if (!name) { name = randomName(); sessionStorage.setItem('oc_display_name', name); }
  return name;
}

// ── Room code ────────────────────────────────────────────────
export function generateRoomCode() {
  return Array.from({ length: 6 }, () => ROOM_CHARS[Math.random() * ROOM_CHARS.length | 0]).join('');
}

// ── Avatar color (full-string hash → consistent per name) ───
export function nameToColor(name = '') {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  const [fg, bg] = AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
  return { fg, bg, gradient: `linear-gradient(135deg, ${bg}, ${bg}dd)` };
}

// ── HTML escaping ────────────────────────────────────────────
export function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  const d = document.createElement('div');
  d.appendChild(document.createTextNode(str));
  return d.innerHTML;
}

// ── Time formatting ──────────────────────────────────────────
export function formatTime(date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
export function formatDate(date) {
  const now   = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yest  = new Date(today.getTime() - 86_400_000);
  const day   = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  if (day.getTime() === today.getTime()) return 'Today';
  if (day.getTime() === yest.getTime())  return 'Yesterday';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

// ── Message text formatter ────────────────────────────────────
export function formatMsgText(escaped, members = []) {
  // Fenced code blocks ```lang\ncode\n```
  escaped = escaped.replace(/```([a-zA-Z0-9]*)\r?\n([\s\S]*?)```/g, (_, lang, code) => {
    const cls = lang ? ` class="language-${lang.toLowerCase()}"` : '';
    return `<pre class="msg-pre"><code${cls}>${code.trimEnd()}</code></pre>`;
  });
  // Inline code fence ```code```
  escaped = escaped.replace(/```([^`\n]+?)```/g, '<code class="msg-code">$1</code>');

  // Bold / italic / inline-code
  escaped = escaped.replace(/\*\*(.+?)\*\*/g,   '<strong>$1</strong>');
  escaped = escaped.replace(/\*([^*\n]+?)\*/g,   '<strong>$1</strong>');
  escaped = escaped.replace(/_([^_\n]+?)_/g,     '<em>$1</em>');
  escaped = escaped.replace(/`([^`\n]+?)`/g,     '<code class="msg-code">$1</code>');

  // URLs — full https:// AND bare domains
  escaped = escaped.replace(
    /(https?:\/\/[^\s<>"']+)|(?<![="\w\-/>])\b((?:www\.)?[a-zA-Z0-9][a-zA-Z0-9-]*\.(?:com|net|org|io|co|app|dev|edu|gov|me|xyz|ai|tech|tv|uk|in|us|ca|de|fr|au|media|store|site|live|news|social|chat|to)(?:\/[^\s<>"'),!?]*)?)(?:(?<![="\w\-/>])\b)/g,
    (_, full, bare) => {
      const href = full || ('https://' + bare);
      const text = full || bare;
      return `<a href="${href}" target="_blank" rel="noopener noreferrer" class="msg-link">${text}</a>`;
    }
  );

  // @mentions — only real member names
  if (members.length > 0) {
    members.forEach(name => {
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

// ── Rich link preview helpers ─────────────────────────────────
export const linkPreviewCache = new Map();  // url → data | null

export function extractFirstUrl(text) {
  let m = text.match(/(https?:\/\/[^\s<>"']{4,})/);
  if (m) return m[1];
  const TLDS = 'com|net|org|io|co|app|dev|edu|gov|me|xyz|ai|tech|tv|uk|in|us|ca|de|fr|au|media|store|site|live|news|social|chat|to';
  m = text.match(new RegExp('\\b((?:www\\.)?[a-zA-Z0-9][a-zA-Z0-9-]*\\.(?:' + TLDS + ')(?:\\/[^\\s,.)!?]*)?)\\b'));
  if (m) return 'https://' + m[1];
  return null;
}

export function getDomain(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); }
  catch { return url; }
}

export function renderLinkPreview(bubble, url) {
  const domain  = getDomain(url);
  const favicon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`;
  const card = document.createElement('a');
  card.className = 'link-card';
  card.href      = url;
  card.target    = '_blank';
  card.rel       = 'noopener noreferrer';
  card.setAttribute('aria-label', `Open link: ${domain}`);
  card.innerHTML = `
    <div class="lc-body">
      <div class="lc-header">
        <img class="lc-favicon" src="${favicon}" alt="" width="14" height="14" onerror="this.style.display='none'" />
        <span class="lc-domain">${escapeHtml(domain)}</span>
      </div>
      <div class="lc-title lc-shimmer">Loading preview…</div>
    </div>`;
  bubble.appendChild(card);
  if (linkPreviewCache.has(url)) { applyLinkPreviewData(card, url, linkPreviewCache.get(url)); return; }
  fetchLinkMeta(url).then(data => { linkPreviewCache.set(url, data); applyLinkPreviewData(card, url, data); });
}

async function fetchLinkMeta(url) {
  // Problem 6 Fix: hard 5s timeout on the whole operation.
  // If both APIs fail → return null → card shows domain+favicon only.
  // Never throws, never blocks the UI.
  const timeout = ms => new Promise((_, rej) => setTimeout(() => rej('timeout'), ms));
  try {
    const res = await Promise.race([
      fetch(`https://jsonlink.io/api/extract?url=${encodeURIComponent(url)}`),
      timeout(5000),
    ]);
    const d = await res.json();
    if (d?.title) return { title: d.title, description: d.description || '', image: d.images?.[0] ? { url: d.images[0] } : null };
  } catch (_) {}
  try {
    const res = await Promise.race([
      fetch(`https://api.microlink.io/?url=${encodeURIComponent(url)}&palette=false&audio=false&video=false&iframe=false`),
      timeout(5000),
    ]);
    const d = await res.json();
    if (d?.status === 'success' && d.data?.title) return d.data;
  } catch (_) {}
  // Both APIs failed — return null, card stays as domain+favicon (still useful)
  return null;
}

function applyLinkPreviewData(card, url, data) {
  const domain  = getDomain(url);
  const favicon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`;
  const title   = data?.title || domain;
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
