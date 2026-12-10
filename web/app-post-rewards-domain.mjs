// SPDX-License-Identifier: Apache-2.0
// Scratch 0.5.1 foundation. Local choices are never earned rewards or payments.
export const POST_REWARD_FORMATS=Object.freeze(['introduction','experience','tutorial']);
export const POST_REWARD_PLATFORMS=Object.freeze(['telegram','x','youtube','instagram']);
export const POST_REWARD_DRAFT_KEY='yldx-wallet-post-reward-choices-v1';
const SCHEMA='yldx.local-post-reward-choices.v1';
const freeze=value=>{if(value&&typeof value==='object'){for(const item of Object.values(value))freeze(item);Object.freeze(value);}return value;};
const fail=code=>{throw Object.assign(new Error(code),{code});};
function exact(value,required,optional=[]){
  if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail('INVALID_REWARD_DATA');
  const allowed=new Set([...required,...optional]);for(const key of Reflect.ownKeys(value)){const d=Object.getOwnPropertyDescriptor(value,key);if(typeof key!=='string'||!allowed.has(key)||!d?.enumerable||!('value'in d))fail('INVALID_REWARD_DATA');}for(const key of required)if(!Object.hasOwn(value,key))fail('INVALID_REWARD_DATA');
}
function choices(value){exact(value,['format','platform']);if(!POST_REWARD_FORMATS.includes(value.format)||!POST_REWARD_PLATFORMS.includes(value.platform))fail('INVALID_REWARD_CHOICE');return freeze({...value});}
const campaignId=value=>{if(typeof value!=='string'||!/^campaign-[a-z0-9][a-z0-9_-]{0,47}$/.test(value))fail('INVALID_REWARD_CAMPAIGN');return value;};
export function checkPublicPostUrl(platform,value){
  if(!POST_REWARD_PLATFORMS.includes(platform)||typeof value!=='string'||value.length>256||value!==value.trim()||/[\u0000-\u0020\u007f\\]/u.test(value)||/(?:\/|%2f)(?:\.|%2e){1,2}(?:\/|%2f|$)/i.test(value))fail('INVALID_PUBLIC_POST_URL');
  let url;try{url=new URL(value);}catch{fail('INVALID_PUBLIC_POST_URL');}if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash)fail('INVALID_PUBLIC_POST_URL');
  let match,postId,canonicalUrl;
  if(platform==='telegram'&&url.hostname==='t.me'&&!url.search&&(match=/^\/([A-Za-z][A-Za-z0-9_]{4,31})\/([1-9][0-9]{0,18})\/?$/.exec(url.pathname))){postId=match[1].toLowerCase()+'/'+match[2];canonicalUrl='https://t.me/'+postId;}
  if(platform==='x'&&['x.com','twitter.com'].includes(url.hostname)&&!url.search&&(match=/^\/([A-Za-z0-9_]{1,15})\/status\/([1-9][0-9]{0,24})\/?$/.exec(url.pathname))){postId=match[2];canonicalUrl='https://x.com/'+match[1].toLowerCase()+'/status/'+postId;}
  if(platform==='youtube'&&['youtube.com','www.youtube.com','youtu.be'].includes(url.hostname)){
    if(url.hostname==='youtu.be'&&!url.search&&(match=/^\/([A-Za-z0-9_-]{11})\/?$/.exec(url.pathname)))postId=match[1];
    else if(url.hostname!=='youtu.be'&&!url.search&&(match=/^\/shorts\/([A-Za-z0-9_-]{11})\/?$/.exec(url.pathname)))postId=match[1];
    else if(url.hostname!=='youtu.be'&&url.pathname==='/watch'&&[...url.searchParams.keys()].length===1&&url.searchParams.getAll('v').length===1&&/^[A-Za-z0-9_-]{11}$/.test(url.searchParams.get('v')))postId=url.searchParams.get('v');
    if(postId)canonicalUrl='https://www.youtube.com/watch?v='+postId;
  }
  if(platform==='instagram'&&['instagram.com','www.instagram.com'].includes(url.hostname)&&!url.search&&(match=/^\/(p|reel)\/([A-Za-z0-9_-]{5,32})\/?$/.exec(url.pathname))){postId=match[2];canonicalUrl='https://www.instagram.com/'+match[1]+'/'+postId+'/';}
  if(!canonicalUrl)fail('INVALID_PUBLIC_POST_URL');return freeze({platform,postId,canonicalUrl,ownershipVerified:false,contentVerified:false});
}
export function preparePostRewardProof(input){
  exact(input,['format','platform','publicPostUrl'],['campaignId']);const selected=choices({format:input.format,platform:input.platform}),id=input.campaignId??null;if(id!==null)campaignId(id);
  return freeze({...selected,campaignId:id,proof:checkPublicPostUrl(input.platform,input.publicPostUrl),status:'prepared',financialCredit:false});
}
export function reviewPostRewardProof(value){
  exact(value,['format','platform','campaignId','proof','status','financialCredit']);if(!['prepared','review'].includes(value.status)||value.financialCredit!==false)fail('INVALID_REWARD_DATA');exact(value.proof,['platform','postId','canonicalUrl','ownershipVerified','contentVerified']);
  const clean=preparePostRewardProof({format:value.format,platform:value.platform,campaignId:value.campaignId,publicPostUrl:value.proof.canonicalUrl});if(value.proof.platform!==clean.platform||value.proof.postId!==clean.proof.postId||value.proof.ownershipVerified!==false||value.proof.contentVerified!==false)fail('INVALID_REWARD_DATA');return freeze({...clean,status:'review'});
}
export function postRewardReadiness(status='API_NOT_BOUND'){
  if(!['API_NOT_BOUND','AUTH_REQUIRED','CAMPAIGN_NOT_FUNDED','VERIFICATION_UNAVAILABLE'].includes(status))fail('INVALID_REWARD_DATA');
  return freeze({status,accepted:false,financialCredit:false,claim:null,missingGates:['SERVER_AUTHENTICATION','AUTHORIZED_POST_OWNERSHIP_VERIFICATION','FUNDED_CAMPAIGN','CANONICAL_EXACT_ONCE_REWARD_LEDGER']});
}
export function createUnavailablePostRewardProvider(){return freeze({async listCampaigns(){return postRewardReadiness();},async submitProof(){return postRewardReadiness();},async getStatus(){return postRewardReadiness();}});}
function catalogue(value){
  exact(value,['status','campaigns']);if(value.status!=='catalogue'||!Array.isArray(value.campaigns)||value.campaigns.length>24)fail('INVALID_REWARD_DATA');const ids=new Set(),campaigns=[];
  for(const entry of value.campaigns){exact(entry,['id','title','format','platform']);campaignId(entry.id);if(ids.has(entry.id))fail('INVALID_REWARD_DATA');ids.add(entry.id);exact(entry.title,['en','it','es','ru']);for(const title of Object.values(entry.title))if(typeof title!=='string'||!title.trim()||title.length>80||/[\u0000-\u001f\u007f]/u.test(title))fail('INVALID_REWARD_DATA');campaigns.push(freeze({...entry,title:{...entry.title},...choices({format:entry.format,platform:entry.platform})}));}
  return freeze({status:'catalogue',campaigns});
}
function providerResult(value){
  const status=statusOf(value);if(['API_NOT_BOUND','AUTH_REQUIRED','CAMPAIGN_NOT_FUNDED','VERIFICATION_UNAVAILABLE'].includes(status)){const clean=postRewardReadiness(status);exact(value,Object.keys(clean));if(value.accepted!==false||value.financialCredit!==false||value.claim!==null||JSON.stringify(value.missingGates)!==JSON.stringify(clean.missingGates))fail('INVALID_REWARD_DATA');return clean;}
  exact(value,['status','claimId','financialCredit']);if(!['verification_pending','needs_review','rejected'].includes(value.status)||typeof value.claimId!=='string'||!/^claim-[A-Za-z0-9_-]{1,64}$/.test(value.claimId)||value.financialCredit!==false)fail('INVALID_REWARD_DATA');return freeze({...value});
}
function statusOf(value){if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail('INVALID_REWARD_DATA');const d=Object.getOwnPropertyDescriptor(value,'status');if(!d?.enumerable||!('value'in d))fail('INVALID_REWARD_DATA');return d.value;}
/** Local duplicate barrier only. The future server must enforce durable exact-once. */
export function createPostRewardFlow(provider=createUnavailablePostRewardProvider()){
  let current=null,pending=null,busy=false;
  return freeze({
    async loadCampaigns(signal){current=null;const raw=await provider.listCampaigns({signal});if(signal?.aborted)fail('REWARD_REQUEST_CANCELLED');const clean=statusOf(raw)==='catalogue'?catalogue(raw):providerResult(raw);if(clean.status==='catalogue')current=clean;return clean;},
    campaigns:()=>current?.campaigns??freeze([]),
    async submit(value,signal){
      const clean=reviewPostRewardProof(value);if(clean.campaignId===null)return postRewardReadiness();
      const selected=current?.campaigns.find(item=>item.id===clean.campaignId);if(!selected||selected.platform!==clean.platform||selected.format!==clean.format)fail('INVALID_REWARD_CAMPAIGN');
      const requestKey=[clean.campaignId,clean.platform,clean.proof.postId].join(':');if(busy)fail('REWARD_SUBMISSION_UNRESOLVED');if(pending){if(pending.requestKey===requestKey&&pending.claim&&pending.status!=='submission_unknown')return freeze({status:pending.status,claimId:pending.claim,financialCredit:false});if(pending.status!=='rejected')fail('REWARD_SUBMISSION_UNRESOLVED');}busy=true;pending={requestKey,claim:null,status:'submission_unknown'};
      try{const result=providerResult(await provider.submitProof({review:clean,requestKey},{signal}));if(result.accepted===false)pending=null;else pending={requestKey,claim:result.claimId,status:result.status};return result;}
      catch{pending.status='submission_unknown';return freeze({status:'submission_unknown',financialCredit:false,claimId:pending.claim});}finally{busy=false;}
    },
    async status(signal){
      if(!pending)return postRewardReadiness();const result=providerResult(await provider.getStatus({requestKey:pending.requestKey,claimId:pending.claim},{signal}));if(result.claimId){if(pending.claim&&result.claimId!==pending.claim)fail('INVALID_REWARD_DATA');pending={...pending,claim:result.claimId,status:result.status};}return result;
    },
    snapshot:()=>freeze({status:pending?.status??'not_submitted',claimId:pending?.claim??null,financialCredit:false}),
  });
}
function validBook(value){
  exact(value,['schema','nextId','drafts']);if(value.schema!==SCHEMA||!Number.isSafeInteger(value.nextId)||value.nextId<1||value.nextId>1_000_000||!Array.isArray(value.drafts)||value.drafts.length>10)fail('INVALID_REWARD_DRAFTS');const ids=new Set(),drafts=[];
  for(const record of value.drafts){exact(record,['id','format','platform','status']);if(typeof record.id!=='string'||!/^reward-draft-[1-9][0-9]{0,5}$/.test(record.id)||Number(record.id.slice(13))>=value.nextId||ids.has(record.id)||record.status!=='local_draft')fail('INVALID_REWARD_DRAFTS');ids.add(record.id);drafts.push(freeze({id:record.id,...choices({format:record.format,platform:record.platform}),status:'local_draft'}));}return freeze({schema:SCHEMA,nextId:value.nextId,drafts});
}
const empty=()=>validBook({schema:SCHEMA,nextId:1,drafts:[]});
export function createPostRewardDraftStore(storage){
  if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function'||typeof storage.removeItem!=='function')fail('REWARD_STORAGE_UNAVAILABLE');
  const readRaw=()=>{try{return storage.getItem(POST_REWARD_DRAFT_KEY);}catch{fail('REWARD_STORAGE_UNAVAILABLE');}};
  const load=()=>{const raw=readRaw();if(raw===null)return {raw,state:empty()};if(typeof raw!=='string'||raw.length>8192)fail('INVALID_REWARD_DRAFTS');try{return {raw,state:validBook(JSON.parse(raw))};}catch{fail('INVALID_REWARD_DRAFTS');}};
  const save=(raw,value)=>{const state=validBook(value),next=JSON.stringify(state);if(readRaw()!==raw)fail('REWARD_DRAFT_CHANGED');try{storage.setItem(POST_REWARD_DRAFT_KEY,next);}catch{fail('REWARD_STORAGE_UNAVAILABLE');}if(readRaw()!==next)fail('REWARD_DRAFT_NOT_SAVED');return state;};
  return freeze({
    list:()=>load().state.drafts,
    save(value){const selected=choices(value),{raw,state}=load(),existing=state.drafts.find(item=>item.format===selected.format&&item.platform===selected.platform);if(existing)return existing;if(state.drafts.length===10||state.nextId===1_000_000)fail('REWARD_DRAFT_LIMIT');const record=freeze({id:'reward-draft-'+state.nextId,...selected,status:'local_draft'});save(raw,{...state,nextId:state.nextId+1,drafts:[...state.drafts,record]});return record;},
    remove(id){const {raw,state}=load();if(!state.drafts.some(item=>item.id===id))fail('UNKNOWN_REWARD_DRAFT');return save(raw,{...state,drafts:state.drafts.filter(item=>item.id!==id)}).drafts;},
    clear(){try{storage.removeItem(POST_REWARD_DRAFT_KEY);}catch{fail('REWARD_STORAGE_UNAVAILABLE');}if(readRaw()!==null)fail('REWARD_DRAFT_NOT_SAVED');return empty();},
  });
}
