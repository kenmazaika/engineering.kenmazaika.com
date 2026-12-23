---
title: "What do I actually use Hermes for?"
description: "People ask what I actually use my Hermes agent for. The honest answer is most of the work behind two personal projects: this blog and Orbit."
seoTitle: "What Do I Actually Use Hermes For? Six Jobs, Two Projects"
seoDescription: "Six jobs Hermes does across a blog and an open-source product, where OpenClaw still handles the workflow, and what still stays in ChatGPT."
socialTitle: "What do I actually use Hermes for?"
ogCategory: 'Field Note · Hermes Workflows'
layoutVariant: harness
pubDate: 'Dec 23, 2026'
updatedDate: 'Dec 23, 2026'
heroImage: ../../assets/headers/what-do-i-use-hermes-for-masthead.webp
related:
  - title: 'How useful is Holographic Memory in Hermes?'
    url: '/blog/how-useful-is-holographic-memory-in-hermes/'
  - title: 'Hermes Workflow: Memory Remembers, Skills Repeat, and a Wiki Learns'
    url: '/blog/hermes-memory-skills-wiki-learns/'
  - title: 'How do you throw something at an agent for nine hours?'
    url: '/blog/how-do-you-throw-something-at-an-agent-for-nine-hours/'
---

People ask what I actually use my Hermes agent for, and my OpenClaw agent, since the two split the work. The honest answer is most of the work behind my two personal projects: this blog and Orbit, an open-source tool I'm building so my agent and I have a place to work together. They're hobbies, not companies.

Basically, it does six things:

- Runs the blog's infrastructure
- Writes and edits with me
- Builds Orbit
- Tests and validates the software
- Runs research
- Keeps track of the numbers and the notes

And it does them pretty well. There are a couple of things I still use ChatGPT for, and honestly, a lot of this I wouldn't have done without an agent: starting the blog, upgrading the mailing list. Let me walk you through them.

Hermes does most of the work. OpenClaw handles the blog-writing workflow and the morning report. That split is how I have things wired today, not a rule about what either one can do. This is one piece of a longer Hermes guide I'm putting together.

## Running the blog's plumbing

I'd wanted to write a technical blog for a while. I wasn't particularly eager to set one up. Before I could write anything, there was the engine question (WordPress? Something else?), then the domain, the mailing list, and how people who signed up on the blog would actually get onto that list. I could do any one of those things myself. As a software engineer, none of them is hard. It's the pile of them that gets me. And this is a personal project, so I didn't want to spend a ton of money on it.

Hermes helped me make the decisions and do the wiring. I ended up on Astro and Cloudflare. I like writing in Markdown, and I'd probably have been happy with another setup, as long as I didn't have to spend much time maintaining it myself.

I started the mailing list on Buttondown because it was the most straightforward free option. It got me up and running, and I'm glad I picked it. Then I wrote [the five-part getting-started breakdown](/start/): what an agent costs, what hardware to buy, that sort of thing. When I wanted a simple multi-part sequence for that series, I ran into limits with the setup I'd picked. I could pay for more or wire up something else.

Without the agent, I think I would have stayed with Buttondown and called it good enough. For the actual move to MailerLite, OpenClaw rebuilt the two email sequences, imported the subscribers, and moved signup onto the site with a server-side form.

![Before-and-after timeline of the Buttondown-to-MailerLite migration, showing domain authentication, rebuilt email sequences, subscriber import, form replacements, and checks on the migrated emails and signup flow.](/post-assets/what-do-i-use-hermes-for/01-mailing-list-migration.webp)

*Picking a new provider was one decision. Making sure the emails still went out was the work.*

What changed is how permanent a choice feels. I look for decent API support when I pick a service now, keep the credentials in my [password store](https://notesfromtheloop.com/blog/pass-password-store-for-ai-agents/), and let the agent drive a browser through the parts that only have a UI. Once the wiring is in place, I'm much less reluctant to revisit a decision.

The blog design went through the same kind of thing. At a startup I founded, a designer spent weeks on our blog and it looked great. I had that as my bar. I've been through a few substantial redesigns here, and I like how simple and writing-first it is now. On my own, I'd have waited for more traction. The agent let me get it close before launch.

## Writing the posts

Having help with the first few posts gave me room to try things. My early posts looked different. I tried topics with low resistance, and when I started writing about OpenClaw and Hermes I realized I liked that more than general engineering management.

Now I dictate what I want to say. The agent asks a couple of questions and gives me a draft. I steer the parts that aren't right and bring in an example I left out. It also handles the stuff around the draft: hero images, the SEO pass, links to older posts. I use OpenAI's models for writing, DeepSeek for most of the rest, and Grok for the images. I have a few hero-image styles I cycle through.

It took a while to get that first draft where I liked it. For a stretch, the agent kept pulling the same ideas from memory into every post. It felt like it wanted to [write the same post every time](https://notesfromtheloop.com/blog/my-agent-kept-writing-the-same-post/).

That's why I moved the blog-writing workflow to OpenClaw: I could keep the memory out of the way and tune the instructions myself. OpenClaw doesn't have Hermes's self-learning loop that rewrites skills, so I can decide when the editorial skills change. I've since learned I could do that in Hermes too. I'd switch if I had a reason; the current setup works.

## Building Orbit

Orbit is where I upload files and browse the work I'm doing with my agents. It's a simple tool with a fair amount of software work behind it. Hermes does the development, working from a [Kanban board](https://notesfromtheloop.com/blog/hermes-workflow-i-thought-kanban-was-for-me-to-manage/). A request for one Orbit Files feature became a release called Timely Rain: 24 cards covering the web UI, the command line, Markdown editing, integration, staging, and a fresh-environment test. The [reconstructed board](/post-assets/what-do-i-use-hermes-for/02-timely-rain-board.webp) shows the shape of it: 42 worker runs, 28 staging scenarios, and three repair cards before the deploy.

## Testing and validating

The testing takes longer than the building. I'd guessed about 35% building and the rest validating and fixing, and a review of 273 Orbit cards across 13 boards came out close: about 34% of classified worker-session time in implementation and about 50% in validation and fixing, with the rest in coordination, research, and shipping. Those are estimates from one reviewer, measured in recorded worker-session time (not my own hours), but they match how it feels.

The defects are why I spend the time. In one [26-hour Orbit sprint](https://notesfromtheloop.com/blog/how-do-you-throw-something-at-an-agent-for-nine-hours/), tests and reviews found 29: 17 in independent review, 7 in clean-room acceptance, and 5 in staging or after acceptance. One was a Guided Work plan the app had marked applied without approval. The unit tests and first journeys passed; a fresh environment caught it.

![Validation story showing product defects found across review gates. Initial tests and journeys passed, then a fresh environment caught a Guided Work plan marked applied without approval, followed by repairs and re-acceptance.](/post-assets/what-do-i-use-hermes-for/03-validation-story.webp)

*The approval bypass that got through unit tests turned up in a fresh environment.*

## Research and decisions

I also give Hermes longer research assignments. It can drive a browser and use the search providers I've set up (Parallel, TinyFish, and Brave), and start from what it found last time.

The best example so far was a one-day, 27-card sprint on how my posts find readers. The briefing counted 424 sources and about 1,000 evidence rows, then narrowed them to 427 opportunities and 114 actions. It rated only one of 28 strategies high-confidence and recommended nine actions over four weeks. I didn't take the plan. The scope felt too small, so I asked for a bigger pass.

What I kept was the infrastructure: the evidence was cited and sorted well enough that I could disagree with the conclusion and ask for a wider swing. That's the part I reuse on the next question.

![Editorial extract from a one-day, 27-card Hermes research sprint showing the assignment, source counts, evidence gathering, prioritisation, the author's disagreement, and a caution that research volume is not confidence.](/post-assets/what-do-i-use-hermes-for/04-research-return.webp)

*One day of research returned a large evidence base, a recommendation I rejected as too small, and a warning that volume is not confidence.*

## Keeping notes and watching the numbers

Hermes also files notes in my Obsidian vault. I've organized it so the agent knows where things go and can find them again, instead of having the work sprawl all over the place.

It does more than file. When a newer Search Console reading came in, the library recorded the new number with a date and a source and marked it as superseding the old figure. A later, fresh worker started from the current number instead of the stale one. That's the compounding I care about: the next task begins with what the last one learned. OpenClaw reads the same files when it drafts.

Then there's the report I read every morning. At 5:00 a.m. Pacific, an OpenClaw job pulls in Book (KDP, Goodreads, Amazon), Blog, GA4, Search Console, Newsletter, and Orbit, and closes with a bottom line: does anything need my attention today? Hermes built the Orbit KPI endpoint it reads. I look through it and see whether the work is doing anything over time. That's the question I most want answered, and the report is an easy way to keep asking it.

![Redacted OpenClaw report layout with sections for Book, Blog, GA4, Search Console, Newsletter, and Orbit, plus a bottom-line summary and an inset showing an incorrect sign-in error that led to changes in status checks.](/post-assets/what-do-i-use-hermes-for/06-morning-report.webp)

*The report ends with a bottom line: does anything need my attention today?*

The report has been through repairs. One morning it said authentication had failed; I checked and the credentials were fine. We added a deterministic status check and a precheck so the label couldn't lie. Later, when sign-outs were real, the fix was to stop scraping the browser and use APIs for those sources.

## Workflows I dropped or simplified

Early on, I'd take the same post and publish it to Medium, Reddit, DEV, Twitter, and wherever else I thought it might get readers. I don't have a big following in those places. I was spreading myself thin, and the last part of every post turned into a slog. I'd get ten views on a Medium copy.

The agent made cross-posting faster, but I still had approvals to give and manual steps to do. It speeds things up, but it doesn't make them take zero time. I was writing about one post a week then; now I'm closer to two.

So mostly I don't do it. I still post to Twitter when a piece seems right for the people there. I'd rather spend that time on the next post.

## What I still open ChatGPT for

I thought more of my everyday use would move over to the agent. I still use the regular ChatGPT app on my phone a lot. I'll use it to rewrite an email or an Airbnb guest message, proofread a sentence, or talk through an idea. I've asked it about my daughter's teething. None of that needs access to my files or an agent that can go make changes on my behalf.

If I want to think something through for a few minutes, I usually open ChatGPT. If it's about the code I'm working on, needs a deeper research pass, or involves changing something in one of my projects, that's when I reach for Hermes.
