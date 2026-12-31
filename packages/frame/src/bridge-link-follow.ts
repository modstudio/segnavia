import type { Scripts } from '@segnavia/format'
import { MESSAGE } from './frame-message-types.ts'
import { LINK_FOLLOW_LIMIT } from './link-follow-message.ts'

interface LinkReporting {
  scripts: Scripts
  reportLinks?: boolean | undefined
}

function reportsLinks({ scripts, reportLinks }: LinkReporting): boolean {
  return scripts === 'refuse' && reportLinks === true
}

/**
 * Opens an author's closed shadow roots in a document that reports links. A
 * click inside a closed root hides the link from the bridge, which would let
 * it navigate the frame, and no script runs that could tell the two apart.
 */
export function openShadowRoots(html: string, options: LinkReporting): string {
  if (!reportsLinks(options)) return html
  return html.replace(/<template(?:[^>"']|"[^"]*"|'[^']*')*>/gi, (tag) =>
    tag.replace(/(\sshadowrootmode\s*=\s*["']?)closed(?=["'\s/>])/gi, '$1open'),
  )
}

/**
 * Reports a followed link instead of letting it navigate the frame. It runs
 * after the bridge's own click handler, which has already answered a fragment
 * link by the time this one sees the click.
 *
 * The sanitizer keeps an address on `a`, `area` and SVG `a`. The composed path
 * finds each through nested children and open shadow roots. A click on an SVG
 * `use` names only the `use`, so the element it draws is read instead: a drawn
 * link is reported, and a copy that merely holds links is cancelled, because
 * the click does not say which of them the reader chose.
 */
export function linkFollowBridgeScript(options: LinkReporting): string {
  if (!reportsLinks(options)) return ''
  return `var HTML='http://www.w3.org/1999/xhtml',SVG='http://www.w3.org/2000/svg';
var hrefOf=function(node){
var href=node.getAttribute('href');
return href===null&&node.namespaceURI===SVG?node.getAttribute('xlink:href'):href;
};
var linkAddress=function(node){
var name=node.localName,space=node.namespaceURI;
return (name==='a'&&(space===HTML||space===SVG))||(name==='area'&&space===HTML)?hrefOf(node):null;
};
var isFragment=function(href){return /^[\\x00-\\x20]*#/.test(href);};
var drawnBy=function(node){
if(node.localName!=='use'||node.namespaceURI!==SVG)return null;
var href=hrefOf(node);
if(!href||!isFragment(href))return null;
return node.getRootNode().getElementById(decodeFragment(href.slice(href.indexOf('#')+1)));
};
var holdsLink=function(node,seen){
if(seen.indexOf(node)>=0)return false;
seen.push(node);
var href=linkAddress(node);
if(href!==null&&!isFragment(href))return true;
var drawn=drawnBy(node);
if(drawn&&holdsLink(drawn,seen))return true;
for(var c=0;c<node.children.length;c++){if(holdsLink(node.children[c],seen))return true;}
return false;
};
window.addEventListener('click',function(e){
if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
var path=e.composedPath();
for(var p=0;p<path.length;p++){
var node=path[p];if(node.nodeType!==1)continue;
if(node.tagName==='BUTTON'&&node.hasAttribute('data-segnavia-sound'))return;
var drawn=drawnBy(node),href=linkAddress(drawn||node);
if(href===null){if(drawn&&holdsLink(drawn,[])){e.preventDefault();return;}continue;}
if(isFragment(href))return;
e.preventDefault();
if(href.length<=${String(LINK_FOLLOW_LIMIT)})post({type:'${MESSAGE.linkFollow}',href:href});
return;
}
});
`
}
