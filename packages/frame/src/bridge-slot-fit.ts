import { FITTED_SLOT_MODES } from '@segnavia/html'
import { embeddedPathInkFunctions } from './bridge-path-ink.ts'
import { embeddedSlotSubjectFunctions } from './bridge-slot-subject.ts'
import { INK_CENTER_SELECTOR, INK_CENTERED_ATTRIBUTE } from './document-slot-fit.ts'
import { embeddedSlotLineFunctions, GALLEY_SOURCE_SELECTOR } from './slot-lines.ts'

const joinedBoxPaint = `var paintJoinedBoxes=function(){
var ends=document.querySelectorAll('[data-segnavia-box-end]');
for(var i=0;i<ends.length;i++){
var end=ends[i],wrapper=end.parentElement;
var next=wrapper&&wrapper.hasAttribute('data-segnavia-paragraph-rules')?wrapper.nextElementSibling:end.nextElementSibling;
if(next&&next.hasAttribute('data-segnavia-paragraph-rules'))next=next.querySelector(':scope > [data-segnavia-box-start]');
if(!next||!next.hasAttribute('data-segnavia-box-start'))continue;
var rect=end.getBoundingClientRect();
var gap=next.getBoundingClientRect().top-rect.bottom;
if(end.closest('[data-segnavia-pages]')&&end.style.getPropertyValue('--segnavia-box-gap'))continue;
var style=getComputedStyle(end);
end.style.setProperty('--segnavia-box-content',gap>0?'""':'none');
end.style.setProperty('--segnavia-box-gap',Math.max(0,gap)+'px');
end.style.setProperty('--segnavia-box-start-width',style.borderInlineStartWidth);
end.style.setProperty('--segnavia-box-end-width',style.borderInlineEndWidth);
}
};
window.segnaviaPaintJoinedBoxes=paintJoinedBoxes;`

export function slotFitBridgeScript(message: string): string {
  return `${embeddedSlotSubjectFunctions()}
${embeddedPathInkFunctions()}
${embeddedSlotLineFunctions()}
${joinedBoxPaint}
var slotFitTries=0;
var slotFitElements=[],slotFitSlots=Object.create(null),slotFitLines=[],slotFitPosted=false;
var slotFit=function(done,postResult){var marked=document.querySelectorAll('[data-slot-overflow]'),inked=document.querySelectorAll('${INK_CENTER_SELECTOR}');if(!marked.length&&!inked.length){if(done)done(slotFitSlots);return;}
var retry=function(){slotFit(done,postResult);};
var wait=function(){if(!window.requestAnimationFrame){setTimeout(retry,50);return;}var finished=false;var finish=function(){if(finished)return;finished=true;retry();};var fallback=setTimeout(finish,50);window.requestAnimationFrame(function(){clearTimeout(fallback);finish();});};
if(document.documentElement.getClientRects().length===0){wait();return;}
if(inked.length){alignInkCentered(inked);document.documentElement.setAttribute('${INK_CENTERED_ATTRIBUTE}','');}
if(!marked.length){if(done)done(slotFitSlots);return;}
var slots=slotFitSlots;var rank={unmeasured:-1,fit:0,shrunk:1,overflowed:2};
var unlaid=false,markedKeys=Object.create(null);
var record=function(key,state){if(slots[key]===undefined||rank[state]>rank[slots[key]])slots[key]=state;};
for(var s=0;s<marked.length;s++){var element=marked[s];
var parts=element.getAttribute('data-slot-overflow').split(':');var key;try{key=decodeURIComponent(parts[0]);}catch(error){continue;}
var mode=parts[1];if(${JSON.stringify(FITTED_SLOT_MODES)}.indexOf(mode)===-1)continue;markedKeys[key]=true;
if(slotFitElements.indexOf(element)!==-1)continue;
if(element.getClientRects().length===0&&element.closest('${GALLEY_SOURCE_SELECTOR}'))continue;
if(element.getClientRects().length===0){unlaid=true;continue;}
var subject=slotSubject(element);
if(!subject.measurable){record(key,'unmeasured');slotFitElements.push(element);continue;}
var fits=subject.fits,target=subject.target,state='fit';
if(mode==='truncate'){subject.truncate();state=fits()?'fit':'overflowed';}
else if(mode==='shrink'){var fitted=element.getAttribute('data-segnavia-fit-state');
if(fitted){state=fitted==='shrunk'?'shrunk':fits()?'fit':'overflowed';}else{
var size=parseFloat(target.style.fontSize);if(!isFinite(size))size=parseFloat(window.getComputedStyle(target).fontSize);
var minimum=parseFloat(parts[2]);
if(!isFinite(size)||!isFinite(minimum)||minimum<1||minimum>size){if(!subject.onPath||fits())continue;state='overflowed';}
else{var measurements=1;if(fits()){state='fit';}else{target.style.fontSize=minimum+'px';measurements++;if(!fits()){state='overflowed';}else{var low=minimum,high=size,best=minimum;while(measurements<64&&high-low>.01){var middle=(low+high)/2;target.style.fontSize=middle+'px';measurements++;if(fits()){best=middle;low=middle;}else{high=middle;}}target.style.fontSize=best+'px';state='shrunk';}}}}}
else if(mode==='refuse'){state=fits()?'fit':'overflowed';}
if(state==='overflowed')subject.drawWhole();record(key,state);slotFitElements.push(element);
if(subject.line)slotFitLines.push({element:element,key:key,line:subject.line()});}
if(unlaid&&slotFitTries<40){slotFitTries++;wait();return;}
for(var markedKey in markedKeys){if(slots[markedKey]===undefined)slots[markedKey]='unmeasured';}
if(postResult!==false&&!slotFitPosted){slotFitPosted=true;
post({type:'${message}',slots:slots,lines:collectSlotLines(slotFitLines,marked)});}if(done)done(slots);};`
}
