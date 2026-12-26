import type { Agent } from './agent.ts';
import type { Db } from './db.ts';
import { t, type Lang } from './i18n.ts';

/** Approval is the owner's decision, made here on the server; the model only applies it. */
export function createDecide(db: Db, agent: Pick<Agent, 'chat'>) {
  return async (userId: string, id: number, approve: boolean, lang: Lang): Promise<string> => {
    const u = db.user(userId);
    const p = await u.proposal(id);
    if (!p || !(await u.decideProposal(id, approve ? 'approved' : 'rejected'))) return t(lang, 'proposalNotPending', { id });
    if (!approve) return t(lang, 'proposalRejected', { id });
    try {
      return await agent.chat(userId, [{ type: 'text', text: t(lang, 'proposalApproved', { id, summary: p.summary }) }]);
    } catch (error) {
      // Not applied (daily quota used up, or the coach failed): leave it pending so it can be approved again later.
      await u.reopenProposal(id);
      throw error;
    }
  };
}
