import { CONTENTS_PAGE_REFERENCE_SELECTOR, PAGE_REFERENCE_SELECTOR } from '@segnavia/html'

export function composerPageReferenceScript(): string {
  return `var targetPageIndex=function(id,pages){
var element=document.getElementById(id);var index;
if(!element)return pageIndexForTarget(pages,{flow:id});
else{
var flow=element.closest('[data-segnavia-flow]');if(!flow)return undefined;
var flowId=flow.getAttribute('data-segnavia-flow')||'';
var holder=element.closest('[data-segnavia-designed-page],[data-segnavia-templated-page]');
var heldPage=holder?Number(holder.getAttribute('data-segnavia-designed-page')||holder.getAttribute('data-segnavia-templated-page')):undefined;
var target={flow:flowId};
if(heldPage)target.heldPage=heldPage;else target.top=element.getBoundingClientRect().top-originTop(flow);
index=pageIndexForTarget(pages,target);
}
return index;
};
var pageForTarget=function(id,pages,authored){
var element=document.getElementById(id);
var published=!element&&config.pageTargets&&Object.hasOwn(config.pageTargets,id)?config.pageTargets[id]:undefined;
var index=published?published.page-1:targetPageIndex(id,pages);
if(index===undefined)return '';
var division=published?published.division:(pages[index].sequence==='front'?'frontMatter':'body');
var options={folioPrints:planFolios.folioPrints,division:division,authored:authored};
var result=pageReferenceFolio(id,index+1,planFolios.folios,options);
if(result.refusal){fail(result.refusal);return '';}return result.folio;
};
var publishPageTargets=function(pages){var targets={};
var nodes=document.querySelectorAll('[data-segnavia-galleys] [id]');
for(var i=0;i<nodes.length;i++){var id=nodes[i].id;var index=targetPageIndex(id,pages);
if(id&&index!==undefined)targets[id]={page:index+1,division:pages[index].sequence==='front'?'frontMatter':'body'};}
var carrier=document.createElement('script');carrier.type='application/json';carrier.setAttribute('data-segnavia-targets','');
carrier.textContent=JSON.stringify(targets).replace(/</g,'\\u003c');document.body.append(carrier);};
var pageReferences=function(){return document.querySelectorAll('${PAGE_REFERENCE_SELECTOR}');};
var pageReferenceId=function(node){var href=node.getAttribute('href')||'';return href.charAt(0)==='#'?href.slice(1):href.slice('segnavia:target/'.length);};
var authoredPageReference=function(node){return !node.matches('${CONTENTS_PAGE_REFERENCE_SELECTOR}');};
var fillPageReferences=function(pages){var nodes=pageReferences();
for(var i=0;i<nodes.length;i++){var id=pageReferenceId(nodes[i]);
var folio=pageForTarget(id,pages,authoredPageReference(nodes[i]));nodes[i].textContent=folio;
nodes[i].setAttribute('dir',resolveDirection(config.dir,config.lang,folio));}};
var unsettledPageReferences=function(pages){var nodes=pageReferences();var ids=[];
for(var i=0;i<nodes.length;i++){var id=pageReferenceId(nodes[i]);
var moved=nodes[i].textContent!==pageForTarget(id,pages,authoredPageReference(nodes[i]));
if(moved&&ids.indexOf(id)<0)ids.push(id);}return ids;};`
}
