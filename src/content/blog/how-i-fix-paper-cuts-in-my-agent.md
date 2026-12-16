---
title: "How I Fix Paper Cuts in My Agent"
description: "Successful agent runs can hide the small problems they work around. I ask my agent to scan a week of its own logs for recurring paper cuts, then approve the cheap fixes."
seoTitle: "How to Find Paper Cuts in Your AI Agent"
socialTitle: "How I fix paper cuts in my agent"
pubDate: 'Dec 4, 2026'
ogCategory: 'Field Note · Agent Systems'
layoutVariant: harness
heroImage: ../../assets/headers/how-i-fix-paper-cuts-masthead.webp
related:
  - title: 'What is an AI Work Harness'
    url: '/blog/what-is-an-ai-harness/'
  - title: 'Your First Useful Hour With OpenClaw: Build One Automation, End to End'
    url: '/blog/your-first-useful-hour-with-openclaw/'
---

I had `jq` on my personal machine but had never installed it on the one running OpenClaw. My agent kept reaching for it anyway. It's a command-line tool for pulling things out of JSON, the sort of job that should take one line. Instead, the shell would say `jq: command not found`. A little Python script could do the same job, but the report showed the failed calls, not what the agent used instead.

The agent was doing a good job of getting unstuck. That also made it easy for me to miss that it kept getting stuck in the same place.

I'd been reading [Uber's post about managing agent skills](https://www.uber.com/us/en/blog/optimizing-ubers-agent-skills/). Most of it was about problems I don't have, like coordinating skills across a large company. But Uber gives its agents a way to report small problems they hit during ordinary work: what they tried, what happened, and what might fix it. I wondered what my own agent would find if it went back through a week of work and looked for those paper cuts, even in sessions where it finished the job.

## The prompt I use

I started with a week of history the agent could actually see. The useful cases weren't the failures. They were the steps that failed on the way to a result I was happy with.

```text
Review your session history, execution logs, and tool calls from the past 7 days to identify recurring paper cuts in your operating environment.

A paper cut is a small, avoidable problem that causes you to retry, investigate, or find a workaround during otherwise normal work.

Look for missing dependencies, stale file paths, incorrect environment variables, failed commands, unnecessary fallback scripts, and other recurring operational friction. Pay particular attention to successful sessions where you recovered from an error.

Group findings by concrete root cause, not generic error category. Similar errors that require different fixes should be separate findings. Deduplicate repeated failures within a session so retry loops don’t inflate recurrence.

For each finding, include:

* The specific problem and evidence from actual executions.
* The number of distinct sessions affected.
* The workaround and unnecessary effort involved.
* A proposed durable fix.

Prioritize verified, recurring problems that are inexpensive to fix. Distinguish confirmed causes from those that need further investigation. If log coverage is incomplete, say so.

Return a concise, actionable report without making any changes.
```

I run this weekly because adding a skill or a scheduled job gives the agent new places to get tripped up. The scan only reports. I send mine to the [Orbit Inbox](/blog/orbit-a-workspace-for-you-and-your-agent/), where I can hand a finding back to the agent for a closer look and approve the fix separately. Email or chat would work too; I just need somewhere I'll come back to when I have time.
