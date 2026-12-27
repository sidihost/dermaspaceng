// Umami calls this hook before every event. Returning null drops the event, so
// visits to the admin console and staff portal stay out of the visitor figures.
// It ships as an inline script because Umami looks the function up on `window`.
export const UMAMI_BEFORE_SEND = 'dermaspaceUmamiBeforeSend'

export const UMAMI_BEFORE_SEND_SCRIPT = `window.${UMAMI_BEFORE_SEND}=function(type,payload){
try{var url=payload&&payload.url||location.href;
var path=new URL(url,location.origin).pathname;
if(/^\\/(admin|staff)(\\/|$)/i.test(path))return null;}catch(e){}
return payload;};`
