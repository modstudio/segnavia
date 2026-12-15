export function composerReplayScript(lineNotes: boolean): string {
  const labels = lineNotes
    ? `var replayLabels=applyLineLabels(input,config.plan,config.lineNumbers,config.lineNoteSeries,document);
if(replayLabels.refusals.length){fail(replayLabels.refusals[0]);return;}
if(replayLabels.missing.length){
fail('line-keyed note labels for '+replayLabels.missing.join(', ')+' could not be matched to their note bodies and series; '+
'keep each generated line label and its declared series to clear this refusal');return;}`
    : ''
  return `if(config.plan){
planFolios=config.plan;fillPageReferences(config.plan.pages);${labels}
input=measureInput();var replayContinuation=measurementContinuation(input,config.plan.pages.length);
if(replayContinuation)return replayContinuation===true?undefined:replayContinuation;
var replayed=config.sliceName?replayPlanSlice(input,config.plan,config.only):replayPlan(input,config.plan,config.numbering);
if(!replayed.ok){
var refusal=config.sliceName?'The '+config.sliceName+" chunk's plan "+replayed.refusal:replayed.refusal;
fail(refusal);return;
}
plan=replayed.plan;planFolios=plan;
}`
}
