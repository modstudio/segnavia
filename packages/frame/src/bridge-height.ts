import { MESSAGE } from './frame-message-types.ts'

export const HEIGHT_REPORT_START_FUNCTION = 'startHeightReporting'

export function heightReporter(reportHeight: boolean | 'body' | undefined): string {
  if (reportHeight === false) return ''
  const target = reportHeight === 'body' ? 'body' : 'documentElement'
  const observe =
    reportHeight === 'body'
      ? `function ${HEIGHT_REPORT_START_FUNCTION}(){if(window.ResizeObserver)new ResizeObserver(report).observe(document.body);report();}`
      : `if(window.ResizeObserver){new ResizeObserver(report).observe(document.documentElement);}
document.addEventListener('DOMContentLoaded',report);window.addEventListener('load',report);`
  return `var pending=false,lastHeight=null;function send(){pending=false;var height=Math.ceil(document.${target}.getBoundingClientRect().height);if(height===lastHeight)return;lastHeight=height;post({type:'${MESSAGE.height}',height:height});}
function report(){if(pending)return;pending=true;setTimeout(send,0);}
${observe}`
}
