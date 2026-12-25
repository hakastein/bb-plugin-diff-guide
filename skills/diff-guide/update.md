# Updating a guide

The code changed after the guide was written, or the user asked for a different split. You are the author ([author.md](author.md)); its rules apply to everything you change.

1. **Read the diff again** and run `bb diff-guide show --guide <id>`. Steps have moved to the current line numbers; `edited: true` marks those whose code was edited after the step was written.
2. **Correct the split.** Delete a step without pieces: its code is gone. Put what `unplaced` prints in the route whose work it belongs to, or give it a new route. Keep the ids and the order of the routes that still fit: the person is in the middle of them.
3. **Start writers** for new routes and for routes with edited or added code, and tell each what changed there. Routes with unchanged code keep their texts, unless they lack a reason or a file note.
4. **Correct the overview**, then go on with sections 5 and 6 of [author.md](author.md). The person's open tab offers to update.
