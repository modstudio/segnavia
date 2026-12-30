const WINDOW_PLACEMENT_SCRIPT = `
var windowTrimIndexes=new WeakMap();
// A galley block does not move, so its lines are read once however many pages it spans.
var windowExtents=new WeakMap();
var windowExtent=function(element,origin){
  var held=windowExtents.get(element);
  if(!held){held=blockExtent(element,origin);windowExtents.set(element,held);}
  return held;
};
var trimStyle=function(element,pseudo){return getComputedStyle(element,pseudo);};
var assembleWindowBlock=function(source,win,index,origin,trimIndex,trim,marginBlockStart){
  var held=trim?trimWindowClone(source,win,trimIndex,{styleFor:trimStyle,cloneElement:cloneSource}):cloneSource(source,true);
  pruneAuthorColumnClone(cFacts,source,held,win);
  if(win.columns>1){
    var sets=held.querySelectorAll('[data-segnavia-direction-rules][data-columns]');
    if(held.matches('[data-segnavia-direction-rules][data-columns]'))sets=[held,...sets];
    for(var set of sets)set.style.setProperty('border-block-color','transparent','important');
  }
  var childStyle=getComputedStyle(source);
  if(forcedPageBreak(childStyle.breakBefore))held.style.breakBefore='auto';
  if(forcedPageBreak(childStyle.breakAfter))held.style.breakAfter='auto';
  held.setAttribute('data-segnavia-block',String(index));
  if(marginBlockStart!==undefined)held.style.marginBlockStart=marginBlockStart;
  stripCloneIds(held,source,win.start,win.end,origin,blockLines);
  return held;
};
var placeWindow=function(area,win,opening,textArea,geometry,folio,bm){
  var flow=document.querySelector('[data-segnavia-flow="'+win.flow+'"]');
  if(!flow)return;
  var c=placeColumns(cFacts,flow,win,[textArea.width,geometry.columnGap]);
  var view=createWindowView(document,win,c);
  var clone=cloneSource(flow,false);
  positionWindowClone(clone,win.start,textArea.width,c.offset);
  var origin=originTop(flow);
  var flowRect=flow.getBoundingClientRect();
  var flowStyle=getComputedStyle(flow);
  var columnSpan=inlineColumnSpan(flowRect,flowStyle.direction,c.width);
  var placed=0;
  var children=flow.children;
  var trimIndex=windowTrimIndexes.get(flow);
  if(!trimIndex){
    trimIndex=indexWindowTrimTree(flow,origin,trimStyle,document.styleSheets);
    windowTrimIndexes.set(flow,trimIndex);
  }
  var measurements=bm[win.flow];
  if(!measurements){
    measurements=measureWindowBoundaries(children,{origin:origin,boundaryClass:'__BOUNDARY_CLASS__'},blockLines);
    bm[win.flow]=measurements;
  }
  var boundaryPlacements=windowBoundaryPlacements(measurements,win);
  for(var i=0;i<children.length;i++){
    var child=children[i];
    var childKind=measurements.kinds[i];
    if(childKind==='ignored')continue;
    if(childKind==='boundary'&&boundaryPlacements.anchored[i])continue;
    var extent=windowExtent(child,origin);
    if(!(extent.bottom>win.start&&extent.top<win.end))continue;
    if(config.preflight&&config.preflight['inline-overflow']!=='off'){
      var tag=child.tagName.toLowerCase();
      var subject=blockSubject(child,win.flow+' '+tag+' block '+i);
      var ink=inkBounds(child,child);
      var entry=inlineOverflowEntry(
        {left:ink.left,right:ink.right},columnSpan,subject,folio||'',__PX_PER_MM__,__SUBJECT_LIMIT__
      );
      if(entry){
        var duplicate=preflightEntries.some(function(held){
          return held.check==='inline-overflow'&&held.subject===entry.subject;
        });
        if(!duplicate)preflightEntries.push(entry);
      }
    }
    if(placed===0){
      var spacerProperties=windowSpacerProperties(windowContentTop(child.getBoundingClientRect().top,origin));
      var spacer=document.createElement('div');
      spacer.setAttribute('data-segnavia-window-spacer','');
      spacer.style.cssText='display:block;block-size:0;padding-block-start:'+
        spacerProperties.paddingBlockStart+'px;margin:0;margin-block-end:'+
        spacerProperties.marginBlockEnd+'px;border:0;overflow:hidden;';
      clone.append(spacer);
    }
    appendWindowBoundaries(clone,boundaryPlacements.byAnchor[i],children,function(child){return cloneSource(child,true);});
    var marginBlockStart=placed===0?'0':undefined;
    var held=assembleWindowBlock(child,win,i,origin,trimIndex,true,marginBlockStart);
    clone.append(held);
    placed+=1;
  }
  var destination=windowDestination(opening,win,flowStyle.borderBlockStartWidth);
  addMissingComposerHeadings(clone,document,win.flow,opening?destination.start:undefined,outlineEntries);
  placeWindowDestination(clone,destination,document);
  view.append(clone);
  area.append(view);
};
// Compares each trimmed copy with the galley once it is settled, and returns how many it had to replace.
var validateTrimmedWindows=function(){
  var replaced=0;
  var views=document.querySelectorAll('[data-segnavia-pages] [data-segnavia-window]');
  for(var i=0;i<views.length;i++){
    var view=views[i];
    var selector='[data-segnavia-galley-source] [data-segnavia-flow="'+view.getAttribute('data-flow')+'"]';
    var flow=document.querySelector(selector);
    if(!flow)continue;
    var mismatches=trimmedWindowMismatchBlocks(view,flow,blockLines);
    for(var m=0;m<mismatches.length;m++){
      var blockIndex=mismatches[m];
      var current=view.querySelector('[data-segnavia-block="'+blockIndex+'"]');
      var source=flow.children[blockIndex];
      if(!current||!source)continue;
      var win={start:Number(view.getAttribute('data-start')),end:Number(view.getAttribute('data-end'))};
      win.columns=Number(view.getAttribute('data-columns'));
      var held=assembleWindowBlock(
        source,win,blockIndex,originTop(flow),undefined,false,current.style.marginBlockStart
      );
      current.replaceWith(held);
      replaced+=1;
    }
  }
  return replaced;
};
var settleTrimmedWindows=function(){
  settleWindowFirstBlocks();
  if(validateTrimmedWindows())settleWindowFirstBlocks();
};
var alignWindowPhases=function(){
  var views=document.querySelectorAll('[data-segnavia-pages] [data-segnavia-window]');
  for(var i=0;i<views.length;i++){
    var view=views[i];
    var flowId=view.getAttribute('data-flow')||'';
    var flow=document.querySelector('[data-segnavia-galley-source] [data-segnavia-flow="'+flowId+'"]');
    if(!flow)continue;
    var planned=config.flowPixelPhases&&Object.hasOwn(config.flowPixelPhases,flowId)
      ?config.flowPixelPhases[flowId]:undefined;
    var source=(planned===undefined?flow.getBoundingClientRect().top:planned)+Number(view.getAttribute('data-start'));
    var placed=view.getBoundingClientRect().top;
    view.style.insetBlockStart=(parseFloat(view.style.insetBlockStart)+pixelPhaseOffset(source,placed))+'px';
    var clone=view.firstElementChild;
    if(clone)clone.style.insetBlockStart=(parseFloat(clone.style.insetBlockStart)+__EDGE_INSET__)+'px';
  }
};
`

export function composerWindowPlacementScript(boundaryClass: string, pxPerMm: number, subjectLimit: number, edgeInset: number): string {
  return WINDOW_PLACEMENT_SCRIPT.replaceAll('__BOUNDARY_CLASS__', boundaryClass)
    .replaceAll('__PX_PER_MM__', String(pxPerMm))
    .replaceAll('__SUBJECT_LIMIT__', String(subjectLimit))
    .replaceAll('__EDGE_INSET__', String(edgeInset))
}
