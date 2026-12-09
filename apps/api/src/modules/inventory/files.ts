import { TextDecoder } from 'node:util'
import ExcelJS from 'exceljs'
import { parse as csvParse } from 'csv-parse/sync'
import yauzl from 'yauzl'
import { ApiError } from '../../middleware/errors.js'

export const csvType = 'text/csv'
export const xlsxType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
export const maxFileSize = 1024 * 1024
const maxExpandedBytes = 16 * 1024 * 1024
const maxColumns = 40
const maxRows = 501
const fields = ['hostel_code', 'hostel_name', 'block_code', 'floor_label', 'room_number', 'bed_capacity', 'room_type', 'operational_status', 'floor_level', 'bed_labels']
const example = ['DEMO-IMPORT', 'Example Demonstration Hostel', 'A', 'Ground', 'G01', '2', 'Double', 'ACTIVE', '0', 'B1|B2']
type Row = { line: number; values: string[] }

export function csv(rows: Array<Array<string | number>>) {
  return rows.map(row => row.map(value => {
    let cell = String(value)
    if (typeof value === 'string' && /^[\u0000-\u0020]*[=+\-@\t\r\n]/.test(cell)) cell = "'" + cell
    return '"' + cell.replace(/"/g, '""') + '"'
  }).join(',')).join('\r\n') + '\r\n'
}

export async function template(format: 'csv' | 'xlsx') {
  return tableTemplate(format, fields, example, 'Inventory')
}

export async function tableTemplate(format: 'csv' | 'xlsx', fields: string[], example: string[], title: string) {
  if (format === 'csv') return csv([fields, example])
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet(title)
  sheet.addRows([fields, example])
  sheet.getRow(1).font = { bold: true }
  sheet.views = [{ state: 'frozen', ySplit: 1 }]
  sheet.columns.forEach((column, index) => { column.width = Math.max(fields[index].length, example[index].length) + 3 })
  return Buffer.from(await workbook.xlsx.writeBuffer())
}

async function checkZip(buffer: Buffer) {
  await new Promise<void>((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true, validateEntrySizes: true, strictFileNames: true }, (error, zip) => {
      if (error || !zip) { reject(error ?? new Error('Invalid ZIP archive')); return }
      let expanded = 0
      let count = 0
      const fail = (error: Error) => { zip.close(); reject(error) }
      zip.on('error', fail)
      zip.on('end', resolve)
      zip.on('entry', entry => {
        expanded += entry.uncompressedSize
        count++
        if (expanded > maxExpandedBytes || count > 150 || /vbaProject|externalLinks|embeddings/i.test(entry.fileName)) {
          fail(new Error('Unsupported XLSX content'))
          return
        }
        if (entry.fileName.endsWith('/')) { zip.readEntry(); return }
        zip.openReadStream(entry, (error, stream) => {
          if (error || !stream) { fail(error ?? new Error('Invalid entry')); return }
          let actual = 0
          let tail = ''
          stream.on('error', fail)
          stream.on('data', (chunk: Buffer) => {
            actual += chunk.length
            if (actual > entry.uncompressedSize) { stream.destroy(new Error('Entry exceeds declared size')); return }
            if (/\.xml$|\.rels$/i.test(entry.fileName)) {
              const xml = tail + chunk.toString('latin1')
              if (/<!DOCTYPE|<!ENTITY/i.test(xml)) { stream.destroy(new Error('XML entity declarations are unsupported')); return }
              tail = xml.slice(-12)
            }
          })
          stream.on('end', () => zip.readEntry())
        })
      })
      zip.readEntry()
    })
  })
}

async function excelRows(buffer: Buffer): Promise<Row[]> {
  await checkZip(buffer)
  const workbook = new ExcelJS.Workbook()
  // ExcelJS declares a browser-like buffer while the Node implementation accepts Uint8Array backing storage.
  await workbook.xlsx.load(Uint8Array.from(buffer).buffer, { ignoreNodes: ['dataValidations', 'drawing', 'hyperlinks', 'conditionalFormatting'] })
  if (workbook.worksheets.length !== 1) throw new Error('Use one worksheet per inventory file.')
  const rows: Row[] = []
  workbook.worksheets[0].eachRow((row, line) => {
    if (row.cellCount > maxColumns || rows.length >= maxRows) throw new Error('The workbook exceeds supported dimensions.')
    const values = Array.from({ length: row.cellCount }, (_, index) => {
      const value = row.getCell(index + 1).value
      if (value === null || value === undefined) return ''
      if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') throw new Error('Use plain text or numeric cells. Formulas are unsupported.')
      return String(value)
    })
    rows.push({ line, values })
  })
  return rows
}

export async function parseUpload(buffer: unknown, type: string | undefined) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 1 || buffer.length > maxFileSize) {
    throw new ApiError(400, 'INVALID_FILE', 'Upload a non-empty CSV or XLSX file under 1 MiB.')
  }
  let rows: Row[]
  try {
    if (type === csvType) {
      const content = new TextDecoder('utf-8', { fatal: true }).decode(buffer)
      if (content.includes('\u0000')) throw new Error('Use UTF-8 CSV text.')
      const parsed: unknown = csvParse(content, { bom: true, skip_empty_lines: true, relax_column_count: true, max_record_size: 32768, to: maxRows + 1, info: true })
      rows = (parsed as Array<{ record: string[]; info: { lines: number } }>).map(({ record, info }) => ({ line: info.lines, values: record }))
    } else if (type === xlsxType && buffer.readUInt32LE(0) === 0x04034b50) {
      rows = await excelRows(buffer)
    } else {
      throw new Error('The file does not match the selected format.')
    }
    if (rows.length < 2 || rows.length > maxRows || rows.some(row => row.values.length > maxColumns || row.values.some(value => value.length > 1024))) {
      throw new Error('Use a header and 1–500 data rows, at most 40 columns, and cells of at most 1,024 characters.')
    }
    const [header, ...data] = rows
    const headerNames = header.values.map(value => value.trim().toLowerCase())
    if (headerNames.some(value => !value)) throw new Error('Row 1 contains an empty column name. Use the downloadable template or map a named column for every required field.')
    const duplicate = headerNames.find((value, index) => headerNames.indexOf(value) !== index)
    if (duplicate) throw new Error(`Row 1 contains the duplicate column “${duplicate}”. Rename duplicate headers before importing.`)
    if (data.some(row => row.values.slice(header.values.length).some(value => value.trim()))) {
      throw new Error('One or more rows contain data beyond the last header.')
    }
    return { headers: header.values.map(value => value.trim()), rows: data }
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    const parserError = error as Error & { lines?: number; code?: string }
    const detail = /^Use |^One or more|^The file does|^Row 1 /.test(message) || message === 'Use one worksheet per inventory file.'
      ? message
      : type === csvType && parserError.lines
        ? `CSV syntax error near row ${parserError.lines}: ${message.slice(0, 220)}`
        : type === xlsxType
          ? `Excel workbook could not be read. Use a valid, unprotected .xlsx file with exactly one worksheet. ${message.slice(0, 180)}`
          : 'The file could not be parsed. Check that it is UTF-8 CSV or a valid single-sheet XLSX file.'
    throw new ApiError(400, 'INVALID_FILE', detail)
  }
}
