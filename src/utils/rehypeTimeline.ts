import type { Element, ElementContent, Root, RootContent } from "hast";

/**
 * Turns runs of "logo headings" into a timeline. A logo heading is an `h3`
 * whose first child is an image (the About page's employers and schools).
 * Each one and the content after it, up to the next h2/h3/hr, is wrapped in
 * `<div class="timeline-item">`, and consecutive items in
 * `<div class="timeline">`. Pages without logo headings are left as they are.
 */

const isElement = (node: RootContent | ElementContent): node is Element =>
  node.type === "element";

const isLogoHeading = (node: RootContent) =>
  isElement(node) &&
  node.tagName === "h3" &&
  node.children[0] !== undefined &&
  isElement(node.children[0]) &&
  node.children[0].tagName === "img";

const endsItem = (node: RootContent) =>
  isElement(node) && ["h1", "h2", "h3", "hr"].includes(node.tagName);

const div = (className: string, children: ElementContent[]): Element => ({
  type: "element",
  tagName: "div",
  properties: { className: [className] },
  children,
});

export default function rehypeTimeline() {
  return (tree: Root) => {
    const out: RootContent[] = [];
    let timeline: Element | undefined;
    let item: Element | undefined;

    for (const node of tree.children) {
      if (isLogoHeading(node)) {
        if (!timeline) {
          timeline = div("timeline", []);
          out.push(timeline);
        }
        item = div("timeline-item", [node as Element]);
        timeline.children.push(item);
        continue;
      }
      if (endsItem(node)) {
        item = undefined;
        timeline = undefined;
      }
      if (item) item.children.push(node as ElementContent);
      // Whitespace between items stays inside the timeline
      else if (timeline && node.type === "text" && !node.value.trim()) continue;
      else {
        timeline = undefined;
        out.push(node);
      }
    }
    tree.children = out;
  };
}
