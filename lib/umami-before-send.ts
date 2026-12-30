import { CONSENT_COOKIE, CONSENT_MAX_AGE, CONSENT_VERSION } from './cookie-consent'

// Umami calls this hook before every event. Returning null drops the event, so
// visits to the admin console and staff portal stay out of the visitor figures.
// It ships as an inline script because Umami looks the function up on `window`.
export const UMAMI_BEFORE_SEND = 'dermaspaceUmamiBeforeSend'

export const UMAMI_BEFORE_SEND_SCRIPT = `window.${UMAMI_BEFORE_SEND}=function(type,payload){
try{
var item=document.cookie.split(';').map(function(v){return v.trim();}).find(function(v){return v.indexOf('${CONSENT_COOKIE}=')===0;});
var choice=JSON.parse(decodeURIComponent(item?item.slice(${CONSENT_COOKIE.length + 1}):''));
if(choice.version!==${CONSENT_VERSION}||choice.analytics!==true||!Number.isFinite(choice.updatedAt)||choice.updatedAt>Date.now()||Date.now()-choice.updatedAt>=${CONSENT_MAX_AGE * 1000})return null;
}catch(e){return null;}
try{var url=payload&&payload.url||location.href;
var path=new URL(url,location.origin).pathname;
if(/^\\/(admin|staff)(\\/|$)/i.test(path))return null;}catch(e){}
return payload;};`
