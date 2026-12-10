# YLDX Wallet — отчёт о сборке 0.2.4+6

Срез доказательств: **18 октября 2026 года**. Это приватный кандидат для аудита
и внутренней проверки Sepolia. Android APK собран; iOS-приложение ещё не
скомпилировано. Подпись издателя, загрузка в магазины и одобрение магазинами
не установлены. Наличие исходников или успешных host-тестов этого не заменяет.

## Подтверждённые проверки

| Проверка | Результат | Граница доказательства |
| --- | --- | --- |
| Flutter/Dart | **227 PASS, 1 intentional skip**, analyzer clean | Проверки исходников, логики и Flutter UI на host. Пропуск относится к отключённому по умолчанию iOS native candidate. |
| iOS Dart channel | **15 PASS** | Mock-ответы канала; не запуск Swift, UIKit, Keychain или WalletCore на iOS. |
| Web Node | **128 PASS, 0 skip** | Синтетические EIP-1193 providers; без настоящего кошелька, RPC и отправки. Независимый повторный прогон подтвердил неизменность проверенных файлов. |
| Java policy | **52 PASS** | Реальная production-политика admission/RLP на host; не Android vault/UI/authentication. |
| Android JNI | **10 PASS** | Закреплённый WalletCore и production policy/signer в отдельной неминифицированной тестовой VM: ARM64, API 36, страницы 16384 байта, offline. Не приёмка установленного minified APK. |
| Swift policy | **14 PASS** | Общий Foundation-модуль на macOS. |
| Shared Foundation | **37 PASS** | Host-проверки; не сборка iOS-приложения и не выполнение iOS SDK. |

В финальном Dart-прогоне неизменными остались 75 хешей Dart/ARB/test/dependency
файлов. Текущий исходный срез сверён с этим доказательством и с привязкой Node
проверок. Все 103 зафиксированных входа Android-сборки также сохранили
SHA-256 после финального runtime-прогона. Найденные при peer review
противоречивые receipt/finality ответы и подстановка старого web-хеша из уже наблюдавшегося блока исправлены; добавлены
отрицательные проверки. Это ограниченный review, а не независимый полный аудит.

Манифест содержит 242 исходных файла, включая 207 mobile-файлов, без самого
манифеста. Проверка отдельной копии исходников прошла; изменение README и
подмена родительского каталога symlink были отклонены. Пакет CTO дополнительно
проверяет точный состав и байты архива выбранного merge-коммита.

## Точные Android-артефакты

Файлы сохранены в каталоге release workspace
`outputs/YLDX-Wallet-0.2.4-6-review/`, вне исходников репозитория.

- **YLDX-Wallet-0.2.4-6-internal-review.apk** — 38 518 503 байта.
  Minified release-код с внутренней debug-подписью для проверки; не подпись
  издателя и не артефакт публикации в Google Play.
  SHA-256: `a696d88680aef554369b99ca51225adcccf14fd53f41646b6c31e24166720355`.
- **YLDX-Wallet-0.2.4-6-verification-only.aab** — 36 944 035 байт.
  Verification-only подпись; не publisher-сборка для отправки в магазин.
  SHA-256: `301f19672a3455e0c03d68f8e7a53eb85b60f086d133bbaad2fe80e97e79196d`.

Оба файла: `ai.yldx.wallet.review`, версия `0.2.4`, build `6`, ARM64,
minSdk **28**, targetSdk **36**. APK недоступен для отладки (`debuggable=false`).
Объявленный минимум API 28 не доказывает runtime-совместимость со всеми
устройствами/API: приведённый выше JNI-прогон выполнен только на API 36.

**Стандартный статический audit — PASS:** ZIP CRC, объявленные подписи,
идентичность закреплённого SDK после штатного NDK stripping, notices,
исключение тестового runner/известных fixture DEX, PT_LOAD alignment,
16 KiB ZIP alignment APK и требуемая настройка AAB. Проверка округлённых
RELRO-диапазонов также PASS: они не захватывают посторонние writable PT_LOAD bytes.

**Дополнительная literal RELRO diagnostic — FAIL:** у официального
`libflutter.so` конец GNU_RELRO не кратен 16384 (остаток 12288). Результат
сохранён отдельно; Flutter ELF не патчили. Этот дополнительный диагностический
критерий не переименован в PASS и не отменяет отдельно перечисленные успешные
проверки. Статический audit не доказывает полную runtime-совместимость с 16 KiB.

[Официальный критерий Android](https://developer.android.com/guide/practices/page-sizes)
допускает ненулевой остаток конца GNU_RELRO, если RELRO занимает свой LOAD и
округлённая read-only защита не перекрывает посторонние writable данные. Поэтому
range-overlap PASS и отдельный literal diagnostic FAIL описывают разные проверки;
последний сам по себе не устанавливает несовместимость с 16 KiB. Актуальная
страница указывает 1 февраля 2027 как срок блокировки несовместимых обновлений,
но совместимость конкретного приложения всё равно требует runtime-проверки.

## Minified Android runtime

**PASS — 11/11 групп на точном minified APK**, 6 настоящих системных
подтверждений. Новая отдельная VM `emulator-5598`, ARM64/API 36,
страницы 16384 байта, режим 16 KB app compatibility отключён, сеть отключена.
Хеш установленного APK совпадает с указанным выше.

Выполнены BIP39 restore и отрицательные проверки фразы, CSPRNG 24-word
roundtrip, атомарное сохранение и чтение настоящего Android Keystore после
OS authentication, отказ после истечения разрешения, точные подписи ETH и
ERC20/LP и проверки подмены данных. Пройдены authenticated replacement,
реальный Flutter → защищённое native recovery UI → проверка публичного адреса
→ системная аутентификация → запись для файлов 0 и 8193 байта, сохранность
повреждения при отмене/неверной фразе, ограничение размера и отказ при смене
идентичности файла.

Это приёмка перечисленного внутреннего scope на одном эмуляторе. Полная
человеческая проверка нового backup и native token review UI не выполнена;
физические устройства, остальные версии Android, upgrade/lifecycle и
публичный token/LP перевод остаются отдельными gates.

Финальные доказательства: `work/wallet-token-release-runtime-retry10/evidence.json`,
`aggregate.json` и `instrumentation.log`; SHA-256 evidence: `5bb0c6e6dc616560093a3eebbd27470e4ad29c068af1e3db3af19dea56e948a6`.
Внешний стенд: `work/wallet-token-release-acceptance-inputready-retry/`.
Сохранены все предыдущие диагностические FAIL: ранние — при работе System UI,
поздние — при наблюдении прокрутки и переходов UI. Менялись только ожидания и
публичная прокрутка внешнего стенда; причины всех отдельных прошлых ошибок
по этим данным не установлены. Приложение, APK/AAB, native SDK и защитные
проверки не менялись. Ни один прошлый FAIL не переименован в PASS. Ни один public fixture не пополнялся и не отправлял
транзакции.

## Scope и внешние ограничения

Поддерживаемый контракт — **только Sepolia 11155111**: ручной review нативного
ETH либо стандартного ERC20/LP transfer с точными целыми base units,
фиксированным `a9059cbb` calldata и нулевым ETH value для token-вызова.
Название, decimals и LP-классификация — непроверенные пользовательские метаданные.
LP-перевод не означает погашение LP или вывод ликвидности.

Нет mainnet, approvals, произвольного calldata, NFT, swaps или автоматического
rebalancing. Публичная token/LP транзакция для этого этапа не отправлялась;
offline-подпись и хеш не являются доказательством публичного receipt/зачисления.
Публичные fixtures **никогда не пополнять**. Эмитент карт, инвестиционные модули
и backend-сессии не входят в этот самостоятельный продукт.

- Полного Xcode и iPhoneOS/Simulator SDK на текущем host нет. UIKit, iOS Keychain
  и iOS WalletCore не скомпилированы/не выполнены. Четыре будущих native iOS
  XCTest остаются **NOT RUN**; 14+37 Swift host-проверок этого не меняют.
- Последний сохранённый DNS-запрос `wallet.yldx.ai` от 2026-10-18 вернул
  **NXDOMAIN**. Живое развёртывание сайта этим этапом не установлено.
- Приглашение Makweb остаётся **pending**; завершённый внешний аудит не заявлен.
- Последняя проверка GitHub Actions выявила блокировку billing аккаунта.
  Успешный удалённый CI-run для этого среза не заявлен.

## Что остаётся до магазинов

1. Провести на физических Android-устройствах человеческую приёмку
   backup/import/recovery, системной аутентификации,
   точного token review, блокировки и lifecycle на новых тестовых профилях.
   Не расширять результаты одного emulator API 36 на весь парк устройств.
2. На совместимом полном Xcode собрать iOS simulator/device с реальным SDK и
   обеими native/Dart gates, выполнить все четыре SDK XCTest без пропусков,
   затем проверить iOS Keychain, authentication, backup/recovery и signing на
   устройстве. После этого — подписанный archive/export и TestFlight. Для
   загрузки нужен **iOS/iPadOS 26 SDK или новее**: требование действует с
   28 апреля 2026 по [Apple SDK minimum requirements](https://developer.apple.com/news/?id=ueeok6yw).
   В реальном archive проверить privacy manifests,
   [required-reason API](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api)
   и применимые [binary SDK signatures](https://developer.apple.com/support/third-party-SDK-requirements/).
3. Подтвердить publisher identity, права на финальный application ID и внешнее
   управление signing credentials. Для wallet **оба магазина требуют Organization
   account**: [Apple §3.1.5(i)](https://developer.apple.com/app-store/review/guidelines/#cryptocurrencies)
   и [Google account types](https://support.google.com/googleplay/android-developer/answer/13634885?hl=en).
   Текущие проверочные подписи не заменяют App Store signing, утверждённый upload
   key и [Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756?hl=en).
   Android target 36 соответствует
   [действующему минимуму для новых приложений и обновлений](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en).
4. Завершить независимый security review, compiled-component SBOM/notices и
   проверку прав на распространение восстановленных mobile-исходников. Утвердить
   оператором правдивый noncustodial scope и территории; отсутствие карт само по
   себе не является юридическим разрешением на любой вид услуг.
   Google [исключает noncustodial wallets из специальной wallet policy](https://support.google.com/googleplay/android-developer/answer/16329703?hl=en),
   но это не юридическая гарантия и не освобождение от остальных деклараций.
5. Подготовить работающие privacy/support URLs, store privacy/Data Safety,
   screenshots, описание и инструкции ревьюеру, соответствующие реальному
   Sepolia scope. В Google Play заполнить
   [Financial features declaration](https://support.google.com/googleplay/android-developer/answer/13849271?hl=en),
   включая closed/open testing и production. Указать действительную функцию
   cryptocurrency wallet; не выбирать «no financial features» из-за self-custody.
   [App Privacy](https://developer.apple.com/app-store/app-privacy-details/) и
   [Data Safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en-GB)
   должны учитывать фактические SDK/RPC data flows; отсутствие analytics/backend
   не доказывает отсутствие сбора данных. Только exclusively internal Play track
   освобождён от формы Data Safety. Не заявлять отсутствующие функции и не
   скрывать их только на время review.
6. Выбрать корректный маршрут тестового выпуска: Apple направляет beta-версии в
   [TestFlight (§2.2)](https://developer.apple.com/app-store/review/guidelines/#beta-testing).
   Пригодность законченного Sepolia-only продукта для публичного каталога —
   отдельный вопрос review, а не обещанный результат этого тестового кандидата.
   Не расширять mainnet scope ради этого. Правило Play
   [12 testers/14 дней для новых personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)
   не является автоматическим gate для требуемого Organization account.
7. Выполнить publisher-сборку, повторную проверку точных подписанных артефактов
   и разрешённую загрузку. Сохранить отдельные receipts загрузки, review и
   одобрения. Ни один из этих этапов не следует из локального PASS.

## Локальные доказательства

Ниже — имена файлов в сохранённом release workspace; эти внешние JSON/logs
не подразумеваются частью Git checkout и не содержат publisher credentials:

- `work/wallet-token-dart-release-proof.json` и связанные финальные Dart/analyzer/channel logs.
- `work/token-transfer-web-final-verification.json`;
  `work/logs/token-transfer-web-independent-review-final.log`.
- `work/token-transfer-independent-review.json` и `work/token-transfer-web-review-controls.json`.
- `work/new-native-token-vectors/java-host-final/evidence.json`.
- `work/new-native-token-vectors/android-runtime-evidence.json`.
- `work/new-native-token-vectors/swift-host-final-pass/evidence.json`.
- `work/wallet-token-android-artifact-audit-final.json`.
- `work/wallet-token-domain-dns.txt`.
- `work/wallet-token-manifest-verification.json`.

Команды воспроизведения и точные границы source/build/runtime описаны в
[MOBILE-RELEASE.md](MOBILE-RELEASE.md) и
[TOKEN-TRANSFER-CONTRACT.md](TOKEN-TRANSFER-CONTRACT.md).
