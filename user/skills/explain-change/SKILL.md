---
name: explain-change
description: Makes an explainer of finished work for the owner - a private interactive page with a short narrated video, the tradeoffs, what was left out, and the open decisions. Use it when the implementation of a change ends (the last group of a tasks.md passes its checks, before the archive), and when the user asks to explain, present, or walk through a change, a design, or a system with a page, a video, or an artifact. Do not use it for a small fix, a dependency update, or work that changes nothing that the owner decides or a user notices.
---

# Explain a change

The owner wants to stay in the loop without reading the diff. After one quick look they can say what
the change does, what it costs, what it does not do, and what they must decide. A page that lists
every task fails at this, also when each line is correct.

The result is one private page: a video of 60 to 120 seconds at the top, and below it the parts that
a person wants to touch or read slowly.

## Find the content first

Read the proposal, the design, the review findings, and the code that decides the behavior. Write
down, with the source of each item:

1. **The 2 or 3 ideas** without which the change makes no sense. Choose a decision that can surprise,
   not a component that exists. "The status is worked out, never saved" is an idea. "There is a new
   table" is not.
2. **What it cost**: the alternative that lost, and what goes wrong because of the choice.
3. **What was left out**, in the four groups below.
4. **The decisions that wait for the owner**, each with your recommendation.

If no document gives the reason of a decision, write that no reason is recorded. A reason that you
invent becomes a fact for the owner.

Check each claim against the code and not against the plan, because the code changed after the plan.
The owner will trust this page instead of the diff, so a wrong sentence here costs more than one in a
comment.

## What was left out

The owner cannot see a gap by looking at the product, so this part gets a section of its own and one
sentence in the video. Use these groups, and leave out an empty one:

- **Coming later**: planned work, with the change or ticket that will do it. Without one, say that
  nobody planned it yet.
- **Decided against**: what a person can expect to find and will not, with the reason.
- **Known gaps**: accepted findings and cases that do not work, with what the user of the product
  notices.
- **Not checked**: what only the automated tests saw, what nobody tried in a real environment, and
  each check that was skipped. Say it also when it looks bad: this is the group that the owner cannot
  get from another place.

Look in the "Out of scope" and "Risks" parts of the proposal and the design, the accepted findings in
the PRs, the backlog, and the unchecked boxes. If you find nothing for "Not checked", look again.

## The video

Write for this viewer, in the owner's words: "Assume the viewer has no context and will only watch the
video quickly once. Stick to 2-3 ideas and explain them like you're talking to a friend. Save any
punchy lines for a few big moments."

Read `references/video.md` before you write the script. It has the rhythm, the scene engine, and the
command that makes the MP4.

## The page

Start from `assets/page.html` and read `references/page.md`. The order is: title and one paragraph,
video, one section per idea with something to try, what it cost, what was left out, decisions, and
the question box.

If a change has no screen and no behavior to try, a page with one good diagram per idea is enough.

## Rules

- **Invented people and data.** Take no name, email, id, or text from a real environment.
- **The voice stays on the machine.** The script makes it offline, because an online voice service
  would receive the text of a private project.
- **Private by default.** Only the owner decides who sees the page. Do not commit the video or the
  page to the project: they get old, and a video makes the history heavy.
- **Language**: the one that the owner writes in. Quote the text of the product as it is.
- Without a tool that creates artifacts, leave the page and the video in the scratchpad and give the
  paths.

## Check, then deliver

Look at the sample frames and once at the page, on a wide and a narrow screen. Use each control once
and compare its answer with the code. You cannot hear the voice, so tell the owner that you did not
listen to it.

In the reply, give the link, one sentence per idea, what was left out in one or two lines, and the
decisions. If the project has a PR for the change that is still open, add the link to its body and say
that it is private until the owner shares it.
