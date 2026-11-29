import ts from "typescript-eslint";
export default ts.config(
  { files: ["**/*.{ts,tsx}"], languageOptions: { parser: ts.parser } },
  {
    files: ["**/*.{js,mjs,ts,tsx}"],
    rules: {
      "no-debugger": "error",
      "no-dupe-keys": "error",
      "no-unreachable": "error",
    },
  },
);
