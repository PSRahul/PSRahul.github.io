import { getCollection } from "astro:content";
import { getRelativeLocaleUrl } from "astro:i18n";
import { getPostUrl } from "./getPostPaths";
import { getNoteUrl, getPaperUrl, getSortedNotes } from "./getNotesAndPapers";
import config from "@/config";

/**
 * Data for the home page "embedding space" hero: every post, note, project and
 * paper drawn as a dot, grouped by topic. Positions are not real embeddings;
 * they are seeded from the item's id, so each dot keeps its place between
 * builds and items of the same topic sit together.
 */

export const CLUSTERS = [
  { id: "vision", label: "Computer vision", color: "#7f77dd" },
  { id: "generative", label: "Generative", color: "#1d9e75" },
  { id: "llm", label: "LLMs", color: "#d85a30" },
  { id: "ml", label: "ML & tooling", color: "#378add" },
  { id: "life", label: "Life", color: "#a08c6e" },
] as const;

export type ClusterId = (typeof CLUSTERS)[number]["id"];
export type PointKind = "post" | "note" | "project" | "paper";

export interface EmbeddingPoint {
  title: string;
  url: string;
  kind: PointKind;
  cluster: ClusterId;
  /** Position in the unit square, 0–1 */
  x: number;
  y: number;
  external: boolean;
}

const PROJECT_CLUSTER: Record<string, ClusterId> = {
  "Large Language Models": "llm",
  "Generative Models": "generative",
  "Deep Learning for Computer Vision": "vision",
  "Traditional Computer Vision": "vision",
  "Master Thesis": "vision",
  "Machine Learning": "ml",
  "Training Frameworks": "ml",
};

const TAG_RULES: [RegExp, ClusterId][] = [
  [/^(life|personal|career|travel|books?)$/, "life"],
  [/llm|nlp|language|rag|transformer/, "llm"],
  [/generative|diffusion|gan|lora|stable/, "generative"],
  [/vision|cv|detection|segmentation|pose|depth|multimodal|clip/, "vision"],
];

function clusterFromTags(tags: string[]): ClusterId {
  for (const [rule, cluster] of TAG_RULES) {
    if (tags.some(tag => rule.test(tag.toLowerCase()))) return cluster;
  }
  return "ml";
}

/** Small deterministic hash → [0, 1) */
function hash(str: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

// Cluster centres, spread around the canvas
const CENTRES: Record<ClusterId, [number, number]> = {
  vision: [0.27, 0.34],
  generative: [0.72, 0.28],
  llm: [0.73, 0.74],
  ml: [0.3, 0.75],
  life: [0.5, 0.52],
};

function place(key: string, cluster: ClusterId): { x: number; y: number } {
  const [cx, cy] = CENTRES[cluster];
  const angle = hash(key, 1) * Math.PI * 2;
  // sqrt spreads dots evenly over the disc instead of bunching at the centre
  const radius = Math.sqrt(hash(key, 2)) * 0.17;
  const clamp = (v: number) => Math.min(0.94, Math.max(0.06, v));
  return {
    x: clamp(cx + Math.cos(angle) * radius),
    y: clamp(cy + Math.sin(angle) * radius * 1.15),
  };
}

export async function getEmbeddingPoints(
  locale = config.site.lang
): Promise<EmbeddingPoint[]> {
  const [posts, notes, projects, papers] = await Promise.all([
    getCollection("posts", ({ data }) => !data.draft),
    getSortedNotes(),
    getCollection("projects"),
    getCollection("papers"),
  ]);

  const items: Omit<EmbeddingPoint, "x" | "y">[] = [
    ...posts.map(post => ({
      title: post.data.title,
      url: getPostUrl(post.id, post.filePath, locale),
      kind: "post" as const,
      cluster: clusterFromTags(post.data.tags),
      external: false,
    })),
    ...notes.map(note => ({
      title: note.data.title,
      url: getNoteUrl(note.id, locale),
      kind: "note" as const,
      cluster: clusterFromTags(note.data.tags),
      external: false,
    })),
    ...projects.map(project => ({
      title: project.data.title,
      url:
        project.data.repo ??
        getRelativeLocaleUrl(locale, `projects/${project.id}`),
      kind: "project" as const,
      cluster: PROJECT_CLUSTER[project.data.category] ?? "ml",
      external: Boolean(project.data.repo),
    })),
    ...papers.map(paper => {
      const url = getPaperUrl(paper, locale);
      return {
        // Short name for the tooltip: "(CLIP)" suffix, else text before ":"
        title:
          paper.data.title.match(/\(([^)]+)\)$/)?.[1] ??
          paper.data.title.split(":")[0],
        url,
        kind: "paper" as const,
        cluster: clusterFromTags(paper.data.tags),
        external: /^https?:/.test(url),
      };
    }),
  ];

  return items.map(item => ({
    ...item,
    ...place(`${item.kind}:${item.url}`, item.cluster),
  }));
}
