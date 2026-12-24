# Proof: AWS Agent Toolkit and its Amplify skill

## Installed, 24 December 2026

Tools: `aws-cli/2.44.7`, `uv 0.14.0`, Node.js 24.24.0. The home folder is shortened to `~`.

```
> aws agent-toolkit add-skill --skill-name aws-amplify --agent claude-code --region us-east-1
  Installed aws-amplify (v3) to Claude Code: ~/.claude/skills

> aws agent-toolkit list-installed-skills --region us-east-1
{ "skills": [ { "agent": "Claude Code", "name": "aws-amplify", "path": "~/.claude/skills/aws-amplify/SKILL.md" } ] }
```

## Used

This work was done with the skill loaded in the coding agent named in the output above, following the skill’s steps and rules. Screenshots will be added.

| Date | What the skill was used for | Skill files read | Result |
| --- | --- | --- | --- |
| 24 Dec | Check the AWS sign-in before any cloud work | `SKILL.md`, `getting-started.md` | `aws amplifygen3 app list` answered |
| 24 Dec | Create the app and put the first version online in `preview` | `deployment-deploy.md`, `backend-available.md` | Deployment `bl0nol0gs4`: built in 15 s, deployed in 9.6 s, site answered 200 |
| 24 Dec | Add a backend to the deployed app and run it locally | `backend-add.md`, `backend-local-setup.md`, `backend-local-run.md` | `amplify.jsonc`, `migrations/` |
| 24 Dec | Write the sealed challenge: private tables, row level security, functions with only the grants they need | `backend-migrations-create.md`, `backend-auth-grants-rls.md`, `backend-auth-policies.md`, `backend-sdk-client.md` | `migrations/20261224013000_add_sealed_challenge.sql` |
| 24 Dec | Create the online database and deploy the challenge to `preview` | `backend-add.md`, `backend-endpoint.md` | Deployment `yp6g6vsdju`: 1 migration applied, backend ready; all 15 privacy checks passed and `db lint` found no errors |
| 24 Dec | Put the redesigned app online | `SKILL.md` | Deployment `qhl7vxx2lq`: 3 migrations already applied, built in 7.9 s, deployed in 8.5 s, site answered 200 |

```
> aws amplifygen3 deploy
Deploying to App "backtally"
DeploymentID bl0nol0gs4 created in Environment preview!
  OK Built in 15s
  OK Deployed in 9.6s
  OK Deployment succeeded! (26s)
OK https://preview-qvip--backtally.amplify.app answers 200 after 12s
```

Every deployment so far, listed on 24 December 2026:

```
> aws amplifygen3 deployment list -e preview
DEPLOYMENT ID        ENVIRONMENT  STATUS     CREATED AT
qhl7vxx2lq (ACTIVE)  preview      SUCCEEDED  2026-12-24 15:22 UTC+01:00
365h12v4uj           preview      SUCCEEDED  2026-12-24 03:08 UTC+01:00
chz1sos16p           preview      SUCCEEDED  2026-12-24 03:04 UTC+01:00
yp6g6vsdju           preview      SUCCEEDED  2026-12-24 02:41 UTC+01:00
bl0nol0gs4           preview      SUCCEEDED  2026-12-24 02:20 UTC+01:00
```

The web address column is left out. The app itself is at https://preview-qvip--backtally.amplify.app
