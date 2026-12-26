# Blocks of a guide

A guide with blocks opens with a map: the overview, a diagram of the blocks and their cards. A click on a block opens a page with its summary, its diagram and only its routes. [author.md](author.md) holds for everything this file does not name.

## Group the routes

- **A block is one part of the change that is introduced and read by itself**: a subsystem, a layer, one topic of the task.
- **A piece of work that is such a part becomes a block.** Split it into routes that each make sense alone, such as one operation, stage or screen, with its tests and everything else it took.
- **Any other piece of work stays one route** in the block it belongs to, even when it shares files with routes of other blocks.
- **Aim for three to six blocks with two to six routes in each.** Work that stands alone, such as a sweep through old tests, may be a block of one route.
- **Blocks stand in the order of routes**: first the one that does what the task asked for, then what it broke or required, then the rest. Create the routes block by block.

## Texts and diagrams

- **Block title**: what was done in this part, two to seven words.
- **Block summary** (`--summary`): the introduction the reader needs before the routes, in one to three sentences. What was done in this part and how it works now.
- **Overview**: three to five sentences. The first says how the whole worked before and how it works now. The others say in which blocks the behaviour changes and in which the code is only moved or cleaned up.
- **Diagram of the guide**: one node for every block, with the id of the block. An edge says what one block passes to another.
- **Diagram of a block** (`--block`): when section 3 of [author.md](author.md) asks for one inside this block. Its nodes are routes of the block.

```bash
bb diff-guide create "Payment in a job" --worktree ~/work/shop --base origin/main --overview 'The checkout charged the card while the buyer waited; now it only stores the order, and a job charges the card. The behaviour changes in the checkout and in the job. In the storage of orders the code is only split into classes.'
bb diff-guide block create checkout "The order is stored without a payment" --summary 'The endpoint stores the order as `pending`, puts the payment into the queue and answers at once. The page asks for the status until the order is paid.'
bb diff-guide block create payment "The payment is moved into a job" --summary 'The job charges the card. When the bank does not answer, the queue runs the job again with the same payment key, so that the card is charged once.'
bb diff-guide block create storage "The storage of orders is split" --summary 'The queries of `OrderStore` are moved into one class for reading and one for writing.'
bb diff-guide route create pending 'Added the status `pending`' --block checkout
bb diff-guide route create polling "The page asks for the status" --block checkout
bb diff-guide node create checkout "Checkout"
bb diff-guide node create payment "Payment job"
bb diff-guide node create storage "Order storage"
bb diff-guide edge create checkout payment "order id"
bb diff-guide node create pending "Order status" --block checkout
```

## Judges

The first page gets a pair of judges of its own, in parallel with the others: they read the overview and the title and summary of every block. The first batch of routes then goes without the overview. In the briefs of section 5 these lines change:

```text
Your routes: none, your texts introduce the whole guide
Your texts: the overview; the title and the summary of every block (`blocks` in `show`), or only the ones rewritten since the last round. Judge a block title as the title of a route and a summary as an overview. Name them `block <id>/title` and `block <id>`.
```

The facts judge gets one line more: `Code: the routes of the block a text belongs to; for the overview, the routes its statements are about.`

Give the texts that failed to one fresh writer with the brief of section 4, where these lines change:

```text
Your routes: none, you rewrite texts that introduce the whole guide, by "Texts and diagrams" in <absolute path of this directory>/blocks.md
Rewrite: <each text that failed, with the words and the reason of the judge>
Commands: `bb diff-guide update --overview`, `bb diff-guide block update <block> --title --summary`
```

## Updating

- **Keep the blocks that still fit**, with their ids and their order, also when few routes are left in them.
- **A new route goes into the block it belongs to** (`route create --block`), or into a new block with a node of its own when it belongs to none.
- **A block without routes is deleted** together with its node: `block delete`, then `node delete`.
- **Correct the title, the summary and the diagram** of a block whose routes changed, and have the corrected texts judged.
- **A flat guide gets its blocks in place**: create the blocks, move every route with `route update <route> --block <block>`, delete all nodes of the guide's diagram and draw it anew from the blocks, write the overview anew. Keep the routes with their ids, texts and steps, because the read marks belong to them.
