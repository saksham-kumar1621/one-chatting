# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in One Chatting, **please do not open a public issue**.

Instead, email the maintainer directly or use GitHub's [private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability) feature.

## Security Model

One Chatting's security is enforced at the **database level**, not through API key secrecy.

### Firebase API Keys Are Public By Design

The Firebase client-side configuration (API key, project ID, etc.) visible in `js/firebase.js` is **intentionally public**. This is standard practice for Firebase web apps — see [Firebase documentation on API keys](https://firebase.google.com/docs/projects/api-keys).

These keys identify the Firebase project but do **not** grant unauthorized access. All access control is enforced by Firestore Security Rules.

### Firestore Security Rules

All data access is governed by rules defined in [`firestore.rules`](firestore.rules):

- **Room creation** — Strict field validation (code length, name length, member count)
- **Message read** — Members only (server-enforced, not client-side)
- **Message write** — Members only, 500-char limit, sender must match auth UID
- **Message edit** — Original sender only
- **Message delete** — Soft-delete only (hard deletes blocked with `allow delete: if false`)
- **Catch-all** — Every undeclared path is denied

### Data Minimization

- No user accounts or profiles are stored
- Anonymous Firebase Auth generates a temporary UID per session
- Room data (including all messages) expires after 24 hours
- No analytics, tracking pixels, cookies, or fingerprinting

## Supported Versions

| Version | Supported |
|---|---|
| 1.x (current) | ✅ |

## Scope

The following are **in scope** for security reports:

- Firestore security rule bypasses
- Unauthorized message read/write
- Cross-site scripting (XSS) via message input
- Room code prediction or enumeration attacks

The following are **out of scope**:

- Firebase API key visibility (this is by design)
- Denial of service via Firebase free tier limits
- Social engineering attacks
