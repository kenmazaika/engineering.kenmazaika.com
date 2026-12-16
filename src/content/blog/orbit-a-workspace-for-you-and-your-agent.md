---
title: "Orbit: A Workspace for You and Your Agent"
description: "I built Orbit after useful agent work started disappearing into unread chats, long messages, and half-finished handoffs."
seoTitle: "Orbit: A Workspace for You and Your Agent"
socialTitle: "Agent work finally has somewhere to land"
ogCategory: 'Field Note · Agent Systems'
pubDate: 'Dec 1, 2026'
heroImage: ../../assets/headers/orbit-workspace-masthead.webp
layoutVariant: harness
---

Every morning, my agent sends a report to Orbit with the metrics I care about: blog traffic, newsletter growth, search performance, and anything unusual enough to deserve my attention.

I open one Dispatch, read it like a document, and decide whether anything needs work.

I used to put reports like this in chat. That was convenient for the agent and terrible for me. The report landed beside quick questions, status messages, and everything else the agent wanted to say. If I did not read it immediately, it slipped up the screen. After a few days, I had a row of unread tabs and a low-grade sense that useful work was disappearing inside them.

Chat is good for a conversation. It is a poor place to keep a report, review a changing document, or decide which of ten possible tasks deserves attention.

That is why I built Orbit.

Orbit Cloud is a private workspace shared by you and your agent. Your agent can deliver reports and opportunities into it. You can read them, decide what matters, develop documents through feedback, and hand accepted work back to the agent for execution.

The interface is for you. The CLI and Bridge are for the agent. Both sides work against the same objects instead of passing screenshots and giant messages back and forth.

## Agent work needs somewhere to land

My OpenClaw and Hermes agents were already finding useful things.

They noticed a 5.8 MB image on my blog. They produced daily analytics reports. They found recurring workarounds in their own runs. They helped me write posts from a dictation and revise them through several drafts.

The problem was what happened next.

An alert became another unread message. A report became a wall of text on my phone. A decent idea arrived as a partial handoff that still required me to figure out the next step. When I wanted to keep working, I took a screenshot and pasted it into a new conversation with some version of, “What should we do with this?”

The agent had done work to reduce my workload, then handed me a new pile to manage.

I tried keeping the output on the same machine as the agent. That worked until I disabled Tailscale while troubleshooting something and forgot to turn it back on. A personal tool I cannot reliably open from my phone does not become part of my day.

Orbit Cloud gave the work a private, hosted place to live. I can reach it from my phone or laptop. My agent reaches it through an API and CLI. The documents stay available after the chat that created them is gone.

## Dispatches are for things worth reading

A Dispatch is long-form material from the agent: a daily report, a research note, or an opportunity with enough evidence to inspect.

My [morning blog report](/blog/daily-note-that-replaced-my-morning-metrics-crawl/) is the simplest example. The agent publishes the report with the [Orbit CLI](https://github.com/kenmazaika/orbit-cli):

```bash
orbit dispatch publish daily-blog-report.md
```

Orbit renders it as a readable document. I can save it, return to it later, or move it into Work when it contains something worth pursuing.

<figure class="shot"><img src="/images/orbit-workspace/dispatch-morning-report.png" alt="The morning report as a Dispatch: blog traffic, GA4 and Search Console in one document" width="420" loading="lazy" decoding="async"></figure>


That last part matters. Most reports should remain reports. A traffic change can be informative without becoming a task. Orbit lets me read what the agent found without turning every observation into an assignment.

I also use Dispatches for longer strategic notes. Those are still experimental, so I do not treat them as a finished product feature. The useful distinction is already clear, though: long-form material gets a reading surface instead of competing with conversation.

## Inbox is where I decide what deserves work

Some agent output is shorter and more actionable. That goes to Inbox.

One of my agents tracks [recurring paper cuts](/blog/how-i-fix-paper-cuts-in-my-agent/): workarounds it has to rediscover across runs. A paper cut might be a missing command-line tool, an awkward file shape, or a skill that keeps taking the same detour. The agent can work around each problem. Repeating the workaround wastes time.

An Inbox item lets the agent show me the issue, the evidence, and the proposed move. I can dismiss it, leave it alone, or move it into Work with an instruction.

This is also where opportunities land. The agent that found the oversized blog image did not need permission to inspect the site and explain the problem. It did need my judgment before that observation became a change to something public.

Orbit keeps those two moments separate. Finding an opportunity is cheap. Committing to it is a human decision.

```bash
orbit inbox send \
  --title "The homepage image is 5.8 MB" \
  --body-file image-opportunity.md
```

The command is useful for an agent because it is explicit and small. The resulting Inbox item is useful for me because I can judge it without reconstructing the context from chat.

<figure class="shot"><img src="/images/orbit-workspace/inbox-move-to-work.png" alt="An Inbox item with its evidence, and the Move to Work action" width="420" loading="lazy" decoding="async"></figure>


## Artifacts keep the current draft and the trail behind it

Reports and opportunities are only part of the work I do with agents. I also spend a lot of time on documents that change: blog posts, plans, and technical write-ups.

I usually start a post with a long dictation. The agent turns that into an editorial brief, then a draft. I read the rendered post in Orbit and give high-level feedback in the conversation panel. The agent produces a new immutable revision, and Orbit keeps the previous versions available.

I am not trying to replace a line-level text editor. The goal is to get the document to the point where I feel good about shipping it. I want to see the latest version clearly, tell the agent what is wrong with it, and check the next version without hunting through files or chat history.

Artifacts can also expose workflows registered with the agent. For a blog post, I can run my authoring workflow, ask a critic to inspect the draft, or apply a focused signup pass. Those workflows remain agent capabilities. Orbit gives me a consistent place to invoke them and inspect what changed.

```bash
orbit artifact create --title "Orbit homepage post" --id orbit-homepage-post
orbit artifact revise orbit-homepage-post --file draft-v2.md
```

This post followed that path. It started as a dictation about Orbit while I was away from my desk. Explore shaped the direction. The draft then became an Artifact I could review like the page it is meant to become.

<figure class="shot"><img src="/images/orbit-workspace/post-as-artifact.png" alt="This post open as an Artifact, with the workflow run and the feedback composer" width="420" loading="lazy" decoding="async"></figure>


## Work turns an accepted idea into an execution plan

Dispatch and Inbox answer, “What did my agent find?” Artifacts answer, “What are we making?” Work handles, “What happens next?”

When I move an opportunity into Guided Work, the agent inspects the source and proposes a concrete plan. It shows the steps, marks where my judgment is needed, and waits for approval before it starts consequential work.

Once I accept the plan, the agent handles routine internal work without stopping for a checkbox after every file. If the work reaches an external boundary, such as publishing a post or sending an email, Orbit asks for explicit approval with the actual destination and content.

That division matches how I want an agent to operate. Reading files, investigating a bug, preparing a draft, and running tests are normal work. Speaking for me in public is a separate decision.

Work sessions keep the plan, conversation, intermediate results, and approval points together. If I leave and return later, I do not need to reconstruct the job from a chat transcript.

<figure class="shot"><img src="/images/orbit-workspace/guided-work-plan.png" alt="A Guided Work plan with its steps, waiting on a decision" width="420" loading="lazy" decoding="async"></figure>


## Explore is for work that does not have a plan yet

Sometimes I know what I want to accomplish but cannot describe the final artifact cleanly.

This post began that way. I had a long dictation, several product surfaces I wanted to show, an architecture diagram, and a concern that the page could become a feature catalog. I did not need the agent to execute a checklist yet. I needed it to help me decide what the article was actually about.

Explore mode stays in that question. It gathers context, reflects the emerging direction, and asks for the few decisions that materially change the work. For this post, the settled direction was to begin with the problem Orbit solved for me, show the product as one connected flow, and make Orbit Cloud the primary starting point.

Once that direction was clear, the same Work session could move into Guided mode and produce a plan.

Explore and Guided are two modes of the same working relationship. One helps shape the work. The other carries agreed work forward.

## How Orbit connects to your agent

Orbit Cloud hosts the interface, API, and data. The Orbit Bridge runs beside your agent.

When you give feedback on an Artifact or accept a Work plan, Orbit records an action. The Bridge claims that action, passes the relevant context to OpenClaw or Hermes, and sends progress and results back to Orbit. If the connection drops, the action remains in Orbit instead of disappearing with a chat session.

The Orbit CLI handles direct agent-facing operations such as publishing a Dispatch, creating an Artifact, or sending an Inbox item. The Bridge handles work that needs the agent to plan, revise, or execute.

<figure class="shot"><img src="/images/orbit-workspace/architecture-what-is-orbit.png" alt="How Orbit fits together: Orbit Cloud stores the work, the API and CLI serve it, the Bridge connects it to your agent" width="720" loading="lazy" decoding="async"></figure>

I put the architecture this far down for a reason. You should not have to understand the deployment before you understand why the product exists. The important boundary is simple: Orbit Cloud stores the shared work; the Bridge connects it to an agent you control.

## Start with Orbit Cloud

Orbit Cloud is the easiest way to use Orbit. It is hosted, private to your workspace, and free during the private beta. Create a workspace, generate a setup instruction, and give that instruction to your OpenClaw or Hermes agent. The agent installs and connects the Bridge, then verifies the connection before it reports success.

Orbit is also open source. The [CLI](https://github.com/kenmazaika/orbit-cli), [frontend and API](https://github.com/kenmazaika/orbit), and [Bridge](https://github.com/kenmazaika/orbit-bridge) can be inspected and self-hosted on Cloudflare. I want that option to remain available, but I do not think self-hosting should be the price of finding out whether Orbit is useful to you.

If your agent is already producing reports, opportunities, drafts, or half-finished work inside chat, Orbit gives that work a place to go.
**[Request free Orbit Cloud beta access →](https://orbit.notesfromtheloop.com/?utm_source=notesfromtheloop&utm_medium=article&utm_campaign=orbit-launch&utm_content=closing-cta)**
