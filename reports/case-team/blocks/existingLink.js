// Retool workflow JavaScript block "existingLink": the link to the report
// that already exists for the month. Only a re-run gets here, so the note
// goes to the tech channel through the workflow function slackAlert.
const link = `https://docs.google.com/presentation/d/${findExisting.data.files[0].id}/edit`;
const staging = setup.data.environment === "production" ? "" : " (staging)";
const text = `The Case Team report for ${figures.data.values.report_month} already exists, so this run made nothing${staging}: <${link}|${figures.data.deckName}>. Run it with force to replace it.`;
await slackAlert(text);
console.log(text);
return link;
