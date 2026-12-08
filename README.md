# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/rendoarsandi/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/rendoarsandi/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Offline DeFi pre-token launch valuation and costed Season-1 farming radar built in zero-dependency Node 22 TypeScript and vanilla JS. Fits a Huber-robust TVL size curve (`MCap ∝ TVL^0.40` + LOO-shrunk category residual + Ridge 7d growth) weighted by L2-logistic peer launch odds, validated by 10-fold and walk-forward cross-validation (`2.10×` vs `4.63×` baseline) with interactive live browser refitting across all 758 snapshot protocols.

## Run it

```sh
MAKEFUN_OUTPUT_DIR=./out node main.ts --input /path/to/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=846gjadz&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
