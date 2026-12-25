import HaloBlock from "./block.astro";
import HaloComment from "./comment.astro";
import HaloFooter from "./footer.astro";
import HaloTag from "./tag.astro";

export { HaloBlock, HaloComment, HaloFooter, HaloTag };

export const halo = {
  block: HaloBlock,
  comment: HaloComment,
  footer: HaloFooter,
  tag: HaloTag,
} as const;

export type {
  BlockProps,
  CommentProps,
  FooterProps,
  TagProps,
  ThymeleafAttributes,
} from "./types.ts";
