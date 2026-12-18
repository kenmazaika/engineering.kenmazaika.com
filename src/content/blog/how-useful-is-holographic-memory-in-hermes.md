---
title: "How useful is Holographic Memory in Hermes?"
description: "I opened the memory database my Hermes agent had been building for months: 106 facts, 4,555 memory injections, and an LLM review that rated about 8% of them useful."
seoTitle: "Is Holographic Memory Actually Useful in Hermes? I Checked 4,555 Memories"
seoDescription: "106 stored facts and 4,555 memory injections later, an LLM review rated about 8% useful. What a Hermes memory provider remembers, and what it should."
socialTitle: "How useful is Holographic Memory in Hermes?"
ogCategory: 'Field Note · Hermes Workflows'
layoutVariant: harness
pubDate: 'Dec 18, 2026'
updatedDate: 'Dec 18, 2026'
heroImage: ../../assets/headers/holographic-memory-masthead.webp
related:
  - title: 'Hermes Workflow: Memory Remembers, Skills Repeat, and a Wiki Learns'
    url: '/blog/hermes-memory-skills-wiki-learns/'
  - title: 'My Agent Kept Writing the Same Post. The Memory Was the Problem.'
    url: '/blog/my-agent-kept-writing-the-same-post/'
  - title: 'How do you throw something at an agent for nine hours?'
    url: '/blog/how-do-you-throw-something-at-an-agent-for-nine-hours/'
---

# How useful is Holographic Memory in Hermes?

One of the things that initially attracted me to Hermes was the idea that my agent would get better the more I used it.

I particularly liked the idea that a lot of this could happen automatically. If I spent a few months working with an agent, I’d expect it to have a pretty good understanding of the things I work on, how I like to work and some of the mistakes we’ve already made together.

When I was setting up Hermes, I installed a memory provider called Holographic Memory. I remember wanting something lightweight that I could run locally. Beyond that, I didn’t give a whole lot of thought to how it worked.

Lately I’ve been using Hermes quite a bit for [longer engineering projects](https://notesfromtheloop.com/blog/how-do-you-throw-something-at-an-agent-for-nine-hours/). It occurred to me that I’d had the plugin running for several months and I still couldn’t tell you whether I’d notice much of a difference if I turned it off.

## What my agent remembered

Holographic Memory keeps a collection of facts in a local SQLite database. My agent can add a fact directly, and I’d also turned on a setting called auto_extract.

I was curious how it decided what was worth saving. In the version I’m running now, the automatic extractor uses regular expressions to look for sentences that sound like preferences or decisions. It can save the sentence itself without ever asking a model what I meant.

When I send Hermes a message, the plugin uses the words in my message to find facts that might be relevant. It scores the matches and adds a few of them to the context the model receives. There’s also an option to search by meaning that I hadn’t enabled.

There were 106 facts in my database. My agent had remembered where I keep the files for my engineering projects, some specifics about how I deploy my applications and a few workarounds for problems we’d encountered on my server.

About two thirds of the entries were snippets of previous conversations. I recognized quite a few as things I’d dictated while working on blog posts. In some cases, I had a hard time figuring out what I was talking about from the portion of the conversation that had been saved.

## How often was the memory useful?

One of the nice things about running an agent on your own machine is that you have access to quite a bit of information about what it’s doing. In my case, I could go back through the logs and see exactly which memories had gone along with my messages.

Here’s an example from December.

**My message**

> Still going?

**Part of the memory supplied to the agent**

> I like some of the clearness Of the opening in v3 (answer the specific questions) but also the vibe of most of v5 is right.

I was checking on the status of an engineering project. The feedback was from a blog post I’d been working on in August.

That particular memory had been supplied to the model 72 times.

I had Hermes go through 1,080 requests that included memories and use an LLM to evaluate how relevant each entry was to what I’d asked and the conversation leading up to it. Here’s how it rated the 4,555 entries.

| Assessment | Share of entries |
| --- | ---: |
| Directly useful | 0.8% |
| Useful background | 7.3% |
| Related but unnecessary | 33.1% |
| Irrelevant | 57.5% |
| Insufficient information | 1.3% |

Most of those requests went through an older version of the plugin, the type of work I was doing changed quite a bit, and I’m relying on another model to make these judgments.

I also don’t think the irrelevant memories were necessarily causing me much trouble. In the example above, my agent checked the Kanban board and gave me an update. I was perfectly happy with the response.

One of the examples I particularly liked was a request to shut down a few virtual machines. My agent had previously run into a permissions issue on my server and saved the command it needed to work around it.

When I told it “You can stop the VMs,” it used the workaround on its first attempt. I wouldn’t have thought to ask it to remember that.

## What’s worth remembering?

While I was looking through this, I started thinking about some of the other problems I’ve solved that I’d probably also consider memory problems.

One of my favorite additions to my setup has been [a password store that both my agent and I can access](https://notesfromtheloop.com/blog/pass-password-store-for-ai-agents/). I’d frequently sign up for a service on my phone and eventually want my agent to do something with that account. Getting the credentials over to the machine running my agent was enough of a nuisance that I’d sometimes put off doing the work altogether.

Now I save the password in Pass for iOS and tell my agent where to find it.

I have something similar for my projects. After my agent built and tested a feature for Orbit in the wrong repository, I put together a Work Map in Obsidian. It tells my agent where the code lives, how it’s deployed and how the different pieces fit together.

With both of those, I have a pretty good idea of what information belongs there, when my agent should use it and how to correct it when something changes.

I think there’s a little more art to figuring out what to do with the feedback I gave Hermes on that blog post. I’d like it to remember what I liked about version three when we sit down to work on version six. I’m less sure what I’d want it to take away from that conversation when we start on the next article.

I’ve [run into this before](https://notesfromtheloop.com/blog/my-agent-kept-writing-the-same-post/). I told Hermes I liked an idea about code review and kept getting variations of the same article back. That memory probably would’ve done pretty well on my relevance test.

I’m still undecided about keeping Holographic Memory running. One thing I’d like to try is giving my agent a little more of the original conversation and asking it what, if anything, would be useful to know the next time we work together.

## FAQ

**Does Hermes Holographic Memory actually help?** Sometimes, clearly. Across 4,555 memory entries supplied to the model, an LLM review rated 0.8% directly useful and 7.3% useful background. The clearest win was procedural: a server workaround it had saved, used on the first try.

**How many facts did Holographic Memory store?** 106, after several months. About two thirds of them were snippets of earlier conversations.

**How does it decide what to remember?** You can add a fact directly, and the auto_extract setting I had turned on uses regular expressions to spot sentences that sound like preferences or decisions. It saves the sentence without ever asking a model what it meant.

If you want the next one of these, I write them up in [the newsletter](/subscribe/).
