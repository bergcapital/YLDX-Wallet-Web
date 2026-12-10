# YLDX Wallet 0.2.6+8 — проверенный Sepolia-кандидат

Это исторический срез версии 0.2.6+8. Текущие web 0.3.2 и mobile 0.2.7+9,
их отдельные ограничения и оставшиеся проверки описаны в
[WEB-EXPLORER-RELEASE.md](WEB-EXPLORER-RELEASE.md),
[BUILD-REPORT.md](BUILD-REPORT.md) и
[SELF-CUSTODY-DOSSIER.md](SELF-CUSTODY-DOSSIER.md). Датированные наблюдения о
DNS и кабинетах ниже сохраняются как история, а не текущий статус.

Срез: 18 октября 2026. **Android собран, 12/12 native runtime проверок PASS;
публичный LP-перевод получил finality. iOS device app и Simulator SDK tests
собраны; выполнение iOS XCTest пока заблокировано местом.** Это внутренний testnet-кандидат.
Publisher signing, upload, проверка и одобрение магазинами не выполнены.
Исторический [отчёт 0.2.4](BUILD-REPORT.md) сохранён. Публичная отправка ниже
относится к закреплённому native baseline 0.2.5; она не переименована в 0.2.6.

## Исправленный расчёт комиссии

Публичный тест ETH на новый адрес выявил реальный reverted receipt при старом
лимите 21 000 gas. Средства получателю не зачислены. После обновления Sepolia
создание состояния требует дополнительного газа: live estimate этого намерения
составил 207 391. Неуспешная транзакция и её production reconciliation сохранены;
повторной отправки того же намерения не выполняли.

0.2.6 запрашивает оценку точного ETH-перевода: sender, recipient, amount, chain,
nonce, type, fees и пустые calldata/accessList. Добавляется округлённый вверх
20% запас; диапазон native ETH — 21 000–300 000. В данном векторе reviewed limit
248 870. Рост оценки выше согласованного лимита блокирует продолжение перед
авторизацией, после подписи и после записи журнала. Нельзя молча увеличить
комиссию, повторить неизвестную отправку или превратить ETH-перевод в вызов
контракта. Ограничения ERC20/LP, точная RLP-проверка, consent и nonce fences
сохранены. Отказ RPC или высокая оценка остаются отказом, без fallback/retry.

Основание: [Sepolia Glamsterdam](https://blog.ethereum.org/en/2026/09/17/glamsterdam-testnet-announcement),
[EIP-2780](https://eips.ethereum.org/EIPS/eip-2780),
[EIP-8037](https://eips.ethereum.org/EIPS/eip-8037).
Комиссия оценивается публичным RPC; это не гарантия будущего исполнения.

## Что фактически проверено

| Проверка | Результат и границы |
| --- | --- |
| Flutter 0.2.6 | **254 PASS / 1 intentional default iOS skip**, analyzer clean. Моки и host-проверки не доказывают device custody. |
| Java / Swift host policy | **82 Java PASS**, **16 Swift PASS**; ещё **37 Foundation checks PASS**. Реальная iOS-компиляция учитывается отдельно. |
| 0.2.6, live ETH quote | **6/6 PASS**, 13 реальных read/estimate RPC на настроенном dRPC. Production `SepoliaTransactionRpc.context` для нового watch-only EOA вернул estimate **207 391 → reviewed gas 248 870**. Canonical/fresh header и code/nonce/balance0 получателя проверены; 6 write/sign методов отклонены до HTTP. Ключ получателя не создавался, подписи/отправки/пополнения не было. |
| Android 0.2.6, точный minified APK | **12/12 PASS**, 6 настоящих OS-auth; новая отдельная ARM64/API36 VM, page size 16384, compatibility mode OFF, radios OFF. Native CSPRNG/BIP39/import, Keystore/vault/recovery, ETH/ERC20 и новая high-gas подпись проверены в коде готового APK. Байты high-gas подписи совпали с независимыми PointyCastle и ethers. Это offline acceptance; human backup/token-review UI и физический телефон ещё не приняты. |
| Свежая публичная LP-отправка baseline 0.2.5 | **5/5 PASS_PUBLIC_FINALIZED**: настоящий Uniswap V2 LP, ровно одна native SDK подпись и один production repository broadcast; receipt/event, finality, два баланса, неизменный supply и запрет replay. Memory-only signer в точном minified APK: без сохранения vault, человеческого backup и OS-auth при этой публичной отправке. Journal port — in-memory; durable device storage этим тестом не принимается. |
| Текущая 0.2.6, публичная read-only сверка | **6/6 PASS**, 32 чтения / 0 записей: та же finalized транзакция 0.2.5, отрицательные recipient/amount/nonce/hash и write guard. Все 212 текущих mobile-файлов неизменны до/после. Новая подпись или публичная отправка 0.2.6 не заявляется. |
| Историческая публичная сверка baseline 0.2.5 | **6/6 PASS**, production Dart transport на фактически настроенном dRPC, canonical/finalized receipt, отрицательные recipient/amount/nonce/hash/write проверки. Это отдельная read-only проверка сторонней транзакции. |
| Локальная EVM baseline 0.2.5 | **9/9 PASS**, настоящие Uniswap V2 контракты и 1,25 LP; signer Anvil, LOCAL_ONLY. Переносимый стенд и полный GPL-3.0 сохранены. |

Свежая публичная транзакция:
[0x60338de4…735a1](https://sepolia.etherscan.io/tx/0x60338de402c2b1529af74c2f8e9b46119ea77940fd907dba5d594b48ee4735a1).
**1,25 UNI-V2**, pair `0x893d9fc56af3c5e201164c803fb95ae1b52b065c`, официальный
Sepolia factory `0xf62c03e08ada871a0beb309762e260a7a6a880e6`.
Receipt status 1, gasUsed 140 692, canonical block 11941420; реальный finalized
anchor 11941431. Подписанные gas/fees и все 13 полей дополнительно сверены ethers.
Получатель получил ровно 1,25 LP, supply не изменился. Использовались только
бесплатный test ETH и специально выпущенные тестовые токены без стоимости;
личные/клиентские кошельки и mainnet не использовались. Entropy/ключи не
экспортировались; public BIP39 fixtures не пополнялись. После фиксации proofs
оба временных signer-процесса и только принадлежащая тесту VM остановлены;
AVD userdata сохранены и исключены из комплекта CTO.

Официальное происхождение factory: [Uniswap deployments](https://developers.uniswap.org/docs/protocols/v2/deployments).
Сеть приложения фиксирована на `https://sepolia.drpc.org`; прежние отказы
Blockreq/PublicNode сохранены. RPC видит IP и публичные данные при согласованном
действии; seed/private keys в транспорт не передаются. Инструкции read-only
повтора: [README-LIVE-LP.md](../mobile/tool/README-LIVE-LP.md).

## Android 0.2.6+8 — готовые файлы

- `YLDX-Wallet-0.2.6-8-internal-review.apk`, 38 518 503 байта,
  SHA-256 `2204e9a05346026b4fd72e4aac2e76e1672de2b02a17f72912db385ad2d160df`.
- `YLDX-Wallet-0.2.6-8-verification-only.aab`, 36 944 357 байт,
  SHA-256 `66857958ca0c1e481c2de851b18b55af7662a2001c4bf42fe65a9c8a30aa9f52`.

`ai.yldx.wallet.review`, ARM64, min28/target36. APK `debuggable=false`, внутренний
Android Debug certificate; AAB — одноразовая verification-only подпись, её
закрытый ключ удалён. **Это не publisher-signed файлы для загрузки в магазин.**
Все 103 входа Android сохранили хеши до/после build/runtime. Dependency pins,
предыдущие исходники и артефакты 0.2.4/0.2.5 сохранены. Static audit PASS:
signatures/CRC/DEX/SDK/notices/ZIP/PT_LOAD и безопасные округлённые RELRO ranges.
Literal RELRO-end diagnostic официального `libflutter.so` сохранён как FAIL;
ELF не изменён. Фактический runtime на настоящих 16 KB — отдельное доказательство.

## iOS — текущий этап

Полный официальный **Xcode 27.1 / 27A9275 установлен**. Реальный preflight PASS:
iPhoneOS27.1 и iPhoneSimulator27.1 SDK доступны, все 225 файлов закреплённого
WalletCore 4.8.4 проверены. Пользователь завершил первичную настройку Xcode;
автоматически юридические условия не принимались. Очередь visionOS/tvOS/watchOS
и двух iOS runtime остановлена для освобождения места; iOS runtime пока отсутствует.

Компоненты Flutter для iOS скачаны из официального источника с проверкой
MD5/CRC/содержимого. Установлены и повторно пересчитаны 348 файлов / 987 306 269
байт, включая device arm64 и Simulator arm64/x86_64; закреплённые Flutter/Dart
и Android cache pins не менялись.

**Реальный unsigned iOS device build: PASS**, версия 0.2.6+8,
`ai.yldx.wallet.review`, iPhoneOS27.1, все пять native/app Mach-O arm64.
Все 212 оригинальных и скопированных mobile-файлов неизменны; пять команд
завершились exit0, их логи повторно сверены. Полный Runner.app: 165 файлов /
81 071 444 байта, bundle-manifest SHA-256
`90da65d085ffb722a8979b2a6e344982588ca2159fdd29ba81519c5f012e59d8`.
Top-level app не подписан; publisher identity/signing и upload отсутствуют.
Receipt SHA-256
`d81a217410cfdc82639068201830a6af160e38d989ee33fcad61f8ee95ff2d61`.

Изолированный runner использует отдельные source copy, DerivedData/SourcePackages
и локальные Xcode/SPM настройки; полный manifest включает Flutter/Dart payload.
Host runner controls: **18 PASS**. В существующий SDK test добавлены точные
high-gas bytes/hash и отрицательные gas-mutation/cap проверки, совпадающие с
двумя независимыми векторами. После этого сделан отдельный успешный device run2;
исходный run1 сохранён. Host Foundation/policy проверки повторены на текущих
исходниках: **37/16 PASS**, source stable.

**Четыре SDK XCTest, Simulator, Keychain и human native UI пока NOT RUN**.
Целевой runtime не установлен: после ограниченной очистки generated
cache свободно около 9,75 GB; официальный iOS26.5 arm64 требует 8 522 901 969 байт,
а меньший iOS26.0 arm64 — 7 986 028 446 байт, дополнительно нужен безопасный резерв.
Ни один не прошёл disk gate. Все исходники, App bundles, SDK и AVD/userdata сохранены.
Отдельная **generic Simulator build-for-testing: PASS**. Четыре native SDK test
скомпилированы и слинкованы для **arm64 + x86_64**; в обеих Mach-O slices проверены
символы четырёх кейсов, отсутствие default-skip fallback и константы новой
high-gas подписи. Эффективные настройки Runner/RunnerTests включают SDK и запрещают
signing. Full Simulator app: 188 файлов / 335 280 319 байт, manifest SHA-256
`e8a26cc75a8f24857ad99fa301b0fcd089146cb5ea503840544ce764d4b4454d`;
test bundle — 6 файлов, manifest
`0a7cb2a62e8b235633c245c90765f262398fe2d5603bf9d89c177594fbb7725c`.
Receipt SHA-256
`a9cb797f66ac410203c668571bb62767cfd5b6945713f24b2d58233bce6545aa`.
**Compile-only: выполнено ноль XCTest**, Simulator не создавался; runtime,
Keychain и human UI приёмка этим результатом не доказаны.

## Границы продукта и бэкенда

Это отдельный некостодиальный Sepolia-кошелёк: native custody, ручные ETH/ERC20/LP
переводы и локальный журнал. Создание/импорт/подпись не требуют серверного
аккаунта или хранилища seed; публичный RPC нужен для сетевых данных и отправки.
Browser companion подключает внешний кошелёк, собственную seed-фразу не принимает.
Аккаунты Alpha, карты, управление капиталом и общий backend экосистемы сюда не
подключены. Отсутствие server custody — выбранная граница; дополнительные
indexer/support/telemetry services требуют отдельной спецификации и privacy review.
Текущая архитектура UI → Cubit → injected repository → bounded storage/transport,
с единственной регистрацией в `mobile/lib/src/config/di.dart`, сохранена.

## Что осталось до магазинов

1. Освободить дополнительное место/использовать подходящий Xcode-host и выполнить
   четыре iOS SDK XCTest без пропусков; затем
   физические iOS/Android и полную human backup/import/recovery/token-review,
   background/lock/restart/upgrade/ambiguous-send приёмку.
2. Независимый внешний security review, проверка прав/лицензий/SBOM и устранение
   найденного. Open source scope ещё требует проверки прав, репозиторий приватный.
3. Завершить publisher accounts: Google Play registration/payment пока не
   закончены; Apple App Store Connect отдельно показывает обязательные обновлённые
   условия для Account Holder. Organization identity/D-U-N-S, территории и
   применимые требования должны соответствовать реальному оператору.
4. Настроить DNS/HTTPS для `wallet.yldx.ai`: текущая публичная проверка даёт
   NXDOMAIN, deployment не подтверждён. Верифицировать mobile privacy/support
   URLs и доступную полную policy в приложении, metadata, снимки точных сборок, financial
   и privacy declarations. Текущая web privacy описывает browser companion;
   отдельные mobile privacy/support drafts подготовлены для проверки CTO, но
   данные оператора, контакт и территории не предоставлены и не выдуманы.
   Настроить publisher signing и получить final AAB/iOS
   archive. Доступ к source не равен приёмке приглашения Makweb: write invite
   отправлен ранее, принятие ещё не подтверждено.
5. Зафиксировать production scope: текущий кандидат предназначен для внутреннего
   Sepolia-тестирования. Реальные активы/сети требуют отдельной спецификации и
   проверки; mainnet не включается автоматически ради публикации. Пройти
   необходимое тестирование TestFlight/Play и подать соответствующие описанию
   финальные версии.
   Upload, review и approval подтвердить отдельными receipts.

GitHub Actions не запускал job из-за billing/spending-limit ограничения аккаунта;
это не зелёный CI и не тестовая ошибка кода. Локальные проверки указаны отдельно.
Mainnet, approvals, swaps, NFT/rebalancing, карты и managed services не включены.
Юридической гарантии отсутствия лицензий или абсолютной гарантии безопасности нет.
Подробные неизменные proofs, исходники и воспроизводимые read-only инструменты
передаются в комплекте CTO; Git не содержит SDK binaries, ключей или AVD данных.
