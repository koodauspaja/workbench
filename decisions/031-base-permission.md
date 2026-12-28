# 031 — The organisation's base permission stays admin

Chore #31, from Sourcery's review of #14. The organisation's base permission is
admin, so every member administers every repository. Miikka decided on
2026-12-28: "for now - and for as long as i can think of there's only me and
kalle in koodauspaja. we can be trusted admins".

## Decisions

| Decision | Why |
|---|---|
| The base permission stays admin | The only members are the two maintainers, who administer every repository anyway. Lowering it would mean granting each of them access per repository, and remembering to for every new one, for no one it would keep out |
| It is decided again before anyone else joins the organisation | Admin as the base gives a new member control of every repository, its rulesets and secrets included; that is a choice to make for that person, not a default |
