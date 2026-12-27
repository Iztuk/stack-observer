export async function agentResponseError(
  response: Response,
  action: string,
): Promise<Error> {
  const detail = (await response.text()).trim();
  if (
    response.status === 502 &&
    (action === "Registration" || action === "Update")
  ) {
    if (
      /\b(?:name.{0,80}(?:already exists|in use|duplicate|conflict)|(?:duplicate|conflict|unique).{0,80}name)\b/i.test(
        detail,
      )
    ) {
      return new Error(
        "An agent with this name already exists. Choose a different name.",
      );
    }
    return new Error(
      `Could not save the agent (${response.status}). Please try again.`,
    );
  }
  return new Error(
    detail && detail.length < 240
      ? detail
      : `${action} failed (${response.status})`,
  );
}
