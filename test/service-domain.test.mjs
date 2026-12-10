// SPDX-License-Identifier: Apache-2.0
// Synthetic orders only. No provider, payment, account, identity or network I/O.
import test from 'node:test';
import assert from 'node:assert/strict';
import {SERVICE_FAMILIES,exactServiceMoney,serviceAvailability,createServiceQuote,emptyServiceOrders,openServiceOrder,serviceOrder,transitionServiceOrder} from '../web/service-domain.mjs';

const provider={id:'synthetic-provider',status:'available',contractReviewed:true,policyReviewed:true,families:[...SERVICE_FAMILIES],platforms:['web','ios','android','telegram'],territories:['GB','DE'],paymentRails:['card','crypto','telegram_stars']};
const money=(amount='1000',changes={})=>({amount,kind:'fiat',currency:'USD',decimals:2,...changes});
const quoteInput=(changes={})=>({quoteId:'quote-1',providerId:provider.id,family:'esim',platform:'web',territory:'GB',paymentRail:'card',sku:'synthetic-esim-1gb',recipientRef:'synthetic-recipient',price:money(),fee:money('25'),createdAt:100,expiresAt:1000,...changes});
const quote=(changes={})=>createServiceQuote(quoteInput(changes),provider,100);
const opened=(changes={})=>openServiceOrder(emptyServiceOrders(),{orderId:'order-1',idempotencyKey:'synthetic-key-1',quote:quote(changes)},101);
const move=(book,event,now=200,options={provider})=>transitionServiceOrder(book,'order-1',event,now,options);
const requested=()=>move(opened(),{type:'payment_requested',attemptId:'pay-attempt-1'},110);
const observation=(type,status,changes={})=>({type,status,providerId:provider.id,quoteId:'quote-1',attemptId:type==='payment_observed'?'pay-attempt-1':type==='fulfilment_observed'?'delivery-attempt-1':'refund-attempt-1',eventId:'event-'+type+'-'+status,source:'verified_webhook',verificationRef:'synthetic-verification-1',occurredAt:120,paymentId:'provider-pay-1',...(type==='fulfilment_observed'?{fulfilmentId:'provider-delivery-1'}:{amount:money('1025')}),...(type==='refund_observed'?{refundId:'provider-refund-1'}:{}),...changes});
const paid=()=>move(requested(),observation('payment_observed','paid'),125);
const delivering=()=>move(paid(),{type:'fulfilment_requested',attemptId:'delivery-attempt-1'},130);
const status=book=>serviceOrder(book,'order-1').status;
const error=(fn,code)=>assert.throws(fn,{message:code});

test('provider availability never enables missing, unreviewed, unsupported or unknown scope',()=>{
  const scope={family:'esim',platform:'web',territory:'GB',paymentRail:'card'};
  assert.equal(serviceAvailability(null,scope).reason,'NOT_CONFIGURED');
  for(const state of ['not_configured','review_required','unavailable'])assert.equal(serviceAvailability({...provider,status:state},scope).available,false);
  assert.equal(serviceAvailability({...provider,contractReviewed:false},scope).reason,'REVIEW_REQUIRED');
  assert.equal(serviceAvailability({...provider,policyReviewed:false},scope).reason,'REVIEW_REQUIRED');
  for(const [changes,reason] of [[{families:['cards']},'SERVICE_NOT_SUPPORTED'],[{platforms:['ios']},'PLATFORM_NOT_SUPPORTED'],[{territories:['DE']},'TERRITORY_NOT_SUPPORTED'],[{paymentRails:['crypto']},'PAYMENT_RAIL_NOT_SUPPORTED']])assert.equal(serviceAvailability({...provider,...changes},scope).reason,reason);
  assert.equal(serviceAvailability(provider,scope).available,true);
  error(()=>serviceAvailability(provider,{...scope,territory:'*'}),'INVALID_TERRITORY');
  error(()=>serviceAvailability({...provider,status:'maybe'},scope),'INVALID_PROVIDER_STATE');
});

test('Telegram digital goods require reviewed provider scope and Stars, not crypto or fiat fallback',()=>{
  const scope={family:'digital_goods',platform:'telegram',territory:'GB',paymentRail:'crypto'};
  assert.equal(serviceAvailability(provider,scope).reason,'TELEGRAM_STARS_REQUIRED');
  assert.equal(serviceAvailability(provider,{...scope,paymentRail:'telegram_stars'}).available,true);
  error(()=>quote({family:'digital_goods',platform:'telegram',paymentRail:'crypto'}),'TELEGRAM_STARS_REQUIRED');
  error(()=>quote({family:'digital_goods',platform:'telegram',paymentRail:'telegram_stars'}),'TELEGRAM_STARS_REQUIRED');
  const xtr=quote({family:'digital_goods',platform:'telegram',paymentRail:'telegram_stars',price:money('80',{kind:'stars',currency:'XTR',decimals:0}),fee:money('0',{kind:'stars',currency:'XTR',decimals:0})});
  assert.equal(xtr.total.amount,'80');assert.equal(xtr.total.currency,'XTR');
});

test('exact money rejects floating point, ambiguous crypto, mixed networks and unsafe sums',()=>{
  const large='900719925474099300001';assert.equal(quote({price:money(large),fee:money('19')}).total.amount,'900719925474099300020');
  for(const amount of [1,1.1,'1.1','01','-1','1e3',' 1','+1','1\n'])error(()=>exactServiceMoney(money(amount)),'INVALID_EXACT_AMOUNT');
  error(()=>exactServiceMoney(money((1n<<256n).toString())),'INVALID_EXACT_AMOUNT');
  error(()=>quote({price:money(((1n<<256n)-1n).toString())}),'INVALID_QUOTE_TOTAL');
  error(()=>quote({price:money('0'),fee:money('0')}),'INVALID_QUOTE_TOTAL');
  error(()=>quote({fee:money('25',{currency:'EUR'})}),'QUOTE_CURRENCY_MISMATCH');
  error(()=>exactServiceMoney(money('10',{kind:'crypto',currency:'USDT',decimals:6})),'AMBIGUOUS_CRYPTO_ASSET');
  const token=money('1000000',{kind:'crypto',currency:'USDT',decimals:6,chain:'eip155:1',asset:'erc20:0x1111111111111111111111111111111111111111'});
  const q=quote({paymentRail:'crypto',price:token,fee:{...token,amount:'1'}});assert.equal(q.total.amount,'1000001');
  error(()=>quote({paymentRail:'crypto',price:token,fee:{...token,amount:'1',chain:'eip155:8453'}}),'QUOTE_CURRENCY_MISMATCH');
  error(()=>exactServiceMoney({...token,asset:'USDT'}),'AMBIGUOUS_CRYPTO_ASSET');
  error(()=>exactServiceMoney({...token,asset:'erc20:USDT'}),'AMBIGUOUS_CRYPTO_ASSET');
  error(()=>exactServiceMoney({...token,chain:'eip155:01'}),'AMBIGUOUS_CRYPTO_ASSET');
  assert.equal(exactServiceMoney({...token,asset:'erc20:0x'+'AB'.repeat(20)}).asset,'erc20:0x'+'ab'.repeat(20));
  error(()=>exactServiceMoney(money('10',{kind:'stars',currency:'XTR',decimals:2})),'INVALID_STARS_CURRENCY');
});

test('quote boundaries and provider changes are checked before a payment intent can exist',()=>{
  error(()=>createServiceQuote(quoteInput(),provider,99),'QUOTE_NOT_YET_VALID');
  error(()=>createServiceQuote(quoteInput(),provider,1000),'QUOTE_EXPIRED');
  error(()=>quote({expiresAt:100}),'INVALID_QUOTE_EXPIRY');
  error(()=>quote({providerId:'different-provider'}),'WRONG_PROVIDER');
  const book=opened();
  error(()=>move(book,{type:'payment_requested',attemptId:'attempt'},1000),'QUOTE_EXPIRED');
  error(()=>move(book,{type:'payment_requested',attemptId:'attempt'},110,{provider:{...provider,status:'unavailable'}}),'UNAVAILABLE');
  error(()=>move(book,{type:'payment_requested',attemptId:'attempt'},110,{provider:null}),'NOT_CONFIGURED');
  assert.equal(serviceOrder(book,'order-1').payment,null);
  assert.equal(status(move(book,{type:'expire'},1000)),'expired');
  error(()=>move(book,{type:'expire'},999),'QUOTE_NOT_EXPIRED');
});

test('order idempotency binds the exact recipient, fees, network, quote and order identity',()=>{
  const book=opened(),original=serviceOrder(book,'order-1');
  assert.equal(openServiceOrder(book,{orderId:'order-1',idempotencyKey:'synthetic-key-1',quote:quote()},2000),book,'replayed creation does not create another order even after expiry');
  for(const changes of [{recipientRef:'other-recipient'},{fee:money('26')},{territory:'DE'},{expiresAt:999},{quoteId:'other-quote'}])error(()=>openServiceOrder(book,{orderId:'order-1',idempotencyKey:'synthetic-key-1',quote:quote(changes)},110),'IDEMPOTENCY_CONFLICT');
  error(()=>openServiceOrder(book,{orderId:'other-order',idempotencyKey:'synthetic-key-1',quote:quote()},110),'IDEMPOTENCY_CONFLICT');
  error(()=>openServiceOrder(book,{orderId:'order-1',idempotencyKey:'other-key',quote:quote()},110),'ORDER_ID_CONFLICT');
  error(()=>openServiceOrder(book,{orderId:'other-order',idempotencyKey:'other-key',quote:quote()},110),'PROVIDER_QUOTE_ALREADY_BOUND');
  assert.equal(book.orders.length,1);assert.equal(original.status,'quoted');
  assert.ok(Object.isFrozen(book));assert.ok(Object.isFrozen(book.orders));assert.ok(Object.isFrozen(original.quote.total));
  assert.throws(()=>{original.quote.price.amount='0';},TypeError);
});

test('recorded intent and paid are separate from fulfilment and verified delivery',()=>{
  const initial=opened(),paymentRequested=move(initial,{type:'payment_requested',attemptId:'pay-attempt-1'},110);
  assert.equal(status(initial),'quoted');assert.equal(status(paymentRequested),'awaiting_payment');
  assert.equal(serviceOrder(paymentRequested,'order-1').payment.idempotencyKey,'synthetic-key-1:payment');
  assert.equal(move(paymentRequested,{type:'payment_requested',attemptId:'pay-attempt-1'},115),paymentRequested);
  error(()=>move(paymentRequested,{type:'payment_requested',attemptId:'new-attempt'},115),'OPERATION_ALREADY_REQUESTED');
  error(()=>move(paymentRequested,{type:'fulfilment_requested',attemptId:'delivery-attempt-1'},115),'FULFILMENT_REQUIRES_CONFIRMED_PAYMENT');
  const paidBook=move(paymentRequested,observation('payment_observed','paid'),125);
  assert.equal(status(paidBook),'paid');assert.equal(serviceOrder(paidBook,'order-1').fulfilment,null);
  const deliveryRequested=move(paidBook,{type:'fulfilment_requested',attemptId:'delivery-attempt-1'},130);
  assert.equal(status(deliveryRequested),'fulfilment_pending');
  const delivered=move(deliveryRequested,observation('fulfilment_observed','delivered',{occurredAt:140}),145);
  assert.equal(status(delivered),'delivered');assert.equal(serviceOrder(delivered,'order-1').payment.status,'paid');
  error(()=>move(delivered,{type:'refund_requested',attemptId:'refund-attempt-1'},150),'REFUND_REQUIRES_RECONCILED_UNDELIVERED_PAYMENT');
});

test('unknown payment blocks replacement attempts and webhook shortcuts until provider lookup',()=>{
  const unknown=move(requested(),{type:'operation_unknown',operation:'payment',attemptId:'pay-attempt-1',reason:'timeout'},120);
  assert.equal(status(unknown),'payment_unknown');
  error(()=>move(unknown,{type:'payment_requested',attemptId:'new-attempt'},125),'OPERATION_ALREADY_REQUESTED');
  error(()=>move(unknown,observation('payment_observed','paid',{occurredAt:130}),135),'RECONCILIATION_REQUIRED');
  const reconciled=move(unknown,observation('payment_observed','paid',{source:'provider_lookup',occurredAt:130}),135);
  assert.equal(status(reconciled),'paid');assert.equal(reconciled.orders.length,1);
});

test('expiry is compared with verified payment occurrence, not callback arrival time',()=>{
  assert.equal(status(move(requested(),observation('payment_observed','paid',{occurredAt:999}),1500)),'paid');
  const late=move(requested(),observation('payment_observed','paid',{occurredAt:1000}),1500);
  assert.equal(status(late),'late_payment_review_required');
  error(()=>move(late,{type:'fulfilment_requested',attemptId:'delivery-attempt-1'},1501),'FULFILMENT_REQUIRES_CONFIRMED_PAYMENT');
  assert.equal(status(move(late,{type:'refund_requested',attemptId:'refund-attempt-1'},1501)),'refund_pending');
});

test('scope, provenance, exact amount and operation intent are required for every observation',()=>{
  const book=requested();
  for(const [changes,code] of [[{providerId:'other-provider'},'OBSERVATION_SCOPE_MISMATCH'],[{quoteId:'other-quote'},'OBSERVATION_SCOPE_MISMATCH'],[{source:'browser_callback'},'UNVERIFIED_OBSERVATION'],[{attemptId:'other-attempt'},'OPERATION_INTENT_REQUIRED'],[{occurredAt:100},'INVALID_OBSERVATION_TIME'],[{occurredAt:105},'OBSERVATION_PRECEDES_INTENT'],[{occurredAt:201},'INVALID_OBSERVATION_TIME'],[{amount:money('1024')},'PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH'],[{amount:money('1025',{currency:'RUB'})},'PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH']])error(()=>move(book,observation('payment_observed','paid',changes)),code);
  error(()=>move(opened(),observation('payment_observed','paid')),'OPERATION_INTENT_REQUIRED');
  assert.equal(status(book),'awaiting_payment');assert.equal(serviceOrder(book,'order-1').payment.paymentId,null);
});

test('provider event replay is idempotent and changed/rebound event IDs fail closed',()=>{
  const event=observation('payment_observed','paid'),book=move(requested(),event,125);
  assert.equal(move(book,event,130),book);
  error(()=>move(book,{...event,status:'failed'},130),'PROVIDER_EVENT_CONFLICT');
  error(()=>move(book,{...event,amount:money('1026')},130),'PROVIDER_EVENT_CONFLICT');
  assert.equal(book.revision,3);assert.equal(serviceOrder(book,'order-1').events.length,1);
});

test('provider payment receipts cannot credit a second order, even under a different event ID',()=>{
  const q2=quote({quoteId:'quote-2'});
  let book=openServiceOrder(paid(),{orderId:'order-2',idempotencyKey:'synthetic-key-2',quote:q2},130);
  book=transitionServiceOrder(book,'order-2',{type:'payment_requested',attemptId:'pay-attempt-2'},135,{provider});
  const second=observation('payment_observed','paid',{quoteId:'quote-2',attemptId:'pay-attempt-2',eventId:'second-event',occurredAt:140});
  error(()=>transitionServiceOrder(book,'order-2',second,145),'PROVIDER_RECEIPT_ALREADY_BOUND');
  error(()=>transitionServiceOrder(book,'order-2',{...second,eventId:'event-payment_observed-paid'},145),'PROVIDER_EVENT_CONFLICT');
  const pending=move(requested(),observation('payment_observed','pending'),125);
  error(()=>move(pending,observation('payment_observed','paid',{paymentId:'different-payment',occurredAt:130}),135),'PROVIDER_RECEIPT_CHANGED');
});

test('terminal observations never regress and payment rechecks cannot reset delivered/refund state',()=>{
  const completed=move(delivering(),observation('fulfilment_observed','delivered',{occurredAt:140}),145);
  const rechecked=move(completed,observation('payment_observed','paid',{source:'provider_lookup',eventId:'payment-recheck',occurredAt:150}),155);
  assert.equal(status(rechecked),'delivered');
  error(()=>move(rechecked,observation('payment_observed','failed',{eventId:'bad-terminal',occurredAt:160}),165),'TERMINAL_OPERATION_CONFLICT');
  error(()=>move(rechecked,observation('fulfilment_observed','pending',{occurredAt:160}),165),'TERMINAL_OPERATION_CONFLICT');
  const failed=move(requested(),observation('payment_observed','failed'),125);
  error(()=>move(failed,observation('payment_observed','paid',{source:'provider_lookup',occurredAt:130}),135),'TERMINAL_OPERATION_CONFLICT');
  assert.equal(status(failed),'payment_failed');
});

test('unknown fulfilment blocks duplicate delivery and refund until separately reconciled',()=>{
  const unknown=move(delivering(),{type:'operation_unknown',operation:'fulfilment',attemptId:'delivery-attempt-1',reason:'transport'},140);
  assert.equal(status(unknown),'fulfilment_unknown');
  error(()=>move(unknown,{type:'fulfilment_requested',attemptId:'new-delivery'},145),'OPERATION_ALREADY_REQUESTED');
  error(()=>move(unknown,{type:'refund_requested',attemptId:'refund-attempt-1'},145),'REFUND_REQUIRES_RECONCILED_UNDELIVERED_PAYMENT');
  error(()=>move(unknown,observation('fulfilment_observed','delivered',{occurredAt:145}),150),'RECONCILIATION_REQUIRED');
  const reconciled=move(unknown,observation('fulfilment_observed','failed',{source:'provider_lookup',occurredAt:145}),150);
  assert.equal(status(reconciled),'fulfilment_failed');
  assert.equal(status(move(reconciled,{type:'refund_requested',attemptId:'refund-attempt-1'},155)),'refund_pending');
});

test('refund is its own bound full-amount operation, distinct from paid or delivery failure',()=>{
  const refund=move(paid(),{type:'refund_requested',attemptId:'refund-attempt-1'},130);
  assert.equal(status(refund),'refund_pending');assert.equal(serviceOrder(refund,'order-1').payment.status,'paid');
  error(()=>move(refund,{type:'fulfilment_requested',attemptId:'delivery-attempt-1'},135),'FULFILMENT_REQUIRES_CONFIRMED_PAYMENT');
  error(()=>move(refund,observation('refund_observed','refunded',{occurredAt:140,paymentId:'other-payment'}),145),'PROVIDER_RECEIPT_CHANGED');
  error(()=>move(refund,observation('refund_observed','refunded',{occurredAt:140,amount:money('1000')}),145),'PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH');
  const unknown=move(refund,{type:'operation_unknown',operation:'refund',attemptId:'refund-attempt-1',reason:'timeout'},140);
  error(()=>move(unknown,{type:'refund_requested',attemptId:'another-refund'},145),'OPERATION_ALREADY_REQUESTED');
  error(()=>move(unknown,observation('refund_observed','refunded',{occurredAt:145}),150),'RECONCILIATION_REQUIRED');
  const refunded=move(unknown,observation('refund_observed','refunded',{source:'provider_lookup',occurredAt:145}),150);
  assert.equal(status(refunded),'refunded');assert.equal(serviceOrder(refunded,'order-1').payment.status,'paid');
});

test('a later duplicate delivery-failure observation cannot erase an outstanding or completed refund',()=>{
  const failed=move(delivering(),observation('fulfilment_observed','failed',{occurredAt:140}),145);
  const refund=move(failed,{type:'refund_requested',attemptId:'refund-attempt-1'},150);
  const observed=observation('fulfilment_observed','failed',{eventId:'delivery-failure-recheck',source:'provider_lookup',occurredAt:155});
  const stillPending=move(refund,observed,160);assert.equal(status(stillPending),'refund_pending');
  const refunded=move(stillPending,observation('refund_observed','refunded',{occurredAt:165}),170);
  const stillRefunded=move(refunded,{...observed,eventId:'delivery-failure-recheck-2',occurredAt:175},180);
  assert.equal(status(stillRefunded),'refunded');assert.equal(serviceOrder(stillRefunded,'order-1').refund.status,'refunded');
});

test('unpaid cancellation, monotonic clocks and immutable inputs do not erase active money states',()=>{
  const book=opened(),cancelled=move(book,{type:'cancel'},110);
  assert.equal(status(cancelled),'cancelled');assert.equal(status(book),'quoted');
  error(()=>move(cancelled,{type:'payment_requested',attemptId:'payment'},115),'PAYMENT_NOT_ALLOWED');
  for(const active of [requested(),paid(),delivering()]){
    error(()=>move(active,{type:'cancel'},150),'ACTIVE_ORDER_CANNOT_BE_CANCELLED_OR_EXPIRED');
    error(()=>move(active,{type:'expire'},1500),'ACTIVE_ORDER_CANNOT_BE_CANCELLED_OR_EXPIRED');
  }
  error(()=>move(paid(),{type:'refund_requested',attemptId:'refund'},120),'TIME_MOVED_BACKWARDS');
  const input=quoteInput(),q=createServiceQuote(input,provider,100);input.price.amount='0';input.recipientRef='changed';
  assert.equal(q.price.amount,'1000');assert.equal(q.recipientRef,'synthetic-recipient');
  const expired=move(book,{type:'expire'},1000);assert.equal(move(expired,{type:'expire'},1100),expired);
});
