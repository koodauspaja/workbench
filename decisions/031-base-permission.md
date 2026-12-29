# 031 — The organisation's base permission stays admin

Chore #31, from Sourcery's review of #14. The organisation's base permission is
admin, so every member administers every repository. Miikka decided on
2026-12-28 that the maintainers, the organisation's only members, "can be
trusted admins".

## Decisions

| Decision | Why |
|---|---|
| The base permission stays admin | The organisation's only members are its maintainers, who administer every repository anyway. Lowering it would mean granting each of them access per repository, and remembering to for every new one, for no one it would keep out |
| It is decided again before anyone else is invited, and setup 001's invitation step says so | Admin as the base gives a new member control of every repository, its rulesets and secrets included, the moment they accept; a repository's own access cannot lower it. That is a choice to make for that person before the invitation, not a default they inherit |
