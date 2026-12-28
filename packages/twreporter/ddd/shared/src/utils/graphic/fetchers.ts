import Papa from 'papaparse'
import type { ZodType } from 'zod'
import { numericText } from '../text/format.ts'
import { textReplace } from '../text/text-replace.ts'

export async function fetchText(url: string, signal?: AbortSignal) {
  const response = await fetch(url, { signal })
  if (!response.ok) {
    throw new Error(
      `Failed to fetch text (${response.status} ${response.statusText}): ${url}`,
    )
  }
  return response.text()
}

export async function fetchJson<Value>(
  url: string,
  schema: ZodType<Value>,
  signal?: AbortSignal,
): Promise<Value> {
  const response = await fetch(url, { signal })
  if (!response.ok) {
    throw new Error(
      `Failed to fetch JSON (${response.status} ${response.statusText}): ${url}`,
    )
  }
  return schema.parse(await response.json())
}

export function parseCsv(csvText: string) {
  const result = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    dynamicTyping: false,
    skipEmptyLines: 'greedy',
  })

  const errors = result.errors.filter(
    (error) => error.code !== 'UndetectableDelimiter',
  )
  if (errors.length > 0) {
    throw new Error(
      `Failed to parse CSV: ${errors.map((error) => error.message).join('; ')}`,
    )
  }

  return {
    rows: result.data,
    headers: result.meta.fields ?? [],
  }
}

export type CSVData = ReturnType<typeof parseCsv>

export function rowTooltip(row: CSVData['rows'][number], template?: string) {
  return template ? textReplace(template, row) || undefined : undefined
}

export function rowTooltipContent(
  row: CSVData['rows'][number],
  options: {
    tooltipTemplate?: string
    tooltipLeftText?: string
    tooltipRightText?: string
  },
) {
  return {
    tooltip: rowTooltip(row, options.tooltipTemplate),
    tooltipRows:
      options.tooltipLeftText?.trim() || options.tooltipRightText?.trim()
        ? [
            {
              label: options.tooltipLeftText?.trim()
                ? textReplace(options.tooltipLeftText, row)
                : '',
              value: options.tooltipRightText?.trim()
                ? textReplace(options.tooltipRightText, row)
                : undefined,
            },
          ]
        : undefined,
  }
}

export function requireCsvColumns(csv: CSVData, columns: string[]): void {
  const missing = [
    ...new Set(
      columns.filter((column) => column && !csv.headers.includes(column)),
    ),
  ]
  if (missing.length) throw new Error(`找不到 CSV 欄位：${missing.join('、')}`)
}

export function requiredCell(
  row: CSVData['rows'][number],
  column: string,
  index: number,
) {
  const text = row[column].trim()
  if (!text) throw new Error(`第 ${index + 1} 筆資料的「${column}」為空白。`)
  return text
}

export function numericCell(
  row: CSVData['rows'][number],
  column: string,
  index: number,
) {
  const value = numericText.safeParse(row[column])
  if (!value.success)
    throw new Error(`第 ${index + 1} 筆資料的「${column}」須為數字。`)
  return value.data
}
