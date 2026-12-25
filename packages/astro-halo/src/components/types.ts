import type {
  AttributeValue,
  DialectAttributes,
} from "../renderer/render-element.ts";

export type ThymeleafAttributes = {
  [key: `th:${string}`]: string | undefined;
};

export type BlockProps = DialectAttributes & ThymeleafAttributes;

export type CommentProps = DialectAttributes &
  ThymeleafAttributes & {
    group: string;
    kind: string;
    name?: string;
    "th:name"?: string;
    "th:attr"?: string;
  };

export type FooterProps = DialectAttributes & ThymeleafAttributes;

export type TagProps = DialectAttributes &
  ThymeleafAttributes & {
    as: `${string}:${string}`;
    [key: string]: AttributeValue | unknown;
  };
