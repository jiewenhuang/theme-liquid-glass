function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function validateCommentProps(props: Record<string, unknown>): void {
  if (!isNonEmptyString(props.group)) {
    throw new TypeError("halo.comment requires a non-empty group.");
  }

  if (!isNonEmptyString(props.kind)) {
    throw new TypeError("halo.comment requires a non-empty kind.");
  }

  const staticName = isNonEmptyString(props.name);
  const dynamicName = isNonEmptyString(props["th:name"]);
  const thAttr = props["th:attr"];
  const attrAssignsName =
    isNonEmptyString(thAttr) && /(?:^|,)\s*name\s*=/.test(thAttr);

  if (!staticName && !dynamicName && !attrAssignsName) {
    throw new TypeError(
      "halo.comment requires name, th:name, or th:attr with a name assignment.",
    );
  }
}

export function assertNoChildContent(tag: string, content: string): void {
  if (content.trim().length > 0) {
    throw new TypeError(`${tag} does not accept child content.`);
  }
}
