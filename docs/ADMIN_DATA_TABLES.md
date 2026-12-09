# Administration data tables

The application reuses the existing `Table`, paginated resource components and module-specific server pagination. The audit-log viewer added for this milestone uses the existing table surface and an API page size of 25, bounded to at most 100 on the server.

A single feature-complete administration DataTable is **not** implemented. Existing modules do not share a consistent server-side sorting/filtering/column-visibility/selection API. The audit viewer has server-side date, actor, action, resource and text filters plus pagination; other tables retain their module-specific controls. Cross-page/all-matching selection semantics and saved column/filter views remain unimplemented.

