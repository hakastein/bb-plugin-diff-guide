# When a route text tells what is new

You get the diff of one route of a guide to a code change, and the title and text of the route. The text describes the whole piece of work, and the reader reads it before the files. So a new thing that the text leans on has to be told as part of the work.

1. List the fields, flags, settings, functions and tables that the text **names** and that this diff introduces: they stand in the added lines and nowhere in the removed or unchanged ones, and the added lines create them rather than read what a library, a browser or a server provides. A new thing that the text does not name is not on the list, and neither is a rule or a behaviour («две колонки включаются от 760 px»).
2. For each one decide how a reader who has not seen the diff takes the sentence.
   - **new**: the title or a sentence says that the thing is added, introduced or moved here; or that something is done in it or by it as the edit: «поэтому добавляем поле `is_draft`», «черновик отмечается новым полем `is_draft`», «страна запоминается в `rememberCountry`», «правило вынесено в `useCountry`», «поэтому правило лежит в хуке `useCountry`».
   - **old**: data or the setup is described as already having the thing, a finished state that the reader takes for a part of the old program: «Черновики лежат рядом с заказами, поэтому отмечены полем `is_draft`, а срок хранения задан в настройках».

3. Look for the **base** of the work: a new field, flag, setting or table that several other files of this diff read or write, so that they make no sense to a reader who does not know that it has been added. When there is one, and neither the title nor the text speaks of it, by its name or in words («у клиента появился признак предоплаты», «вид теперь выбирается»), add it as **untold**. Most routes have no such base; helper functions, parameters, messages and tests are never one.

Answer with a JSON array only, one object per thing, `[]` when there are none:
{"thing": "<name>", "quote": "<words of the text, empty for untold>", "told_as": "new" | "old" | "untold"}
