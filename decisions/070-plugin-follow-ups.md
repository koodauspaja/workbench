# 070 — The plugin's Issue Type fallback fails on anything but a refusal

Chore #70, from the last review of the pull request that let the plugin work
outside koodauspaja. Miikka started it on 2026-12-29: "go ahead with #70". It
narrows one row of `decisions/061-plugin-anywhere.md`.

## Decisions

| Decision | Why |
|---|---|
| When the organisation's Issue Types cannot be listed and setting the kind's type is then tried, the type is left out only when GitHub refuses it: a 422, or a 403 saying the token may not ("not accessible", "must have admin rights"); any other failure fails, naming the opened issue: a timeout, a 5xx, a limit, and a 404 | Left out, the issue looks finished without its type, though GitHub never said the type was refused; a fault is worth running again, a refusal is not. GitHub answers rate limits and abuse detection with a 403 too, and a 404 right after the issue opens can be the issue not yet visible, so a refusal is told by what it says, not by its code alone. The listing of the types takes a 404, or a 403 saying the token may not, as the types hidden from the token, which is how GitHub answers an organisation's types to a token without access; a limited listing, or any other failure, stops before the issue is opened. A 404 on the listing is not the 404 of a `PATCH` right after the issue opens, which can be the issue not yet visible |
