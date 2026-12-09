---
title: "The Backup Way to Log Into My Agent Machine (VNC From My Phone)"
description: "When a runaway task filled the disk, both agents went silent and the only way in was a VNC session from my phone. The two-piece setup, the one-line prompt that made it work, and why port 5900 never faces the internet."
seoTitle: "VNC From My Phone: A Backup Way Into My Agent Machine"
seoDescription: "A phone VNC session is the door that still works when your agent goes down. x11vnc, Tailscale, RVNC, and the one-line prompt that set it up."
socialTitle: "The backup way into my agent machine"
ogCategory: 'Field Note · Agent Systems'
pubDate: 'Dec 9, 2026'
updatedDate: 'Dec 9, 2026'
heroImage: ../../assets/headers/vnc-field-note-masthead.webp
layoutVariant: harness
related:
  - title: 'How I Upgrade My Agent Without Getting Locked Out'
    url: '/blog/how-to-upgrade-openclaw-without-getting-locked-out/'
  - title: 'The $175 Production Box I Use to Run an AI Agent 24/7'
    url: '/blog/my-175-ai-agent-rig/'
  - title: 'OpenClaw Tutorial: Build Your First Automation, End to End'
    url: '/blog/your-first-useful-hour-with-openclaw/'
---

Over the weekend my disk filled up. A long-running task had eaten about 140 GB, and the first thing that broke was my agents' ability to write logs. OpenClaw went unresponsive. Hermes went with it. Every message I sent came back with some version of "your disk is full, so you can't do anything."

I knew what to delete and what to do next. I just couldn't ask the agents to do it, because the thing I use to talk to them was the thing that was down.

![Phone screenshot of a VNC session into a Linux terminal with the on-screen keyboard up, showing an apt lock error and an npm "no space left on device" error](/post-assets/vnc-field-note/vnc-terminal-phone.png)

*The keyboard is the giveaway that this is the phone, not a desk. `sudo apt-get clean` blocked by an apt lock, `npm cache clean --force` failing with ENOSPC, no space left on device. This is the machine's own terminal, not an agent session — the agents couldn't run anything at that point.*

So I picked up my phone, opened RVNC, and connected to the machine. I deleted a couple of video files in the file manager, which got back about a gigabyte, enough for OpenClaw to start and reclaim the rest. The whole fix took about a minute.

That's the argument for VNC. It's a way into the machine that doesn't depend on the agents working. You could do some of this over SSH, but the fix I needed was deleting files in a file manager, and seeing the screen is what makes that a one-minute job instead of a guessing game.

The first time I tried to set it up, I did it by hand. I ran the apt commands, edited the config, tried to connect, and it never worked. I gave up. The second time, I asked OpenClaw to set up a VNC server and tell me when I could connect. It installed x11vnc, got the service running against the desktop that was already there, and handed me a working connection. The thing I'd given up on took one sentence. I've started handing setup problems like this to the agent that lives on the machine.

The setup is two pieces. The server runs on the machine and shares the desktop that's already there; on Linux that's x11vnc against display :0. The client is RVNC, a free app on my phone. The other piece is Tailscale, which puts my phone and the machine on the same virtual network. I can reach the machine by device name from anywhere, not just from my own Wi-Fi. x11vnc only accepts connections from loopback, my local network, and Tailscale's address range, so port 5900 never needs to face the internet. That's part of why Tailscale is doing real work here and not just being convenient.

## The prompt

My actual prompt was one line. Here's the version I'd hand an agent now:

```text
Set up a VNC server on this machine so I can reach its desktop from my phone, and don't report back until there's a connection I can actually open. Work out what the machine is running, and share the desktop session that's already logged in rather than starting a new one.

Keep it on port 5900 and never exposed to the public internet — only loopback, my local network, and Tailscale should be able to connect. If Tailscale isn't installed and logged in, set it up or tell me what you need from me. Then verify the service is running, the port is listening, and connections from anywhere else are refused, and give me the address to type into a VNC viewer.
```

Most of what I use it for is small. One sudo command. Logging into something that wants a browser. Getting past a captcha that assumes a human is sitting at the keyboard. Sometimes I just want the desktop on my phone for a minute, and this is the shortest path to it.

It's a minor thing, and most weeks I don't touch it. But the install is easy to put off, and the day it matters is the worst day to start. If you're running agents on a machine you don't sit in front of, set up the door before you need it.
