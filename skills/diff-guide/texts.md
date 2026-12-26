# The language of a guide

Tell a colleague at the next desk what is done in this code and why. They know the task and have the diff open.

**We do X so that Y. We do X because Y.**

> Письмо отправляем через очередь, чтобы страница не ждала почтовый сервер.
>
> Корзину теперь собирает и гость, поэтому добавляем в неё колонку `guest_key`.
>
> Хозяину заказа показываем ошибку, остальным — 404.
>
> Убран второй запрос за ценой, она уже есть в заказе.
>
> Добавлен тест на пустую корзину.

- **Begin with what is done**: «добавлен», «убран», «заменён» for an edit, «запрещено», «закрыт» for a ban, «проверяем», «передаём», «показываем» for what the code does now.
- **Use only literal technical verbs for code**: «проверяет», «возвращает», «сохраняет», «удаляет», «блокирует», «передаёт», «показывает». Code, forms, lists, classes and checks never act like people: no «отказывается», «узнаёт», «отправляет пользователя», «не выдаёт секрет», «живёт», «видит», «решает».
- **State the concrete mechanism, not the task's motive.** Say what happens («Поддержке показываем ошибку, остальным — 404»), not a long restatement of why the task asked for it. Give a reason only when a non-obvious technical cause is hidden from the diff; otherwise state what was done and stop.
- **Name a new thing by its use**: «Адрес запоминаем в `lastAddress`, чтобы не спрашивать его второй раз».
- **Write a whole sentence.** «Потому что» and «поэтому» tie an edit to its cause, «чтобы» to what it gives. Keep the word that makes it easy to read: «к кнопке печати добавлена кнопка PDF», «проверка, что заказ чужой».
- **Ten to twenty words carry a text.** When a file has several edits, tell the one a reader would ask about; the diff shows the others.
- **A new thing is told as added.** The reader goes from the top down and learns about a new field, flag, setting or function from the text.
- **Claim as much as the code does**: one cleared cache is «кэш цен», not «кэш»; one guarded method is that method, not the whole file or admin panel.
- **Each text is read alone**: it names what it speaks of. Names from the code go in backticks.
