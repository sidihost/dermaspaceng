import { randomBytes } from 'node:crypto'
import type { ReplayEvent } from './session-replay'

/** Standalone, trusted player shell. Recordings are DATA, never page HTML.
 * rrweb creates a second iframe sandboxed without scripts. This document's
 * restrictive CSP is inherited by that about:blank replay frame.
 */
export function replayPlayerDocument(events: ReplayEvent[], origin: string) {
  const nonce = randomBytes(24).toString('base64')
  const data = JSON.stringify(events).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
  const csp = [
    "default-src 'none'", `script-src 'nonce-${nonce}'`, "style-src 'unsafe-inline'",
    `img-src ${origin}/images/ ${origin}/_next/static/media/ data:`,
    `font-src ${origin}/_next/static/media/`, `frame-src 'self'`,
    "connect-src 'none'", "media-src 'none'", "object-src 'none'",
    "form-action 'none'", "base-uri 'none'", "frame-ancestors 'self'",
  ].join('; ')
  return { csp, html: `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#f9fafb;font-family:Arial,sans-serif}#root{position:absolute;top:0;left:0;transform-origin:top left}.replayer-wrapper{position:relative}.replayer-wrapper iframe{border:0;display:block}.replayer-mouse{position:absolute;width:14px;height:14px;border-radius:50%;background:#7b2d8e;outline:4px solid #d2a8dc80;z-index:10000;pointer-events:none;transition:left .1s,top .1s}.replayer-mouse.active{outline-width:12px}.replayer-mouse-tail{position:absolute;inset:0;pointer-events:none}#error{padding:24px;color:#40144d;font-size:14px}</style>
</head><body><div id="root"></div><div id="error" hidden>We could not play this recording. Go back and try another one.</div>
<script nonce="${nonce}" src="/vendor/rrweb-2.4.2.min.js"></script>
<script nonce="${nonce}">
(() => {
 const events=${data};
 const root=document.getElementById('root');
 const send=(type,data={})=>parent.postMessage({source:'dermaspace-replay',type,...data},location.origin);
 try {
   const player=new rrweb.Replayer(events,{root,showWarning:false,showDebug:false,mouseTail:false,triggerFocus:false,UNSAFE_replayCanvas:false});
   const duration=player.getMetaData().totalTime;
   function fit(){
     const w=Number(player.iframe.getAttribute('width'))||events.find(e=>e.type===4)?.data.width||390;
     const h=Number(player.iframe.getAttribute('height'))||events.find(e=>e.type===4)?.data.height||844;
     const scale=Math.min(innerWidth/w,innerHeight/h,1);
     root.style.transform='scale('+scale+')';root.style.left=Math.max(0,(innerWidth-w*scale)/2)+'px';
   }
   player.on('resize',fit);player.on('finish',()=>send('finished'));
   player.pause(0);fit();addEventListener('resize',fit);
   addEventListener('message',e=>{
     if(e.source!==parent||e.origin!==location.origin||e.data?.source!=='dermaspace-admin')return;
     const m=e.data;
     if(m.type==='play')player.play(Math.max(0,Math.min(duration,Number(m.time)||0)));
     if(m.type==='pause')player.pause();
     if(m.type==='seek')player.pause(Math.max(0,Math.min(duration,Number(m.time)||0)));
     if(m.type==='speed'&&[.5,1,1.5,2].includes(m.speed))player.setConfig({speed:m.speed});
   });
   setInterval(()=>send('time',{time:player.getCurrentTime(),playing:player.isPlaying()}),250);
   const pages=events.filter(e=>e.type===5&&e.data.tag==='route').map(e=>({path:e.data.payload.path,time:e.timestamp-events[0].timestamp}));
   send('ready',{duration,pages});fit();
 }catch(e){root.hidden=true;document.getElementById('error').hidden=false;send('error')}
})();
</script></body></html>` }
}
