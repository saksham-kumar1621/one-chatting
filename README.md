<p align="center">
  <img src="https://img.shields.io/badge/status-live-34d399?style=for-the-badge" alt="Status: Live" />
  <img src="https://img.shields.io/badge/license-MIT-7c3aed?style=for-the-badge" alt="License: MIT" />
  <img src="https://img.shields.io/badge/PRs-welcome-a78bfa?style=for-the-badge" alt="PRs Welcome" />
  <img src="https://img.shields.io/badge/no%20frameworks-vanilla%20JS-fbbf24?style=for-the-badge" alt="Vanilla JS" />
</p>

<h1 align="center">💬 One Chatting</h1>

<p align="center">
  <strong>Anonymous, private chat rooms that self-destruct in 24 hours.</strong><br>
  No sign-up. No data stored. Just a code and a conversation.
</p>

<p align="center">
  <a href="app.html"><strong>🚀 Try It Live »</strong></a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#-features">Features</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#-how-it-works">How It Works</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#%EF%B8%8F-setup--deployment">Setup</a>
</p>

---

## 🎯 What is One Chatting?

One Chatting is a **zero-friction, anonymous chat application** built for conversations that don't need a permanent record.

Create a room → get a 6-character code → share it → chat in real-time → room vanishes after 24 hours.

No accounts. No passwords. No email verification. No app downloads. Open in any browser and start talking in under 5 seconds.

---

## ✨ Features

### Core
| Feature | Description |
|---|---|
| **Zero Sign-Up** | Firebase anonymous auth — no email, no OAuth, no passwords |
| **Instant Room Creation** | Generate a unique 6-character room code in one click |
| **Real-Time Messaging** | Powered by Firestore `onSnapshot` — messages appear instantly |
| **24h Auto-Expiry** | Rooms self-destruct after 24 hours at the infrastructure level |
| **Room Code Sharing** | Share via copy-link, QR code, or direct URL with `?room=` param |

### Chat Experience
| Feature | Description |
|---|---|
| **Typing Indicators** | See who's composing a message in real-time |
| **Message Replies** | Quote and reply to specific messages with threaded context |
| **Reactions** | React to messages with emoji (👍 ❤️ 😂 😮 😢 🔥) |
| **Message Editing** | Edit your own messages after sending |
| **Soft Delete** | Delete your messages; room creator can moderate |
| **Message Pinning** | Pin important messages to the top of the room |
| **@Mentions** | Mention room members with autocomplete |
| **Message Search** | Search through messages with `Ctrl+K` |
| **Keyboard Shortcuts** | Full keyboard shortcut support (`Ctrl+/` to view all) |

### Export & Sharing
| Feature | Description |
|---|---|
| **Export .txt** | Download conversation as plain text |
| **Export PDF** | Generate a styled, printable PDF of the chat |
| **QR Invite** | Generate a QR code anyone can scan to join |
| **Share Card** | Save room info as a shareable image |

### Design & UX
| Feature | Description |
|---|---|
| **Fully Responsive** | Mobile → Tablet → Desktop with adaptive layouts |
| **WhatsApp-Style Grouping** | Messages from the same sender are visually grouped |
| **Optimistic UI** | Messages appear instantly before server confirmation |
| **Dark Theme** | Deep violet/indigo dark theme with glassmorphism |
| **Swipe to Reply** | Mobile gesture support for replying to messages |
| **Desktop Sidebar** | Full sidebar with room info, members, and tools on ≥1100px |
| **Mobile Bottom Sheet** | Native-feeling action sheet on mobile |

---

## 🔄 How It Works

```
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│  1. CREATE ROOM  │────▶│  2. SHARE CODE   │────▶│  3. CHAT & GO    │
│                  │     │                  │     │                  │
│  Pick a name     │     │  Copy link       │     │  Real-time msgs  │
│  Set max members │     │  Share QR code   │     │  Typing, replies │
│  Get 6-char code │     │  Send URL param  │     │  Room auto-dies  │
└──────────────────┘     └──────────────────┘     └──────────────────┘
```

> See [one_chatting_flowchart.md](one_chatting_flowchart.md) for the complete Mermaid architecture diagram.

---

## 🏗️ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Vanilla HTML5, CSS3, JavaScript (ES Modules) |
| **Styling** | Custom CSS — no frameworks, no Tailwind |
| **Font** | [Inter](https://fonts.google.com/specimen/Inter) via Google Fonts |
| **Backend** | [Firebase](https://firebase.google.com/) (Auth + Firestore) |
| **Auth** | Firebase Anonymous Authentication |
| **Database** | Cloud Firestore (real-time NoSQL) |
| **Code Highlighting** | [Prism.js](https://prismjs.com/) for code block syntax |
| **QR Generation** | [qrcode-generator](https://github.com/nicehash/qrcode-generator) |
| **PDF Export** | [html2pdf.js](https://github.com/eKoopmans/html2pdf.js) |
| **Hosting** | Any static host (Firebase Hosting, Vercel, Netlify, GitHub Pages) |

**Zero build step.** No webpack, no bundler, no compilation. Open `index.html` in a browser and it works.

---

## 📁 Project Structure

```
One Chatting/
├── index.html              # Landing page (SEO-optimized, marketing)
├── app.html                # Main chat application UI
├── style.css               # Complete application stylesheet (2200+ lines)
├── firestore.rules         # Firestore security rules
├── package.json            # Project metadata
├── one_chatting_flowchart.md  # Architecture & flow diagram (Mermaid)
│
├── js/
│   ├── firebase.js         # Firebase SDK init, config & re-exports
│   ├── constants.js        # Immutable data: name pools, avatar colors, emojis
│   ├── state.js            # Global reactive state management
│   ├── dom.js              # DOM element references (cached)
│   ├── auth.js             # Anonymous auth + display name handling
│   ├── room.js             # Room create/join/leave + real-time listeners
│   ├── messages.js         # Message rendering, grouping, actions, formatting
│   ├── ui.js               # UI utilities (toasts, modals, panels)
│   ├── utils.js            # Helper functions (debounce, time formatting, etc.)
│   └── main.js             # App entry point — wires everything together
│
├── .gitignore
├── LICENSE
├── CONTRIBUTING.md
└── README.md               # ← You're here
```

---

## ⚡️ Setup & Deployment

### Option 1: Just open it (quickest)

```bash
# Clone the repo
git clone https://github.com/YOUR_USERNAME/one-chatting.git
cd one-chatting

# Open in browser — that's it
open index.html    # macOS
start index.html   # Windows
xdg-open index.html  # Linux
```

> **Note:** Firebase client-side keys are intentionally public (this is by design — [Firebase docs](https://firebase.google.com/docs/projects/api-keys)). Security is enforced via Firestore Rules, not API key secrecy.

### Option 2: Use a local server (recommended for development)

```bash
# Any static server works
npx serve .
# or
python -m http.server 8000
# or
php -S localhost:8000
```

### Option 3: Deploy to Firebase Hosting

```bash
# Install Firebase CLI
npm install -g firebase-tools

# Login & init
firebase login
firebase init hosting

# Deploy
firebase deploy --only hosting
```

### Option 4: Deploy to Vercel / Netlify / GitHub Pages

Just push to GitHub and connect your repo — all three platforms support static sites with zero config.

---

## 🔒 Security Model

Security is **not** handled by hiding API keys. It's enforced at the database level via [Firestore Security Rules](firestore.rules):

| Rule | Enforcement |
|---|---|
| **Room read** | Any authenticated user (needed to join by code lookup) |
| **Room create** | Strict field validation: 6-char code, 1-60 char name, 2-10 max members, creator must be first member |
| **Room update** | Members only (join/leave), creator for moderation (pin/delete) |
| **Message read** | Members only — enforced server-side |
| **Message create** | Members only, text 1-500 chars, sender must match auth UID |
| **Message edit** | Original sender only, text field only |
| **Message delete** | Soft-delete only, by sender or room creator |
| **Hard delete** | **Blocked** — `allow delete: if false` |
| **Catch-all** | Every other path is denied |

---

## 🎨 Design System

The app uses a carefully crafted dark theme with CSS custom properties:

```css
--bg:       #07070f     /* True near-black */
--bg-2:     #0c0c18     /* Raised surface */
--bg-3:     #111120     /* Card surface */
--accent:   #7c3aed     /* Primary violet */
--accent-h: #a78bfa     /* Hover violet */
--t1:       #e2e8f0     /* Primary text */
--t2:       #7a8a9e     /* Secondary text */
--t3:       #475569     /* Muted text */
--ok:       #34d399     /* Success/online green */
--err:      #f87171     /* Error red */
```

Typography: [Inter](https://fonts.google.com/specimen/Inter) (300–900 weights)

---

## 🗄️ Firestore Schema

```
rooms/{roomId}
├── roomCode:    string      (6-char unique code, e.g. "KXPM4T")
├── name:        string      (room display name)
├── purpose:     string?     (optional room description)
├── createdAt:   timestamp
├── createdBy:   string      (Firebase UID of creator)
├── maxMembers:  number      (2–10)
├── members:     map         (uid → displayName)
├── pinnedMsg:   string?     (message ID)
│
└── messages/{messageId}
    ├── text:        string      (1–500 characters)
    ├── uid:         string      (sender's Firebase UID)
    ├── displayName: string      (sender's chosen name)
    ├── createdAt:   timestamp   (serverTimestamp)
    ├── type:        string?     ("system" for join/leave/create)
    ├── replyTo:     string?     (messageId being replied to)
    ├── reactions:   map?        (emoji → [uid, uid, ...])
    ├── edited:      boolean?
    ├── editedAt:    timestamp?
    ├── deleted:     boolean?
    └── deletedAt:   timestamp?
```

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Enter` | Send message |
| `Shift + Enter` | New line |
| `@` | Mention a member |
| `Ctrl + K` | Search messages |
| `Ctrl + /` | Show shortcuts panel |
| `R` | Reply to focused message |
| `Esc` | Close panel / cancel reply |
| `**text**` | **Bold** |
| `_text_` | *Italic* |
| `` `code` `` | `Inline code` |
| ` ```lang ` | Fenced code block |

---

## 🤝 Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

```bash
# Fork → Clone → Branch → Commit → PR
git checkout -b feature/your-feature
git commit -m "feat: add your feature"
git push origin feature/your-feature
```

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).

---

<p align="center">
  <sub>Built with ❤️ using vanilla HTML, CSS, and JavaScript. No frameworks harmed in the making of this app.</sub>
</p>
