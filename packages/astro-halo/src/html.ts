import type { DefaultTreeAdapterTypes } from "parse5";

export function visitElements(
  node: DefaultTreeAdapterTypes.Node,
  visitor: (element: DefaultTreeAdapterTypes.Element) => void,
): void {
  if ("tagName" in node) {
    visitor(node);
    if (node.tagName === "template" && "content" in node) {
      for (const child of node.content.childNodes) {
        visitElements(child, visitor);
      }
    }
  }
  if ("childNodes" in node) {
    for (const child of node.childNodes) {
      visitElements(child, visitor);
    }
  }
}
