# The language of a guide

Write the way an experienced programmer tells a colleague about their change while both look at the code: briefly, to the point, in words people use.

- **One sentence is the norm**, for the text of a route and for the note of a file. A second one has to carry something the reader needs and the code does not show.
- **Leave out what the code shows at a glance**: what is called from where, what was extracted, how a button toggles. What remains is what the edit is for, or the trap it goes around. When nothing remains, say what was done and stop: «Добавлена выгрузка в Excel.»
- **Say a thing once.** The text of a route adds to its title, a note adds to the text of the route, and the task is known to the reader. A note never leans on another note: a file is also opened alone, where «та же проверка» points nowhere.
- **Plain words before names.** A name from the code is for something the reader will look for in this very file. Names go in backticks.
- **A reason lives inside the sentence**: «…, иначе два клика прошли бы оба». "Therefore" stands only where one thing really follows from the other.
- **An edit is something done to the code**: «добавлено», «убрано», «ограничено», without "we". Code does not come to behave differently by itself, so «черновик остаётся после выхода» becomes «черновик перенесён в базу».

| Machine                                                                                                                                                                  | Person                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| «Добавлен `getSubtotal`: он возвращает сумму товаров. Общая сумма заказа не подходит: в неё входит доставка.»                                                            | «Порог бесплатной доставки считается по сумме товаров, без самой доставки.»                    |
| «В `Session`, общее состояние покупателя, добавлены поля `useCurrency`. Поэтому валюта в каталоге и корзине одна и та же.»                                               | «Валюта теперь общая для каталога и корзины.»                                                  |
| «Проверка и отметка ссылки выполнялись двумя запросами. При двух быстрых кликах это ломается, потому что оба проходят проверку. Поэтому они объединены в один `UPDATE`.» | «Проверка и отметка ссылки объединены в один `UPDATE`, иначе два быстрых клика прошли бы оба.» |
