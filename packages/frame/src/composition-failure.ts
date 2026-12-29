export const COMPOSE_FAILURE_ATTRIBUTE = 'data-segnavia-compose-failure'
export const COMPOSE_FAILURE_TEXT_LIMIT = 1024

// A script error, as against a refusal, is named after the part that threw it.
const IS_SCRIPT_ERROR = '/^(Reference|Type|Syntax)Error$/.test(error&&error.name)'

// The composer's refusal report. Until the composer's own `try` takes over, an
// error thrown while the script sets itself up reaches it through the window. A
// script error names the composer; a refusal keeps its own words.
export function composerFailureHandlers(): string {
  return `var fail=function(reason){var text=String(reason).slice(0,${COMPOSE_FAILURE_TEXT_LIMIT});document.documentElement.setAttribute('${COMPOSE_FAILURE_ATTRIBUTE}',text||'book composition failed without a reported reason');};var failScript=function(error){var text=error instanceof Error?error.message:String(error);if(${IS_SCRIPT_ERROR})text='page composer: '+text;fail(text);};var scriptError=function(event){window.removeEventListener('error',scriptError);failScript(event.error||event.message);};window.addEventListener('error',scriptError);`
}

// The same for a layout provider phase, as the body of the frame's `catch`.
export function layoutFailureHandler(): string {
  return `function(error){var text=String(error&&error.message||error);if(${IS_SCRIPT_ERROR})text='layout providers: '+text;text=text.slice(0,${COMPOSE_FAILURE_TEXT_LIMIT});document.documentElement.setAttribute('${COMPOSE_FAILURE_ATTRIBUTE}',text);post({type:'segnavia:compose-failure',text:text});return new Promise(function(){});}`
}
