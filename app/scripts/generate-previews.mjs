import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PUBLIC_DIR = path.resolve(__dirname, '../public')
const OUT_DIR = path.join(PUBLIC_DIR, 'previews')
const MAX_PREVIEW_PAGES = 5
const TARGET_CHARS_PER_PAGE = 420
const MIN_PARAGRAPH_CHARS = 35

function decodeEntities(str) {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&rsquo;/gi, '\u2019')
    .replace(/&lsquo;/gi, '\u2018')
    .replace(/&rdquo;/gi, '\u201d')
    .replace(/&ldquo;/gi, '\u201c')
    .replace(/&mdash;/gi, '\u2014')
    .replace(/&ndash;/gi, '\u2013')
    .replace(/&hellip;/gi, '\u2026')
    .replace(/&middot;/gi, '\u00b7')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
}

function cleanText(raw) {
  return decodeEntities(raw.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    // Repair split drop-caps like "T he" or "I n" extracted from styled <span> tags
    .replace(/\b([A-Z])\s+(?=[a-z]{1,4}\b)/g, (match, cap) => {
      // Preserve real single-letter words "A " and "I " unless followed by a known suffix fragment
      if (cap === 'A' || cap === 'I') return match
      return cap
    })
    .replace(/\bI\s+n\b/g, 'In')
    .replace(/\bI\s+t\b/g, 'It')
    .replace(/\bI\s+s\b/g, 'Is')
    .replace(/\bI\s+f\b/g, 'If')
    .replace(/\bA\s+s\b/g, 'As')
    .replace(/\bA\s+t\b/g, 'At')
    .replace(/\bA\s+n\b/g, 'An')
    .trim()
}

function extractBalancedJson(source, startIdx) {
  let depth = 0
  let inString = false
  let escape = false
  for (let i = startIdx; i < source.length; i++) {
    const ch = source[i]
    if (inString) {
      if (escape) {
        escape = false
      } else if (ch === '\\') {
        escape = true
      } else if (ch === '"') {
        inString = false
      }
      continue
    }
    if (ch === '"') {
      inString = true
    } else if (ch === '{') {
      depth++
    } else if (ch === '}') {
      depth--
      if (depth === 0) return source.slice(startIdx, i + 1)
    }
  }
  return null
}

function paginateBlocks(blocks, maxPages = MAX_PREVIEW_PAGES) {
  const pages = []
  let current = []
  let currentLen = 0
  let currentTitle = undefined

  for (const block of blocks) {
    if (pages.length >= maxPages) break
    const text = (block.text || '').trim()
    if (!text) continue

    if (!currentTitle && block.title) currentTitle = block.title

    if (currentLen > 0 && currentLen + text.length > TARGET_CHARS_PER_PAGE) {
      pages.push({
        index: pages.length + 1,
        ...(currentTitle ? { title: currentTitle } : {}),
        text: current.join('\n\n'),
      })
      current = []
      currentLen = 0
      currentTitle = block.title
    }

    if (pages.length >= maxPages) break
    const clipped = text.length > TARGET_CHARS_PER_PAGE * 1.4
      ? text.slice(0, TARGET_CHARS_PER_PAGE * 1.35).replace(/\s+\S*$/, '') + '\u2026'
      : text
    current.push(clipped)
    currentLen += clipped.length
  }

  if (current.length > 0 && pages.length < maxPages) {
    pages.push({
      index: pages.length + 1,
      ...(currentTitle ? { title: currentTitle } : {}),
      text: current.join('\n\n'),
    })
  }

  return pages
}

function extractFromBookObject(html) {
  const marker = 'const BOOK ='
  const idx = html.indexOf(marker)
  if (idx === -1) return null
  const braceStart = html.indexOf('{', idx)
  if (braceStart === -1) return null
  const jsonText = extractBalancedJson(html, braceStart)
  if (!jsonText) return null

  try {
    const data = JSON.parse(jsonText)
    const chapters = Array.isArray(data.chapters) ? data.chapters : []
    const blocks = []
    for (const ch of chapters) {
      const chTitle = typeof ch.chapter_title === 'string' ? ch.chapter_title.trim() : undefined
      const entries = Array.isArray(ch.entries) ? ch.entries : []
      for (const entry of entries) {
        const t = typeof entry.teaching === 'string' ? cleanText(entry.teaching) : ''
        if (t.length >= MIN_PARAGRAPH_CHARS) {
          blocks.push({ title: chTitle, text: t })
        }
        if (blocks.length >= 25) break
      }
      if (blocks.length >= 25) break
    }
    return paginateBlocks(blocks)
  } catch {
    return null
  }
}

function extractFromJsonPagesScript(html) {
  const re = /<script[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi
  let match
  while ((match = re.exec(html)) !== null) {
    const raw = match[1].trim()
    if (!raw.startsWith('[')) continue
    try {
      const items = JSON.parse(raw)
      if (!Array.isArray(items) || items.length === 0) continue
      const pages = []
      for (const item of items) {
        if (pages.length >= MAX_PREVIEW_PAGES) break
        const htmlContent = typeof item.html === 'string' ? item.html : ''
        const text = cleanText(htmlContent)
        if (!text || text.length < 10) continue
        // Clip very long single pages to keep preview snappy
        const clipped = text.length > 520
          ? text.slice(0, 500).replace(/\s+\S*$/, '') + '\u2026'
          : text
        const label = typeof item.label === 'string' && item.label.trim()
          ? item.label.trim()
          : undefined
        pages.push({
          index: pages.length + 1,
          ...(label ? { title: label } : {}),
          text: clipped,
        })
      }
      if (pages.length > 0) return pages
    } catch {
      // keep trying other script tags
    }
  }
  return null
}

function extractFromHtml(html) {
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*)/i)
  let body = bodyMatch ? bodyMatch[1] : html
  // Remove scripts, styles, headers, navs, and search bars
  body = body
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')

  const blocks = []
  const re = /<(h[1-3]|p)[^>]*>([\s\S]*?)<\/\1>/gi
  let currentHeading = undefined
  let match
  while ((match = re.exec(body)) !== null && blocks.length < 30) {
    const tag = match[1].toLowerCase()
    const text = cleanText(match[2])
    if (!text) continue
    if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
      if (text.length <= 120 && !/^search$|^contents$|^notes$/i.test(text)) {
        currentHeading = text
      }
      continue
    }
    if (text.length < MIN_PARAGRAPH_CHARS) continue
    if (/complete text|download this book|add to my note|page \d+/i.test(text) && text.length < 80) {
      continue
    }
    blocks.push({ title: currentHeading, text })
  }

  return paginateBlocks(blocks)
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true })
  const files = fs
    .readdirSync(PUBLIC_DIR)
    .filter((f) => f.endsWith('.html') && f !== 'styleguide.html')
    .sort()

  let generated = 0
  let skipped = 0

  for (const file of files) {
    const id = file.replace(/\.html$/, '')
    const fullPath = path.join(PUBLIC_DIR, file)
    const html = fs.readFileSync(fullPath, 'utf8')

    let pages = extractFromBookObject(html)
    if (!pages || pages.length === 0) {
      pages = extractFromJsonPagesScript(html)
    }
    if (!pages || pages.length === 0) {
      pages = extractFromHtml(html)
    }

    if (!pages || pages.length === 0) {
      console.warn(`Skipped ${id}: no preview text extracted`)
      skipped++
      continue
    }

    const payload = {
      id,
      pageCount: pages.length,
      pages,
    }

    fs.writeFileSync(path.join(OUT_DIR, `${id}.json`), JSON.stringify(payload, null, 2))
    generated++
  }

  console.log(`Generated ${generated} preview files in ${OUT_DIR} (${skipped} skipped).`)
}

main()
