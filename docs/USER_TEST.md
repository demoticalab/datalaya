# Datalaya 1.0 — user test protocol

Five researchers who have never seen the application, at least two working in Spanish. Forty minutes
each. This is a usability test, not a training session: the point is to find where the interface fails
without help, so the facilitator does not help until a task is abandoned.

Nothing here can be run from the development machine. It needs people.

## Before the session

- Send nothing in advance: no manual, no screenshots. The application has to explain itself.
- Prepare one machine with the file `datalaya.html` on the desktop and a folder `exports/` holding
  `facebook_demo.csv`, `twitter_1000.csv` and `twitter_comments.csv`. Do not open the file for them.
- Record the screen (with consent) and keep the recording only until the findings are written up.
- Ask which language they want. Set nothing else: the theme, the sampling and every other default must
  be whatever a first-time user gets.

## Consent, in one paragraph

> We are testing the software, not you. Anything that confuses you is a fault in the software, and that
> is what we want to find. Please think aloud. We will record the screen and what you say, we will keep
> the recording until the findings are written (no more than four weeks), and we will not use your name.
> You can stop at any moment and ask us to delete the recording.

## The five tasks

Read each task aloud, hand over the machine, and stay quiet. Start the clock when they take the mouse.

| | Task, as the participant hears it | Done when | Target |
|---|---|---|---|
| 1 | "Here is an export from Facebook that you have never seen. Open it in Datalaya and tell me what the file contains: how many posts, over what period, from how many pages." | They state the row count, the date range and the number of accounts | 5/5, under 3 min |
| 2 | "Which page gets the most engagement per post? And is the difference big enough to take seriously?" | They name the account and refer to the interval, the test or the number of posts behind it | 4/5, under 5 min |
| 3 | "Do these pages talk about different topics, and is the tone different by topic?" | They run the text analysis and reach Sentiment × topics | 4/5, under 8 min |
| 4 | "What predicts engagement in this dataset? Build a model and tell me what you would and would not conclude from it." | They fit a regression and mention at least one caveat the interface raises | 3/5, under 8 min |
| 5 | "Produce one figure and the sentence describing it that you could paste into a paper, and tell me how a colleague would reproduce exactly what you did." | They export a PNG or the PDF report and find the analysis spec | 4/5, under 6 min |

A sixth, only if there is time: *"Here is a file of comments on those posts. Add it and tell me whether
the comments agree with the posts."*

## What to record for each task

- Completed unaided / completed after a nudge / abandoned.
- Time from first click to the stated answer.
- Every wrong turn: the tab they opened first, the control they looked for and did not find, the word
  they misread. Write the participant's own words, not a paraphrase.
- Anything they said about trusting the numbers.
- Their answer to: "Where did the data go while you were doing this?" (The answer should be
  "nowhere, it stayed on this machine". If it is not, the privacy promise is not landing.)

## Afterwards, three questions

1. If a colleague asked you what this tool is for, what would you say?
2. What would stop you using it for a real study?
3. Which single change would help you most?

## Analysing the results

- Fix anything that blocks two or more participants, before the release.
- Count a task as failed when they reach a wrong answer confidently — that is worse than abandoning.
- Keep the list of wrong turns: it is the honest version of the open items in `st3/REPORT.md`.
- Report completion rate and median time per task in the release notes, with the number of participants.
  Five people do not produce a percentage; say "four of five".

## Known candidates for failure, from the stress tests

These are the places the development team expects trouble. Do not mention them to participants; use them
to decide where to look in the recording.

- Task 1: whether anyone opens *Data & mapping* to check what was detected, or trusts the summary bar.
- Task 2: whether the 95% intervals and the Kruskal–Wallis line are read, or only the bar heights.
- Task 3: whether the "Analyse the text of these posts" button is found at all.
- Task 4: whether the warning about predictors computed from the target is read before the model is
  interpreted.
- Task 5: whether the analysis spec is understood as the reproducibility artefact, or ignored.
