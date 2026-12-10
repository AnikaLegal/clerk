// Retool workflow JavaScript block "failureAlert": the global error handler.
// Posts the failure to the tech channel through the workflow function
// slackAlert. It can run before setup has, so it doesn't rely on setup.
const run = workflowContext.currentRun || {};
const details = run.errorDetails || {};
const where = details.blockName ? ` at ${details.blockName}` : "";
const message = String(details.errorMessage || run.error || "no error message").replace(/^Error: /, "");
const staging = workflowContext.environment === "production" ? "" : " (staging)";
const link = `https://anika.retool.com/workflows/${workflowContext.workflowId}?runId=${run.workflowRunId}`;
const text = `The Case Team report run failed${where}${staging}: ${message}\n<${link}|Open the run>`;
await slackAlert(text);
console.log(text);
return text;
