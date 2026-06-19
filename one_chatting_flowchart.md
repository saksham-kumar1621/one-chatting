# One Chatting — Project Flowchart

## Application Flow

```mermaid
flowchart TD
    A([🌐 User Opens App]) --> B[Firebase Anonymous Sign-In]
    B --> C{Auth Success?}
    C -- No --> ERR1[❌ Show Auth Error]
    C -- Yes --> D[Generate / Load Display Name\nfrom sessionStorage]
    D --> E{URL has ?room= code?}
    E -- Yes --> F[Auto-fill room code cells]
    E -- No --> G[🏠 Show Lobby Screen]
    F --> G

    %% ── LOBBY ─────────────────────────────────────
    subgraph LOBBY ["🏠 Lobby"]
        direction TB
        G --> H[User types Display Name]
        H --> I{Valid?\n2–20 chars\nletters/nums/-/_}
        I -- No --> J[🔴 Show inline name error]
        J --> H
        I -- Yes --> K{Action?}

        K -- Create Room --> CR1[Type room name + set max members]
        CR1 --> CR2[Generate 6-char room code]
        CR2 --> CR3[Write room doc to Firestore\nmembers map: uid → name]
        CR3 --> CR4[Post system msg: 'X created room']
        CR4 --> ENTER

        K -- Join Room --> JR1[Fill 6-cell OTP code input]
        JR1 --> JR2[Query Firestore by roomCode]
        JR2 --> JR3{Room found?}
        JR3 -- No --> JR4[❌ Room not found toast]
        JR3 -- Yes --> JR5{Already a member?}
        JR5 -- Yes --> ENTER
        JR5 -- No --> JR6{Name taken\nin this room?}
        JR6 -- Yes --> JR7[🔴 'Name already taken'\ninline error — prompt rename]
        JR7 --> H
        JR6 -- No --> JR8{Room full?}
        JR8 -- Yes --> JR9[❌ Room full toast]
        JR8 -- No --> JR10[Add uid→name to members map]
        JR10 --> JR11[Post system msg: 'X joined']
        JR11 --> ENTER
    end

    %% ── ENTER ROOM ────────────────────────────────
    ENTER([➡️ Enter Room]) --> CHAT

    %% ── CHAT SCREEN ───────────────────────────────
    subgraph CHAT ["💬 Chat Screen"]
        direction TB
        CS1[Init Firestore onSnapshot\nRoom listener + Messages listener]
        CS1 --> CS2[Render initial 50 messages\nfull DOM build once]
        CS2 --> CS3[🔁 Real-time loop]

        CS3 --> SEND & RECV & SCROLL

        subgraph SEND ["📤 Sending a Message"]
            direction TB
            S1[User types in textarea] --> S2{Press Enter\nor tap Send}
            S2 --> S3{Empty or\nisSending?}
            S3 -- Yes --> S1
            S3 -- No --> S4[Clear input immediately\nkeyboard stays open]
            S4 --> S5[doc ref generated\nsynchronously ← instant ID]
            S5 --> S6[✅ Optimistic bubble\nappended to DOM instantly\n65% opacity]
            S6 --> S7[setDoc writes to Firestore\nin background]
            S7 --> S8{Success?}
            S8 -- Yes --> S9[Remove .msg-optimistic\nfade to full opacity]
            S8 -- No --> S10[❌ Remove bubble\nRestore text in input]
        end

        subgraph RECV ["📥 Receiving Messages"]
            direction TB
            R1[Firestore onSnapshot fires] --> R2[Filter new msg IDs\nnot in renderedMsgIds]
            R2 --> R3{Any new?}
            R3 -- No --> R4[Return — zero DOM touch]
            R3 -- Yes --> R5{Initial\nrender?}
            R5 -- Yes --> R6[Build all bubbles\nappend via DocumentFragment]
            R5 -- No --> R7{Previous msg\nsame sender?}
            R7 -- Yes --> R8[Update prev bubble\nin-place: class swap\nremove time + ghost avatar]
            R7 -- No --> R9[Skip update]
            R8 & R9 --> R10[Append only new bubbles\nno DOM rebuild — no flash]
        end

        subgraph SCROLL ["📜 WhatsApp Grouping"]
            direction TB
            G1[Each message gets pos:\nsolo / first / mid / last] --> G2[Border-radius changes\nper position]
            G2 --> G3[Sender name: first only\nAvatar: last only\nTimestamp: last only]
            G3 --> G4[2px gap within group\n10px gap between groups]
        end

        CS3 --> LEAVE
        subgraph LEAVE ["🚪 Leaving Room"]
            L1[User taps Leave] --> L2[Post system msg: 'X left']
            L2 --> L3[Remove uid from members map]
            L3 --> L4[Unsubscribe listeners]
            L4 --> L5[Reset render state\nclear renderedMsgIds]
            L5 --> L6[Return to Lobby]
        end
    end

    %% ── RESPONSIVE LAYOUT ─────────────────────────
    subgraph UI ["📱💻 Responsive Layout"]
        direction LR
        UI1["📱 Mobile < 600px\nfixed inset:0\nkeyboard-safe\nmobile header\nslide-down members"] 
        UI2["📟 Tablet 600–1099px\ncentered card\n500px wide"]
        UI3["🖥️ Desktop ≥ 1100px\n2-column layout\nSidebar: branding +\nroom info + members\n+ leave btn\nChat: messages + input"]
    end

    %% ── FIRESTORE SCHEMA ──────────────────────────
    subgraph DB ["🗄️ Firestore Schema"]
        direction TB
        DB1["rooms/{roomId}\n──────────────\nroomCode: string\nname: string\ncreatedAt: timestamp\ncreatedBy: uid\nmaxMembers: number\nmembers: map uid→name"]
        DB1 --> DB2["rooms/{roomId}/messages/{msgId}\n──────────────────────────────\ntext: string\nuid: string\ndisplayName: string\ncreatedAt: serverTimestamp\ntype?: 'system'"]
    end
```

---

## Key Technical Decisions

| Decision | Approach |
|---|---|
| **Auth** | Firebase Anonymous — no sign-up required, session persists |
| **Real-time** | `onSnapshot` listener on messages subcollection |
| **Message limit** | `limit(50)` + `orderBy('createdAt', 'desc')` → reversed for display |
| **Rendering** | Incremental DOM append — no `innerHTML` rebuild on each update |
| **Optimistic UI** | `doc()` sync ID generation → instant bubble before Firestore confirms |
| **Keyboard (mobile)** | `position: fixed; inset:0` on `#app` keeps input pinned above keyboard |
| **Keyboard flicker** | Never `disabled` the textarea; `pointerdown.preventDefault()` on send btn |
| **Name uniqueness** | Case-insensitive check against `members` map values before joining room |
| **Message grouping** | WhatsApp-style: `solo/first/mid/last` positions drive border-radius + what to show |
| **Security** | Firestore Rules enforce: members-only read, text-only write, immutable messages |
