# Contributing to One Chatting

Thanks for your interest in contributing! This guide will help you get started.

## 🎯 Before You Start

- **Check existing issues** — your idea or bug might already be tracked.
- **Open an issue first** for large changes — let's discuss the approach before you invest time.
- **Small PRs are better** — focused changes are easier to review and merge.

## 🛠️ Development Setup

```bash
# 1. Fork the repo on GitHub

# 2. Clone your fork
git clone https://github.com/YOUR_USERNAME/one-chatting.git
cd one-chatting

# 3. Start a local server
npx serve .
# or: python -m http.server 8000

# 4. Open http://localhost:3000 (or :8000)
```

There's no build step. Edit HTML/CSS/JS files and refresh the browser.

## 📐 Code Style

This project uses **vanilla HTML, CSS, and JavaScript**. No frameworks, no transpilers, no build tools.

### General
- **2-space indentation** for all files
- **Single quotes** in JavaScript (`'hello'` not `"hello"`)
- **Semicolons** in JavaScript
- **`const`** by default, `let` when rebinding is needed, never `var`

### CSS
- Follow the existing section structure (marked with `═══` headers)
- Use CSS custom properties from `:root` — don't hardcode colors
- Mobile-first: base styles for mobile, `@media` for larger screens
- BEM-ish naming: `.component-element` (e.g., `.msg-bubble`, `.sb-room-name`)

### JavaScript
- ES Modules (`import`/`export`) — no CommonJS in browser code
- All Firebase imports go through `js/firebase.js`
- DOM references go in `js/dom.js`
- State goes in `js/state.js`
- Keep functions small and focused

### HTML
- Semantic elements (`<nav>`, `<main>`, `<section>`, `<article>`)
- SVG icons inline (no icon fonts, no emoji in UI)
- All interactive elements need `aria-label` or visible label
- Unique `id` attributes on interactive elements

## 🔀 Branch Naming

```
feature/short-description    # New feature
fix/short-description        # Bug fix
docs/short-description       # Documentation
refactor/short-description   # Code refactor (no behavior change)
```

## 📝 Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat: add message pinning to sidebar
fix: code cell paste not filling all 6 cells
docs: update README with keyboard shortcuts
refactor: extract typing indicator into separate module
style: align lobby card padding on mobile
```

## 🔍 Pull Request Process

1. **Fork & branch** from `main`
2. **Make your changes** — keep the diff focused
3. **Test on all breakpoints** — mobile (<600px), tablet (600-1099px), desktop (≥1100px)
4. **Test the core flows**:
   - Create a room
   - Join a room with the code
   - Send/receive messages in real-time
   - Leave room
5. **Open a PR** with a clear description of what changed and why
6. **Link any related issues** (`Closes #123`)

## 🐛 Reporting Bugs

Open an issue with:
- **Steps to reproduce** (numbered)
- **Expected behavior** vs **actual behavior**
- **Browser & OS** (e.g., Chrome 120 on Windows 11)
- **Screenshot or recording** if it's a visual bug
- **Console errors** if any (open DevTools → Console)

## 💡 Feature Requests

Open an issue with:
- **What problem does this solve?**
- **Describe the solution you'd like**
- **Alternatives you've considered**

## 🚫 What We Won't Accept

- Changes that add external CSS frameworks (Tailwind, Bootstrap, etc.)
- Changes that require a build step (webpack, Vite, etc.)
- Changes that break anonymous/no-signup authentication
- Changes that store personal data beyond what's needed for the chat
- Dependency additions without strong justification

## 📄 License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
