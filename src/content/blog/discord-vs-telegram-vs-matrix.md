---
title: "Discord vs. Telegram vs. Matrix: How I Run OpenClaw and Hermes From My Phone"
description: "I've run my OpenClaw and Hermes agents through Discord, Telegram, the Hermes app, and Matrix. The chat app I use changed because my agent work stopped living in chat."
seoTitle: "Discord vs. Telegram vs. Matrix: How I Run OpenClaw and Hermes From My Phone"
seoDescription: "After Discord, Telegram, the Hermes app, and Matrix, I use Element X on my phone. What changed, what each app is good at, and how my Matrix setup works."
socialTitle: "Discord vs. Telegram vs. Matrix: Running OpenClaw and Hermes From My Phone"
ogCategory: 'Field Note · Agent Home'
layoutVariant: harness
pubDate: 'Dec 30, 2026'
heroImage: ../../assets/headers/discord-vs-telegram-vs-matrix-masthead.jpg
related:
  - title: 'Discord vs. Telegram for Agentic Work: Three Setups, One Verdict'
    url: '/blog/discord-vs-telegram-agentic-work/'
  - title: 'Hermes Workflow: I thought Kanban was for me to manage'
    url: '/blog/hermes-workflow-i-thought-kanban-was-for-me-to-manage/'
  - title: 'Orbit: A Workspace for You and Your Agent'
    url: '/blog/orbit-a-workspace-for-you-and-your-agent/'
---

My OpenClaw and Hermes agents run on a machine under my desk, and the monitor lives in another room. Almost all of my interaction with them happens from my phone, often in five-minute windows, and a lot of what I send starts as a voice note.

Because of that, the chat app I use matters more than it probably would if I sat at a laptop all day. Over the last several months I've run my agents through Discord, Telegram, the Hermes mobile app, and Matrix via Element X on iOS.

I've landed on Matrix for now, and I'm pretty happy with it. With each of the other three I always had one gripe. Looking back, though, the bigger shift wasn't the apps. It was that what I needed from a chat app changed once chat stopped being where the work lived.

Back in August I compared [Discord and Telegram for agentic work](/blog/discord-vs-telegram-agentic-work/) and landed on Discord. This is the follow-up: the agents are the same, but the way I work has changed enough that my answer has too.

## Discord: Threads were great, the 2,000-character limit wasn't

Discord won back in August, and the reason was threads. I kept a channel per area and a thread per project, so multi-day work stayed in one place instead of scattering across channels. I also wired up [Discord voice channels with OpenClaw](/blog/setting-up-voice-channels-with-openclaw-and-discord/), where the first reply took about eight seconds until I fixed the turn-taking config.

Two things made Discord stop working for me.

First, Discord's 2,000-character limit is so aggressive. Basic prompts and voice dictations routinely ran past 4,000 characters, got cut off, and had to go through files. It was too much friction for everyday use.

Second, my underlying workflow changed. Earlier on, my backlog was basically the chat window and the unread filter, which was extremely annoying because clearing a badge meant losing the reminder. Once I moved reports, approvals, and project state out of chat — first into a [daily note](/blog/daily-note-that-replaced-my-morning-metrics-crawl/) in an [Obsidian vault synced to my phone](/blog/5-useful-obsidian-workflows-for-openclaw/), and later into [Orbit](/blog/orbit-a-workspace-for-you-and-your-agent/) — I stopped needing Discord threads to hold multi-day projects together. You can even see that shift happening in my own Discord history below: Felix's note says the cron jobs no longer post reports to Discord at all, only failure alerts.

![Discord side by side: the Gotham server's channels and a Felix cron update in #engineering-kenmazaika-com.](/post-assets/discord-vs-telegram-vs-matrix/discord-side-by-side.webp)

Back then I used threads a lot. Now I rarely do.

## Telegram: Handles long messages well, but I don't like the interface or spam

Telegram's limit is 4,096 characters, and it splits messages that are too long automatically. The agent handles the split messages nicely, so it feels unlimited. That's the one thing it has going for it. Back in August I kept Telegram installed as a place to dump long text quickly and hand it off.

When I first tried Telegram as a primary setup, I made four workflow topics (General, wwjd, Capture, and Wispr). The dictation topic clicked, and the others sat mostly unused until parallel work started spilling into whichever topic happened to be idle. Later, in December, I tried Hermes's Telegram connection again. Even with the message-length advantage, I find Telegram's interface and the spam unappealing.

![Telegram side by side: the openclaw_felix_bot chat and the topics in the Gotham group.](/post-assets/discord-vs-telegram-vs-matrix/telegram-side-by-side.webp)

## The Hermes app: Great for auditing Kanban, too much detail for daily use

A lot of my Hermes work now runs as [long Kanban sprints](/blog/hermes-workflow-i-thought-kanban-was-for-me-to-manage/), sometimes six hours or more, kicked off from a single brief while separate maker, critic, and verifier sessions handle the middle. That created a split I didn't expect: the interface you want for talking to an agent is different from the interface you want for auditing what it's doing.

The Hermes mobile app is great for auditing what Kanban is doing. It gives full visibility into every session across agents. You can see that in the sessions list below: hundreds of sessions under Felix alone, alongside Milo, Hermes, a visual reviewer, and a critic.

![The Hermes app side by side: the sessions list and a Felix sprint update.](/post-assets/discord-vs-telegram-vs-matrix/hermes-app-side-by-side.webp)

For day-to-day interaction, though, that full visibility is more than I want to see. A limited number of channels, each for a specific purpose, is better for me.

## Matrix and Element X: What I use today

After Discord, I started using Matrix through a hosted gateway. I use Element X on iOS.

My setup inside Element X is intentionally small: one private space ("The Studio") with two rooms, one for Hermes and one for OpenClaw. That's it.

Both agents connect to Matrix with their own accounts on matrix.org. OpenClaw's Matrix channel and Hermes's Matrix adapter each sign in as the agent, hold an encrypted device, and sync the rooms; Element X is just the client on my phone. You don't need to run a Matrix server for this. The homeserver is hosted (mine is matrix.org). The gateway processes for both agents run on the machine under my desk, not in a data center; they hold the login and the encryption keys, keep the sync loop alive, join the rooms, and enforce the allowlists so only my account can message them.

Element X takes longer messages than Discord and usually works without getting in the way. For the occasional giant prompt, like pasting a long sprint brief from ChatGPT, I use an [iOS Shortcut that saves my clipboard to a file](/blog/send-long-prompts-as-a-file/) and opens the chat app so I can send it as an attachment with no message text. That's been fine.

Element supports threads, too, but I don't use them often anymore. When I kick off a [27-card sprint](/blog/how-do-you-throw-something-at-an-agent-for-nine-hours/) like the one below, the chat room is just where I start it and get updates, not where I manage the project.

![Element X side by side: The Studio space and the Hermes room.](/post-assets/discord-vs-telegram-vs-matrix/elementx-side-by-side.webp)

## How the four surfaces compare for me

| Surface | What it's good at | My gripe | Current role |
| --- | --- | --- | --- |
| Discord | Project threads and voice channels | 2,000-character limit cuts off basic prompts | Retired as daily driver |
| Telegram | Auto-splits long messages so length feels unlimited | Interface and spam | Not using daily |
| Hermes app | Full visibility for auditing Kanban sprints | Too many sessions for everyday chat | Auditing sprints |
| Matrix (Element X) | Clean UI, longer messages than Discord, simple room layout | Occasional file-upload shortcut for huge prompts (fine) | Daily driver |

## Where I landed

I've landed on Matrix through Element X for now, and I'm pretty happy with it. Element X has a good UI, it's easy to use, and for the way I use chat it hasn't gotten in my way.

If chat is still where your projects and reports live, Discord's threads might still be worth putting up with the 2,000-character limit. Once that work moved out of chat, a simple client with two rooms ended up being all I wanted.

If you're still setting up your own agent, [the five-part getting-started breakdown](/start/) covers the basics.
