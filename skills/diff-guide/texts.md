# The texts of a guide

The reader knows the task and reads code. Talk about the code: name the function, the setting, the attribute, the event. Any task can be solved in many ways, so say why it was done this way where the code does not show it.

## What was done, then why

**Every text says what was done, without a narrator: "Removed the hardcoded address", «Убран хардкод адреса».** The edit comes first, then the reason. Leave out "we" and "I". Name the edit itself: from "the report takes the currency from the order" the reader cannot tell whether the line is new, moved or replaced.

In Russian the edit is a short participle:

| What happened     | Template                             | Example                                                                           |
| ----------------- | ------------------------------------ | --------------------------------------------------------------------------------- |
| new code          | Добавлен X: что он делает            | «Добавлен `InvoiceMailer`: он собирает письмо и кладёт его в `MailQueue`.»        |
| removed           | Убран X из Y. Откуда значение теперь | «Убран хардкод `currency = "USD"` из `PriceFormatter`. Валюта берётся из заказа.» |
| replaced          | X заменён на Y там-то                | «`md5` заменён на `password_hash` в `UserService::register`.»                     |
| moved             | X перенесён в Y                      | «Проверка остатка перенесена в `Cart.addItem`.»                                   |
| corrected         | Исправлен X: что происходит теперь   | «Исправлена `parseDate`: дата без часового пояса читается как UTC.»               |
| a value passed on | В X передан Y                        | «В `ReportQuery` передан `companyId`.»                                            |
| a limit           | X ограничен Y                        | «Выгрузка ограничена 10 000 строк.»                                               |
| a test            | Добавлен тест: что проверяется       | «Добавлен тест: второй платёж с тем же ключом отклоняется.»                       |
| documentation     | Описан X                             | «Описаны переменные `SMTP_HOST` и `SMTP_PORT`.»                                   |

How the new code works is told in the same form: «на повторный запрос возвращается сохранённый ответ», «просроченные ссылки отбрасываются по `expires_at`». The cause is told as a plain fact, with the one who acts: «`loadOrders` делал запрос на каждую строку таблицы», «`fetch` не считает ответ 500 ошибкой».

**The check for every text: could it have been written before the code existed?** Then it retells the task.

| Says nothing about the code                                           | Tells what was done and why                                                                                        |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| "Mark the link as used, so that nobody can enter with an old letter." | "The check and the mark are joined in one `UPDATE`. With two queries, two quick clicks would both pass the check." |
| "The currency used to be here, among the constants."                  | "Removed the hardcoded `currency = "USD"` from `PriceFormatter`. The currency now comes from the order."           |
| "The same in the monthly report."                                     | "Replaced `loadOrders` with `OrderQuery` in `MonthlyReport`."                                                      |

## No questions left

The person reads a text next to the code and must not stop to ask "why is it here?", "what for?", "so is it connected or not?". Build the text so that the question does not arise:

- **The need comes before the thing.** "Added the class `GatewayThrottle`" makes one ask what it is for. First the rule it serves, then its name: «Платёжный шлюз отвечает 429, если запросы идут чаще раза в секунду. Паузу между ними держит новый класс `GatewayThrottle`.»
- **The words match the code beside them.** "The cache is connected to the repository" next to `constructor(private prices: PriceCache)` leaves one guessing. Name what is seen there: «`PriceCache` передан в конструктор `PriceRepository`. Метод `find` сначала ищет цену в нём, потом в базе.» Pick the key code that shows it.
- **The short form wins.** «`Paginator` умеет листать по курсору. В него передан `cursor` вместо номера страницы.» Anything the code beside it already shows is left out.

## A sentence that is read once

- One thought per sentence, in plain verbs: added, removed, replaced, moved, passed. Join cause and result with "so that", "because", "otherwise", "if".
- Keep the extra word that makes the sentence easier; ten easy words are shorter to read than five dense ones.
- Put names from the code in backticks; the page shows them as code. Say what a function does the first time you name it.
- A number or an observation goes in only as it stands in its source.
- Leave out praise and general virtues: "cleaner", "more convenient", "for consistency" name no decision.
