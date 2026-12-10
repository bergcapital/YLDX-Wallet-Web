// SPDX-License-Identifier: Apache-2.0
import {mountAppVpn} from './app-vpn-view.mjs';
// Native public product overviews. No customer accounts, tenant/client books,
// credentials, embedded platforms, requests, wallet authority or financial I/O.
const freeze=value=>{
  if(value&&typeof value==='object'){for(const item of Object.values(value))freeze(item);Object.freeze(value);}
  return value;
};
const text=(ru,en)=>({ru,en});
const PRODUCTS=[
  {id:'alpha',name:'Alpha Platform',url:'https://alpha.yldx.ai/',art:'mage',
    tagline:text('Ваш вход в экосистему Alpha.','Your entry to the Alpha ecosystem.'),
    intro:text('Познакомьтесь с Alpha внутри Wallet. Личный кабинет и его данные остаются в существующей платформе.','Explore Alpha inside Wallet. Your account and its data remain in the existing platform.'),
    features:[
      {title:text('Платформа','Platform'),body:text('Обзор направлений и возможностей Alpha в одном месте.','An overview of Alpha products and capabilities in one place.')},
      {title:text('Ваш кабинет','Your account'),body:text('Переход к существующему кабинету Alpha без повторной регистрации здесь.','Continue to the existing Alpha account without creating another one here.')},
      {title:text('Проверяемые данные','Traceable data'),body:text('Баланс, история и статусы должны поступать из подтверждённого источника кабинета.','Balances, history and statuses must come from the verified account source.')},
    ],
    capabilities:text(['Изучить направления Alpha.','Посмотреть требования к встроенному кабинету.','Открыть полную платформу отдельным действием.'],['Explore the Alpha product range.','Review requirements for an embedded account.','Open the full platform with an explicit action.']),
    boundary:text('У Alpha уже есть своя клиентская книга. Этот экран не создаёт новую книгу, не переносит клиентов и не отображает неподтверждённые балансы.','Alpha already has its own client book. This screen does not create another book, move clients or display unverified balances.'),
    requirements:text(['Авторизация существующего аккаунта Alpha.','Разрешённый API чтения баланса, истории и статусов.','Привязка ответа к текущему клиенту и актуальность данных.','Отдельная проверка прав до любых операций.'],['Authorization of the existing Alpha account.','An approved read API for balances, history and statuses.','Responses bound to the current client, with freshness.','A separate permission check before any operation.']),
  },
  {id:'white-label',name:'White Label',url:'https://defiguru.ai/white-label',art:'white-label',
    tagline:text('Ваша платформа. Ваш бренд.','Your platform. Your brand.'),
    intro:text('Обзор решения DeFiGuru для собственной платформы. Настройка бренда и клиентский кабинет — разные части подключения.','Explore DeFiGuru for your own platform. Brand setup and a customer account are separate parts of onboarding.'),
    features:[
      {title:text('Свой бренд','Your brand'),body:text('Единый визуальный язык и публичные страницы продукта.','A coherent visual identity and public product pages.')},
      {title:text('Модули','Modules'),body:text('Направления и сервисы выбираются с отдельными условиями подключения.','Product areas and services have their own integration requirements.')},
      {title:text('Границы доступа','Access boundaries'),body:text('Клиенты, права и финансовые данные принадлежат конкретной платформе.','Clients, permissions and financial records belong to a specific platform.')},
    ],
    capabilities:text(['Изучить состав решения и направления.','Разобрать требования к бренду и доступам.','Перейти на полную страницу White Label.'],['Explore solution modules and product areas.','Review brand and access requirements.','Continue to the full White Label page.']),
    boundary:text('Общий интерфейс не объединяет клиентов разных брендов. Отдельные tenant, клиентская книга, кошельки и финансовые привязки сохраняют свои границы; здесь не создаётся копия кабинета.','A shared interface does not merge clients across brands. Tenant, client book, wallets and financial bindings keep their boundaries; no account copy is created here.'),
    requirements:text(['Подтверждённая платформа и её оператор.','Авторизация с отдельной областью доступа tenant.','API только своей клиентской книги и проверка прав.','Согласованные сервисы, условия и приёмка подключения.'],['A confirmed platform and its operator.','Authorization with a separate tenant scope.','Access only to its own client book, with permission checks.','Agreed services, terms and integration acceptance.']),
  },
  {id:'trading',name:'Trading',url:'https://defiguru.ai/departments/trading',art:'trading',
    tagline:text('Терминал стратегий и исследований.','A workspace for strategies and research.'),
    intro:text('Изучите направление Trading. Этот экран — обзор продукта, а не торговый счёт или разрешение на сделку.','Explore Trading. This screen is a product overview, not a trading account or permission to place a trade.'),
    features:[
      {title:text('Рынки и стратегии','Markets and strategies'),body:text('Назначение терминала и направления исследований.','The terminal’s purpose and research areas.')},
      {title:text('Статус источника','Source status'),body:text('Данные требуют времени наблюдения и явного режима работы.','Data needs an observation timestamp and an explicit operating mode.')},
      {title:text('Отдельный результат','Separate results'),body:text('Модель, торговый счёт и личный результат клиента не смешиваются.','Models, trading accounts and a client’s own results remain separate.')},
    ],
    capabilities:text(['Посмотреть назначение торгового направления.','Разобрать требования к данным и правам.','Открыть полный терминал на платформе.'],['Explore the trading product’s purpose.','Review data and permission requirements.','Open the full terminal on the platform.']),
    boundary:text('В Wallet не передаются торговые ключи и не открываются позиции. Результат модели или другого счёта не становится вашей доходностью.','Wallet does not receive trading keys or open positions. A model or another account’s result is not your return.'),
    requirements:text(['Разрешённый API рыночных и публичных данных.','Явные режим, источник и время наблюдения.','Отдельная авторизация для конкретного счёта.','Проверка полномочий перед любым будущим исполнением.'],['An approved market/public-data API.','Explicit mode, source and observation time.','Separate authorization for the specific account.','Authority checks before any future execution.']),
  },
  {id:'prediction',name:'Prediction Market',url:'https://defiguru.ai/departments/prediction',art:'prediction',
    tagline:text('События. Вероятности. Контекст.','Events. Probabilities. Context.'),
    intro:text('Обзор направления рынков событий. Здесь можно изучить возможности и требования к подключению кабинета.','Explore the event-markets product and the requirements for an embedded account.'),
    features:[
      {title:text('Рынки событий','Event markets'),body:text('События и условия определения их исхода.','Events and the rules used to resolve their outcomes.')},
      {title:text('Контекст данных','Data context'),body:text('Источник, ограничения и актуальность наблюдений.','Observation sources, limitations and freshness.')},
      {title:text('Свой кабинет','Your account'),body:text('Позиции и история требуют отдельной подтверждённой сессии.','Positions and history require a separate verified session.')},
    ],
    capabilities:text(['Изучить структуру направления.','Проверить, что нужно для данных и аккаунта.','Перейти в полную платформу отдельным действием.'],['Explore the product structure.','Review data and account requirements.','Open the full platform with an explicit action.']),
    boundary:text('Ставки, ордера и позиции здесь не создаются. Публичный обзор не подтверждает доступность рынка для конкретного пользователя или страны.','This screen creates no wagers, orders or positions. A public overview does not establish market eligibility for a particular user or country.'),
    requirements:text(['Разрешённый каталог рынков и их правил.','Источник исходов и актуальность данных.','Проверенная доступность для страны и пользователя.','Отдельные аккаунт, права и подтверждение операций.'],['An approved market catalogue and rules.','Outcome sources and data freshness.','Verified country and user eligibility.','Separate account permissions and operation approval.']),
  },
  {id:'terrasim',name:'TerraSim',url:'https://yldx.ai/terravault',art:'terrasim',
    tagline:text('Мир реальных активов.','A world of real assets.'),
    intro:text('Познакомьтесь с TerraSim и направлением реальных активов. Личные документы и финансовые данные здесь не запрашиваются.','Explore TerraSim and its real-asset product area. This screen does not request personal documents or financial data.'),
    features:[
      {title:text('Объекты и проекты','Assets and projects'),body:text('Назначение продукта и информация о направлениях.','The product’s purpose and project information.')},
      {title:text('Методология','Methodology'),body:text('Источник оценки, ограничения модели и сроки данных.','Valuation sources, model limitations and data dates.')},
      {title:text('Проверка статусов','Status verification'),body:text('Права на актив и подтверждённые операции проверяются отдельно.','Asset rights and confirmed operations are verified separately.')},
    ],
    capabilities:text(['Изучить назначение TerraSim.','Разобрать условия подключения данных.','Открыть полную страницу проекта.'],['Explore TerraSim’s purpose.','Review data-integration requirements.','Open the full project page.']),
    boundary:text('Этот экран не присваивает активы и не обещает доходность. Оценка, модель, право собственности и подтверждённая выплата — разные факты.','This screen assigns no assets and promises no return. Valuation, model results, ownership and confirmed payouts are separate facts.'),
    requirements:text(['Подтверждённый оператор и описание продукта.','API каталога с датой и источником оценки.','Отдельная авторизация личного кабинета.','Проверенные документы, права и статусы операций.'],['A confirmed operator and product description.','A catalogue API with valuation dates and sources.','Separate customer-account authorization.','Verified documents, rights and operation statuses.']),
  },
];
const PRODUCT_LOCALIZATIONS=freeze({
  "it": [
    {
      "tagline": "Il tuo accesso all’ecosistema Alpha.",
      "intro": "Esplora Alpha all’interno di Wallet. Il tuo account e i suoi dati restano nella piattaforma esistente.",
      "features": [
        [
          "Piattaforma",
          "Una panoramica dei prodotti e delle funzionalità Alpha in un unico posto."
        ],
        [
          "Il tuo account",
          "Continua nell’account Alpha esistente senza crearne un altro qui."
        ],
        [
          "Dati verificabili",
          "Saldi, cronologia e stati devono provenire dalla fonte verificata dell’account."
        ]
      ],
      "capabilities": [
        "Esplora i prodotti Alpha.",
        "Esamina i requisiti per un account integrato.",
        "Apri la piattaforma completa con un’azione esplicita."
      ],
      "boundary": "Alpha ha già un proprio registro clienti. Questa schermata non ne crea un altro, non trasferisce clienti e non mostra saldi non verificati.",
      "requirements": [
        "Autorizzazione dell’account Alpha esistente.",
        "Un’API di lettura approvata per saldi, cronologia e stati.",
        "Risposte associate al cliente corrente e dati aggiornati.",
        "Verifica separata dei permessi prima di qualsiasi operazione."
      ]
    },
    {
      "tagline": "La tua piattaforma. Il tuo marchio.",
      "intro": "Esplora DeFiGuru per la tua piattaforma. Configurazione del marchio e account cliente sono parti distinte dell’attivazione.",
      "features": [
        [
          "Il tuo marchio",
          "Un’identità visiva coerente e pagine pubbliche del prodotto."
        ],
        [
          "Moduli",
          "Aree di prodotto e servizi hanno requisiti di integrazione specifici."
        ],
        [
          "Limiti di accesso",
          "Clienti, permessi e dati finanziari appartengono a una piattaforma specifica."
        ]
      ],
      "capabilities": [
        "Esplora i moduli e le aree della soluzione.",
        "Esamina i requisiti del marchio e degli accessi.",
        "Continua nella pagina completa White Label."
      ],
      "boundary": "Un’interfaccia condivisa non unisce clienti di marchi diversi. Tenant, registro clienti, wallet e collegamenti finanziari mantengono i propri confini; qui non viene creata una copia dell’account.",
      "requirements": [
        "Una piattaforma e un operatore confermati.",
        "Autorizzazione con un ambito tenant separato.",
        "Accesso solo al proprio registro clienti, con verifica dei permessi.",
        "Servizi, condizioni e accettazione dell’integrazione concordati."
      ]
    },
    {
      "tagline": "Uno spazio per strategie e ricerca.",
      "intro": "Esplora Trading. Questa schermata è una panoramica del prodotto, non un conto di trading o un’autorizzazione a negoziare.",
      "features": [
        [
          "Mercati e strategie",
          "Finalità del terminale e aree di ricerca."
        ],
        [
          "Stato della fonte",
          "I dati richiedono data di osservazione e modalità operativa esplicita."
        ],
        [
          "Risultati separati",
          "Modelli, conti di trading e risultati personali del cliente restano separati."
        ]
      ],
      "capabilities": [
        "Esplora la finalità del prodotto Trading.",
        "Esamina i requisiti di dati e permessi.",
        "Apri il terminale completo sulla piattaforma."
      ],
      "boundary": "Wallet non riceve chiavi di trading e non apre posizioni. Il risultato di un modello o di un altro conto non è il tuo rendimento.",
      "requirements": [
        "Un’API approvata per dati di mercato e pubblici.",
        "Modalità, fonte e data di osservazione esplicite.",
        "Autorizzazione separata per il conto specifico.",
        "Verifica dei poteri prima di qualsiasi esecuzione futura."
      ]
    },
    {
      "tagline": "Eventi. Probabilità. Contesto.",
      "intro": "Esplora i mercati sugli eventi e i requisiti per un account integrato.",
      "features": [
        [
          "Mercati sugli eventi",
          "Eventi e regole per determinarne gli esiti."
        ],
        [
          "Contesto dei dati",
          "Fonti delle osservazioni, limitazioni e aggiornamento."
        ],
        [
          "Il tuo account",
          "Posizioni e cronologia richiedono una sessione verificata separata."
        ]
      ],
      "capabilities": [
        "Esplora la struttura del prodotto.",
        "Esamina i requisiti di dati e account.",
        "Apri la piattaforma completa con un’azione esplicita."
      ],
      "boundary": "Questa schermata non crea scommesse, ordini o posizioni. Una panoramica pubblica non conferma l’accesso al mercato per uno specifico utente o paese.",
      "requirements": [
        "Un catalogo approvato di mercati e regole.",
        "Fonti degli esiti e aggiornamento dei dati.",
        "Idoneità del paese e dell’utente verificata.",
        "Permessi dell’account e approvazione delle operazioni separati."
      ]
    },
    {
      "tagline": "Un mondo di beni reali.",
      "intro": "Esplora TerraSim e la sua area di beni reali. Questa schermata non richiede documenti personali o dati finanziari.",
      "features": [
        [
          "Beni e progetti",
          "Finalità del prodotto e informazioni sui progetti."
        ],
        [
          "Metodologia",
          "Fonti delle valutazioni, limiti dei modelli e date dei dati."
        ],
        [
          "Verifica degli stati",
          "Diritti sui beni e operazioni confermate sono verificati separatamente."
        ]
      ],
      "capabilities": [
        "Esplora la finalità di TerraSim.",
        "Esamina i requisiti di integrazione dei dati.",
        "Apri la pagina completa del progetto."
      ],
      "boundary": "Questa schermata non assegna beni e non promette rendimenti. Valutazione, risultati dei modelli, proprietà e pagamenti confermati sono fatti distinti.",
      "requirements": [
        "Un operatore e una descrizione del prodotto confermati.",
        "Un’API del catalogo con date e fonti delle valutazioni.",
        "Autorizzazione separata dell’account cliente.",
        "Documenti, diritti e stati delle operazioni verificati."
      ]
    }
  ],
  "es": [
    {
      "tagline": "Tu acceso al ecosistema Alpha.",
      "intro": "Explora Alpha dentro de Wallet. Tu cuenta y sus datos permanecen en la plataforma existente.",
      "features": [
        [
          "Plataforma",
          "Una visión de los productos y funciones de Alpha en un solo lugar."
        ],
        [
          "Tu cuenta",
          "Continúa en tu cuenta Alpha existente sin crear otra aquí."
        ],
        [
          "Datos verificables",
          "Los saldos, el historial y los estados deben proceder de la fuente verificada de la cuenta."
        ]
      ],
      "capabilities": [
        "Explora los productos de Alpha.",
        "Revisa los requisitos de una cuenta integrada.",
        "Abre la plataforma completa mediante una acción explícita."
      ],
      "boundary": "Alpha ya tiene su propio registro de clientes. Esta pantalla no crea otro registro, no traslada clientes ni muestra saldos sin verificar.",
      "requirements": [
        "Autorización de la cuenta Alpha existente.",
        "Una API de lectura aprobada para saldos, historial y estados.",
        "Respuestas vinculadas al cliente actual y datos vigentes.",
        "Comprobación independiente de permisos antes de cualquier operación."
      ]
    },
    {
      "tagline": "Tu plataforma. Tu marca.",
      "intro": "Explora DeFiGuru para tu propia plataforma. La configuración de marca y la cuenta del cliente son partes separadas de la incorporación.",
      "features": [
        [
          "Tu marca",
          "Una identidad visual coherente y páginas públicas del producto."
        ],
        [
          "Módulos",
          "Las áreas de producto y servicios tienen requisitos de integración propios."
        ],
        [
          "Límites de acceso",
          "Los clientes, permisos y registros financieros pertenecen a una plataforma específica."
        ]
      ],
      "capabilities": [
        "Explora los módulos y áreas de la solución.",
        "Revisa los requisitos de marca y acceso.",
        "Continúa a la página completa de White Label."
      ],
      "boundary": "Una interfaz compartida no une clientes de marcas distintas. El tenant, el registro de clientes, los monederos y los vínculos financieros conservan sus límites; aquí no se crea una copia de la cuenta.",
      "requirements": [
        "Una plataforma y su operador confirmados.",
        "Autorización con un ámbito tenant separado.",
        "Acceso solo al registro propio de clientes, con comprobación de permisos.",
        "Servicios, condiciones y aceptación de integración acordados."
      ]
    },
    {
      "tagline": "Un espacio para estrategias e investigación.",
      "intro": "Explora Trading. Esta pantalla es una visión del producto, no una cuenta de trading ni un permiso para operar.",
      "features": [
        [
          "Mercados y estrategias",
          "La finalidad del terminal y sus áreas de investigación."
        ],
        [
          "Estado de la fuente",
          "Los datos requieren fecha de observación y un modo operativo explícito."
        ],
        [
          "Resultados separados",
          "Los modelos, las cuentas de trading y los resultados propios del cliente permanecen separados."
        ]
      ],
      "capabilities": [
        "Explora la finalidad del producto Trading.",
        "Revisa los requisitos de datos y permisos.",
        "Abre el terminal completo en la plataforma."
      ],
      "boundary": "Wallet no recibe claves de trading ni abre posiciones. El resultado de un modelo o de otra cuenta no es tu rentabilidad.",
      "requirements": [
        "Una API aprobada de datos de mercado y públicos.",
        "Modo, fuente y fecha de observación explícitos.",
        "Autorización separada para la cuenta específica.",
        "Comprobación de facultades antes de cualquier ejecución futura."
      ]
    },
    {
      "tagline": "Eventos. Probabilidades. Contexto.",
      "intro": "Explora los mercados de eventos y los requisitos de una cuenta integrada.",
      "features": [
        [
          "Mercados de eventos",
          "Eventos y reglas para resolver sus resultados."
        ],
        [
          "Contexto de los datos",
          "Fuentes de observación, limitaciones y vigencia."
        ],
        [
          "Tu cuenta",
          "Las posiciones y el historial requieren una sesión verificada separada."
        ]
      ],
      "capabilities": [
        "Explora la estructura del producto.",
        "Revisa los requisitos de datos y cuenta.",
        "Abre la plataforma completa mediante una acción explícita."
      ],
      "boundary": "Esta pantalla no crea apuestas, órdenes ni posiciones. Una visión pública no confirma el acceso al mercado para un usuario o país concreto.",
      "requirements": [
        "Un catálogo aprobado de mercados y reglas.",
        "Fuentes de resultados y vigencia de los datos.",
        "Admisibilidad del país y del usuario verificada.",
        "Permisos de cuenta y aprobación de operaciones separados."
      ]
    },
    {
      "tagline": "Un mundo de activos reales.",
      "intro": "Explora TerraSim y su área de activos reales. Esta pantalla no solicita documentos personales ni datos financieros.",
      "features": [
        [
          "Activos y proyectos",
          "La finalidad del producto e información de los proyectos."
        ],
        [
          "Metodología",
          "Fuentes de valoración, límites del modelo y fechas de los datos."
        ],
        [
          "Verificación de estados",
          "Los derechos sobre activos y las operaciones confirmadas se verifican por separado."
        ]
      ],
      "capabilities": [
        "Explora la finalidad de TerraSim.",
        "Revisa los requisitos de integración de datos.",
        "Abre la página completa del proyecto."
      ],
      "boundary": "Esta pantalla no asigna activos ni promete rentabilidad. Valoración, resultados de modelos, propiedad y pagos confirmados son hechos separados.",
      "requirements": [
        "Un operador y descripción del producto confirmados.",
        "Una API del catálogo con fechas y fuentes de valoración.",
        "Autorización separada de la cuenta del cliente.",
        "Documentos, derechos y estados de operaciones verificados."
      ]
    }
  ]
});
const LOCALIZED_PRODUCTS=PRODUCTS.map((product,index)=>{
  const translated={...product,features:product.features.map(feature=>({...feature}))};
  for(const locale of ['it','es']){
    const source=PRODUCT_LOCALIZATIONS[locale][index];
    for(const key of ['tagline','intro','capabilities','boundary','requirements'])translated[key]={...translated[key],[locale]:source[key]};
    translated.features=translated.features.map((feature,i)=>({title:{...feature.title,[locale]:source.features[i][0]},body:{...feature.body,[locale]:source.features[i][1]}}));
  }
  return translated;
});
const VPN_PRODUCT=freeze({
  "id": "vpn",
  "name": "DeFiGuru VPN",
  "url": "https://t.me/DeFiGuru_VPN_bot?startapp",
  "art": "vpn",
  "tagline": {
    "en": "Private access, inside Wallet.",
    "it": "Accesso privato, dentro Wallet.",
    "es": "Acceso privado, dentro de Wallet.",
    "ru": "\u041f\u0440\u0438\u0432\u0430\u0442\u043d\u044b\u0439 \u0434\u043e\u0441\u0442\u0443\u043f \u0432\u043d\u0443\u0442\u0440\u0438 Wallet."
  },
  "intro": {
    "en": "Explore the VPN service inside Wallet. Its authenticated API is not connected here. No redirect, subscription or VPN connection is created.",
    "it": "Esplora il servizio VPN dentro Wallet. La sua API autenticata non \u00e8 collegata qui. Non vengono creati reindirizzamenti, abbonamenti o connessioni VPN.",
    "es": "Explora el servicio VPN dentro de Wallet. Su API autenticada no est\u00e1 conectada aqu\u00ed. No se crean redirecciones, suscripciones ni conexiones VPN.",
    "ru": "\u0418\u0437\u0443\u0447\u0438\u0442\u0435 VPN-\u0441\u0435\u0440\u0432\u0438\u0441 \u0432\u043d\u0443\u0442\u0440\u0438 Wallet. \u0415\u0433\u043e \u0430\u0432\u0442\u043e\u0440\u0438\u0437\u043e\u0432\u0430\u043d\u043d\u044b\u0439 API \u0437\u0434\u0435\u0441\u044c \u043d\u0435 \u043f\u043e\u0434\u043a\u043b\u044e\u0447\u0451\u043d. \u041f\u0435\u0440\u0435\u0445\u043e\u0434 \u043d\u0430 \u0434\u0440\u0443\u0433\u043e\u0439 \u0441\u0435\u0440\u0432\u0438\u0441, \u043f\u043e\u0434\u043f\u0438\u0441\u043a\u0430 \u0438\u043b\u0438 VPN-\u043f\u043e\u0434\u043a\u043b\u044e\u0447\u0435\u043d\u0438\u0435 \u043d\u0435 \u0441\u043e\u0437\u0434\u0430\u044e\u0442\u0441\u044f."
  },
  "capabilities": {
    "en": [
      "Review account-integration requirements.",
      "Check API readiness locally.",
      "Plan, location and protocol selection require the service catalogue."
    ],
    "it": [
      "Esamina i requisiti dell\u2019account integrato.",
      "Verifica localmente la disponibilit\u00e0 dell\u2019API.",
      "Per scegliere piano, posizione e protocollo serve il catalogo del servizio."
    ],
    "es": [
      "Revisa los requisitos de integraci\u00f3n de la cuenta.",
      "Comprueba localmente la preparaci\u00f3n de la API.",
      "La selecci\u00f3n de plan, ubicaci\u00f3n y protocolo requiere el cat\u00e1logo del servicio."
    ],
    "ru": [
      "\u041f\u043e\u0441\u043c\u043e\u0442\u0440\u0435\u0442\u044c \u0442\u0440\u0435\u0431\u043e\u0432\u0430\u043d\u0438\u044f \u043a \u0432\u0441\u0442\u0440\u043e\u0435\u043d\u043d\u043e\u043c\u0443 \u043a\u0430\u0431\u0438\u043d\u0435\u0442\u0443.",
      "\u041f\u0440\u043e\u0432\u0435\u0440\u0438\u0442\u044c \u0433\u043e\u0442\u043e\u0432\u043d\u043e\u0441\u0442\u044c API \u043b\u043e\u043a\u0430\u043b\u044c\u043d\u043e.",
      "\u0412\u044b\u0431\u043e\u0440 \u0442\u0430\u0440\u0438\u0444\u0430, \u043b\u043e\u043a\u0430\u0446\u0438\u0438 \u0438 \u043f\u0440\u043e\u0442\u043e\u043a\u043e\u043b\u0430 \u0442\u0440\u0435\u0431\u0443\u0435\u0442 \u043a\u0430\u0442\u0430\u043b\u043e\u0433\u0430 \u0441\u0435\u0440\u0432\u0438\u0441\u0430."
    ]
  },
  "boundary": {
    "en": "This screen does not activate subscriptions, generate VPN credentials or change device settings. An unconnected Wallet API does not establish whether the existing VPN service is available.",
    "it": "Questa schermata non attiva abbonamenti, non genera credenziali VPN e non modifica il dispositivo. Un\u2019API non collegata a Wallet non determina la disponibilit\u00e0 del servizio VPN esistente.",
    "es": "Esta pantalla no activa suscripciones, genera credenciales VPN ni cambia el dispositivo. Una API no conectada a Wallet no determina la disponibilidad del servicio VPN existente.",
    "ru": "\u042d\u043a\u0440\u0430\u043d \u043d\u0435 \u0430\u043a\u0442\u0438\u0432\u0438\u0440\u0443\u0435\u0442 \u043f\u043e\u0434\u043f\u0438\u0441\u043a\u0438, \u043d\u0435 \u0432\u044b\u0434\u0430\u0451\u0442 \u043a\u043b\u044e\u0447\u0438 VPN \u0438 \u043d\u0435 \u043c\u0435\u043d\u044f\u0435\u0442 \u043d\u0430\u0441\u0442\u0440\u043e\u0439\u043a\u0438 \u0443\u0441\u0442\u0440\u043e\u0439\u0441\u0442\u0432\u0430. \u041e\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0438\u0435 API \u0432 Wallet \u043d\u0435 \u043e\u0437\u043d\u0430\u0447\u0430\u0435\u0442 \u043d\u0435\u0434\u043e\u0441\u0442\u0443\u043f\u043d\u043e\u0441\u0442\u044c \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u044e\u0449\u0435\u0433\u043e VPN-\u0441\u0435\u0440\u0432\u0438\u0441\u0430."
  },
  "requirements": {
    "en": [
      "Authorization of the existing VPN account.",
      "An approved plan, location and protocol catalogue API.",
      "Subscription status bound to the current account.",
      "Explicit permission before device configuration."
    ],
    "it": [
      "Autorizzazione dell\u2019account VPN esistente.",
      "Un\u2019API approvata per piani, posizioni e protocolli.",
      "Stato dell\u2019abbonamento associato all\u2019account corrente.",
      "Consenso esplicito prima di configurare il dispositivo."
    ],
    "es": [
      "Autorizaci\u00f3n de la cuenta VPN existente.",
      "Una API aprobada de planes, ubicaciones y protocolos.",
      "Estado de suscripci\u00f3n vinculado a la cuenta actual.",
      "Permiso expl\u00edcito antes de configurar el dispositivo."
    ],
    "ru": [
      "\u0410\u0432\u0442\u043e\u0440\u0438\u0437\u0430\u0446\u0438\u044f \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u044e\u0449\u0435\u0433\u043e VPN-\u0430\u043a\u043a\u0430\u0443\u043d\u0442\u0430.",
      "\u0420\u0430\u0437\u0440\u0435\u0448\u0451\u043d\u043d\u044b\u0439 API \u0442\u0430\u0440\u0438\u0444\u043e\u0432, \u043b\u043e\u043a\u0430\u0446\u0438\u0439 \u0438 \u043f\u0440\u043e\u0442\u043e\u043a\u043e\u043b\u043e\u0432.",
      "\u0421\u0442\u0430\u0442\u0443\u0441 \u043f\u043e\u0434\u043f\u0438\u0441\u043a\u0438 \u0441 \u043f\u0440\u0438\u0432\u044f\u0437\u043a\u043e\u0439 \u043a \u0442\u0435\u043a\u0443\u0449\u0435\u043c\u0443 \u0430\u043a\u043a\u0430\u0443\u043d\u0442\u0443.",
      "\u042f\u0432\u043d\u043e\u0435 \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043d\u0438\u0435 \u0434\u043e \u043d\u0430\u0441\u0442\u0440\u043e\u0439\u043a\u0438 \u0443\u0441\u0442\u0440\u043e\u0439\u0441\u0442\u0432\u0430."
    ]
  },
  "features": [
    {
      "title": {
        "en": "Plans",
        "it": "Piani",
        "es": "Planes",
        "ru": "\u0422\u0430\u0440\u0438\u0444\u044b"
      },
      "body": {
        "en": "Current plans and prices require the service API.",
        "it": "Piani e prezzi aggiornati richiedono l\u2019API del servizio.",
        "es": "Los planes y precios vigentes requieren la API del servicio.",
        "ru": "\u0414\u0435\u0439\u0441\u0442\u0432\u0443\u044e\u0449\u0438\u0435 \u0442\u0430\u0440\u0438\u0444\u044b \u0438 \u0446\u0435\u043d\u044b \u0442\u0440\u0435\u0431\u0443\u044e\u0442 API \u0441\u0435\u0440\u0432\u0438\u0441\u0430."
      }
    },
    {
      "title": {
        "en": "Locations",
        "it": "Posizioni",
        "es": "Ubicaciones",
        "ru": "\u041b\u043e\u043a\u0430\u0446\u0438\u0438"
      },
      "body": {
        "en": "Available locations must come from the verified catalogue.",
        "it": "Le posizioni disponibili devono provenire dal catalogo verificato.",
        "es": "Las ubicaciones disponibles deben proceder del cat\u00e1logo verificado.",
        "ru": "\u0414\u043e\u0441\u0442\u0443\u043f\u043d\u044b\u0435 \u043b\u043e\u043a\u0430\u0446\u0438\u0438 \u0434\u043e\u043b\u0436\u043d\u044b \u043f\u043e\u0441\u0442\u0443\u043f\u0430\u0442\u044c \u0438\u0437 \u043f\u0440\u043e\u0432\u0435\u0440\u0435\u043d\u043d\u043e\u0433\u043e \u043a\u0430\u0442\u0430\u043b\u043e\u0433\u0430."
      }
    },
    {
      "title": {
        "en": "Protocols",
        "it": "Protocolli",
        "es": "Protocolos",
        "ru": "\u041f\u0440\u043e\u0442\u043e\u043a\u043e\u043b\u044b"
      },
      "body": {
        "en": "Supported protocols and setup require verified service data.",
        "it": "Protocolli supportati e configurazione richiedono dati verificati.",
        "es": "Los protocolos admitidos y la configuraci\u00f3n requieren datos verificados.",
        "ru": "\u041f\u043e\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u043c\u044b\u0435 \u043f\u0440\u043e\u0442\u043e\u043a\u043e\u043b\u044b \u0438 \u043d\u0430\u0441\u0442\u0440\u043e\u0439\u043a\u0430 \u0442\u0440\u0435\u0431\u0443\u044e\u0442 \u043f\u0440\u043e\u0432\u0435\u0440\u0435\u043d\u043d\u044b\u0445 \u0434\u0430\u043d\u043d\u044b\u0445 \u0441\u0435\u0440\u0432\u0438\u0441\u0430."
      }
    }
  ]
});
export const APP_ECOSYSTEM_PRODUCTS=freeze([...LOCALIZED_PRODUCTS,VPN_PRODUCT]);

const COPY=freeze({
  ru:{vpnPlans:"\u041f\u043e\u0441\u043c\u043e\u0442\u0440\u0435\u0442\u044c \u0442\u0430\u0440\u0438\u0444\u044b VPN",back:'Назад',eyebrow:'ЭКОСИСТЕМА YLDX',public:'Обзор продукта',unconnected:'Кабинет не подключён',overview:'Обзор',capabilities:'Возможности',connection:'Подключение',tabs:'Разделы продукта',explore:'Изучить возможности',connect:'Подключение кабинета',boundary:'Данные и доступ',gates:'Что требуется для подключения',check:'Проверить готовность',retry:'Проверить ещё раз',waiting:'Встроенный API кабинета не подключён. Можно изучить требования или открыть существующую платформу.',checked:'Локальная проверка: API кабинета не настроен. Запрос к платформе не отправлялся; данные аккаунта не загружены.',platform:'Открыть полную платформу',external:'Откроется отдельный сайт продукта. Его вход, условия и данные действуют отдельно от Wallet.'},
  en:{vpnPlans:"Explore VPN plans",back:'Back',eyebrow:'YLDX ECOSYSTEM',public:'Product overview',unconnected:'Account not connected',overview:'Overview',capabilities:'Capabilities',connection:'Connection',tabs:'Product sections',explore:'Explore capabilities',connect:'Account connection',boundary:'Data and access',gates:'Connection requirements',check:'Check readiness',retry:'Check again',waiting:'The embedded account API is not connected. Review the requirements or open the existing platform.',checked:'Local check: the account API is not configured. No platform request was sent and no account data was loaded.',platform:'Open the full platform',external:'Opens the product’s separate website. Its sign-in, terms and data remain separate from Wallet.'},
  it:{vpnPlans:"Esplora i piani VPN",
  "back": "Torna a Wallet",
  "eyebrow": "ECOSISTEMA YLDX",
  "public": "Panoramica del prodotto",
  "unconnected": "Account non collegato",
  "overview": "Panoramica",
  "capabilities": "Funzionalità",
  "connection": "Collegamento",
  "tabs": "Sezioni del prodotto",
  "explore": "Esplora le funzionalità",
  "connect": "Collegamento dell’account",
  "boundary": "Dati e accesso",
  "gates": "Requisiti di collegamento",
  "check": "Verifica preparazione",
  "retry": "Verifica di nuovo",
  "waiting": "L’API dell’account integrato non è collegata. Esamina i requisiti o apri la piattaforma esistente.",
  "checked": "Verifica locale: l’API dell’account non è configurata. Nessuna richiesta inviata alla piattaforma e nessun dato dell’account caricato.",
  "platform": "Apri la piattaforma completa",
  "external": "Si apre il sito separato del prodotto. Accesso, condizioni e dati restano separati da Wallet."
},
  es:{vpnPlans:"Explorar planes VPN",
  "back": "Volver",
  "eyebrow": "ECOSISTEMA YLDX",
  "public": "Resumen del producto",
  "unconnected": "Cuenta no conectada",
  "overview": "Resumen",
  "capabilities": "Funciones",
  "connection": "Conexión",
  "tabs": "Secciones del producto",
  "explore": "Explorar funciones",
  "connect": "Conexión de la cuenta",
  "boundary": "Datos y acceso",
  "gates": "Requisitos de conexión",
  "check": "Comprobar preparación",
  "retry": "Comprobar de nuevo",
  "waiting": "La API de la cuenta integrada no está conectada. Revisa los requisitos o abre la plataforma existente.",
  "checked": "Comprobación local: la API de la cuenta no está configurada. No se envió ninguna solicitud a la plataforma ni se cargaron datos de la cuenta.",
  "platform": "Abrir la plataforma completa",
  "external": "Abre el sitio web independiente del producto. Su acceso, condiciones y datos permanecen separados de Wallet."
},

});
const TABS=freeze(['overview','capabilities','connection']);
const localeOf=value=>['en','it','es','ru'].includes(value)?value:'en';

/** Shell controls the surrounding tabs, route, home scroll and trigger focus. */
export function mountAppEcosystem({document:doc,window:scope,container,locale='en',onBack=()=>{},onOpenService}={}){
  const inert=freeze({open:()=>false,setLocale:()=>false,close:()=>false,handleBack:()=>false,isOpen:()=>false,dispose(){}});
  if(!doc?.createElement||!container?.replaceChildren)return inert;
  let language=localeOf(locale),active=null,disposed=false,generation=0,vpnView=null;
  const cleanups=[];
  const clearListeners=()=>{for(const off of cleanups.splice(0))off();};
  function node(tag,className,content){const item=doc.createElement(tag);if(className)item.className=className;if(content!==undefined)item.textContent=String(content);return item;}
  function append(host,...items){for(const item of items)host.appendChild(item);return host;}
  function listen(item,type,handler){const current=generation;const guarded=event=>{if(!disposed&&active&&current===generation)handler(event);};item.addEventListener(type,guarded);cleanups.push(()=>item.removeEventListener(type,guarded));}
  function button(label,id,handler,className='app-product-secondary'){
    const item=node('button',className,label);item.type='button';item.setAttribute('data-product-action',id);listen(item,'click',handler);return item;
  }
  function lines(host,values,className){const list=node('ul',className);for(const value of values)append(list,node('li','',value));append(host,list);}
  function selectTab(value,focus='tab'){
    if(!active||!TABS.includes(value))return false;active={...active,tab:value};render(focus);return true;
  }
  function disposeVpn(){vpnView?.dispose();vpnView=null;}
  function openVpn(){if(active?.id!=='vpn'||disposed)return;active={...active,vpnPanel:true};render();}
  function render(focus='heading'){
    if(!active||disposed)return;disposeVpn();clearListeners();generation++;
    if(active.id==='vpn'&&active.vpnPanel){
      vpnView=mountAppVpn({document:doc,window:scope,container,getLocale:()=>language,onBack(){if(disposed||active?.id!=='vpn')return;vpnView=null;active={...active,tab:'overview',vpnPanel:false};render();}});
      listen(container,'keydown',event=>{if(event.key==='Escape'){event.preventDefault?.();event.stopPropagation?.();handleBack();}});return;
    }
    const product=APP_ECOSYSTEM_PRODUCTS.find(item=>item.id===active.id),c=COPY[language];
    const page=node('article','app-product-page');page.setAttribute('data-product',product.id);
    page.setAttribute('data-account-state','PRODUCT_ACCOUNT_API_NOT_CONNECTED');
    const top=node('div','app-product-topbar');append(top,button('‹ '+c.back,'back',handleBack,'app-product-back'),node('span','app-product-status',c.unconnected));
    const hero=node('header','app-product-hero'),copy=node('div','app-product-hero-copy');
    const heading=node('h1','app-product-title',product.name);heading.id='app-product-title';heading.setAttribute('tabindex','-1');page.setAttribute('aria-labelledby',heading.id);
    append(copy,node('p','app-product-eyebrow',c.eyebrow+' · '+c.public),heading,node('p','app-product-tagline',product.tagline[language]));
    let art;
    if(product.art==='mage'){
      art=node('img','app-product-art app-product-art-mage');art.src='./defiguru-strategist.webp';art.alt='';art.width=900;art.height=900;
    }else{art=node('div','app-product-art app-product-art-sprite');art.setAttribute('data-art',product.art);}
    art.setAttribute('aria-hidden','true');append(hero,copy,art);
    const tabs=node('div','app-product-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label',c.tabs);
    const tabButtons=[];
    for(const tab of TABS){
      const tabButton=button(c[tab],'tab-'+tab,()=>selectTab(tab),'app-product-tab');
      tabButton.id='app-product-tab-'+tab;tabButton.setAttribute('role','tab');tabButton.setAttribute('data-product-tab',tab);
      tabButton.setAttribute('aria-selected',String(active.tab===tab));tabButton.setAttribute('tabindex',active.tab===tab?'0':'-1');tabButton.setAttribute('aria-controls','app-product-panel');
      listen(tabButton,'keydown',event=>{
        const index=TABS.indexOf(tab);let next;
        if(event.key==='ArrowRight')next=(index+1)%TABS.length;
        else if(event.key==='ArrowLeft')next=(index+TABS.length-1)%TABS.length;
        else if(event.key==='Home')next=0;
        else if(event.key==='End')next=TABS.length-1;
        if(next!==undefined){event.preventDefault?.();event.stopPropagation?.();selectTab(TABS[next]);}
      });
      tabButtons.push(tabButton);append(tabs,tabButton);
    }
    const panel=node('section','app-product-panel');panel.id='app-product-panel';panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby','app-product-tab-'+active.tab);panel.setAttribute('tabindex','0');
    if(active.tab==='overview'){
      append(panel,node('p','app-product-intro',product.intro[language]));
      const grid=node('div','app-product-feature-grid');
      for(const feature of product.features){const card=node('section','app-product-feature');append(card,node('h2','',feature.title[language]),node('p','',feature.body[language]));append(grid,card);}
      append(panel,grid);
      const actions=node('div','app-product-actions');if(product.id==='vpn')append(actions,button(c.vpnPlans,'vpn-plans',openVpn,'app-product-primary'));append(actions,button(c.explore,'capabilities',()=>selectTab('capabilities'),'app-product-primary'),button(c.connect,'connection',()=>selectTab('connection')));append(panel,actions);
    }else if(active.tab==='capabilities'){
      append(panel,node('h2','app-product-section',c.capabilities));lines(panel,product.capabilities[language],'app-product-capabilities');
      append(panel,node('h2','app-product-section',c.boundary),node('p','app-product-account-boundary',product.boundary[language]));
      append(panel,button(c.connect,'connection',()=>selectTab('connection'),'app-product-primary'));
    }else{
      append(panel,node('h2','app-product-section',c.gates));lines(panel,product.requirements[language],'app-product-requirements');
      append(panel,node('p','app-product-account-boundary',product.boundary[language]));
      const notice=node('p','app-product-notice',active.checked?c.checked:c.waiting);notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');notice.setAttribute('data-api-state','API_NOT_CONFIGURED');
      const check=button(active.checked?c.retry:c.check,'check-api',()=>{
        active={...active,checked:true};notice.textContent=COPY[language].checked;check.textContent=COPY[language].retry;
        notice.setAttribute('data-api-state','API_NOT_CONFIGURED');
      },'app-product-primary');
      const link=node('a','app-product-platform-link',c.platform+' ↗');link.href=product.url;link.target='_blank';link.setAttribute('rel','noopener noreferrer');link.setAttribute('referrerpolicy','no-referrer');link.setAttribute('data-product-action','open-platform');
      const actions=node('div','app-product-actions');append(actions,check);if(product.id!=='vpn')append(actions,link);append(panel,notice,actions);if(product.id!=='vpn')append(panel,node('p','app-product-external-note',c.external));
    }
    append(page,top,hero,tabs,panel);container.replaceChildren(page);container.hidden=false;
    const classes=String(container.className??'').split(/\s+/).filter(Boolean);if(!classes.includes('app-product'))container.className=[...classes,'app-product'].join(' ');
    listen(container,'keydown',event=>{if(event.key==='Escape'){event.preventDefault?.();event.stopPropagation?.();handleBack();}});
    (focus==='tab'?tabButtons[TABS.indexOf(active.tab)]:heading)?.focus?.();
  }
  function open(id){
    if(disposed||!APP_ECOSYSTEM_PRODUCTS.some(product=>product.id===id))return false;
    active={id,tab:'overview',checked:false,vpnPanel:false};render();return true;
  }
  function close(){
    if(!active||disposed)return false;disposeVpn();clearListeners();generation++;active=null;container.hidden=true;container.replaceChildren();return true;
  }
  function handleBack(){if(vpnView)return vpnView.handleBack();if(!close())return false;if(typeof onBack==='function')onBack();return true;}
  function setLocale(value){
    if(disposed)return false;const next=localeOf(value);if(next===language)return true;language=next;
    if(vpnView)vpnView.refresh();else if(active)render(doc.activeElement?.getAttribute?.('data-product-tab')?'tab':'heading');return true;
  }
  function dispose(){if(disposed)return;close();disposed=true;clearListeners();generation++;container.hidden=true;container.replaceChildren();}
  return freeze({open,setLocale,close,handleBack,isOpen:()=>active!==null&&!disposed,dispose});
}

export {COPY as APP_ECOSYSTEM_COPY};
