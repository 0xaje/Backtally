# Backtally

**Your pay is wrong. Here’s exactly why.** Backtally works backwards from a wrong pay amount to the payroll mistake that caused it.

Example: ten shifts of 7 hours 45 minutes should pay $1,451.50, but the payslip says $1,396.30. Backtally tests every mistake it knows and finds the one that fits: 7:45 was entered as 7.45. That is the missing $55.20.

Your pay is worked out on your device and never sent anywhere. “Try to fool it” uses made-up payslips from the database, never yours.

## For judges

| What | Where |
| --- | --- |
| Try the app, no sign-in | https://preview-qvip--backtally.amplify.app |
| Proof that the AWS Amplify skill was installed and used | [docs/amplify-skill-proof.md](docs/amplify-skill-proof.md) |
| Locked test payslips and results | [test/hidden](test/hidden) |

## Run it

Needs Node.js 24.

```
npm install
npm run dev
```

“Try to fool it” needs the database. With Docker running and the AWS CLI signed in, use `aws amplifygen3 local run` instead of `npm run dev`. It starts the database and the app together.

Other commands: `npm test`, `npm run test:backend` and `npm run test:groups` (both with the local database running), `npm run typecheck`, `npm run build`.

## Not real yet

This is work in progress. No outside testers have used it yet, and it has not been compared with other tools or chatbots.

## Test results

We locked 780 made-up payslips, then let Backtally answer each one once: 696 right, 80 unsure, 4 wrong. The payslips only contain mistakes we thought of, so real ones will be harder. The payslips and results are in [test/hidden](test/hidden).
