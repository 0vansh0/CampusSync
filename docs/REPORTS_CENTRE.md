# Reports centre

The repository currently provides module-specific data views and selected CSV/XLSX import/export utilities. A unified Reports Centre, report catalog, preview/download history, background report jobs, private expiring download links and PDF reporting workflow are not implemented by this milestone.

Exports must remain behind authenticated module endpoints and preserve their existing resource authorization. Any future CSV/XLSX report must neutralize formula-leading cells, bound its size, redact confidential fields, use private temporary storage for asynchronous output and record the export action. Do not distribute a private report through a public static URL.

