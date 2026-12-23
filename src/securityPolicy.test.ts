import { expect, it } from "vitest";
import { securityPolicy } from "../vite.config";

it("the page's policy allows its scripts whatever line ends the file has: browsers read them all as \\n", () => {
  const html = "<script>\n  one();\n  two();\n</script>";
  expect(securityPolicy(html.replace(/\n/g, "\r\n"))).toBe(securityPolicy(html));
});
