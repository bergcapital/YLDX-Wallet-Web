# YLDX Wallet — Telegram Mini App preview

10 декабря 2026 года. Подготовлен отдельный web entry `web/miniapp.html` и
presentation adapter `web/telegram-app.mjs` для кандидата 0.3.4. Целевой HTTPS URL:
`https://wallet.yldx.ai/miniapp.html`. Наличие исходников и этой конфигурации не
подтверждает deployment, регистрацию, успешный запуск внутри Telegram или
соответствие правилам платформы. Результаты сборки, browser checks и публикации
фиксируются отдельно.

Текущие статусы:

- Bot binding: **NOT_CONFIGURED**; username не назначен в конфигурации.
- Main Mini App и menu button: **не настроены**.
- Реальные Telegram iOS/Android: **NOT_TESTED**.
- Telegram policy: **REVIEW_REQUIRED**.
- Договоры платформы в этой работе **не принимались**.

Машиночитаемые параметры и открытые gates находятся в
[`deploy/telegram-miniapp.json`](../deploy/telegram-miniapp.json). Там нет bot token,
credentials или вымышленного bot username.

## Что делает preview

Это публичное наблюдение адресов Ethereum, Base и Sepolia: native balance,
ограниченные token/activity rows, ручная проверка canonical Uniswap v2 LP и
состав резервов. Поиск начинается только после явного согласия и действия
пользователя. Сохраняются существующие transport/provider limits и состояния
неполных или недоступных данных.

У entry нет transfer flow, внешних crypto/action links, создания/импорта
кошелька, seed inputs, подписи, approvals, отправок, Telegram identity auth или
платежей. TON wallet connection также не реализован. Отсутствие денежных действий
само по себе не означает одобрения платформой.

Собственный adapter использует только интерфейсные возможности: `ready`,
`expand`, собственные цвета header/background, viewport/safe-area measurements
и BackButton. Back возвращает из LP/activity к Assets; он не подписывает операцию
и не подтверждает заказ. API 6.1+ проверяется перед bridge calls; safe-area поля
8.0+ используются с отдельной проверкой. При уходе удаляются listeners и
добавленные adapter measurements. `expand` увеличивает высоту, а не включает
fullscreen. Adapter не добавляет theme/profile/account storage.

Browser preview и mock Telegram API проверяют собственный интерфейс/контракт.
Они не доказывают работу настоящего клиента, BotFather binding или identity.
Для физических Telegram iOS/Android отдельно нужны launch/loading/back,
viewport/keyboard/safe areas, resume/close, отмена запросов и доступность.

## Официальный SDK: pin и граница лицензии

Официальная [документация Mini Apps](https://core.telegram.org/bots/webapps)
предлагает подключать Telegram SDK в `head` перед прикладными scripts. В entry
используется внешний `https://telegram.org/js/telegram-web-app.js?65` с
`crossorigin="anonymous"`, `referrerpolicy="no-referrer"` и точным SRI:

```text
sha384-Vfd/BDDodKSHihoWEYUp7viIzknmkv8bWNw7o3LJsq4ziOpCagWvXEZLJH5cAgh0
```

Публичный payload [официального SDK](https://telegram.org/js/telegram-web-app.js)
проверен 10 декабря в 16:02:35 UTC: 127 770 байт; SHA256
`baa788a6f686f4238db1b82ce8e76470930af7411b18b521ebb95a2c1480a267`.
Ответ содержал `Access-Control-Allow-Origin: *`. CORS/SRI headers допускают
такое подключение; это не результат runtime-проверки настоящего Telegram.

`?65` не считается доказательством неизменяемой версии. При изменении payload
integrity должен заблокировать SDK; собственная страница остаётся обычным web
preview без Telegram bridge. Нельзя снимать SRI или автоматически принимать
новый digest: требуется отдельная проверка и обновление pin.

SDK не скопирован в репозиторий и не перелицензирован. В проверенном файле не
установлена самостоятельная лицензия/grant для его redistribution. Apache-2.0
собственного adapter не распространяется на код Telegram; ссылка на официальный
script не является заявлением, что он Apache-2.0 или полностью open source.

## Privacy и будущая серверная идентичность

Наш код не читает `initData`, `initDataUnsafe` или профиль для авторизации,
не создаёт account backend и не сохраняет Telegram account/search history.
Публичный поиск не требует Telegram identity. YLDX hosting видит IP и запросы
публичных адресов; upstream data providers получают публичные запросы и IP
сервера в соответствии с согласием на странице. Результаты живут в page memory.

**У самого официального SDK другое поведение:** он разбирает launch parameters,
включая `tgWebAppData`, и сохраняет initParams в sessionStorage. Поэтому нельзя
обещать, что никакие Telegram launch/profile data вообще не попадают в клиент
или session storage. Внешняя загрузка script также обращается к telegram.org.
Настоящая граница обещания — отсутствие собственного identity/auth/profile
processing и отправки таких данных на account backend/analytics.

Если появятся клиентские accounts, linking, orders или персональные данные,
потребуется отдельный backend: проверка подлинности raw initData, срока/auth_date,
повторов, привязки к собственным sessions и правам. `initDataUnsafe` и факт
наличия SDK не служат доказательством личности. Верифицированный Telegram login
также не даёт прав подписи кошелька и не заменяет backup/recovery. Payment receipt,
банковский settlement и фактическая доставка товара сверяются отдельно.

## Правила платформы — открытый gate

[Telegram Developer Terms](https://telegram.org/tos/bot-developers) требуют
отдельного рассмотрения конечного scope. §1 связывает подключение платформы с
принятием условий оператором. §6.2 предусматривает Stars для digital goods/services
и `/paysupport`; произвольный USDT/СБП checkout для таких товаров не утверждён.
§§7.1–7.2 устанавливают TON/TON Connect; §7.3 содержит multichain-wallet исключение
для действий внутри Mini App, сохраняя ограничения внешних взаимодействий.
§7.4 отдельно ограничивает non-TON promotion и внешние ссылки. §8.3 не даёт
универсального open-source grant на все инструменты.

Нельзя объявлять существующий EVM read-only explorer автоматически соответствующим
этим правилам. Удаление внешних crypto links уменьшает scope, но не закрывает gate.
До привязки бота нужен подтверждённый оператор и review окончательных функций,
брендинга, текстов, payment model и допустимости сетей. Здесь не принимаются
условия и не делается вывод об отсутствии лицензионных обязанностей.

## Настройка оператором после policy/legal review

1. Проверить утверждённый scope, privacy/support и публичный HTTPS URL. Убедиться,
   что по нему размещены проверенные байты entry/assets, SDK pin и корректные
   ошибки. Source merge и доступность web URL ещё не означают Telegram launch.
2. В официальном `@BotFather` выбрать своего управляемого бота и настроить
   **Main Mini App** на `https://wallet.yldx.ai/miniapp.html`. В интерфейсе могут
   использоваться названия Configure Mini App / Enable Mini App. Название и media
   должны описывать фактический preview. Регистрация нового бота здесь не выполнена.
3. Для menu button использовать `/setmenubutton` либо Bot Settings → Menu Button:
   выбрать бота, указать текст кнопки и тот же HTTPS URL. Bot API также позволяет
   настройку, но в этой работе ни один API write не выполняется.
4. После назначения реального username проверить ссылку Main Mini App формата
   `https://t.me/<botusername>?startapp`. Placeholder не является рабочей ссылкой;
   username не подставляется предположением. Attachment-menu интеграция не обещана.
5. Пройти реальные iOS/Android Telegram проверки, записать версии клиентов,
   source/artifact identity, результат и ограничения. Только после этого менять
   соответствующие статусы. Не использовать реальные кошельки или личные данные
   для screenshots/evidence.

Для frontend bridge не нужен bot token. Доступ владельца нужен для BotFather;
token нельзя отправлять в этот чат, исходники, browser storage или public assets.
Документ не создаёт бота, не авторизует пользователя, не отправляет сообщения,
не принимает договоры, не выполняет финансовые операции и не публикует Mini App.
