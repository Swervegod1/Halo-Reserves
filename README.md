# Halo Reserves

**A post-quantum banking prototype and a ratings-based social credit experiment.**

Halo Reserves asks whether people could build a visible record of trust through work, community contributions and interactions with peers. Open **Ratings** to simulate a vouch, file a receipt-backed dispute or challenge a sample strike. Compare the peer contribution with the overall Halo XP score.

**Demo only.** Use fictional information. This software does not hold deposits, move money or issue credit. Rates, payouts and eligibility examples are simulations. Do not use Halo XP to make decisions about real people.

## How a rating changes XP

Halo XP ranges from 1 to 10,000. Ratings contribute alongside credentials, work history, payment history, assets and network signals.

- A received +1 vouch contributes the reviewer's XP divided by 10,000, discounted for overlapping contacts.
- A received −1 strike needs a receipt. Its weight is 0.5 plus the reviewer's XP divided by 10,000. Challenged strikes are suspended during review.
- Multiply net weight by 40, subtract forfeited XP deposits, round down and cap the result at ±500 XP. For example, an independent 8,000 XP reviewer contributes 32 XP before caps. Filing a strike against another handle does not lower your own rating.

## What the cryptography covers

The vault demonstration combines [ML-KEM-1024](https://csrc.nist.gov/pubs/fips/203/final) with X25519 and AES-256-GCM. New local ratings use [ML-DSA-87](https://csrc.nist.gov/pubs/fips/204/final) and Ed25519. Both signatures must verify before insertion and after reload. The app skips duplicate event IDs and excludes unsigned custom entries from restored scores. Built-in samples remain unsigned.

Each rating uses fresh local keys. Anyone who controls the browser can create a new key pair and a replacement rating. A valid signature therefore establishes neither the named person's identity nor the truth of a statement. Browser storage contains readable application data, including balances and ratings. Optional AI features can send submitted content to the configured service.

No system-wide quantum-proof guarantee is claimed. Production use would require independent security testing, authenticated issuer keys, protected storage, replay controls across devices, human appeals, fairness testing and regulatory review.

## Run locally

Use Node.js 24. The current Vite and esbuild version ranges can conflict under npm.

```sh
npm install --legacy-peer-deps
npm run dev
```

Run checks with `node --import tsx --test src/engine/*.test.ts`, `npm run lint` and `npm run build`.
