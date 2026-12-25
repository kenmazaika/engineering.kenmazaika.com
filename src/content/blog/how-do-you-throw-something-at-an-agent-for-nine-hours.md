---
title: "How do you throw something at an agent for nine hours?"
description: "A 26-hour coding sprint that ran on a Hermes Kanban board: 42 cards, 67 worker sessions, a clean room that found 29 defects, and a $7.59 DeepSeek bill."
seoTitle: "Long-Horizon AI Agent Sprints: What 26 Hours Costs"
seoDescription: "A 26-hour sprint on a Kanban board: 42 cards, 67 worker sessions, a clean room that found 29 defects, and a $7.59 DeepSeek bill."
socialTitle: "How do you throw something at an agent for nine hours?"
ogCategory: 'Field Note · Hermes Workflows'
pubDate: 'Dec 15, 2026'
updatedDate: 'Dec 15, 2026'
heroImage: ../../assets/headers/long-horizon-sprints-masthead.webp
layoutVariant: harness
related:
  - title: 'Hermes Workflow: I thought Kanban was for me to manage'
    url: '/blog/hermes-workflow-i-thought-kanban-was-for-me-to-manage/'
  - title: 'Orbit: A Workspace for You and Your Agent'
    url: '/blog/orbit-a-workspace-for-you-and-your-agent/'
  - title: 'The Backup Way to Log Into My Agent Machine (VNC From My Phone)'
    url: '/blog/vnc-from-my-phone/'
---

People keep telling me they had an agent work on a problem for nine hours, or overnight, or all weekend. I always have the same reaction: how do you actually throw something at an agent for that long?

Most of my agent work used to fit into a few minutes. I'd break a change into something small, launch it, push it to staging, and poke around. Past a single turn, that stops working, because the agent finishes and waits for you to say "keep going." If you keep saying that, you are the queue.

I call the longer version a sprint. I expect at least six hours; this one ran 26, from Saturday morning to Sunday afternoon. The agent wasn't thinking for 26 hours. Worker sessions summed to about 21 hours; the rest was waiting — for a VM to provision, a test suite to finish, or for me to notice an expired credential.

For short tasks I still use OpenClaw. Past one turn cycle, I use [Hermes and its Kanban board](https://notesfromtheloop.com/blog/hermes-workflow-i-thought-kanban-was-for-me-to-manage/). A card can wait, a session can pick it back up, and the plan survives me sleeping. This run had 42 cards and 67 worker sessions; 16 sessions crashed and seven ran out of iteration budget, and the next session picked the card up from the record.

## The sprint I ran

[Orbit](https://notesfromtheloop.com/blog/orbit-a-workspace-for-you-and-your-agent/) is an [open-source workspace](https://github.com/kenmazaika/orbit) that connects to an agent: a UI, skills, integration points, a CLI, compatible with OpenClaw and Hermes. It has four coupled surfaces — frontend, backend, server scripts and plumbing, and the markdown files that tell the agent how to use it.

For this sprint I wrote a numbered list in Notepad: nine items, about four sentences each. Some were small UI improvements; for a couple I had ChatGPT make reference screenshots. Two or three frontend items I left open: figure this out. Others were end-to-end changes — the database model, the plumbing that gets data into it, and the markdown files that describe it.

[Then I gave the list to ChatGPT](https://notesfromtheloop.com/blog/meta-prompting-let-ai-write-your-prompt/):

> I want to build a long-horizon coding sprint for Hermes using Kanban orchestration. Can you give me the prompt that I should give to Hermes in order to do that?

It took a minute or two on the highest reasoning setting and came back with a giant brief, maybe 15 or 16 bullets. I put that brief in a prompt file inside a sprint folder in Dropbox and named the folder Peach Garden. When I was ready, I told the agent: "Just execute sprint named Peach Garden." That points it at the folder; it reads the brief, creates the Hermes Kanban cards, and starts dispatching them.

## What the day looked like

Roughly 6–7 hours of the 26 were blocked: some credentials I had expired, and the agent sat there until I checked in and fixed them. Another 10 hours 11 minutes went to clean-room acceptance and the repairs it triggered — 39% of the run, more than twice the 3 hours 44 minutes the nine requirements took to implement. Provisioning a VM takes a while, but the agent is the one waiting, so I left it alone.

The clean room — fresh VMs, OS and software installed from scratch — ran ten acceptance journeys and a full test suite against both old and new behavior. Across the independent review, clean room, and staging, the sprint found 29 product defects. One was a plan that could be marked applied without anyone approving it. Another was an approval button that did nothing over plain HTTP, because the browser API it used needs a secure context. A third passed review, unit tests, and a green deploy by recording a refusal as success: the screen said "Executed" while the agent had refused and no schedule existed.

That kind of check is easier on a personal project than inside a company, where other teams can depend on details that look like bugs. I also had the agent write up the sprint as a PDF. The full case study, with every number traceable to the sprint's evidence bundle, is here: [Peach Garden: An Autonomous Orbit Product Sprint](/peach-garden-public-case-study.pdf). The bill isn't in it, because that's only visible in my DeepSeek account.

## What I still did

I didn't touch the sprint while it ran, but I wasn't absent. When a change touches something I want to understand — a database model, a core component — I have the agent inspect it first and tell me everything about how it works. I also ask for approaches flexible enough to handle the case without becoming extra work on the next small change.

The run asked me for two decisions in 26 hours: how far a push and a staging deploy were allowed to go, and a default-branch fast-forward reserved for an attended turn. The production guard refused the deploy because the pinned core commit existed on the remote but not on the default branch. It stopped, wrote down the refspecs, and asked. I fast-forwarded main; four minutes later the guard passed unchanged.

After the run, the UI was mostly right: a couple of spots needed padding, a couple of decisions I wouldn't have made. I did a short frontend pass by hand. All nine requirements shipped, staging was verified, and production deployed behind the guard, followed by a ten-minute window that stayed green.

## What it cost

The DeepSeek dashboard showed **$7.59** for the sprint. A few unrelated jobs ran overnight in that window, so the sprint itself was probably $0.10–$0.20 lower, around **$7.50**.[^cost]

That's the whole bill. The VMs run free on the same physical machine that hosts my agent — hardware I already own — so there's no hosting or compute to add. Concurrency was capped at two workers because the host had about 3.4 GiB of RAM free. Done by hand the old way, this would have taken me about a week.

I used DeepSeek for this and time long runs around its peak pricing. I built a tool that shows the current status and the week ahead: **[https://notesfromtheloop.com/tools/deepseek-usage-windows/](/tools/deepseek-usage-windows/)**. Weekends and off-peak hours are cheaper.

This sprint is one of the measured sprint anchors in the [AI harness cost calculator](/tools/ai-harness-cost-calculator/), which puts a long autonomous run next to subscriptions, hosting and supporting services for OpenClaw and Hermes.

The next thing I'm thinking about is the next sprint. Watching Orbit change in substantial ways without much work from me is fun.

If you want posts like this in your inbox, [subscribe to the newsletter](https://notesfromtheloop.com/subscribe/).

[^cost]: Dashboard total was $7.59 for the period. An estimated $0.10–$0.20 came from unrelated overnight jobs, so the sprint itself was roughly $7.40–$7.59. This is the DeepSeek API bill only; the VMs run free on the same machine that hosts the agent, so there are no extra infrastructure costs.
