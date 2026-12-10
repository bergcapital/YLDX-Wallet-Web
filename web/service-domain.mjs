// SPDX-License-Identifier: Apache-2.0
// Pure service-order rules; no provider, payment, storage, identity or signing I/O.
// A production adapter must authenticate provider observations, enforce server-side
// authorization, and atomically persist each new book revision BEFORE dispatching
// an intent. These records and source labels do not establish that authority.
export const SERVICE_FAMILIES=Object.freeze(['esim','digital_goods','cards','fiat']);
const PLATFORMS=Object.freeze(['web','ios','android','telegram']);
const MAX_AMOUNT=(1n<<256n)-1n;
const fail=code=>{throw new Error(code);};
const member=(value,values,code)=>values.includes(value)?value:fail(code);
const id=(value,name='INVALID_IDENTIFIER')=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(value)?value:fail(name);
const clock=value=>Number.isSafeInteger(value)&&value>=0?value:fail('INVALID_TIME');
const frozen=value=>Object.freeze(value);
const list=(value,validate)=>{
  if(!Array.isArray(value)||value.length>100)fail('INVALID_SCOPE');
  const result=value.map(validate);if(new Set(result).size!==result.length)fail('DUPLICATE_SCOPE');return frozen(result);
};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

export function exactServiceMoney(value){
  if(!value||typeof value!=='object'||typeof value.amount!=='string'||!/^(0|[1-9][0-9]{0,77})$/.test(value.amount)||BigInt(value.amount)>MAX_AMOUNT)fail('INVALID_EXACT_AMOUNT');
  const kind=member(value.kind,['fiat','crypto','stars'],'INVALID_CURRENCY_KIND');
  if(typeof value.currency!=='string'||!/^[A-Z]{3,8}$/.test(value.currency)||!Number.isInteger(value.decimals)||value.decimals<0||value.decimals>36)fail('INVALID_CURRENCY');
  let chain=null,asset=null;
  if(kind==='fiat'&&(value.currency.length!==3||value.chain!=null||value.asset!=null))fail('INVALID_FIAT_CURRENCY');
  if(kind==='stars'&&(value.currency!=='XTR'||value.decimals!==0||value.chain!=null||value.asset!=null))fail('INVALID_STARS_CURRENCY');
  if(kind==='crypto'){
    if(typeof value.chain!=='string'||!/^[a-z0-9-]{3,16}:[A-Za-z0-9_-]{1,64}$/.test(value.chain)||typeof value.asset!=='string'||!/^[a-z0-9-]{3,16}:[A-Za-z0-9._-]{1,96}$/.test(value.asset))fail('AMBIGUOUS_CRYPTO_ASSET');
    chain=value.chain;asset=value.asset;
    if(chain.startsWith('eip155:')){
      if(!/^eip155:[1-9][0-9]{0,19}$/.test(chain)||! /^(?:erc20:0x[0-9a-fA-F]{40}|slip44:(?:0|[1-9][0-9]{0,9}))$/.test(asset))fail('AMBIGUOUS_CRYPTO_ASSET');
      if(asset.startsWith('erc20:'))asset=asset.toLowerCase();
    }
  }
  return frozen({amount:value.amount,kind,currency:value.currency,decimals:value.decimals,chain,asset});
}
const unit=money=>[money.kind,money.currency,money.decimals,money.chain,money.asset].join('|');

function context(value){
  const family=member(value?.family,SERVICE_FAMILIES,'UNSUPPORTED_SERVICE');
  const platform=member(value?.platform,PLATFORMS,'UNSUPPORTED_PLATFORM');
  if(typeof value?.territory!=='string'||!/^[A-Z]{2}$/.test(value.territory))fail('INVALID_TERRITORY');
  return frozen({family,platform,territory:value.territory,paymentRail:id(value.paymentRail,'INVALID_PAYMENT_RAIL')});
}

// Availability is an explicit integration/configuration assertion, not a licence
// opinion or a client-side security boundary. Missing provider/scope never enables.
export function serviceAvailability(provider,requested){
  if(!provider)return frozen({available:false,reason:'NOT_CONFIGURED',providerId:null});
  const scope=context(requested);
  const unavailable=reason=>frozen({available:false,reason,providerId:provider?.id??null});
  id(provider.id,'INVALID_PROVIDER');
  member(provider.status,['not_configured','review_required','unavailable','available'],'INVALID_PROVIDER_STATE');
  if(provider.status!=='available')return unavailable(provider.status.toUpperCase());
  if(provider.contractReviewed!==true||provider.policyReviewed!==true)return unavailable('REVIEW_REQUIRED');
  const families=list(provider.families,x=>member(x,SERVICE_FAMILIES,'UNSUPPORTED_SERVICE'));
  const platforms=list(provider.platforms,x=>member(x,PLATFORMS,'UNSUPPORTED_PLATFORM'));
  const territories=list(provider.territories,x=>{if(typeof x!=='string'||!/^[A-Z]{2}$/.test(x))fail('INVALID_TERRITORY');return x;});
  const rails=list(provider.paymentRails,x=>id(x,'INVALID_PAYMENT_RAIL'));
  if(!families.includes(scope.family))return unavailable('SERVICE_NOT_SUPPORTED');
  if(!platforms.includes(scope.platform))return unavailable('PLATFORM_NOT_SUPPORTED');
  if(!territories.includes(scope.territory))return unavailable('TERRITORY_NOT_SUPPORTED');
  // Telegram digital-goods checkout must not fall through to crypto/fiat rails.
  if(scope.platform==='telegram'&&scope.family==='digital_goods'&&scope.paymentRail!=='telegram_stars')return unavailable('TELEGRAM_STARS_REQUIRED');
  if(!rails.includes(scope.paymentRail))return unavailable('PAYMENT_RAIL_NOT_SUPPORTED');
  return frozen({available:true,reason:'AVAILABLE',providerId:provider.id});
}

function normalizeQuote(value){
  const scope=context(value),price=exactServiceMoney(value.price),fee=exactServiceMoney(value.fee);
  if(unit(price)!==unit(fee))fail('QUOTE_CURRENCY_MISMATCH');
  const amount=BigInt(price.amount)+BigInt(fee.amount);
  if(amount===0n||amount>MAX_AMOUNT)fail('INVALID_QUOTE_TOTAL');
  if(scope.platform==='telegram'&&scope.family==='digital_goods'&&(scope.paymentRail!=='telegram_stars'||price.kind!=='stars'))fail('TELEGRAM_STARS_REQUIRED');
  if((scope.paymentRail==='telegram_stars')!==(price.kind==='stars'))fail('PAYMENT_RAIL_CURRENCY_MISMATCH');
  const createdAt=clock(value.createdAt),expiresAt=clock(value.expiresAt);
  if(expiresAt<=createdAt)fail('INVALID_QUOTE_EXPIRY');
  return frozen({quoteId:id(value.quoteId),providerId:id(value.providerId),...scope,sku:id(value.sku),recipientRef:id(value.recipientRef),price,fee,total:frozen({...price,amount:amount.toString()}),createdAt,expiresAt});
}

function currentQuote(quote,now){
  clock(now);if(now<quote.createdAt)fail('QUOTE_NOT_YET_VALID');if(now>=quote.expiresAt)fail('QUOTE_EXPIRED');
}

export function createServiceQuote(value,provider,now){
  const quote=normalizeQuote(value),availability=serviceAvailability(provider,quote);
  if(!availability.available)fail(availability.reason);
  if(quote.providerId!==availability.providerId)fail('WRONG_PROVIDER');
  currentQuote(quote,now);return quote;
}

export function emptyServiceOrders(){return frozen({schema:1,revision:0,orders:frozen([])});}

function bookCheck(book){
  if(book?.schema!==1||!Number.isSafeInteger(book.revision)||book.revision<0||!Array.isArray(book.orders)||book.orders.length>10000)fail('INVALID_ORDER_BOOK');
}

export function serviceOrder(book,orderId){
  bookCheck(book);id(orderId);const result=book.orders.find(order=>order.orderId===orderId);
  if(!result)fail('ORDER_NOT_FOUND');return result;
}

function replaceOrder(book,previous,next){
  if(book.revision===Number.MAX_SAFE_INTEGER)fail('REVISION_EXHAUSTED');
  return frozen({schema:1,revision:book.revision+1,orders:frozen(previous?book.orders.map(order=>order===previous?frozen(next):order):[...book.orders,frozen(next)])});
}

// The idempotency key binds the whole immutable quote, including recipient,
// territory, asset identity, fees and expiry. It is not just a display order ID.
export function openServiceOrder(book,{orderId,idempotencyKey,quote:rawQuote},now){
  bookCheck(book);id(orderId);id(idempotencyKey,'INVALID_IDEMPOTENCY_KEY');
  const quote=normalizeQuote(rawQuote),existing=book.orders.find(order=>order.idempotencyKey===idempotencyKey);
  if(existing){if(existing.orderId!==orderId||!same(existing.quote,quote))fail('IDEMPOTENCY_CONFLICT');return book;}
  if(book.orders.some(order=>order.orderId===orderId))fail('ORDER_ID_CONFLICT');
  if(book.orders.some(order=>order.quote.providerId===quote.providerId&&order.quote.quoteId===quote.quoteId))fail('PROVIDER_QUOTE_ALREADY_BOUND');
  if(book.orders.length===10000)fail('ORDER_CAPACITY_REACHED');
  currentQuote(quote,now);
  return replaceOrder(book,null,{orderId,idempotencyKey,quote,status:'quoted',payment:null,fulfilment:null,refund:null,events:frozen([]),createdAt:now,updatedAt:now});
}

function availabilityFor(order,provider){
  const availability=serviceAvailability(provider,order.quote);
  if(!availability.available)fail(availability.reason);
  if(order.quote.providerId!==availability.providerId)fail('WRONG_PROVIDER');
}

function observation(order,event,now,kind){
  const providerId=id(event.providerId,'INVALID_PROVIDER');
  if(providerId!==order.quote.providerId||event.quoteId!==order.quote.quoteId)fail('OBSERVATION_SCOPE_MISMATCH');
  const source=member(event.source,['verified_webhook','provider_lookup'],'UNVERIFIED_OBSERVATION');
  const common={type:kind,providerId,quoteId:event.quoteId,attemptId:id(event.attemptId),eventId:id(event.eventId),source,verificationRef:id(event.verificationRef),occurredAt:clock(event.occurredAt)};
  if(common.occurredAt>now||common.occurredAt<order.createdAt)fail('INVALID_OBSERVATION_TIME');
  const statuses=kind==='payment_observed'?['pending','paid','failed','unknown']:kind==='fulfilment_observed'?['pending','delivered','failed','unknown']:['pending','refunded','failed','unknown'];
  const result={...common,status:member(event.status,statuses,'INVALID_OBSERVATION_STATUS'),paymentId:id(event.paymentId)};
  if(kind==='payment_observed'||kind==='refund_observed')result.amount=exactServiceMoney(event.amount);
  if(kind==='fulfilment_observed')result.fulfilmentId=id(event.fulfilmentId);
  if(kind==='refund_observed')result.refundId=id(event.refundId);
  return frozen(result);
}

function observeUniquely(book,order,event){
  const identity=JSON.stringify([event.providerId,event.eventId]),fingerprint=JSON.stringify(event);
  for(const candidate of book.orders)for(const previous of candidate.events){
    if(previous.identity!==identity)continue;
    if(candidate.orderId!==order.orderId||previous.fingerprint!==fingerprint)fail('PROVIDER_EVENT_CONFLICT');
    return null;
  }
  if(order.events.length>=512)fail('ORDER_EVENT_CAPACITY_REACHED');
  return frozen([...order.events,frozen({identity,fingerprint})]);
}

function receiptUnique(book,order,operation,field,value){
  for(const candidate of book.orders){
    if(candidate.orderId!==order.orderId&&candidate.quote.providerId===order.quote.providerId&&candidate[operation]?.[field]===value)fail('PROVIDER_RECEIPT_ALREADY_BOUND');
  }
  if(order[operation]?.[field]&&order[operation][field]!==value)fail('PROVIDER_RECEIPT_CHANGED');
}

function intent(order,operation,attemptId){
  const previous=order[operation];id(attemptId);
  if(previous){if(previous.attemptId===attemptId)return null;fail('OPERATION_ALREADY_REQUESTED');}
  // Stable across transport retries: a caller must never generate a fresh key to
  // work around an unknown provider result. There is deliberately no retry event.
  return frozen({attemptId,idempotencyKey:order.idempotencyKey+':'+operation,status:'pending',requestedAt:order.updatedAt,paymentId:null,...(operation==='fulfilment'?{fulfilmentId:null}:{}),...(operation==='refund'?{refundId:null}:{}),occurredAt:null,reason:null});
}

function checkedAttempt(order,event,operation){
  const previous=order[operation];
  if(!previous||previous.attemptId!==event.attemptId)fail('OPERATION_INTENT_REQUIRED');
  if(event.occurredAt<previous.requestedAt)fail('OBSERVATION_PRECEDES_INTENT');
  if(previous.status==='unknown'&&event.status!=='unknown'&&event.source!=='provider_lookup')fail('RECONCILIATION_REQUIRED');
  if(previous.occurredAt!==null&&event.occurredAt<previous.occurredAt)fail('STALE_PROVIDER_OBSERVATION');
  const terminal=operation==='payment'?'paid':operation==='fulfilment'?'delivered':'refunded';
  if(previous.status===terminal&&event.status!==terminal)fail('TERMINAL_OPERATION_CONFLICT');
  if(previous.status==='failed'&&event.status!=='failed')fail('TERMINAL_OPERATION_CONFLICT');
  return previous;
}

// Returns only a new immutable state. Even *_requested emits no network request.
// Caller-side compare-and-swap on book.revision and an exactly-once outbox are
// required; in-memory idempotency cannot provide crash/concurrency guarantees.
export function transitionServiceOrder(book,orderId,event,now,{provider=null}={}){
  const order=serviceOrder(book,orderId);clock(now);if(now<order.updatedAt)fail('TIME_MOVED_BACKWARDS');
  let next={...order,updatedAt:now};
  if(event?.type==='payment_requested'){
    if(order.payment){if(order.payment.attemptId===event.attemptId)return book;fail('OPERATION_ALREADY_REQUESTED');}
    if(order.status!=='quoted')fail('PAYMENT_NOT_ALLOWED');
    availabilityFor(order,provider);currentQuote(order.quote,now);
    next.payment=intent(next,'payment',event.attemptId);next.status='awaiting_payment';
  }else if(event?.type==='fulfilment_requested'){
    if(order.fulfilment){if(order.fulfilment.attemptId===event.attemptId)return book;fail('OPERATION_ALREADY_REQUESTED');}
    if(order.status!=='paid')fail('FULFILMENT_REQUIRES_CONFIRMED_PAYMENT');
    availabilityFor(order,provider);
    next.fulfilment=intent(next,'fulfilment',event.attemptId);next.status='fulfilment_pending';
  }else if(event?.type==='refund_requested'){
    if(order.refund){if(order.refund.attemptId===event.attemptId)return book;fail('OPERATION_ALREADY_REQUESTED');}
    if(!['paid','fulfilment_failed','late_payment_review_required'].includes(order.status))fail('REFUND_REQUIRES_RECONCILED_UNDELIVERED_PAYMENT');
    next.refund=intent(next,'refund',event.attemptId);next.status='refund_pending';
  }else if(event?.type==='operation_unknown'){
    const operation=member(event.operation,['payment','fulfilment','refund'],'INVALID_OPERATION');
    const previous=order[operation];
    if(!previous||previous.attemptId!==event.attemptId||!['pending','unknown'].includes(previous.status))fail('UNKNOWN_REQUIRES_ACTIVE_INTENT');
    const reason=member(event.reason,['timeout','transport','provider_unavailable'],'INVALID_UNKNOWN_REASON');
    if(previous.status==='unknown'&&previous.reason===reason)return book;
    next[operation]=frozen({...previous,status:'unknown',reason});next.status=operation+'_unknown';
  }else if(event?.type==='cancel'||event?.type==='expire'){
    const target=event.type==='cancel'?'cancelled':'expired';if(order.status===target)return book;
    if(order.status!=='quoted')fail('ACTIVE_ORDER_CANNOT_BE_CANCELLED_OR_EXPIRED');
    if(event.type==='expire'&&now<order.quote.expiresAt)fail('QUOTE_NOT_EXPIRED');next.status=target;
  }else if(['payment_observed','fulfilment_observed','refund_observed'].includes(event?.type)){
    const observed=observation(order,event,now,event.type),events=observeUniquely(book,order,observed);
    if(events===null)return book;
    const operation=event.type.split('_')[0],previous=checkedAttempt(order,observed,operation);
    receiptUnique(book,order,'payment','paymentId',observed.paymentId);
    if(operation!=='payment'&&order.payment?.paymentId!==observed.paymentId)fail('WRONG_PAYMENT_RECEIPT');
    if(operation==='fulfilment')receiptUnique(book,order,operation,'fulfilmentId',observed.fulfilmentId);
    if(operation==='refund')receiptUnique(book,order,operation,'refundId',observed.refundId);
    if(operation!=='fulfilment'&&!same(observed.amount,order.quote.total))fail('PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH');
    // Unknown delivery/refund cannot be bypassed by a new payment observation.
    // Repeated terminal evidence records provenance without changing a later
    // independent lifecycle stage or making a second dispatch eligible.
    const operationOnlyUpdate=['paid','delivered','refunded','failed'].includes(previous.status);
    next.events=events;
    next[operation]=frozen({...previous,status:observed.status,paymentId:observed.paymentId,...(operation==='fulfilment'?{fulfilmentId:observed.fulfilmentId}:{}),...(operation==='refund'?{refundId:observed.refundId}:{}),occurredAt:observed.occurredAt,reason:null});
    if(!operationOnlyUpdate){
      if(operation==='payment')next.status=observed.status==='paid'?(observed.occurredAt>=order.quote.expiresAt?'late_payment_review_required':'paid'):observed.status==='pending'?'awaiting_payment':'payment_'+observed.status;
      if(operation==='fulfilment')next.status=observed.status==='delivered'?'delivered':'fulfilment_'+observed.status;
      if(operation==='refund')next.status=observed.status==='refunded'?'refunded':'refund_'+observed.status;
    }
  }else fail('UNSUPPORTED_SERVICE_EVENT');
  return replaceOrder(book,order,next);
}
