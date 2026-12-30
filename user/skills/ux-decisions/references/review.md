# Review of an existing screen

Use this before you plan an improvement. Without it, a redesign changes what the eye notices first
and keeps the real problem.

## How to look

1. See the screen, not only its code: run it, or ask for a screenshot. If you have only the code,
   say so, because you cannot judge the visual result.
2. Do the main task from start to end as the person does it. Count the steps, the decisions, and
   the moments of doubt.
3. Cause the states: empty, slow, failed, very long text, narrow screen, only the keyboard.
4. Find what works, and write it down, so that the change does not break it.

## What to ask

These follow the ten usability heuristics of Jakob Nielsen.

| Question | Example of a failure |
|---|---|
| Does the person know what the system does now? | A save with no sign that it finished |
| Are these the words of the person? | "Entity sync failed (E_412)" |
| Can the person go back or undo? | A wizard that loses the data on Back |
| Is the same thing equal in all places? | "Client" on one screen, "Account" on the next |
| Does the design prevent the error? | A date field that accepts an end before the start |
| Is what is necessary visible? | A code to remember from the previous step |
| Is the frequent task fast for an expert? | Forty rows to approve one at a time |
| Does each element earn its place? | Four equal buttons in one card |
| Does the error say how to continue? | "Something went wrong" |
| Is help where the doubt occurs? | A tax field with no explanation |

These add what Don Norman (the first four) and Steve Krug (the last three) look for.

| Question | Example of a failure |
|---|---|
| Affordance: does it look like what it does? | Text that is a button; a card that looks clickable and is not |
| Feedback: does each action answer at once, in its place? | A filter that changes a list below the fold |
| Constraints: is the wrong action impossible, and is it clear why? | A disabled button with no reason |
| Mapping: is the control near what it changes, in the same order? | A switch at the top that affects one row |
| Is it obvious without thinking? | Two labels that could both be the correct one |
| Can the person scan it, and not read it? | The one important date in the middle of a paragraph |
| Does the person know where they are and how to go back? | A detail page with no title of its list |

Each moment when the person must stop, decode, or search is a finding, also if they succeed.

Then examine contrast, keyboard access with visible focus, and labels of inputs and icons.

## Severity

| Level | Meaning |
|---|---|
| Blocks | Some persons cannot complete the task, or they lose data or money |
| Slows | They complete it with errors, doubt, or more steps |
| Polish | It looks careless, and the task is not affected |

How often it occurs decides the order inside a level. Do not increase the severity of a matter of
taste.

## Report

```markdown
1. [Blocks] <where> - <what happens to the person> - <change> - <small, medium, or large effort>
```

Put the worst first. Join findings with the same cause. Separate what you saw from what you suppose:
you did not watch real users, so a doubt about behavior is a question for data, not a finding.
Propose the smallest set of changes that repairs the task. Recommend a full redesign only if the
structure is the cause. If the owner already asked for a redesign, continue with `redesign.md`.
