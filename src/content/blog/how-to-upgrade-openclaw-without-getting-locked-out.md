---
title: "How I Upgrade My Agent Without Getting Locked Out"
description: "My agent's only way in was a chat channel on the same box it was about to replace. Here is the setup that made the upgrade survivable: a second agent on the same filesystem, run from my phone, plus the prompts, the real timeline, and the cron job I had to fix the next morning."
seoTitle: "How to Upgrade OpenClaw Without Getting Locked Out"
seoDescription: "Upgrade OpenClaw without losing the chat channel you reach it through: run a second agent as the out-of-band operator, keep the exact rollback version, and test the way back in."
socialTitle: "How I upgrade my agent without getting locked out"
ogCategory: 'Field Note · Agent Systems'
pubDate: 'Dec 9, 2026'
updatedDate: 'Dec 9, 2026'
heroImage: ../../assets/headers/second-agent-upgrade-masthead.webp
layoutVariant: harness
related:
  - title: 'Hermes vs OpenClaw: Why I Moved My Main Workflow (Test Data Included).'
    url: '/blog/hermes-vs-openclaw/'
  - title: 'The $175 Production Box I Use to Run an AI Agent 24/7'
    url: '/blog/my-175-ai-agent-rig/'
  - title: 'How I Fix Paper Cuts in My Agent'
    url: '/blog/how-i-fix-paper-cuts-in-my-agent/'
---

The thing I'm afraid of when I upgrade my agent isn't that the upgrade fails. It's that it fails in a way that leaves me with no way to talk to the machine. The way I got through that was to have a second agent on the same box run the upgrade for me.

My OpenClaw instance runs on [a box under my desk](/blog/my-175-ai-agent-rig/). The monitor lives in a different room, so getting a keyboard in front of the thing means going and grabbing it, carrying it over, and plugging everything back in. [It takes about ten minutes before I can type anything](/blog/vnc-from-my-phone/). Most of the time I'm experimenting with these agents I have five minutes, not ten, and I'm not going to spend them setting up a monitor to restart a service.

So the risk isn't the version number. It's the connectivity. If an upgrade breaks my Telegram connection to the agent, the recovery cost is not "rerun the upgrade." It's "go find a keyboard."

I'd been putting this off. My OpenClaw install was on 2026.7.1-2, about five months behind, and the distance made each upgrade feel more expensive. What pushed me over was smaller: I wanted to use one of the newer OpenAI models and it wasn't in the version I had. I knew an upgrade would bring it.

## Why this is scarier than a normal deploy

When the agent upgrades, it replaces the code it is running. The process cycles, and it reconnects to the chat plugin — for me, Telegram. If the config schema changed, or a plugin is pinned to the old SDK, you don't get an error in the chat window. You get nothing. The door you use to reach the agent was installed by the agent you just replaced.

Hermes had a major rewrite in that window, and OpenClaw had started batching its deploys. Batching probably made each release less turbulent. It doesn't change the shape of the failure. Five months of changes across many channels is not a situation where I expect a perfect first boot.

## Why I keep a second agent on the same box

I run OpenClaw and Hermes on the same box. I originally did it to [compare them side by side](/blog/hermes-vs-openclaw/). What turned out to matter is narrower: while one is being rewritten, the other is untouched. If the upgraded one comes back with a broken chat connection, I still have an agent I can message from my phone, on the same filesystem, looking at the same config.

This only works if they're different products. A second OpenClaw would share the binary, the config schema, and the install path with the first one. Upgrading it would put the same failure modes in play twice, and the upgrade can clobber the thing doing the upgrading. Hermes is a separate codebase, so the failure I'm trying to escape isn't shared.

The method is the reciprocal version of that. Hermes ran the OpenClaw upgrade while Hermes itself stayed untouched. When OpenClaw came back, I turned it around and ran the Hermes update from the other side.

It has been useful for smaller things too. When one agent gets stuck in a long job and starts eating memory, the other one can look at it.

## The prompts I use to upgrade OpenClaw

I didn't write the procedure myself. I described my setup to ChatGPT and asked it to design a prompt for the other agent. That's the part worth copying, because the prompt it generates is specific to my paths and keys, and yours will be specific to yours.

Prompt one, to install the second agent:

```
Design a prompt I can give my OpenClaw agent.

Goal: install Hermes on the same machine, leave my existing OpenClaw install running, reuse the same LLM API keys and provider configuration, and set up chat access the same way I currently reach OpenClaw.

Ask me first for anything specific to my setup, then give me one complete prompt I can paste into the agent.
```

Prompt two, to upgrade the first one:

```
Design a prompt I can give my Hermes agent.

Goal: upgrade my OpenClaw install, which is about five months behind. It should read the release notes, stop the gateway and take a consistent backup of the config and state database before changing anything, keep my existing sessions, skills and scheduled jobs, migrate any config values that changed, and verify I can reach OpenClaw through my chat channel before calling it done. Include a rollback step to the exact version I'm running now.

Ask me first for anything specific to my setup, then give me one complete prompt I can paste into the agent.
```

Both are generators. You paste them into an AI that is neither OpenClaw nor Hermes. The long prompt it gives you back is the thing you hand to the agent, and it should name your real paths, keys, and channel. Publishing my generated output would mostly publish my machine.

The agent stopped the gateway, backed up the SQLite state instead of copying a live file, checked the backup, and kept the command to get back to 2026.7.1-2. That's what I'd have been falling back to.

## What it actually looked like

OpenClaw went from 2026.7.1-2 to 2026.12.2 in one jump, and Hermes updated the same morning.

The OpenClaw one took about 45 minutes, and the gateway was unreachable for most of it. Two restarts failed in a row — the old process was still holding its lock file, so the new one kept deciding another instance was already running and quitting. The third try came up fine.

That's the thing I was worried about, and it happened twice. The only reason it didn't matter is that Hermes was still up on the same box, and I could message it from my phone while it was going on. The Hermes update after that was quick.

The next morning, three of my scheduled jobs hadn't run. Their triggers called `tools.call`, which the new version doesn't have anymore, so they errored out. I rewrote them and they've been fine since. The plugins I use were pinned to the old version too, so they had to move with the app.

That's the trade, and I'd take it again. A cron job I have to fix the next morning is annoying. Not being able to get in at all is the thing that costs me an afternoon of hauling the monitor in from the other room.

## The limit

Both agents are on the same box. This protects against agent-level breakage: a bad config migration, a channel plugin that won't load, a service that won't come back. It does nothing if the machine itself dies. For that you need backups and a way to rebuild the box, which is a different project.

## Set up the second agent before you need it

Once one is running, the only step is telling it to install the other and reuse the existing provider keys. If you want Telegram or Discord access, that's one plugin. Most of it you can do from your phone.

If you want the next one of these, I write them up in [the newsletter](/subscribe/).