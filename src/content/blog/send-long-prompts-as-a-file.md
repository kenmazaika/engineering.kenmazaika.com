---
title: "Send long prompts as a file"
description: "Most chat clients reject a message that's too long. I turned my clipboard into a file attachment with an iOS Shortcut, so a giant prompt goes through as one piece."
seoTitle: "Send Long Prompts as a File With an iOS Shortcut"
seoDescription: "Chat apps cap message size. An iOS Shortcut writes the clipboard to a file and attaches it, so your agent reads the huge prompt as one message."
socialTitle: "Send long prompts as a file"
ogCategory: 'Field Note · Agent Workflows'
layoutVariant: harness
pubDate: 'Dec 21, 2026'
updatedDate: 'Dec 21, 2026'
heroImage: ../../assets/headers/send-long-prompts-as-a-file-masthead.webp
related:
  - title: 'Discord vs. Telegram for Agentic Work: Three Setups, One Verdict'
    url: '/blog/discord-vs-telegram-agentic-work/'
  - title: 'How I Fix Paper Cuts in My Agent'
    url: '/blog/how-i-fix-paper-cuts-in-my-agent/'
---

Most chat clients impose a message size limit and reject anything longer. That gets in the way when I want to paste a large prompt from ChatGPT into the client I actually use. I worked around it with an iOS Shortcut that turns the clipboard into a file attachment.

1. Copy the prompt to the clipboard.
2. Run a Shortcut that writes the clipboard contents to a file named `CLIPBOARD` and then opens the chat app.
3. Attach the file to the chat, and send it with no message text.

An attachment-only message works like a typed prompt. My agent reads the file and treats it as the message it was sent, so a large prompt goes through in one piece instead of being split or rejected.

![The iOS Shortcut: take clipboard contents, save them to a file, then open the chat app.](/post-assets/send-long-prompts-as-a-file/shortcut-clipboard.webp)
*The Shortcut: take clipboard contents, save them to a file, open the chat app.*
