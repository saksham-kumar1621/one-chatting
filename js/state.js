// ============================================================
// ONE CHATTING — Shared Mutable State
//
// All mutable app state lives in one exported object.
// Any module can import { state } and read/write state.xxx.
// Using an object (not individual exported lets) ensures all
// modules share the SAME reference — mutations are visible
// everywhere without needing setter functions.
// ============================================================

export const state = {
  // Auth
  currentUser:     null,
  myDisplayName:   '',

  // Room
  currentRoomId:   null,
  currentRoomCode: null,
  currentRoomData: null,
  maxMembers:      10,

  // Firestore listeners
  unsubMessages:   null,
  unsubRoom:       null,

  // Toast timers
  errTimer:        null,
  okTimer:         null,

  // Scroll & unread
  isAtBottom:      true,
  unreadCount:     0,

  // Members panel
  membersPanelOpen: false,

  // Incremental message render
  renderedMsgIds:  new Set(),
  allRenderedMsgs: [],

  // Reply-to
  replyingTo:      null,

  // Typing indicator
  typingTimeout:   null,

  // Room expiry
  expiryInterval:  null,

  // Reactions
  reactionsCache:  new Map(),   // msgId → JSON string of reactions
  openPickerMsgId: null,

  // Edit / delete caches
  msgTextCache:    new Map(),   // msgId → text string
  msgDeletedCache: new Map(),   // msgId → boolean
  editingMsgId:    null,

  // Search
  searchActive:    false,

  // Sound
  soundEnabled:    localStorage.getItem('oc_sound') !== 'false',

  // Tab title unread
  tabUnread:       0,

  // Send debounce
  isSending:       false,

  // @mention autocomplete
  mentionActive:   false,
  mentionAnchor:   -1,
  selectedIdx:     -1,
};
