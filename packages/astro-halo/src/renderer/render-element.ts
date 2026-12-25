export type AttributeValue = string | number | boolean | null | undefined;

export type DialectAttributes = Record<string, unknown> & {
  [key: `th:${string}`]: string | undefined;
};

export interface RenderDialectElementOptions {
  tag: string;
  attributes?: Record<string, unknown>;
  content?: string;
  selfClosing?: boolean;
  strict?: boolean;
}

const TAG_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9.-]*:[A-Za-z][A-Za-z0-9.-]*$/;
const ATTRIBUTE_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_.:-]*$/;
const ASTRO_DIRECTIVE_PATTERN = /^(?:client|server|set|class|define|is):/;
const INTERNAL_ATTRIBUTES = new Set(["as"]);

export function validateDialectTagName(tag: string): void {
  if (!TAG_NAME_PATTERN.test(tag)) {
    throw new TypeError(
      `Invalid dialect tag "${tag}". Expected "prefix:element-name".`,
    );
  }
}

function escapeAttribute(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function serializeAttribute(
  name: string,
  value: unknown,
  strict: boolean,
): string {
  if (!ATTRIBUTE_NAME_PATTERN.test(name)) {
    throw new TypeError(`Invalid attribute name "${name}".`);
  }

  if (ASTRO_DIRECTIVE_PATTERN.test(name)) {
    throw new TypeError(
      `Astro directive "${name}" cannot be forwarded to a dialect element.`,
    );
  }

  if (value === false || value == null) {
    return "";
  }

  if (value === true) {
    if (name.startsWith("th:")) {
      throw new TypeError(
        `Thymeleaf attribute "${name}" requires a string value.`,
      );
    }
    return ` ${name}`;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return ` ${name}="${String(value)}"`;
  }

  if (typeof value === "string") {
    return ` ${name}="${escapeAttribute(value)}"`;
  }

  if (strict) {
    throw new TypeError(
      `Attribute "${name}" has unsupported value type "${typeof value}".`,
    );
  }

  return "";
}

export function renderDialectElement({
  tag,
  attributes = {},
  content = "",
  selfClosing = false,
  strict = true,
}: RenderDialectElementOptions): string {
  validateDialectTagName(tag);

  if (selfClosing && content.trim().length > 0) {
    throw new TypeError(
      `Self-closing dialect tag "${tag}" cannot have children.`,
    );
  }

  const serializedAttributes = Object.entries(attributes)
    .filter(([name]) => !INTERNAL_ATTRIBUTES.has(name))
    .map(([name, value]) => serializeAttribute(name, value, strict))
    .join("");

  if (selfClosing) {
    return `<${tag}${serializedAttributes} />`;
  }

  return `<${tag}${serializedAttributes}>${content}</${tag}>`;
}
