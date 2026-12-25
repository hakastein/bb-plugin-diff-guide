# How a diff is laid out for reading

Rules for the order, the size and the texts of a guide, each with the evidence it stands on. The [skill](../skills/diff-guide/SKILL.md) turns them into instructions for the agent.

What a rule stands on:

- **Measured**: an experiment or counts over real reviews.
- **Asked**: a survey, interviews or watching reviewers work.
- **Opinion**: advice of the authors.
- **Ours**: a choice this project made where the sources are silent.

## What to tell

### 1. The guide shows the work the task was split into

The reader knows the task and reads code. The page opens with the list of the work, so the whole change is seen at once. Each route is one piece of that work: what was done in the code, what in the old code forced it and why it is done this way. A text that could have been written before the code existed retells the task and is left out.

- Asked: "the most difficult thing when doing a code review is understanding the reason of the change". Interviews at Microsoft; no other challenge emerged as clearly: [Bacchelli and Bird 2013](https://web.eecs.umich.edu/~weimerw/2018-481/readings/codereview.pdf), "Code Review is Understanding". Reviewers of unfamiliar files call a description good when it states "what was changed and why": the same paper, "A Priori Understanding".
- Asked: to understand a change, reviewers connect its goals to the parts of the code that fulfil them. Cues that name the goals early and tie them to the code can streamline a review: [Gonçalves et al. 2025](https://arxiv.org/pdf/2503.21455), the annotation layer of the mental model.
- Measured: a missing reason, for the whole change or for one part of it, is one of the seven information needs found in 900 review threads: [Pascarella et al. 2018](https://sback.it/publications/cscw2018.pdf), need N3.
- Opinion: a description says what is being changed and why, with the decisions that the source code does not reflect: [Google, Writing good CL descriptions](https://google.github.io/eng-practices/review/developer/cl-descriptions.html).
- Opinion: describe the problem first, then what is done about it, in plain words, so that the reviewer can verify that the code behaves as intended: [Linux kernel, Submitting patches](https://docs.kernel.org/process/submitting-patches.html), "Describe your changes".

### 2. Every decision has a source, and the code confirms it

The agent that did the work hands over the decisions with the place each is known from: a line of code, a message of the user, an issue, the output of a run. Guesses of the agent and stories of attempts stay out. The writer of the guide compares the decisions with the code. Where there is no source, the guide tells what the old code did and what the new one does.

- Opinion: an explanation that a model gives on request is reconstructed after the fact, and the reviewer cannot tell whether it is true: [Gullstrand Heander et al. 2026](https://drops.dagstuhl.de/storage/00lipics/lipics-vol394-esem2026/LIPIcs.ESEM.2026.89/LIPIcs.ESEM.2026.89.pdf), introduction.
- Asked: trust is the central challenge in reviewing changes made by a model: workshops with 17 practitioners, the same paper.
- Opinion: the record of the agent's work holds reasons and failed attempts that the diff does not show. Each item should name its source, and what the diff already shows is left out: [Estes et al. 2026](https://arxiv.org/pdf/2611.40622), a proposal not yet tried on reviewers.

### 3. A sentence is understood at the first reading

Sentences are full, with a verb and a conjunction. They say what was done, without a narrator. The need comes before the thing that serves it, so the reader does not stop to ask what it is for. Names from the code and facts about a library appear where the sentence is unclear without them.

- Ours: a check the author can run without a reader.

### 4. The reader knows what to expect in a file before opening it

The card of a route says for each file what was done in it, then why when the code does not show it. A file that was moved and rewritten is compared with the old one. The few lines that carry the change are shown on the card as code from the diff. A choice between outcomes is drawn as a flowchart.

- Asked: reviewers form expectations and later compare them with the code: [Gonçalves et al. 2025](https://arxiv.org/pdf/2503.21455), section IV, "Context Building".
- Ours: 12 lines of code on a card, so that the cards can still be looked through.

## Where to start

### 5. The purpose of the change comes before the code

The overview says what the change does and why, then the reader opens the first route.

- Asked: reviewers begin by building context from the title and the description, and form expectations they later compare with the code. Ten reviewers, 25 reviews: [Gonçalves et al. 2025](https://arxiv.org/pdf/2503.21455), section IV, "Context Building".
- Asked: at the very beginning the reviewer should learn the requirements that led to the change, and many want an overview: [Baum et al. 2017](https://tobiasbaum.github.io/rp/optimalordering.pdf), section IV-B.
- Opinion: "Take a broad view of the change": [Google, Navigating a CL](https://google.github.io/eng-practices/review/reviewer/navigate.html), step one.

### 6. The route that does what was asked comes first

The first route holds the edit the branch exists for. The routes it made necessary follow, in the order they became necessary.

- Measured: what comes last gets less attention. In an experiment with 106 developers one of two defects had 64% lower odds of being found in the last file than in the first; the position of the other defect made no difference. Over 219,476 pull requests earlier files got more comments: [Fregnan et al. 2022](https://arxiv.org/pdf/2208.04259), sections 4.1 and 4.2.
- Measured: each additional file in a pull request lowers the odds that a file gets any comment by about 8.7%: [Rahman et al. 2026](https://arxiv.org/pdf/2609.22610), abstract.
- Opinion: look at the main part first, it gives context to the smaller ones: [Google, Navigating a CL](https://google.github.io/eng-practices/review/reviewer/navigate.html), step two.

Reviewers disagree here: some first get the easy parts out of the way ([Gonçalves et al. 2025](https://arxiv.org/pdf/2503.21455), "Difficulty-based reading"). The reader of a guide can open routes in any order.

## How to group

### 7. Code of one piece of work stays together, even across files

A route follows its work through all the files it touches.

- Asked: 102 of 123 respondents preferred related parts close to each other. When closeness conflicted with "definition first", 76% of those with a preference chose closeness: [Baum et al. 2017](https://tobiasbaum.github.io/rp/optimalordering.pdf), principles 1 and 3, tables II and IV.
- Measured: in a sample of 9,310 pull requests, about 40% have more than half of their changed functions connected by calls. In 15 pull requests read by hand, the callees needed to understand a caller were often in another file: [CG-Diff 2026](https://arxiv.org/pdf/2609.32057), section I, RQ1 and RQ2.
- Measured: separating unrelated concerns gave fewer wrongly reported issues. It changed neither the number of defects found nor the understanding of the change. 28 developers: [di Biase et al. 2019](https://peerj.com/articles/cs-193), results of RQ1.

Which order finds more defects is not proven: the experiment that tested the principles of Baum et al. on 50 people was inconclusive ([Baum et al. 2019](https://tobiasbaum.github.io/rp/memoryCodeOrderAndReview.pdf), section 4.3). The rules on order rest on what reviewers prefer.

### 8. The reader sees why the code is grouped this way

The title of a route says what was done, and its steps follow one principle from start to end.

- Asked: 112 of 130 respondents put an order without a sensible rule among the worst. Interviewees asked for visible groups with sensible names: [Baum et al. 2017](https://tobiasbaum.github.io/rp/optimalordering.pdf), principle 6, table III.

### 9. Code is repeated only when a step makes no sense without it

The note of the second step says that the code has been shown before.

- Asked: functions shown in several groups confused readers, who could not tell whether the code itself was repeated. Seven developers: [CG-Diff 2026](https://arxiv.org/pdf/2609.32057), section V-G.

## The order inside a route

### 10. From the entry point along the call, with definitions right before their use

A path through the system goes top-down: the command, the endpoint or the button first, then what it calls. Types, schemas, settings and helpers with several callers come immediately before the first step that uses them.

- Asked: there is no single answer. Many interviewees went from the caller to the callee. In the survey 111 of 130 rated "callee first" among the best, for one helper with four callers. The authors conclude that a global rule probably does not exist: [Baum et al. 2017](https://tobiasbaum.github.io/rp/optimalordering.pdf), sections IV-A, principle 2, and IV-C.
- Asked: trees of calls read top-down helped readers find their way in an unfamiliar pull request. Seven developers: [CG-Diff 2026](https://arxiv.org/pdf/2609.32057), sections V-A to V-D.
- Ours: the split between the two cases. It follows the situations in which each direction was preferred.

### 11. Code that is read together is on the screen together

A step shows one edit whole and aims at one screen, about 50 lines. A route opens a file once, so the reader does not come back to it for another fragment.

- Asked: the best distance between two related parts is "visible on the screen at the same time": [Baum et al. 2017](https://tobiasbaum.github.io/rp/optimalordering.pdf), principle 5.
- Ours: 50 lines as the size of a screen.

## Size

### 12. A route aims at 200 changed lines and never exceeds 400

One route is one sitting. A longer one is split where the topic splits, or at the border between two parts of the system.

- Measured by the vendor of a review tool: in 2,500 reviews at Cisco the density of defects found fell above 200 lines and was almost zero after 400. The advice is 200–400 lines within 60–90 minutes, at most 500 lines an hour: [SmartBear](https://smartbear.com/learn/code-review/best-practices-for-peer-code-review/), tips 1–3; the numbers for 200 and 400 are under figure 1 of [the white paper](https://files.cnblogs.com/dangjian/BestPracticesForPeerCodeReview.pdf). These are observations: large and small reviews also differed in their code.
- Measured: reviewers found 59% of the defects in a small change (31 lines shown) and 35% in large ones (233 and 490 lines). 50 participants: [Baum et al. 2019](https://tobiasbaum.github.io/rp/memoryCodeOrderAndReview.pdf), section 4.2, sizes in table 3.
- Opinion: 100 lines is a reasonable change, 1000 is usually too large: [Google, Small CLs](https://google.github.io/eng-practices/review/developer/small-cls.html).

Smaller is better is confirmed. A sharp border at 400 is not: 233 and 490 lines gave about the same result. The limit keeps a route within one sitting.

## Tests

### 13. Tests follow the code they check, in the same route

- Asked: related parts belong together (rule 7).
- Opinion: a self-contained change includes its tests: [Google, Small CLs](https://google.github.io/eng-practices/review/developer/small-cls.html).
- Asked: most developers prefer to read production code first: [Spadini et al. 2019](https://doi.org/10.1109/ICSE.2019.00110), section V.

### 14. Tests come first when they explain the behaviour faster than the code

Two cases: the tests were written before the code, or they read as a list of rules for behaviour the reader does not know.

- Measured: with tests first, reviewers found the same share of defects in production code, more defects in tests, and fewer maintainability issues in production code. The time was the same. Experiment with 92 developers: [Spadini et al. 2019](https://doi.org/10.1109/ICSE.2019.00110), finding 1 and the conclusion.
- Asked: tests give a short overview of what the code does, which helps those who do not know the code. Tests of poor quality do not work as a start: the same paper, findings 3 and 4.

## The rest

### 15. Mechanical changes are one route at the end

Import edits, renames, lock files and generated code. The imports of a new file are read with the file.

- Asked: one way to end a review is to put the unimportant rest last: [Baum et al. 2017](https://tobiasbaum.github.io/rp/optimalordering.pdf), section IV-B.
- Asked: reviewers count generated files, boilerplate and renames as easy: [Gonçalves et al. 2025](https://arxiv.org/pdf/2503.21455), table III.
- Opinion: data files and generated code can be scanned, code written by a person is read line by line: [Google, What to look for](https://google.github.io/eng-practices/review/reviewer/looking-for.html), "Every Line".

### 16. A diagram appears when the parts of the change call each other across files

It shows a handful of parts and what passes between them.

- Asked: an outline of calls served readers as a table of contents and an overview. Seven developers: [CG-Diff 2026](https://arxiv.org/pdf/2609.32057), section V-B.
- Opinion: a whole call graph is overwhelming and hard to navigate, smaller pieces work: the same paper, section I.
- Ours: three to eight nodes.

### 17. The guide explains the change, the person does the review

The texts say what was done and why. The opinion of the code is the reader's.

- Measured: reviewers who started from an automated review looked mostly at the places it pointed to. They found more minor issues, no more serious ones, and saved no time. 29 developers: [Tufano et al. 2024](https://arxiv.org/pdf/2411.11401), abstract.
- Opinion: notes of the author guide the reader through the change, showing what to look at first and the reason behind each modification: [SmartBear](https://smartbear.com/learn/code-review/best-practices-for-peer-code-review/), tip 5.
