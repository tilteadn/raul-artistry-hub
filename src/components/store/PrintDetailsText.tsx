import { cn } from "@/lib/utils";

/**
 * A print's details as Raúl writes them in the admin: free text where lines
 * starting with "•" (or "-", "*") are list items, an indented one ("\t•")
 * belongs to the item above, and "Label: text" gets a bold label.
 */
export interface ParsedPrintDetails {
  paragraphs: string[];
  items: { label?: string; text: string; children: string[] }[];
}

const BULLET = /^\s*[•\-*]\s+/;

export const parsePrintDetails = (raw: string): ParsedPrintDetails => {
  const paragraphs: string[] = [];
  const items: ParsedPrintDetails["items"] = [];

  for (const line of raw.replace(/\r\n/g, "\n").split("\n")) {
    if (!line.trim()) continue;
    const isBullet = BULLET.test(line);
    const indented = /^(\t| {2,})/.test(line);
    const text = line.replace(BULLET, "").trim();

    if (isBullet && indented && items.length > 0) {
      items[items.length - 1].children.push(text);
    } else if (isBullet) {
      // "Formatos disponibles (…):" introduces sub-items: all of it is the label.
      const heading = text.match(/^(.+):$/);
      const m = text.match(/^([^:]{2,40}):\s*(.*)$/);
      if (heading) items.push({ label: heading[1], text: "", children: [] });
      else items.push(m ? { label: m[1], text: m[2], children: [] } : { text, children: [] });
    } else if (items.length > 0) {
      // A plain line after the list continues the last item.
      const last = items[items.length - 1];
      last.text = `${last.text} ${text}`.trim();
    } else {
      paragraphs.push(text);
    }
  }
  return { paragraphs, items };
};

/** First sentence-ish of the details, for the store card. */
export const printDetailsSummary = (raw: string): string => {
  const { paragraphs, items } = parsePrintDetails(raw);
  if (paragraphs.length > 0) return paragraphs[0];
  const first = items[0];
  return first ? [first.label, first.text].filter(Boolean).join(": ") : "";
};

const PrintDetailsText = ({ text, className }: { text: string; className?: string }) => {
  const { paragraphs, items } = parsePrintDetails(text);
  return (
    <div className={cn("space-y-3 text-sm text-muted-foreground leading-relaxed", className)}>
      {paragraphs.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
      {items.length > 0 && (
        <ul className="space-y-2 list-disc pl-5 marker:text-primary/60">
          {items.map((item, i) => (
            <li key={i}>
              {item.label && <span className="font-medium text-foreground">{item.label}: </span>}
              {item.text}
              {item.children.length > 0 && (
                <ul className="mt-1 space-y-1 list-[circle] pl-5">
                  {item.children.map((c, j) => (
                    <li key={j}>{c}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default PrintDetailsText;
