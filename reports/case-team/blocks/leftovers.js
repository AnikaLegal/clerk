// Retool workflow JavaScript block "leftovers": finds placeholders still in
// the filled deck (read back by readDeck), such as a misspelt one in a
// hand-edited template or a chart that wasn't swapped in.
// The pattern is built from single characters: Retool's editor reads a
// literal double brace as its own template syntax.
const open = "\\{" + "\\{";
const close = "\\}" + "\\}";
const pattern = new RegExp(open + "\\s*([A-Za-z0-9_]+)\\s*" + close, "g");

// The text of every shape and table cell in the deck, each joined up, since
// formatting can split a placeholder across text runs.
const texts = [];
const collect = (text) => {
  texts.push(
    ((text && text.textElements) || []).map((element) => (element.textRun ? element.textRun.content : "")).join(""),
  );
};
const visit = (elements) => {
  for (const element of elements || []) {
    if (element.shape) collect(element.shape.text);
    for (const row of (element.table && element.table.tableRows) || []) {
      for (const cell of row.tableCells || []) collect(cell.text);
    }
    if (element.elementGroup) visit(element.elementGroup.children);
  }
};
for (const slide of readDeck.data.slides || []) visit(slide.pageElements);
const names = [...new Set(texts.flatMap((text) => [...text.matchAll(pattern)].map((m) => m[1])))];

const warnings = [...figures.data.warnings];
if (names.length) {
  warnings.push(`The deck still has unfilled placeholders: ${names.join(", ")}. Check the template's spelling, or add the figure.`);
}
for (const warning of warnings) console.log(`Warning: ${warning}`);
return { names, warnings };
