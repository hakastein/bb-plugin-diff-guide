# Updating a guide

The rules of [author.md](author.md) apply to everything you change.

1. **Read the diff again** and run `bb diff-guide show --guide <id>`. Steps have moved to the current line numbers; `edited: true` marks those whose code was edited after the step was written.
2. **Correct the split.** Delete a step without pieces: its code is gone. Put what `unplaced` prints in the route whose work it belongs to, or give it a new route. Keep the ids and the order of the routes that still fit: the person is in the middle of them.
   - **The guide has blocks, or the change has grown to need them** by section 2 of [author.md](author.md): follow "Updating" in [blocks.md](blocks.md) too.
3. **Start writers** for new routes and for routes with edited or added code, and tell each what changed there. The other routes keep their texts, unless they lack a reason or a file note.
4. **Correct the overview**, then go on with sections 5 and 6 of [author.md](author.md).
