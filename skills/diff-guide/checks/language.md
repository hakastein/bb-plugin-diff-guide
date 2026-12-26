# When a text of a guide passes

A guide walks a programmer through a finished change. Every text (an overview, the title and text of a route, a note about one file) says what was done to the code and, where the code does not show it, why. The reader knows the task and sees the code and the title of the route next to the text.

**A text passes when a programmer understands it from one reading and would say it to a colleague in these words.** A plain short note passes: «Добавлен тест на пустую корзину.» needs no reason. Several sentences pass when each is a step of one reason: how the old code or the browser behaves, what goes wrong with that, what was done.

A text fails when one of these is true. Quote the words that make it true.

1. **Wrong actor or anthropomorphism.** The sentence gives the action to something that does not do it, or puts a human/figurative verb on code.
   - Code, a form, a list, a class or a refusal acts like a person with a human verb: «формы отказываются менять», «код узнаёт компанию», «список узнаёт аккаунты», «отказ отправляет поддержку в раздел», «отказ не выдаёт аккаунт», «сервис живёт в…». Code uses only literal technical verbs: «проверяет», «возвращает», «сохраняет», «удаляет», «блокирует», «передаёт», «показывает».
   - A noun made of a verb acts: «скидку снимает отмена заказа», «цену определяет расчёт».
   - A nameless person does what a program does: «покупателя узнавали по телефону».
   - The file is the silent subject of a present-tense verb, or a new function is told as the actor of the edit: «Хранит валюту в куке вместо сессии», «`keepCart` запоминает корзину, а кнопка получает `disabled`».
   - A ban or a limit that the edit puts in is told as something that happens by itself: «Черновик остаётся после выхода», «Заказ не уходит без адреса».

   Correct actors: an existing function, library, browser or server with a literal technical verb; an edit without an actor («добавлено», «убрано», «запрещено», «передаётся», «ставится»); "we" («покупателю показываем цену со скидкой», «поэтому добавим поле»). A program that switches something on when a condition is met does act: «Тёмная тема включается сама после заката» passes.

2. **Has to be decoded.** The reader stops and puts the sentence together from pieces.
   - The conclusion is left to be guessed: «В поле пишет и импорт, одной даты мало» — too little for what?
   - An order without a doer in the infinitive: «Дату тут не сверять».
   - «Там», «туда», «у неё» stands for something the text has not named.
   - The object comes first and the actor last, though nothing is contrasted: «Письмо отправляет `MailQueue`, если передать ему адрес».

   Ordinary spoken shortness passes: a word left out that the title, the code or the previous words supply, a pronoun with one possible meaning, a word programmers use («хардкод», «проп»).

3. **False link.** «Поэтому», «потому что», «чтобы», «иначе» or a colon joins two statements, and the second does not follow from the first, or the reason leaves open why the edit was needed at all.
   - «Поэтому» leads from a cause to the edit made because of it. A sentence that goes from the edit to its effect is a purpose dressed up as a conclusion: «В `Session` добавлены поля валюты. Поэтому валюта в каталоге и корзине одна и та же.»
4. **Water or spelling out the task's motive.**
   - Long circumlocution that spells out the obvious motive from the task instead of stating the concrete response or mechanism: «клиент получает тот же текст, что и для несуществующей строки, и об аккаунте не узнает» where «поддержке показываем ошибку, остальным — 404» or «клиенту возвращаем ту же ошибку, что и на несуществующую строку» states the mechanism directly.
   - The element just named is explained, after a colon or between commas: «Добавлен `getTotal`: он возвращает сумму», «в `Session`, общее состояние покупателя, добавлены поля», «`isPaid` сообщает, что заказ оплачен».
   - The text defends the edit against a variant that is not in the code: «Общая сумма не подходит: в неё входит доставка», «новые параметры для этого не нужны».
   - It tells how an ordinary element works: «второй клик закрывает меню».
   - It lists several decisions side by side, one sentence each, or retells before and after («раньше было так, теперь так») where one sentence would carry the thought. More than three sentences about one route or one file are always this; an overview may be longer.
5. **No edit.** The text says what the user of the program gets, in the words of the task («Добавлена выгрузка, чтобы заказы можно было открыть в Excel»), or describes how things are arranged now, so that the reader cannot tell what was changed: «Кнопка стоит рядом с корзиной». These do tell an edit and pass: a short participle («Поле закрыто для правки»), a rule that new code sets («Бесплатная доставка — от 3000 рублей»), the cause of an edit that the title has named.

Judge the words only. Facts are checked separately, and names from the code that you do not know are no reason to fail a text. Fail a text for words that a programmer would really stumble over or laugh at; a text that could merely be a little better passes.
