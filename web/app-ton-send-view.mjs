// SPDX-License-Identifier: Apache-2.0
import {formatNanoTon,prepareMainnetTonTransfer} from './ton-domain.mjs';
import {MainnetTonWalletRepository} from './ton-wallet-repository.mjs';
import {MainnetTonConnectPort,loadTonSdk} from './ton-connect-port.mjs';
import {TON_MAIN_JOURNAL} from './ton-journal.mjs';

// The web vault and TON Connect have separate owners, signing surfaces and histories.
const translations={
  send:['Send','Отправить','Invia','Enviar'],
  eth:['Local wallet · Review ETH','Локальный кошелёк · Проверить ETH','Portafoglio locale · Verifica ETH','Cartera local · Revisar ETH'],
  title:['Send TON','Отправить TON','Invia TON','Enviar TON'],
  consent:[
    'Connect your own wallet. YLDX loads TON Connect and the wallet directory, uses a wallet bridge and checks your public address and message hash with Toncenter and TonAPI. Transfer history stays in this browser.',
    'Подключите свой кошелёк. YLDX загрузит TON Connect и список кошельков, подключится через мост и проверит публичный адрес и хеш сообщения через Toncenter и TonAPI. История останется в браузере.',
    'Collega il tuo portafoglio. YLDX carica TON Connect e il registro, usa un bridge e verifica indirizzo pubblico e hash del messaggio tramite Toncenter e TonAPI. La cronologia resta nel browser.',
    'Conecta tu cartera. YLDX carga TON Connect y el directorio, usa un puente y comprueba la dirección pública y el hash del mensaje con Toncenter y TonAPI. El historial queda en el navegador.'
  ],
  choose:['Choose wallet','Выбрать кошелёк','Scegli portafoglio','Elegir cartera'],
  connect:['Connect','Подключить','Collega','Conectar'],
  open:['Open','Открыть','Apri','Abrir'],
  wait:['Please wait…','Подождите…','Attendi…','Espera…'],
  disconnect:['Disconnect','Отключить','Disconnetti','Desconectar'],
  sender:['From','Откуда','Da','Desde'],
  recipient:['To · UQ address','Кому · Адрес UQ','A · Indirizzo UQ','A · Dirección UQ'],
  amount:['Amount in TON','Сумма в TON','Importo in TON','Importe en TON'],
  note:['Personal wallets only. No comments or exchange deposits. Leave TON for the network fee.','Только личные кошельки. Без комментария и пополнения бирж. Оставьте TON на комиссию.','Solo portafogli personali. Niente commenti o depositi su exchange. Lascia TON per la commissione.','Solo carteras personales. Sin comentarios ni depósitos en exchanges. Reserva TON para la comisión.'],
  review:['Review transfer','Проверить перевод','Verifica trasferimento','Revisar transferencia'],
  approve:['Confirm in wallet','Подтвердить в кошельке','Conferma nel portafoglio','Confirmar en la cartera'],
  warning:['Real TON. Check the recipient, amount and final fee in your wallet before signing.','Реальные TON. Перед подписью сверьте адрес, сумму и итоговую комиссию в кошельке.','TON reali. Verifica destinatario, importo e commissione nel portafoglio prima di firmare.','TON reales. Verifica destino, importe y comisión en la cartera antes de firmar.'],
  edit:['Edit','Изменить','Modifica','Editar'],
  retry:['Try again','Повторить','Riprova','Reintentar'],
  check:['Check receipt','Проверить получение','Verifica ricezione','Comprobar recepción'],
  pending:['Unconfirmed. Check your wallet. Do not send again.','Получение не подтверждено. Проверьте кошелёк. Не отправляйте повторно.','Ricezione non confermata. Controlla il portafoglio. Non inviare di nuovo.','Recepción sin confirmar. Comprueba tu cartera. No vuelvas a enviar.'],
  received:['Recipient transaction observed','В сети найдена транзакция получателя','Transazione del destinatario rilevata','Transacción del destinatario observada'],
  identity:['Reconnect the original wallet to check a previous transfer.','Для проверки прошлого перевода подключите исходный кошелёк.','Ricollega il portafoglio originale per verificare il trasferimento.','Vuelve a conectar la cartera original para comprobar el envío.'],
  invalid:['Check the mainnet UQ address and amount (up to 9 decimals).','Проверьте адрес UQ основной сети и сумму (до 9 знаков).','Verifica indirizzo UQ della mainnet e importo (fino a 9 decimali).','Comprueba la dirección UQ de mainnet y el importe (hasta 9 decimales).'],
  balance:['Check the wallet, balance and fee reserve. Prepare a new review.','Проверьте кошелёк, баланс и запас на комиссию. Повторите проверку.','Controlla portafoglio, saldo e riserva per le commissioni. Verifica di nuovo.','Comprueba la cartera, el saldo y la reserva para comisiones. Revisa de nuevo.'],
  stopped:['Request stopped. Check the wallet and connection.','Запрос остановлен. Проверьте кошелёк и подключение.','Richiesta interrotta. Verifica portafoglio e connessione.','Solicitud detenida. Revisa la cartera y la conexión.'],
  locked:['Reopen YLDX with browser storage and tab locks enabled.','Откройте YLDX заново с доступом к хранилищу и блокировкам вкладок.','Riapri YLDX con archiviazione e blocchi delle schede attivi.','Abre YLDX con almacenamiento y bloqueo de pestañas activos.'],
  profile:['Reopen your wallet to verify the profile.','Откройте кошелёк заново для проверки профиля.','Riapri il portafoglio per verificare il profilo.','Vuelve a abrir la cartera para verificar tu perfil.'],
};
export function openSendChooser({document:doc,window:win,storage,showSheet,locale,openEth,current,durable}){
  const index=Math.max(0,['en','ru','it','es'].indexOf(locale));
  const t=k=>translations[k][index];
  function node(tag,text='',cls=''){
    const el=doc.createElement(tag);el.className=cls;el.textContent=text;return el;
  }
  function button(text,run,cls='button'){
    const el=node('button',text,cls);el.type='button';el.addEventListener('click',run);return el;
  }
  const close=showSheet({title:t('send'),render(host){
    if(!current()){host.append(node('p',t('profile'),'app-alert'));return;}
    for(const [asset,label,launch] of [['TON','TON Connect · Mainnet',start],['ETH',t('eth'),openEth]]){
      const choice=button('',()=>{if(current()){close();launch();}},'send-choice');
      choice.setAttribute('data-send-asset',asset);
      choice.append(node('strong',asset),node('span',label),node('span','↗'));
      host.append(choice);
    }
  }});
  function start(){
    let port,repo,wallets,box,alive=true,working=false,link,feedback='',recipient='',amount='',last;
    const valid=()=>alive&&current();
    const available=()=>valid()&&durable()&&typeof win.navigator?.locks?.request==='function';
    function stop(){
      alive=false;repo?.dispose();port?.dispose();link=null;
    }
    function onLink(value){link=value;if(valid())draw();}
    async function run(task,error='stopped'){
      if(!available()||working)return;
      working=true;feedback='';draw();
      try{await task();}catch{
        if(valid()){
          feedback=t(error);
          if(repo?.review)repo.cancelReview();
        }
      }finally{working=false;if(valid())draw();}
    }
    async function load(){
      const sdk=await loadTonSdk(doc,win);
      if(!available())return;
      port=new MainnetTonConnectPort(sdk,{origin:win.location.origin,onLink});
      try{
        const list=await port.listWallets();
        if(!available())return;
        if(!list.some(row=>row.available))throw Error();
        const journal=TON_MAIN_JOURNAL.tonPublicJournal(()=>storage,()=>win.navigator.locks);
        repo=new MainnetTonWalletRepository(port,kind=>{
          if(kind==='context'&&valid()&&!working){feedback=t('stopped');draw();}
        },journal,{timeoutMs:100000});
        wallets=list;
      }catch{port.dispose();throw Error();}
    }
    function field(key,value,change){
      const label=node('label',t(key)),input=node('input');input.autocomplete='off';input.spellcheck=false;
      input.dir='ltr';input.value=value;input.placeholder=key==='amount'?'0.00':'UQ…';
      input.inputMode=key==='amount'?'decimal':'text';
      input.addEventListener('input',()=>change(input.value));label.append(input);box.append(label);
    }
    function pair(key,value){box.append(node('small',t(key)),node('code',value));}
    function draw(){
      box.replaceChildren(node('strong','TON · Mainnet','send-network'));
      if(!available()){box.append(node('p',t('locked'),'app-alert'));return;}
      if(working){
        box.append(node('p',t('wait'),'app-muted'));
        if(link){
          const a=node('a',t('open')+' '+link.name+' ↗','button');
          a.href=link.url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';
          box.append(a);
        }
        return;
      }
      if(feedback)box.append(node('p',feedback,'app-alert'));
      if(!wallets){
        box.append(node('p',t('consent'),'app-muted'),button(t(feedback?'retry':'choose'),()=>run(load)));
        return;
      }
      if(!repo.account){
        const select=node('select');select.setAttribute('aria-label',t('choose'));
        for(const row of wallets){
          const option=node('option',row.name);option.value=row.key;option.disabled=!row.available;select.append(option);
        }
        select.value=wallets.find(row=>row.available).key;
        box.append(select,button(t('connect'),()=>run(async()=>{
          if(port.account)await repo.disconnect();
          if(!available())return;
          await repo.connect(select.value);
        })));
        return;
      }
      pair('sender',repo.account.friendly);
      const pending=repo.pending;
      if(pending){
        if(pending.owner===repo.account.address){
          pair('recipient',pending.recipient);
          box.append(node('strong',formatNanoTon(BigInt(pending.amount))+' TON','send-total'),node('p',t('pending'),'app-alert'));
          if(pending.messageHash){
            box.append(node('code',pending.messageHash),button(t('check'),()=>run(async()=>{last=await repo.reconcile(pending.id);})));
          }
        }else box.append(node('p',t('identity'),'app-alert'));
      }else if(repo.review){
        const review=repo.review,msg=review.request.messages[0];
        pair('recipient',msg.address);
        box.append(node('strong',formatNanoTon(BigInt(msg.amount))+' TON','send-total'),node('p',t('warning'),'app-muted'));
        box.append(button(t('approve')+' ↗',()=>run(async()=>{
          if(!available()||repo.review!==review)throw Error();
          await repo.send();
          recipient='';amount='';
        },'stopped')),button(t('edit'),()=>{repo.cancelReview();draw();},'button ghost'));
      }else{
        const seen=last;
        if(seen?.status===TON_MAIN_JOURNAL.observed&&seen.owner===repo.account.address){
          box.append(node('p',t('received')),node('code',seen.receipt.recipientTransactionHash));
        }
        field('recipient',recipient,v=>{recipient=v;});field('amount',amount,v=>{amount=v;});
        box.append(node('p',t('note'),'app-muted'),button(t('review'),()=>{
          const input={recipient:recipient.trim(),amount:amount.trim().replace(',','.')};
          try{
            prepareMainnetTonTransfer({...input,account:repo.account,nowSeconds:Math.floor(Date.now()/1000)});
          }catch{feedback=t('invalid');draw();return;}
          void run(()=>repo.prepare(input),'balance');
        }));
      }
      box.append(button(t('disconnect'),()=>run(async()=>{
        recipient='';amount='';last=null;await repo.disconnect();
      }),'button ghost'));
    }
    showSheet({title:t('title'),onClose:stop,render(host){
      box=node('div','','send-ton');box.setAttribute('aria-live','polite');host.append(box);draw();
    }});
  }
}
