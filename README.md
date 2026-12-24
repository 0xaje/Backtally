# Backtally

**Your pay is wrong. Here’s exactly why.** Backtally works backwards from a wrong pay amount to the payroll mistake that caused it.

Example: ten shifts of 7 hours 45 minutes should pay $1,451.50, but the payslip says $1,396.30. Backtally tests every mistake it knows and finds the one that fits: 7:45 was entered as 7.45. That is the missing $55.20.

Pay is worked out on your device and never sent anywhere.

## Run it

Needs Node.js 24.

```
npm install
npm run dev
```

Other commands: `npm test`, `npm run typecheck`, `npm run build`.

## Not real yet

This is work in progress. Monthly payslips, “Try to fool it”, coworker groups and the accuracy page are not built yet. See [PROGRESS.md](PROGRESS.md) for test results.
