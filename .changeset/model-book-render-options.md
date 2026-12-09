---
'@segnavia/render': patch
---

RENDER_OPTION_SCHEMAS, parseRenderCallOptions and renderOptionJsonSchemas now cover bookPdf and bookPlan, and BookPdfOptions and BookPlanOptions derive their serializable fields from those schemas.

Malformed bookPdf and bookPlan breaks now refuse with `<call> options.breaks needs to be a list of strings; pass a list of strings or omit breaks to clear this refusal.` instead of being accepted. When progress and a later data field are both malformed, the data-field refusal is reported first.
