import { MESSAGE } from './frame-message-types.ts'

// Internal to the frame document: a composer script runs outside the bridge's closure, so it hands its reports over here.
const FRAME_REPORT_EVENT = 'segnavia:frame-report'
const HANDED_OVER = [MESSAGE.preflight, MESSAGE.bookPlace]

/** The statement a script outside the bridge uses to report `message`, an expression in that script. */
export function frameReportStatement(message: string): string {
  return `document.dispatchEvent(new CustomEvent('${FRAME_REPORT_EVENT}',{detail:${message}}));`
}

/**
 * The bridge's one way out. With a token it sends a copy that carries it, so
 * the token never reaches an object another script holds. `handover` also
 * forwards the two reports a composer script makes.
 */
export function postBridgeScript(token: string | undefined, handover: boolean): string {
  const post = token === undefined ? `var post=function(m){parent.postMessage(m,'*')};` : tokenPostScript(token)
  if (!handover) return post
  return `${post}
document.addEventListener('${FRAME_REPORT_EVENT}',function(e){
  var report=e.detail;
  if(report&&${JSON.stringify(HANDED_OVER)}.indexOf(report.type)!==-1)post(report);
});`
}

function tokenPostScript(token: string): string {
  return `var post=function(m){
  var sent={};
  for(var field in m)sent[field]=m[field];
  sent.token=${JSON.stringify(token).replace(/</g, '\\u003c')};
  parent.postMessage(sent,'*');
};`
}
