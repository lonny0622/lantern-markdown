interface ComparableDocument<Document> {
  eq(other: Document): boolean;
}

export function trackCommittedEdits<Document extends ComparableDocument<Document>>(
  baseline: Document,
  onEdit: () => void,
) {
  let committed = baseline;
  let current = baseline;
  let composing = false;

  function publish() {
    if (current.eq(committed)) return;
    committed = current;
    onEdit();
  }

  return {
    update(next: Document) {
      current = next;
      if (!composing) publish();
    },
    beginComposition() {
      composing = true;
    },
    finishComposition() {
      composing = false;
      publish();
    },
  };
}
