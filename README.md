This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Station directory

The bundled station names and CRS codes are derived from [UK Railway Stations](https://github.com/davwheat/uk-railway-stations), used under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The derived database is available under the same licence.

## Realtime Trains request budget

The server shares rolling limits of 10 calls per minute, 100 per hour, and 1,000 per day across all browsers. That budget includes token refreshes. The board uses one data request on load or refresh. Train details are requested only when a user opens View stops, and use a lower limit to leave room for departure boards. Concurrent requests for the same upstream URL and token share a single fetch; completed responses are not cached. A 429 from RTT pauses new upstream calls for the advertised retry window.

The budget is kept in memory in one Node process and resets on restart. Use one running instance per RTT token for this setup. Multiple replicas, serverless instances, or other applications using the same token do not share this counter; those deployments need a shared external budget store to enforce the quota collectively.
