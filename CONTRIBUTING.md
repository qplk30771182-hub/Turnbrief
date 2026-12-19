# Contributing

Start with a small reproduction using made-up data. Mention the client/version, platform, expected output, actual output and line numbers. Never attach a real session, key, private file path or customer text. For a leak, follow [SECURITY.md](SECURITY.md).

1. Add a focused case to test/core.test.js. Make the failure observable first.
2. Keep extraction and masking in src/core.js, browser state in src/ui.js and the terminal adapter in cli.js.
3. Run `node build.js` and `node --test` with Node 20+. Open index.html, switch languages and try both demos.
4. Include the regenerated index.html. Describe privacy tradeoffs and any changed counts in the pull request.

Keep discussions and reviews specific and respectful. Chinese and English reports are both welcome.
