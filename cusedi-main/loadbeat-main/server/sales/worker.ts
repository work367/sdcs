import { runBuyerResearch } from './buyerResearch.js';
export default {
  async fetch() {
    return Response.json({ service: 'LeadPulse21 buyer research', status: 'scheduled', message: 'Prospects are private and available only in the PIN-protected application. No outreach is sent.' });
  },
  async scheduled(_event: any, env: any, ctx: any) {
    ctx.waitUntil(
      (async () => {
        try {
          const targets = [
            { city: 'Dubai', country: 'United Arab Emirates' },
            { city: 'London', country: 'United Kingdom' },
            { city: 'Singapore', country: 'Singapore' },
          ];
          const index = Math.floor(Date.now() / 86400000) % targets.length;
          await runBuyerResearch(targets[index], env.SALES_STORE);
        } catch (e: any) {
          await env.SALES_STORE.put('buyers:last-error', JSON.stringify({ at: new Date().toISOString(), error: e.message }));
          console.error(JSON.stringify({ event: 'buyer_research_failed', error: e.message }));
        }
      })()
    );
  },
};
