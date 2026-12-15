export type KnowledgeResult = { title: string; excerpt: string; source: string; updatedAt: string }

export interface ApprovedKnowledgeSource {
  search(query: string): Promise<KnowledgeResult[]>
}

/** No approved institutional policy corpus is connected in this release. */
export const approvedKnowledgeSource: ApprovedKnowledgeSource = {
  async search() { return [] },
}

export const policyCorpusNotice = 'Official CampusSync policy documents are not connected yet. This assistant cannot verify policy wording, deadlines, or institutional requirements.'
