export type KnowledgeResult = { title: string; excerpt: string; source: string; updatedAt: string }

export interface ApprovedKnowledgeSource {
  search(query: string): Promise<KnowledgeResult[]>
}

/** No approved institutional policy corpus is connected in this release. */
export const approvedKnowledgeSource: ApprovedKnowledgeSource = {
  async search() { return [] },
}
